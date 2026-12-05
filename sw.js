const CACHE_NAME = "neon-reels-pwa-v8";
const APP_SHELL = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./css/theme.css?v=1",
  "./css/style.css?v=26",
  "./js/audio.js",
  "./js/model.js?v=10",
  "./js/minigames.js?v=8",
  "./js/slots.js?v=22",
  "./js/solitaire.js?v=2",
  "./js/lucid-circuit.js?v=3",
  "./js/reveal.js",
  "./js/pwa.js",
  "./assets/bosses/ember-wyrm.jpeg",
  "./assets/bosses/ember-wyrm-damaged1.webp",
  "./assets/bosses/ember-wyrm-damaged2.webp",
  "./assets/bosses/ember-wyrm-damaged3.webp",
  "./assets/bosses/ember-wyrm-damaged4.webp",
  "./assets/bosses/ember-wyrm-damaged5.webp",
  "./assets/bosses/ember-wyrm-damaged6.webp",
  "./assets/bosses/ember-wyrm-damaged7.webp",
  "./assets/bosses/thorn-queen.jpeg",
  "./assets/bosses/thorn-queen-damaged1.webp",
  "./assets/bosses/thorn-queen-damaged2.webp",
  "./assets/bosses/stone-colossus.jpeg",
  "./assets/bosses/stone-colossus-damaged1.webp",
  "./assets/bosses/stone-colossus-damaged2.webp",
  "./assets/bosses/storm-herald.jpeg",
  "./assets/bosses/storm-herald-damaged1.webp",
  "./assets/bosses/storm-herald-damaged2.webp",
  "./assets/bosses/void-keeper.jpeg",
  "./assets/bosses/void-keeper-damaged1.webp",
  "./assets/bosses/void-keeper-damaged2.webp",
  "./assets/bosses/crown-dragon.jpeg",
  "./assets/bosses/crown-dragon-damaged1.webp",
  "./assets/bosses/crown-dragon-damaged2.webp"
];
const SHELL_URL = new URL("./index.html", self.registration.scope).href;

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(function (cache) { return cache.addAll(APP_SHELL); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys()
      .then(function (keys) {
        return Promise.all(keys
          .filter(function (key) { return key.startsWith("neon-reels-pwa-") && key !== CACHE_NAME; })
          .map(function (key) { return caches.delete(key); }));
      })
      .then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (event) {
  const request = event.request;
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(function () {
        return caches.match(SHELL_URL).then(function (response) {
          if (!response) throw new Error("The offline game shell was not cached.");
          return response;
        });
      })
    );
    return;
  }

  event.respondWith(
    caches.match(request).then(function (cached) {
      if (cached) return cached;
      return fetch(request).then(function (response) {
        if (!response.ok) return response;
        return caches.open(CACHE_NAME).then(function (cache) {
          cache.put(request, response.clone());
          return response;
        });
      });
    })
  );
});
