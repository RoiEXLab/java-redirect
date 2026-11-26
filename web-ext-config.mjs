// Keeps development files out of the packaged add-on (npm run build / lint / start).
export default {
  ignoreFiles: [
    '.cache',
    'package.json',
    'package-lock.json',
    'scripts',
    'test',
    'web-ext-config.mjs',
    'README.md',
  ],
};
