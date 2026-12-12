/* NEXO — Service worker (PWA mínima y segura).
   - NUNCA cachea el HTML: index.html y las rutas de la app siempre van
     a la red, para no servir nunca una versión vieja del sistema.
   - Cache-first SOLO para los archivos estáticos de la PWA (iconos y
     manifest), que no cambian.
   - Todo lo demás (Firestore, Auth, Storage, Google Fonts) pasa directo
     a la red sin tocarse.
   - Notificaciones push (FCM): este mismo archivo recibe el push y el
     clic. La app pasa ESTE registro a getToken(), así que NO se
     necesita un firebase-messaging-sw.js aparte. El servidor debe
     mandar mensajes SOLO con data {title, body, url} (sin bloque
     notification) para que no se duplique el aviso. Opcionales en
     data: image (URL https de la promo) y actions (JSON con hasta
     2 botones [{action, title}]; la acción "cerrar" solo cierra,
     cualquier otra abre url). */
var CACHE = "nexo-v5";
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

/* ---------- Notificaciones push ---------- */
self.addEventListener("push", function (event) {
  var data = {};
  try {
    var payload = event.data ? event.data.json() : {};
    data = payload.data || {};
    if (!data.title && payload.notification) {
      data.title = payload.notification.title;
      data.body = payload.notification.body;
    }
  } catch (e) {
    data = { title: "NEXO", body: event.data ? event.data.text() : "" };
  }
  var title = data.title || "NEXO";
  var options = {
    body: data.body || "",
    icon: "/icon-192.png",
    badge: "/icon-192.png",
    tag: data.tag || (data.slug ? "nexo-" + data.slug : "nexo"),
    data: { url: data.url || "/" }
  };
  /* Imagen de la promo (opcional): solo https o ruta del sitio. */
  var image = data.image || (typeof payload !== "undefined" && payload && payload.notification && payload.notification.image) || "";
  if (typeof image === "string" && (image.indexOf("https://") === 0 || image.indexOf("/") === 0)) {
    options.image = image;
  }
  /* Botones de acción (opcionales): data.actions llega como JSON
     string desde FCM (los valores data siempre son strings). */
  try {
    var acts = typeof data.actions === "string" ? JSON.parse(data.actions) : data.actions;
    if (Array.isArray(acts)) {
      options.actions = acts.slice(0, 2).filter(function (a) {
        return a && typeof a.action === "string" && typeof a.title === "string";
      }).map(function (a) { return { action: a.action.slice(0, 40), title: a.title.slice(0, 40) }; });
      if (!options.actions.length) delete options.actions;
    }
  } catch (e) { /* actions inválidas: notificación normal */ }
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", function (event) {
  event.notification.close();
  if (event.action === "cerrar") return; /* botón "Cerrar": solo cierra */
  var url = (event.notification.data && event.notification.data.url) || "/";
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (list) {
      for (var i = 0; i < list.length; i++) {
        var client = list[i];
        if (new URL(client.url).origin === self.location.origin && "focus" in client) {
          if ("navigate" in client) client.navigate(url);
          return client.focus();
        }
      }
      return clients.openWindow(url);
    })
  );
});
