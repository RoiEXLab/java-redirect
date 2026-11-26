document.documentElement.lang = browser.i18n.getUILanguage();
for (const element of document.querySelectorAll('[data-i18n]')) {
  element.textContent = browser.i18n.getMessage(element.dataset.i18n);
}

const settings = document.getElementById('settings');
// "default" always follows LATEST_VERSION from redirect-rules.js.
settings.add(new Option(browser.i18n.getMessage('settingsDefaultVersion', String(LATEST_VERSION)), 'default'));
for (const version of SUPPORTED_VERSIONS) {
  settings.add(new Option(`Java ${version}`, String(version)));
}

settings.addEventListener('change', () => browser.storage.sync.set({
  'java-version': settings.value
}));

document.addEventListener('DOMContentLoaded', async () => settings.value = (await browser.storage.sync.get())['java-version'] || 'default');
