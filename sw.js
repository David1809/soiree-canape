// Service worker minimal : rend le jeu installable et garde l'interface
// disponible si le réseau hésite. Toujours le réseau d'abord, pour recevoir les mises à jour.
var CACHE = 'soiree-canape-v41';
var SHELL = ['./', 'index.html', 'style.css?v=41', 'app.js?v=41', 'noel.js?v=41', 'engine.js?v=41', 'geoview.js?v=41', 'questions.js?v=41', 'geo.js?v=41', 'vendor/supabase.js?v=41', 'vendor/qrcode.js?v=41', 'vendor/legacy.js?v=41', 'old.css?v=41', 'icon-192.png', 'die.svg'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(fetch(req).then(function (res) {
    if (res.ok) {
      var copy = res.clone();
      caches.open(CACHE).then(function (c) { c.put(req, copy); });
    }
    return res;
  }).catch(function () {
    return caches.match(req, { ignoreSearch: true }).then(function (r) { // la page d'accueil ne remplace que des pages, jamais un dictionnaire ou une image
      return r || (req.mode === 'navigate' ? caches.match('index.html') : Response.error()); });
  }));
});
