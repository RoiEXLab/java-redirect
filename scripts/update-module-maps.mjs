// Generates the package -> module maps in json/ from the element-list published with each Javadoc:
// json/modules-v<N>.json from Oracle's JDK docs, json/modules-javafx.json from the latest
// openjfx.io docs (JavaFX only ever adds packages, so the latest version covers all).
//
//   node scripts/update-module-maps.mjs            # create missing JDK maps, refresh the JavaFX map
//   node scripts/update-module-maps.mjs 26 27      # (re)generate the given JDK versions
//   node scripts/update-module-maps.mjs --check    # compare all committed files with the published data
import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import rules from '../redirect-rules.js';
import { ROOT, fetchModuleMap, formatModuleJson, openJfxApiBase, oracleApiBase } from './javadoc.mjs';

const args = process.argv.slice(2);
const check = args.includes('--check');
const requested = args.filter(arg => !arg.startsWith('--')).map(Number);
const allVersions = Array.from({ length: rules.LATEST_VERSION - 10 }, (_, i) => 11 + i);
const jdkMap = version => ({
  name: `Java ${version}`, apiBase: oracleApiBase(version), file: join(ROOT, 'json', `modules-v${version}.json`),
});
const javaFxMap = {
  name: `JavaFX ${rules.LATEST_VERSION}`, apiBase: openJfxApiBase(rules.LATEST_VERSION), file: join(ROOT, 'json', 'modules-javafx.json'),
};

const maps = requested.length > 0 ? requested.map(jdkMap)
  : check ? [...allVersions.map(jdkMap), javaFxMap]
  : [...allVersions.map(jdkMap).filter(map => !existsSync(map.file)), javaFxMap];

let failed = false;
for (const { name, apiBase, file } of maps) {
  const moduleMap = await fetchModuleMap(apiBase, { refresh: true });
  if (!moduleMap) {
    console.error(`${name}: no element-list found at ${apiBase}`);
    failed = true;
    continue;
  }
  const json = formatModuleJson(moduleMap);
  if (check) {
    const current = existsSync(file) ? await readFile(file, 'utf8') : null;
    const upToDate = current !== null
      && JSON.stringify(JSON.parse(current)) === JSON.stringify(JSON.parse(json));
    console.log(`${name}: ${upToDate ? 'up to date' : 'OUTDATED'}`);
    failed ||= !upToDate;
  } else {
    await writeFile(file, json);
    console.log(`${name}: wrote ${moduleMap.size} packages`);
  }
}
process.exitCode = failed ? 1 : 0;
