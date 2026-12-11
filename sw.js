/* Fidelidad Pro — Service worker (PWA mínima y segura).
   - NUNCA cachea el HTML: index.html y las rutas de la app siempre van
     a la red, para no servir nunca una versión vieja del sistema.
   - Cache-first SOLO para los archivos estáticos de la PWA (iconos y
     manifest), que no cambian.
   - Todo lo demás (Firestore, Auth, Storage, Google Fonts) pasa directo
     a la red sin tocarse. */
var CACHE = "fidelidad-pro-v1";
var STATIC_ASSETS = ["/icon-192.png", "/icon-512.png", "/manifest.json"];

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE)
      .then(function (cache) { return cache.addAll(STATIC_ASSETS); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (event) {
  if (event.request.method !== "GET") return;
  var url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  if (STATIC_ASSETS.indexOf(url.pathname) === -1) return; /* lo demás va directo a la red */
  event.respondWith(
    caches.match(event.request).then(function (cached) {
      if (cached) return cached;
      return fetch(event.request).then(function (response) {
        var copy = response.clone();
        caches.open(CACHE).then(function (cache) { cache.put(event.request, copy); });
        return response;
      });
    })
  );
});
