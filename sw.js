/* 婚禮流程 service worker（由 build.mjs 產生 site/sw.js，__BUILD__ 會換成版本號）
   策略：頁面一律「網路優先」——有網路就拿最新版並更新快取；沒網路或 4 秒內沒回應才用快取，
   所以改了流程推上線後，大家只要有網路重新打開就是新版。圖示等靜態檔用快取優先。 */
const BUILD = "202612111537-zz6c";
const CACHE = "wd-" + BUILD;
const PAGE = new URL("./", self.registration.scope).href;
const STATIC = ["manifest.webmanifest", "icons/icon-180.png", "icons/icon-192.png", "icons/icon-512.png"];
const TIMEOUT = 4000;

self.addEventListener("install", (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await Promise.all([PAGE, ...STATIC].map(async (u) => {
      try { const r = await fetch(u, { cache: "no-store" }); if (r.ok) await c.put(u, r); } catch (_) {}
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    // 新版快取若沒抓到頁面（安裝時剛好斷線），從舊快取搬過來，確保離線一定有東西可看
    if (!(await c.match(PAGE))) {
      for (const k of await caches.keys()) {
        if (k === CACHE) continue;
        const old = await (await caches.open(k)).match(PAGE);
        if (old) { await c.put(PAGE, old); break; }
      }
    }
    for (const k of await caches.keys()) if (k.startsWith("wd-") && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

async function pageFirst(req) {
  const c = await caches.open(CACHE);
  const net = fetch(req.url.split("#")[0], { cache: "no-store" }).then(async (r) => {
    if (r.ok) await c.put(PAGE, r.clone());
    return r;
  });
  const timer = new Promise((res) => setTimeout(res, TIMEOUT, null));
  let r = null;
  try { r = await Promise.race([net, timer]); } catch (_) {}
  if (r && r.ok) return r;
  const hit = await c.match(PAGE);
  if (hit) { net.catch(() => {}); return hit; }
  return r || net; // 從沒快取過：只能等網路
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;           // Google 地圖等外部連結不處理
  if (url.pathname.endsWith("/version.json")) return;   // 版本檢查一律走網路
  if (url.pathname.endsWith(".ics")) return;            // 行事曆檔交給瀏覽器／系統處理，不可當成頁面快取
  if (req.mode === "navigate" || url.href.split(/[?#]/)[0] === PAGE || url.pathname.endsWith("/index.html")) {
    e.respondWith(pageFirst(req));
    return;
  }
  e.respondWith((async () => {
    const hit = await caches.match(req, { ignoreSearch: true });
    if (hit) return hit;
    const r = await fetch(req);
    if (r.ok && STATIC.some((s) => url.pathname.endsWith("/" + s))) (await caches.open(CACHE)).put(req, r.clone());
    return r;
  })());
});
