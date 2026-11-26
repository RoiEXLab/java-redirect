const settings = document.getElementById('settings');
// "default" always follows LATEST_VERSION from redirect-rules.js.
settings.add(new Option(`Default (Java ${LATEST_VERSION})`, 'default'));
for (const version of SUPPORTED_VERSIONS) {
  settings.add(new Option(`Java ${version}`, String(version)));
}

settings.addEventListener('change', () => browser.storage.sync.set({
  'java-version': settings.value
}));

document.addEventListener('DOMContentLoaded', async () => settings.value = (await browser.storage.sync.get())['java-version'] || 'default');
