// Runs the real background scripts (in manifest order) against stubbed WebExtension APIs.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const manifest = JSON.parse(read('manifest.json'));

// Returns the registered onBeforeRequest listener. `headResponse` is what HEAD checks return.
const loadBackground = ({ storedVersion, headResponse = { ok: true, redirected: false } }) => {
  const calls = { head: [], storage: 0 };
  let listener;
  const context = vm.createContext({
    browser: {
      runtime: { getURL: path => `moz-extension://test/${path}` },
      storage: { sync: { get: async () => { calls.storage++; return storedVersion ? { 'java-version': storedVersion } : {}; } } },
      webRequest: { onBeforeRequest: { addListener: fn => { listener = fn; } } },
    },
    fetch: async (url, init) => {
      if (url.startsWith('moz-extension://test/')) {
        const body = read(url.slice('moz-extension://test/'.length));
        return { json: async () => JSON.parse(body) };
      }
      assert.equal(init?.method, 'HEAD');
      calls.head.push(url);
      return headResponse;
    },
  });
  for (const script of manifest.background.scripts) {
    vm.runInContext(read(script), context, { filename: script });
  }
  return { listener: url => listener({ url }), calls };
};

test('redirects with the stored version', async () => {
  const { listener } = loadBackground({ storedVersion: '17' });
  const result = await listener('https://docs.oracle.com/javase/8/docs/api/java/lang/String.html');
  assert.equal(result.redirectUrl, 'https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/lang/String.html');
});

test('defaults to the latest version', async () => {
  for (const storedVersion of [undefined, 'default']) {
    const { listener } = loadBackground({ storedVersion });
    const result = await listener('https://docs.oracle.com/javase/8/docs/api/java/lang/String.html');
    assert.equal(result.redirectUrl, 'https://docs.oracle.com/en/java/javase/27/docs/api/java.base/java/lang/String.html');
  }
});

test('Java 8, 9 and 10 work (regression: these used to throw)', async () => {
  for (const version of ['8', '9', '10']) {
    const { listener } = loadBackground({ storedVersion: version });
    const result = await listener('https://docs.oracle.com/javase/7/docs/api/java/lang/String.html');
    assert.equal(result.redirectUrl, `https://docs.oracle.com/javase/${version}/docs/api/java/lang/String.html`);
  }
});

test('does not redirect when the target page is missing or redirects', async () => {
  for (const headResponse of [{ ok: false, redirected: false }, { ok: true, redirected: true }]) {
    const { listener, calls } = loadBackground({ storedVersion: '21', headResponse });
    const result = await listener('https://docs.oracle.com/javase/8/docs/api/java/applet/Applet.html');
    assert.equal(result.redirectUrl, undefined);
    assert.equal(calls.head.length, 1);
  }
});

test('ignores non-HTML requests and pages that need no redirect', async () => {
  const { listener, calls } = loadBackground({ storedVersion: '21' });
  assert.equal((await listener('https://docs.oracle.com/javase/8/docs/api/stylesheet.css')).redirectUrl, undefined);
  assert.equal(calls.storage, 0);
  assert.equal((await listener('https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/String.html')).redirectUrl, undefined);
  assert.equal(calls.head.length, 0);
});

// Minimal browser.i18n.getMessage over a real _locales/<locale>/messages.json.
const i18nFor = locale => {
  const messages = JSON.parse(read(`_locales/${locale}/messages.json`));
  return {
    getUILanguage: () => locale.replace('_', '-'),
    getMessage: (name, substitutions = []) => {
      const args = [].concat(substitutions);
      const { message, placeholders = {} } = messages[name];
      return message
        .replace(/\$(\w+)\$/g, (_, key) => placeholders[key.toLowerCase()].content)
        .replace(/\$(\d)/g, (_, n) => args[n - 1]);
    },
  };
};

// Runs settings.html's scripts against a fake DOM; returns the texts and options it rendered.
const renderSettings = locale => {
  const html = read('settings.html');
  const scripts = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map(m => m[1]);
  assert.deepEqual(scripts, ['redirect-rules.js', 'settings.js']);

  const translated = [...html.matchAll(/data-i18n="(\w+)"/g)].map(m => ({ dataset: { i18n: m[1] }, textContent: '' }));
  const options = [];
  const select = { add: option => options.push(option), addEventListener() {} };
  const documentElement = {};
  const context = vm.createContext({
    document: {
      documentElement,
      getElementById: () => select,
      querySelectorAll: () => translated,
      addEventListener() {},
    },
    Option: function (text, value) { return { text, value }; },
    browser: { i18n: i18nFor(locale) },
  });
  for (const script of scripts) vm.runInContext(read(script), context, { filename: script });
  return { lang: documentElement.lang, texts: translated.map(t => t.textContent), options };
};

test('settings page offers default plus every supported version', () => {
  const { options } = renderSettings('en_GB');
  assert.deepEqual(options[0], { text: 'Default (Java 27)', value: 'default' });
  assert.deepEqual(options.slice(1).map(o => o.value), Array.from({ length: 20 }, (_, i) => String(27 - i)));
});

test('settings page is translated', () => {
  const english = renderSettings('en_GB');
  assert.equal(english.lang, 'en-GB');
  assert.deepEqual(english.texts, ['Preferences', 'Select Redirection Version']);
  const german = renderSettings('de');
  assert.equal(german.lang, 'de');
  assert.deepEqual(german.texts, ['Einstellungen', 'Java-Version für die Weiterleitung']);
  assert.deepEqual(german.options[0], { text: 'Standard (Java 27)', value: 'default' });
});

test('every locale defines the same messages and placeholders as the default locale', () => {
  const messagesOf = locale => JSON.parse(read(`_locales/${locale}/messages.json`));
  const defaults = messagesOf(manifest.default_locale);
  for (const locale of ['de']) {
    const messages = messagesOf(locale);
    assert.deepEqual(Object.keys(messages).sort(), Object.keys(defaults).sort(), locale);
    for (const [name, { placeholders = {} }] of Object.entries(defaults)) {
      assert.deepEqual(Object.keys(messages[name].placeholders ?? {}), Object.keys(placeholders), `${locale}: ${name}`);
    }
  }
});

test('every message used by the manifest and settings page exists', () => {
  const defaults = JSON.parse(read(`_locales/${manifest.default_locale}/messages.json`));
  const used = [
    ...[...read('manifest.json').matchAll(/__MSG_(\w+)__/g)].map(m => m[1]),
    ...[...read('settings.html').matchAll(/data-i18n="(\w+)"/g)].map(m => m[1]),
    ...[...read('settings.js').matchAll(/getMessage\('(\w+)'/g)].map(m => m[1]),
  ];
  assert.ok(used.length >= 5);
  for (const name of used) assert.ok(defaults[name], `missing message ${name}`);
});
