// Background script: WebExtension glue around the pure rules in redirect-rules.js,
// which the manifest loads first.

const loadModuleMap = async version => {
  const response = await fetch(browser.runtime.getURL(`json/modules-v${version}.json`));
  return toModuleMap(await response.json());
};

const getRewriter = async storedVersion => {
  const version = parseVersion(storedVersion);
  if (!needsModuleMaps(version)) {
    return createRewriter(version);
  }
  const [moduleMap, javaFxModuleMap] = await Promise.all([
    loadModuleMap(version),
    loadModuleMap(JAVAFX_MODULE_MAP_VERSION),
  ]);
  return createRewriter(version, moduleMap, javaFxModuleMap);
};

browser.webRequest.onBeforeRequest.addListener(
  async details => {
    // Only redirect HTML
    if (!details.url.match(/\.html(?:#.*)?$/)) {
      return {};
    }
    const result = await browser.storage.sync.get();
    const rewrite = await getRewriter(result['java-version']);
    const redirectionTarget = rewrite(details.url);

    if (redirectionTarget !== details.url) {
      // Only redirect to pages that exist, e.g. not to classes removed in the newer version.
      const response = await fetch(redirectionTarget, { method: 'HEAD' });
      if (response.ok && !response.redirected) {
        return { redirectUrl: redirectionTarget };
      }
    }
    return {};
  },
  {
    urls: ['*://docs.oracle.com/*'],
    types: ['main_frame', 'sub_frame']
  },
  ['blocking']
);
