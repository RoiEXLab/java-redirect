// Generates json/modules-v<N>.json from the element-list Oracle publishes with each Javadoc.
//
//   node scripts/update-module-maps.mjs            # create missing files for 11..LATEST_VERSION
//   node scripts/update-module-maps.mjs 26 27      # (re)generate the given versions
//   node scripts/update-module-maps.mjs --check    # compare all committed files with Oracle's data
//
// Java 10 has no element-list; json/modules-v10.json was scraped once (see README) and is only
// used for JavaFX packages, so it never needs updating.
import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import rules from '../redirect-rules.js';
import { ROOT, fetchModuleMap, formatModuleJson, oracleApiBase } from './javadoc.mjs';

const args = process.argv.slice(2);
const check = args.includes('--check');
const requested = args.filter(arg => !arg.startsWith('--')).map(Number);
const allVersions = Array.from({ length: rules.LATEST_VERSION - 10 }, (_, i) => 11 + i);
const fileFor = version => join(ROOT, 'json', `modules-v${version}.json`);

const versions = requested.length > 0 ? requested
  : check ? allVersions
  : allVersions.filter(version => !existsSync(fileFor(version)));

let failed = false;
for (const version of versions) {
  const moduleMap = await fetchModuleMap(oracleApiBase(version), { refresh: true });
  if (!moduleMap) {
    console.error(`Java ${version}: no element-list found at ${oracleApiBase(version)}`);
    failed = true;
    continue;
  }
  const json = formatModuleJson(moduleMap);
  if (check) {
    const current = existsSync(fileFor(version)) ? await readFile(fileFor(version), 'utf8') : null;
    const upToDate = current !== null
      && JSON.stringify(JSON.parse(current)) === JSON.stringify(JSON.parse(json));
    console.log(`Java ${version}: ${upToDate ? 'up to date' : 'OUTDATED'}`);
    failed ||= !upToDate;
  } else {
    await writeFile(fileFor(version), json);
    console.log(`Java ${version}: wrote ${moduleMap.size} packages`);
  }
}
if (versions.length === 0) {
  console.log('All module maps exist. Pass version numbers to regenerate them.');
}
process.exitCode = failed ? 1 : 0;
