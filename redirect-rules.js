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
// JDK 10 was the last Oracle JDK whose docs included JavaFX, so its package -> module map
// is used to place old JavaFX pages into openjfx.io's module-based layout.
const JAVAFX_MODULE_MAP_VERSION = 10;

const parseVersion = value => {
  const version = parseInt(value, 10);
  return SUPPORTED_VERSIONS.includes(version) ? version : LATEST_VERSION;
};

// Versions 11+ put the module name into the URL, so they need package -> module maps.
const needsModuleMaps = version => version >= 11;

// Turns the [{package, module}] arrays from json/modules-v*.json into a lookup object.
const toModuleMap = entries => entries.reduce((map, { package: pkg, module }) => {
  map[pkg] = module;
  return map;
}, {});

const toPackageName = path => path.replace(/\//g, '.');

// '10|11|...|<version - 1>': every two-digit version older than `version`.
const twoDigitVersionsBefore = version =>
  Array.from({ length: version - 10 }, (_, i) => 10 + i).join('|');

// Java 12+ share one shape: old pages (optionally already module-based) move to the
// module-based docs of `version`, old JavaFX pages move to openjfx.io.
const createModularRewriter = (version, moduleMap, javaFxModuleMap) => {
  const older = twoDigitVersionsBefore(version);
  const javaFxPattern = new RegExp(String.raw`^https?:\/\/docs\.oracle\.com\/(?:javafx\/2|(?:en\/java\/)?javase\/(?:[89]|${older})\/javafx)\/api\/(?:((?:java|jdk)\.(?:\w|\.)+)\/)?([a-z0-9_/]+)\/`);
  const javaPattern = new RegExp(String.raw`^https?:\/\/docs\.oracle\.com\/(?:en\/java\/)?javase\/(?:[6789]|${older}|1\.(?:5\.0|4\.2|3))\/docs\/api\/(?:((?:java|jdk)\.(?:\w|\.)+)\/)?([a-z0-9_/]+)\/`);
  return url => {
    if (url.includes('javafx')) {
      return url.replace(javaFxPattern, (_, module, path) => `https://openjfx.io/javadoc/${version}/${module || javaFxModuleMap[toPackageName(path)]}/${path}/`);
    }
    return url.replace(javaPattern, (_, module, path) => `https://docs.oracle.com/en/java/javase/${version}/docs/api/${module || moduleMap[toPackageName(path)]}/${path}/`);
  };
};

// Returns a function mapping a docs URL to its counterpart in `version`'s docs, or returning
// it unchanged when it is not an older page. The result may not exist (e.g. removed classes);
// the background script checks that before redirecting.
const createRewriter = (version, moduleMap = {}, javaFxModuleMap = {}) => {
  switch (version) {
    case 8:
      return url => url.replace(/^https?\:\/\/docs\.oracle\.com\/javase\/(?:[678]|(?:1\.(?:(?:5\.0)|(?:4\.2)|[3])))/, 'https://docs.oracle.com/javase/8');
    case 9:
      return url => url.replace(/^https?\:\/\/docs\.oracle\.com\/(?:javafx\/2|(?:javafx|javase)\/(?:[6789]|(?:1\.(?:(?:5\.0)|(?:4\.2)|[3])))\/(?:docs|javafx))/, 'https://docs.oracle.com/javase/9/docs');
    case 10:
      return url => url.replace(/^https?\:\/\/docs\.oracle\.com\/(?:javafx\/2|(?:javafx|javase)\/(?:[6789]|10|(?:1\.(?:(?:5\.0)|(?:4\.2)|[3])))\/(?:docs|javafx))/, 'https://docs.oracle.com/javase/10/docs');
    case 11:
      return url => {
        if (url.includes('javafx')) {
          return url.replace(/^https?\:\/\/docs\.oracle\.com\/(?:javafx\/2|javase\/(?:[89]|10)\/javafx)\/api\/([a-z0-9_/]+)\//, (_, path) => `https://openjfx.io/javadoc/11/${javaFxModuleMap[toPackageName(path)]}/${path}/`);
        }
        return url.replace(/^https?\:\/\/docs\.oracle\.com\/javase\/(?:[6789]|10|(?:1\.(?:(?:5\.0)|(?:4\.2)|[3])))\/docs\/api\/([a-z0-9_/]+)\//, (_, path) => `https://docs.oracle.com/en/java/javase/11/docs/api/${moduleMap[toPackageName(path)]}/${path}/`);
      };
    default:
      if (version >= 12 && version <= LATEST_VERSION) {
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
    JAVAFX_MODULE_MAP_VERSION,
    parseVersion,
    needsModuleMaps,
    toModuleMap,
    createRewriter,
  };
}
