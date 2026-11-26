// Offline unit tests for the URL rewriting rules. Run with `npm test`.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import rules from '../redirect-rules.js';

const loadJson = file => JSON.parse(readFileSync(new URL(`../${file}`, import.meta.url), 'utf8'));
const loadModuleJson = version => loadJson(rules.moduleMapFiles(version)[0]);
const rewriterFor = version => rules.needsModuleMaps(version)
  ? rules.createRewriter(version, ...rules.moduleMapFiles(version).map(file => rules.toModuleMap(loadJson(file))))
  : rules.createRewriter(version);

// [target version, source URL, expected URL]. Expected URLs were verified to exist.
const cases = [
  // README test URLs
  [8, 'https://docs.oracle.com/javase/7/docs/api/java/lang/String.html', 'https://docs.oracle.com/javase/8/docs/api/java/lang/String.html'],
  [9, 'https://docs.oracle.com/javase/8/javafx/api/javafx/scene/control/Dialog.html', 'https://docs.oracle.com/javase/9/docs/api/javafx/scene/control/Dialog.html'],
  [10, 'https://docs.oracle.com/javase/6/docs/api/java/util/Map.Entry.html', 'https://docs.oracle.com/javase/10/docs/api/java/util/Map.Entry.html'],
  [11, 'https://docs.oracle.com/javase/8/docs/api/java/lang/String.html', 'https://docs.oracle.com/en/java/javase/11/docs/api/java.base/java/lang/String.html'],
  [11, 'https://docs.oracle.com/javase/8/javafx/api/javafx/scene/control/Dialog.html', 'https://openjfx.io/javadoc/11/javafx.controls/javafx/scene/control/Dialog.html'],
  [17, 'https://docs.oracle.com/en/java/javase/11/docs/api/java.net.http/java/net/http/HttpClient.html', 'https://docs.oracle.com/en/java/javase/17/docs/api/java.net.http/java/net/http/HttpClient.html'],
  // new versions
  [27, 'https://docs.oracle.com/javase/8/docs/api/java/lang/String.html', 'https://docs.oracle.com/en/java/javase/27/docs/api/java.base/java/lang/String.html'],
  [27, 'https://docs.oracle.com/en/java/javase/26/docs/api/java.base/java/util/List.html', 'https://docs.oracle.com/en/java/javase/27/docs/api/java.base/java/util/List.html'],
  [27, 'https://docs.oracle.com/javase/8/javafx/api/javafx/scene/control/Dialog.html', 'https://openjfx.io/javadoc/27/javafx.controls/javafx/scene/control/Dialog.html'],
  [27, 'https://docs.oracle.com/javafx/2/api/javafx/scene/Node.html', 'https://openjfx.io/javadoc/27/javafx.graphics/javafx/scene/Node.html'],
  [22, 'https://docs.oracle.com/javase/1.5.0/docs/api/java/util/HashMap.html', 'https://docs.oracle.com/en/java/javase/22/docs/api/java.base/java/util/HashMap.html'],
  // packages containing digits
  [21, 'https://docs.oracle.com/javase/8/docs/api/org/w3c/dom/Node.html', 'https://docs.oracle.com/en/java/javase/21/docs/api/java.xml/org/w3c/dom/Node.html'],
  [11, 'https://docs.oracle.com/javase/8/docs/api/javax/security/auth/x500/X500Principal.html', 'https://docs.oracle.com/en/java/javase/11/docs/api/java.base/javax/security/auth/x500/X500Principal.html'],
  // package summaries and fragments
  [25, 'https://docs.oracle.com/javase/8/docs/api/java/util/package-summary.html', 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/package-summary.html'],
  [25, 'https://docs.oracle.com/javase/8/docs/api/java/lang/String.html#length--', 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/String.html#length--'],
  // JavaFX 2 -> Java 8's JavaFX docs
  [8, 'https://docs.oracle.com/javafx/2/api/javafx/scene/control/Accordion.html', 'https://docs.oracle.com/javase/8/javafx/api/javafx/scene/control/Accordion.html'],
  // JavaFX pages inside the Java 9/10 docs -> openjfx.io
  [11, 'https://docs.oracle.com/javase/9/docs/api/javafx/scene/AccessibleAction.html', 'https://openjfx.io/javadoc/11/javafx.graphics/javafx/scene/AccessibleAction.html'],
  [27, 'https://docs.oracle.com/javase/10/docs/api/javafx/scene/control/Dialog.html', 'https://openjfx.io/javadoc/27/javafx.controls/javafx/scene/control/Dialog.html'],
  // netscape.javascript: in the JDK until 25, only in JavaFX from 26
  [23, 'https://docs.oracle.com/javase/8/javafx/api/netscape/javascript/JSObject.html', 'https://docs.oracle.com/en/java/javase/23/docs/api/jdk.jsobject/netscape/javascript/JSObject.html'],
  [26, 'https://docs.oracle.com/javase/9/docs/api/netscape/javascript/JSObject.html', 'https://openjfx.io/javadoc/26/jdk.jsobject/netscape/javascript/JSObject.html'],
  [27, 'https://docs.oracle.com/en/java/javase/21/docs/api/jdk.jsobject/netscape/javascript/JSObject.html', 'https://openjfx.io/javadoc/27/jdk.jsobject/netscape/javascript/JSObject.html'],
  // http
  [27, 'http://docs.oracle.com/javase/7/docs/api/java/lang/Object.html', 'https://docs.oracle.com/en/java/javase/27/docs/api/java.base/java/lang/Object.html'],
];

for (const [version, source, expected] of cases) {
  test(`Java ${version}: ${source}`, () => {
    assert.equal(rewriterFor(version)(source), expected);
  });
}

test('pages that are as new as the target or not Javadoc pages stay unchanged', () => {
  const unchanged = {
    8: ['https://docs.oracle.com/javase/9/docs/api/java/lang/String.html'],
    17: [
      'https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/lang/String.html',
      'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/String.html',
    ],
    27: [
      'https://docs.oracle.com/en/java/javase/27/docs/api/java.base/java/lang/String.html',
      'https://docs.oracle.com/javase/tutorial/index.html',
      'https://docs.oracle.com/en/java/javase/21/index.html',
      // package no longer in the JDK or JavaFX: no pointless rewrite
      'https://docs.oracle.com/javase/8/docs/api/org/omg/CORBA/ORB.html',
      'https://docs.oracle.com/en/java/javase/11/docs/api/jdk.javadoc/com/sun/javadoc/Doc.html',
    ],
  };
  for (const [version, urls] of Object.entries(unchanged)) {
    const rewrite = rewriterFor(Number(version));
    for (const url of urls) assert.equal(rewrite(url), url, `Java ${version}: ${url}`);
  }
});

test('every package of every module map is rewritten to its module', () => {
  const javaFxModules = loadJson('json/modules-javafx.json');
  for (const version of rules.SUPPORTED_VERSIONS.filter(rules.needsModuleMaps)) {
    const rewrite = rewriterFor(version);
    const jdk = loadModuleJson(version);
    const jdkPackages = new Set(jdk.map(e => e.package));
    const expectations = [
      ...jdk.map(e => [e, `https://docs.oracle.com/en/java/javase/${version}/docs/api/`]),
      ...javaFxModules.filter(e => !jdkPackages.has(e.package)).map(e => [e, `https://openjfx.io/javadoc/${version}/`]),
    ];
    for (const [{ package: pkg, module }, base] of expectations) {
      const path = pkg.replace(/\./g, '/');
      const source = `https://docs.oracle.com/javase/8/docs/api/${path}/package-summary.html`;
      assert.equal(rewrite(source), `${base}${module}/${path}/package-summary.html`, `Java ${version}: ${pkg}`);
    }
  }
});

test('versions', () => {
  assert.equal(rules.LATEST_VERSION, Math.max(...rules.SUPPORTED_VERSIONS));
  assert.deepEqual(rules.SUPPORTED_VERSIONS, [...rules.SUPPORTED_VERSIONS].sort((a, b) => b - a));
  assert.equal(rules.parseVersion(undefined), rules.LATEST_VERSION);
  assert.equal(rules.parseVersion('default'), rules.LATEST_VERSION);
  assert.equal(rules.parseVersion('17'), 17);
  assert.equal(rules.parseVersion('99'), rules.LATEST_VERSION);
  for (const version of rules.SUPPORTED_VERSIONS) {
    assert.equal(typeof rules.createRewriter(version), 'function');
  }
  assert.throws(() => rules.createRewriter(rules.LATEST_VERSION + 1));
});

test('the module maps of every modular version exist', () => {
  for (const version of rules.SUPPORTED_VERSIONS.filter(rules.needsModuleMaps)) {
    const [jdk, javaFx] = rules.moduleMapFiles(version).map(loadJson);
    assert.ok(jdk.length > 200, `Java ${version} has ${jdk.length} packages`);
    assert.ok(javaFx.length > 30, `JavaFX has ${javaFx.length} packages`);
    assert.ok([...jdk, ...javaFx].every(e => typeof e.package === 'string' && typeof e.module === 'string'));
  }
});
