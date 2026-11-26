// Helpers for downloading and parsing published Javadoc metadata.
// Downloads are cached in .cache/javadoc/ (delete the folder or pass refresh to re-fetch).
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CACHE_DIR = join(ROOT, '.cache', 'javadoc');

export const oracleApiBase = version => version <= 10
  ? `https://docs.oracle.com/javase/${version}/docs/api/`
  : `https://docs.oracle.com/en/java/javase/${version}/docs/api/`;
export const openJfxApiBase = version => `https://openjfx.io/javadoc/${version}/`;

// Fetches a text file, returning null on 404 (or other non-OK responses).
export const fetchText = async (url, { refresh = false } = {}) => {
  const cacheFile = join(CACHE_DIR, url.replace(/^https?:\/\//, '').replace(/[^\w.-]+/g, '_'));
  if (!refresh) {
    try {
      return await readFile(cacheFile, 'utf8');
    } catch {}
  }
  const response = await fetch(url);
  // Oracle answers unknown versions with a redirect to a landing page.
  if (!response.ok || response.redirected) {
    return null;
  }
  const text = await response.text();
  await mkdir(CACHE_DIR, { recursive: true });
  await writeFile(cacheFile, text);
  return text;
};

// element-list (Javadoc 11+): "module:<name>" lines, each followed by its packages.
// Returns Map<package, module>.
export const parseElementList = text => {
  const packages = new Map();
  let module = null;
  for (const line of text.split(/\r?\n/).map(l => l.trim()).filter(Boolean)) {
    if (line.startsWith('module:')) {
      module = line.slice('module:'.length);
    } else {
      packages.set(line, module);
    }
  }
  return packages;
};

// type-search-index.js (Javadoc 11+): "typeSearchIndex = [{p, l, [m]}, ...];..."
// Returns [{ package, name }] where name may be nested, e.g. "Map.Entry".
export const parseTypeSearchIndex = text => {
  const json = text.slice(text.indexOf('['), text.lastIndexOf(']') + 1);
  return JSON.parse(json)
    .filter(entry => entry.p && entry.l)
    .map(entry => ({ package: entry.p, name: entry.l, module: entry.m }));
};

// allclasses-noframe.html (Javadoc up to 10): one relative link per class, e.g.
// "java/util/Map.Entry.html". Returns [{ package, name }].
export const parseAllClasses = text => {
  const classes = [];
  for (const [, href] of text.matchAll(/<a\s+href="([^"#?:]+\.html)"/gi)) {
    const slash = href.lastIndexOf('/');
    if (slash === -1) continue;
    classes.push({
      package: href.slice(0, slash).replace(/\//g, '.'),
      name: href.slice(slash + 1, -'.html'.length),
    });
  }
  return classes;
};

// Fetches the package -> module map of a modular (11+) Javadoc site.
export const fetchModuleMap = async (apiBase, options) => {
  const text = await fetchText(`${apiBase}element-list`, options);
  return text && parseElementList(text);
};

// Serializes a package -> module map in the format of json/modules-v*.json.
export const formatModuleJson = moduleMap => {
  const entries = [...moduleMap]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([pkg, module]) => `  {\n    "package":${JSON.stringify(pkg)},\n    "module":${JSON.stringify(module)}\n  }`);
  return `[\n${entries.join(',\n')}\n]\n`;
};
