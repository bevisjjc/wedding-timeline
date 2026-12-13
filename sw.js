/* 婚禮已結束：這個 service worker 會取代舊版，刪掉離線快取後自行解除註冊，並把開著的頁面重新載入成感謝頁。 */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith("wd-")) await caches.delete(k);
    await self.registration.unregister();
    for (const c of await self.clients.matchAll({ type: "window" })) { try { c.navigate(c.url); } catch (_) {} }
  })());
});
