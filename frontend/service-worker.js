const CACHE_NAME = "covara-shell-v3";
const SHELL_ASSETS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./assets/logo.svg",
  "./css/variables.css",
  "./css/base.css",
  "./css/components.css",
  "./css/layout.css",
  "./js/auth.js",
  "./js/api.js",
  "./js/config.js",
  "./js/page-shell.js",
  "./js/page-utils.js",
  "./js/dashboard.js",
  "./js/conversations.js",
  "./js/conversation.js",
  "./js/contacts.js",
  "./js/requests.js",
  "./js/groups.js",
  "./js/group-info.js",
  "./js/notifications.js",
  "./js/profile.js",
  "./js/settings.js",
  "./js/privacy.js",
  "./js/devices.js",
  "./js/security.js",
  "./pages/register.html",
  "./pages/recovery.html",
  "./pages/dashboard.html",
  "./pages/conversations.html",
  "./pages/conversation.html",
  "./pages/contacts.html",
  "./pages/requests.html",
  "./pages/groups.html",
  "./pages/group-info.html",
  "./pages/notifications.html",
  "./pages/profile.html",
  "./pages/settings.html",
  "./pages/privacy.html",
  "./pages/devices.html",
  "./pages/security.html"
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_ASSETS)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(
      keys
        .filter((key) => key !== CACHE_NAME)
        .map((key) => caches.delete(key))
    ))
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const requestUrl = new URL(event.request.url);
  const isPrivateRequest = requestUrl.pathname.startsWith("/api/")
    || requestUrl.pathname.startsWith("/socket.io/")
    || requestUrl.origin !== self.location.origin;

  if (event.request.method !== "GET" || isPrivateRequest) {
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cached) => cached || fetch(event.request))
  );
});