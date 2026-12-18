/* MoneyWise service worker: lets the app open with no internet after the first visit.
 * Pages and scripts: try the network first (so updates arrive), fall back to the saved copy. */
var CACHE = 'moneywise-v2';
var FILES = [
  './', 'index.html', 'css/styles.css',
  'js/logic.js', 'js/storage.js', 'js/chart.js', 'js/app.js',
  'favicon.svg', 'manifest.webmanifest',
  'assets/logo-icon.svg',
  'assets/fonts/dmsans-var.woff', 'assets/fonts/poppins-Medium.woff', 'assets/fonts/poppins-Bold.woff',
  'assets/icons/icon-192.png', 'assets/icons/icon-512.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    fetch(req).then(function (res) {
      if (res && res.ok) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(req, copy); }); }
      return res;
    }).catch(function () {
      return caches.match(req, { ignoreSearch: true }).then(function (hit) { return hit || caches.match('index.html'); });
    })
  );
});
