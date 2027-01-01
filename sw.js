const CACHE_NAME = "liveos-hia-shell-v11";
const SHELL_FILES = [
  "./index.html",
  "./manifest.webmanifest",
  "./assets/liveos-icon.svg",
  "./assets/liveos-icon-192.png",
  "./assets/liveos-hia-bridge.js",
  "./rechtliches.html"
];

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.all(SHELL_FILES.map(async file => {
      try {
        const response = await fetch(new Request(new URL(file, self.registration.scope), { cache:"reload" }));
        if (response.ok) await cache.put(new URL(file, self.registration.scope).href, response);
      } catch (error) {
        console.warn("LiveOS HIA shell precache skipped:", file, error);
      }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name =>
      (name.startsWith("liveos-shell-") || name.startsWith("liveos-hia-shell-")) && name !== CACHE_NAME
    ).map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const response = await fetch(request);
        if (response && response.ok) {
          const key = url.pathname.endsWith("/rechtliches.html")
            ? new URL("./rechtliches.html", self.registration.scope).href
            : new URL("./index.html", self.registration.scope).href;
          await cache.put(key, response.clone());
          return response;
        }
      } catch {
        // Use the cached shell when navigation has no network connection.
      }
      const fallback = url.pathname.endsWith("/rechtliches.html") ? "./rechtliches.html" : "./index.html";
      const cached = await cache.match(new URL(fallback, self.registration.scope).href);
      if (cached) return cached;
      return new Response("LiveOS HIA ist offline. Bitte verbinde dich erneut mit dem Internet.", {
        status:503,
        headers:{"Content-Type":"text/plain; charset=utf-8"}
      });
    })());
    return;
  }

  // The generated LNI runtime changes with each deployment. Always revalidate it
  // online so an old cached module cannot hide newer named exports.
  if (/\/assets\/hia-runtime\//.test(url.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const key = new URL(url.pathname, self.location.origin).href;
      try {
        const freshRequest = new Request(request, { cache:"reload" });
        const response = await fetch(freshRequest);
        if (response && response.ok) {
          await cache.put(key, response.clone());
          return response;
        }
      } catch (error) {
        console.warn("LiveOS local runtime network fetch failed; trying cached copy:", error);
      }
      const cached = await cache.match(key);
      if (cached) return cached;
      return new Response("", {status:504,statusText:"Local runtime unavailable"});
    })());
    return;
  }

  if (/\/(?:assets\/|manifest\.webmanifest$)/.test(url.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const key = new URL(url.pathname, self.location.origin).href;
      const cached = await cache.match(key);
      if (cached) return cached;
      try {
        const response = await fetch(request);
        if (response && response.ok) await cache.put(key, response.clone());
        return response;
      } catch {
        return new Response("", {status:504,statusText:"Offline"});
      }
    })());
  }
});
