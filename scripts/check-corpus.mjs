// Checks the redirect rules against every class and package page of every Javadoc version.
//
// For each old docs page (Java 1.5-26, JavaFX 2/8) and each target version the extension
// supports, the page is rewritten and the result is compared with the target version's real
// page list (built from its published class/package indexes):
//
//   ok        rewritten to the right page
//   gone      class doesn't exist in the target; rewritten URL 404s, so no redirect happens
//   missed    target has the page, but the URL was left unchanged             (warning)
//   broken    target has the page, but the rewritten URL doesn't exist        (error)
//   wrong     rewritten to an existing page of a *different* class/package    (error)
//   downgrade source is as new as the target, yet the URL was changed          (error)
//
// Usage:
//   node scripts/check-corpus.mjs [--targets 21,27] [--verify 20] [--strict] [--refresh]
//     --targets  only check these target versions (default: all supported)
//     --verify N HEAD-request N random expected URLs per target, to validate the page lists
//     --strict   also fail on "missed"
//     --refresh  re-download instead of using .cache/javadoc
// A full report with all failing URLs is written to .cache/corpus-report.json.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import rules from '../redirect-rules.js';
import {
  ROOT, fetchModuleMap, fetchText, openJfxApiBase, oracleApiBase, parseAllClasses, parseTypeSearchIndex,
} from './javadoc.mjs';

const { values: options } = parseArgs({
  options: {
    targets: { type: 'string' },
    verify: { type: 'string', default: '0' },
    strict: { type: 'boolean', default: false },
    refresh: { type: 'boolean', default: false },
  },
});
const fetchOptions = { refresh: options.refresh };
const targetVersions = options.targets
  ? options.targets.split(',').map(Number)
  : [...rules.SUPPORTED_VERSIONS].reverse();
const ERROR_CATEGORIES = ['broken', 'wrong', 'downgrade', ...(options.strict ? ['missed'] : [])];

// ---------------------------------------------------------------------------------------------
// Doc sets: lists of { key, url } where key ("java.util/Map.Entry", "java.util/package-summary")
// identifies the same page across versions.

const withPackageSummaries = classes => [
  ...classes,
  ...[...new Set(classes.map(c => c.package))].map(pkg => ({ package: pkg, name: 'package-summary' })),
];

// Javadoc up to 10: flat layout, class list in allclasses-noframe.html.
const loadFlatDocSet = async apiBase => {
  const text = await fetchText(`${apiBase}allclasses-noframe.html`, fetchOptions);
  if (!text) throw new Error(`Cannot load ${apiBase}allclasses-noframe.html`);
  return withPackageSummaries(parseAllClasses(text)).map(c => ({
    key: `${c.package}/${c.name}`,
    url: `${apiBase}${c.package.replace(/\./g, '/')}/${c.name}.html`,
  }));
};

// Javadoc 11+: <module>/<package path>/<Class>.html, class list in type-search-index.js.
const loadModularDocSet = async apiBase => {
  const [index, moduleMap] = await Promise.all([
    fetchText(`${apiBase}type-search-index.js`, fetchOptions),
    fetchModuleMap(apiBase, fetchOptions),
  ]);
  if (!index || !moduleMap) throw new Error(`Cannot load type-search-index.js/element-list of ${apiBase}`);
  return withPackageSummaries(parseTypeSearchIndex(index)).map(c => ({
    key: `${c.package}/${c.name}`,
    url: `${apiBase}${c.module ?? moduleMap.get(c.package)}/${c.package.replace(/\./g, '/')}/${c.name}.html`,
  }));
};

// Old pages users land on. `version` orders them against the targets (JavaFX 2 ~ Java 7).
const sourceDocSets = [
  { name: 'Java 1.5', version: 5, load: () => loadFlatDocSet('https://docs.oracle.com/javase/1.5.0/docs/api/') },
  ...[6, 7, 8, 9, 10].map(v => ({ name: `Java ${v}`, version: v, load: () => loadFlatDocSet(oracleApiBase(v)) })),
  { name: 'JavaFX 2', version: 7, load: () => loadFlatDocSet('https://docs.oracle.com/javafx/2/api/') },
  { name: 'JavaFX 8', version: 8, load: () => loadFlatDocSet('https://docs.oracle.com/javase/8/javafx/api/') },
  ...Array.from({ length: rules.LATEST_VERSION - 11 }, (_, i) => 11 + i)
    .map(v => ({ name: `Java ${v}`, version: v, load: () => loadModularDocSet(oracleApiBase(v)) })),
];

// Where a target version's pages live: Oracle (with JavaFX up to 10), openjfx.io from 11.
const loadTargetDocSet = async version => {
  const parts = version === 8
    ? [loadFlatDocSet(oracleApiBase(8)), loadFlatDocSet('https://docs.oracle.com/javase/8/javafx/api/')]
    : version <= 10
      ? [loadFlatDocSet(oracleApiBase(version))]
      : [loadModularDocSet(oracleApiBase(version)), loadModularDocSet(openJfxApiBase(version))];
  // A page can exist in two places, e.g. netscape.javascript on both sites in Java 24/25.
  const byKey = new Map();
  for (const page of (await Promise.all(parts)).flat()) {
    byKey.set(page.key, [...(byKey.get(page.key) ?? []), page.url]);
  }
  return { byKey, urls: new Set([...byKey.values()].flat()) };
};

// ---------------------------------------------------------------------------------------------

const loadRewriter = async version => {
  if (!rules.needsModuleMaps(version)) return rules.createRewriter(version);
  const load = async v => rules.toModuleMap(JSON.parse(await readFile(join(ROOT, 'json', `modules-v${v}.json`), 'utf8')));
  return rules.createRewriter(version, await load(version), await load(rules.JAVAFX_MODULE_MAP_VERSION));
};

const classify = (page, sourceVersion, rewritten, target, targetVersion) => {
  if (sourceVersion >= targetVersion) return rewritten === page.url ? 'ok' : 'downgrade';
  const expected = target.byKey.get(page.key);
  if (expected === undefined) return target.urls.has(rewritten) && rewritten !== page.url ? 'wrong' : 'gone';
  if (expected.includes(rewritten)) return 'ok';
  if (rewritten === page.url) return 'missed';
  return target.urls.has(rewritten) ? 'wrong' : 'broken';
};

const verifyUrls = async (version, target, count) => {
  const sample = [...target.urls].sort(() => Math.random() - 0.5).slice(0, count);
  const failures = [];
  for (const url of sample) {
    const response = await fetch(url, { method: 'HEAD' });
    if (!response.ok || response.redirected) failures.push(`${response.status} ${url}`);
  }
  console.log(`  verify Java ${version}: ${sample.length - failures.length}/${sample.length} sampled target URLs exist`);
  failures.forEach(f => console.log(`    ${f}`));
  return failures.length;
};

console.log('Loading doc sets (cached in .cache/javadoc)...');
const sources = await Promise.all(sourceDocSets.map(async s => ({ ...s, pages: await s.load() })));
console.log(`${sources.reduce((n, s) => n + s.pages.length, 0)} source pages from ${sources.length} doc sets\n`);

const categories = ['ok', 'gone', 'missed', 'broken', 'wrong', 'downgrade'];
const report = {};
let errorCount = 0;
let verifyFailures = 0;

console.log(['target', ...categories].map(c => c.padStart(9)).join(''));
for (const version of targetVersions) {
  const [target, rewrite] = await Promise.all([loadTargetDocSet(version), loadRewriter(version)]);
  const totals = Object.fromEntries(categories.map(c => [c, 0]));
  const failures = {};
  for (const source of sources) {
    for (const page of source.pages) {
      const rewritten = rewrite(page.url);
      const category = classify(page, source.version, rewritten, target, version);
      totals[category]++;
      if (category !== 'ok' && category !== 'gone') {
        (failures[category] ??= []).push({
          source: source.name, url: page.url, rewritten, expected: target.byKey.get(page.key)?.join(' or ') ?? null,
        });
      }
    }
  }
  report[version] = { totals, failures };
  errorCount += ERROR_CATEGORIES.reduce((n, c) => n + totals[c], 0);
  console.log([`Java ${version}`, ...categories.map(c => totals[c])].map(c => String(c).padStart(9)).join(''));
  if (Number(options.verify) > 0) verifyFailures += await verifyUrls(version, target, Number(options.verify));
}

// Per-source summary of the non-ok findings, so known gaps are easy to tell from regressions.
console.log('\nNon-ok findings by source doc set (first example each):');
for (const [version, { failures }] of Object.entries(report)) {
  for (const [category, list] of Object.entries(failures)) {
    const bySource = Map.groupBy(list, f => f.source);
    for (const [source, items] of bySource) {
      const example = items[0];
      console.log(`  Java ${version} ${category.padEnd(9)} ${String(items.length).padStart(5)} from ${source}`);
      console.log(`      ${example.url}\n   -> ${example.rewritten}${example.expected ? `\n    expected ${example.expected}` : ''}`);
    }
  }
}

const reportFile = join(ROOT, '.cache', 'corpus-report.json');
await mkdir(join(ROOT, '.cache'), { recursive: true });
await writeFile(reportFile, JSON.stringify(report, null, 2));
console.log(`\nFull report: ${reportFile}`);
console.log(errorCount === 0 ? 'PASS' : `FAIL: ${errorCount} pages in categories ${ERROR_CATEGORIES.join('/')}`);
process.exitCode = errorCount > 0 || verifyFailures > 0 ? 1 : 0;
