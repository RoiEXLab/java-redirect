'use strict';
// Pure URL-rewriting rules, free of WebExtension APIs.
// Loaded as a classic script by the background page and the settings page (where the
// top-level constants become globals), and via require() by the Node tests.

const OLDEST_VERSION = 8;
const LATEST_VERSION = 27;
// Newest first, as shown in the settings dropdown.
const SUPPORTED_VERSIONS = Array.from(
  { length: LATEST_VERSION - OLDEST_VERSION + 1 },
  (_, i) => LATEST_VERSION - i
);

const parseVersion = value => {
  const version = parseInt(value, 10);
  return SUPPORTED_VERSIONS.includes(version) ? version : LATEST_VERSION;
};

// Versions 11+ put the module name into the URL, so they need package -> module maps.
const needsModuleMaps = version => version >= 11;
// The module maps (files in json/) createRewriter needs for `version`: the JDK's and JavaFX's.
// openjfx.io has never moved a package between modules, so one JavaFX map fits all versions.
const moduleMapFiles = version => [`json/modules-v${version}.json`, 'json/modules-javafx.json'];

// Turns the [{package, module}] arrays from json/modules-v*.json into a lookup object.
const toModuleMap = entries => entries.reduce((map, { package: pkg, module }) => {
  map[pkg] = module;
  return map;
}, {});

const toPackageName = path => path.replace(/\//g, '.');

// '10|11|...|<version - 1>': every two-digit version older than `version`.
const twoDigitVersionsBefore = version =>
  Array.from({ length: version - 10 }, (_, i) => 10 + i).join('|');

// Java 11+: any older page, flat or module-based, from the JDK docs or the old JavaFX docs.
// Where it goes is decided by its package: to Oracle if the target JDK has it, otherwise to
// openjfx.io if JavaFX has it (e.g. JavaFX pages inside the Java 9/10 docs, or
// netscape.javascript, which moved from the JDK to JavaFX in 24). Unknown packages stay.
const createModularRewriter = (version, moduleMap, javaFxModuleMap) => {
  const older = twoDigitVersionsBefore(version);
  const pattern = new RegExp(String.raw`^https?:\/\/docs\.oracle\.com\/(?:javafx\/2|(?:en\/java\/)?javase\/(?:[6789]|${older}|1\.(?:5\.0|4\.2|3))\/(?:docs|javafx))\/api\/(?:(?:java|jdk|javafx)\.[\w.]+\/)?([a-z0-9_/]+)\/`);
  return url => url.replace(pattern, (match, path) => {
    const pkg = toPackageName(path);
    if (Object.hasOwn(moduleMap, pkg)) {
      return `https://docs.oracle.com/en/java/javase/${version}/docs/api/${moduleMap[pkg]}/${path}/`;
    }
    if (Object.hasOwn(javaFxModuleMap, pkg)) {
      return `https://openjfx.io/javadoc/${version}/${javaFxModuleMap[pkg]}/${path}/`;
    }
    return match;
  });
};

// Returns a function mapping a docs URL to its counterpart in `version`'s docs, or returning
// it unchanged when it is not an older page. The result may not exist (e.g. removed classes);
// the background script checks that before redirecting.
const createRewriter = (version, moduleMap = {}, javaFxModuleMap = {}) => {
  switch (version) {
    case 8:
      return url => url
        .replace(/^https?\:\/\/docs\.oracle\.com\/javase\/(?:[678]|(?:1\.(?:(?:5\.0)|(?:4\.2)|[3])))/, 'https://docs.oracle.com/javase/8')
        .replace(/^https?:\/\/docs\.oracle\.com\/javafx\/2\/api\//, 'https://docs.oracle.com/javase/8/javafx/api/');
    case 9:
      return url => url.replace(/^https?\:\/\/docs\.oracle\.com\/(?:javafx\/2|(?:javafx|javase)\/(?:[6789]|(?:1\.(?:(?:5\.0)|(?:4\.2)|[3])))\/(?:docs|javafx))/, 'https://docs.oracle.com/javase/9/docs');
    case 10:
      return url => url.replace(/^https?\:\/\/docs\.oracle\.com\/(?:javafx\/2|(?:javafx|javase)\/(?:[6789]|10|(?:1\.(?:(?:5\.0)|(?:4\.2)|[3])))\/(?:docs|javafx))/, 'https://docs.oracle.com/javase/10/docs');
    default:
      if (version >= 11 && version <= LATEST_VERSION) {
        return createModularRewriter(version, moduleMap, javaFxModuleMap);
      }
      throw new Error(`Invalid version ${version}`);
  }
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    OLDEST_VERSION,
    LATEST_VERSION,
    SUPPORTED_VERSIONS,
    parseVersion,
    needsModuleMaps,
    moduleMapFiles,
    toModuleMap,
    createRewriter,
  };
}
