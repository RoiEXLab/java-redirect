# java-redirect
A Firefox Addon which redirects you to the latest javadocs

### Test URLs
https://docs.oracle.com/javase/8/docs/api/java/lang/String.html
https://docs.oracle.com/javase/8/javafx/api/javafx/scene/control/Dialog.html
https://docs.oracle.com/en/java/javase/11/docs/api/java.net.http/java/net/http/HttpClient.html

### Development

Requires Node.js 22+. Run `npm install` once.

| Command | What it does |
|---|---|
| `npm test` | Offline unit tests: rewrite rules, background script, settings page. |
| `npm run test:corpus` | Online check of the rules against every class and package page of Java 1.5–26 and JavaFX 2/8 (~110k pages), for every target version. See below. |
| `npm run update-modules` | Creates missing `json/modules-v*.json` files. `-- --check` compares all of them with Oracle's data. |
| `npm run lint` | Mozilla's `web-ext lint`. |
| `npm start` | Starts Firefox with the add-on loaded. |
| `npm run build` | Packages the add-on into `web-ext-artifacts/` (dev files are excluded, see `web-ext-config.mjs`). |

The rewrite rules live in `redirect-rules.js`, which has no WebExtension dependencies so it can be tested with Node.
`java-redirect.js` is the background script glue around it.

#### Corpus check

`scripts/check-corpus.mjs` downloads the class indexes (`allclasses-noframe.html`, `type-search-index.js`, `element-list`) of every published Javadoc version, cached in `.cache/javadoc/`. It rewrites every old page for every target version and compares the result with the pages that really exist in the target version:

- `ok`: rewritten to the right page
- `gone`: the class doesn't exist in the target. The add-on's HEAD check prevents a redirect.
- `missed`: the target has the page, but the URL wasn't rewritten (a warning; `--strict` fails on it)
- `broken`, `wrong`, `downgrade`: errors, the check fails on them

Options: `--targets 21,27`, `--verify 20` (HEAD-requests sample URLs to validate the page lists), `--refresh`. The full list of findings is written to `.cache/corpus-report.json`.

### Adding a new Java version

1. Bump `LATEST_VERSION` in `redirect-rules.js`. The settings page and default follow automatically.
2. `npm run update-modules` to generate `json/modules-v<N>.json`.
3. `npm test` and `npm run test:corpus`, then bump `version` in `manifest.json`.

### Module mappings

`json/modules-v<N>.json` maps packages to modules for Java 11+ and is generated from the `element-list` file Oracle publishes with each Javadoc (`npm run update-modules`).

#### Java 10
Java 10's docs have no `element-list`. Its map is only used to find the modules of JavaFX packages, so it never needs updating. It was created by executing this on https://docs.oracle.com/javase/10/docs/api/module-overview-frame.html:

```js
JSON.stringify((await Promise.all(Array.prototype.map.call(document.querySelectorAll('body > main > ul > li > a'), async a => {
  const response = await fetch(a.href);
  const dummyElement = document.createElement('html');
  dummyElement.innerHTML = await response.text();
  return Array.prototype.map.call(dummyElement.querySelectorAll('main > ul > li > a'), p => ({ package: p.innerHTML, module: a.innerHTML }));
}))).flatMap(a => a));
```
