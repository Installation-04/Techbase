// Fills the service worker template: the version, and the files to keep (the built assets, the page,
// the manifest and the icons). Source maps and the worker itself are left out.
export const STATIC_FILES = ['/', '/index.html', '/favicon.svg', '/theme-init.js', '/manifest.webmanifest', '/icon-192.png', '/icon-512.png', '/icon-maskable-512.png'];

export function precacheList(bundleFiles) {
  const built = bundleFiles
    .filter((name) => /\.(js|css|woff2?)$/.test(name) && !name.endsWith('sw.js'))
    .map((name) => `/${name}`);
  return [...new Set([...STATIC_FILES, ...built])];
}

export function renderServiceWorker(template, { version, files }) {
  return template
    .replace("'__VERSION__'", () => `'${String(version).replace(/[^0-9A-Za-z.+-]/g, '')}'`)
    .replace('= __PRECACHE__;', () => `= ${JSON.stringify(precacheList(files))};`);
}
