/* 上宸工作台 · 手机端 Service Worker
 * 作用域限定 /mobile/：
 *  - navigation 采用 network-first 并缓存 /mobile/ 资源，保证离线可开；
 *  - 所有 /api/ 请求直接走网络，不缓存、不拦截（数据始终取自电脑端同源数据库）；
 *  - 其它 /mobile/ 静态资源 stale-while-revalidate。
 */
const CACHE = 'shangchen-mobile-v1';
const MOBILE_ASSETS = [
  '/mobile/',
  '/mobile/index.html',
  '/mobile/manifest.webmanifest'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(MOBILE_ASSETS).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.map((key) => (key !== CACHE ? caches.delete(key) : null))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // 仅处理同源请求
  if (url.origin !== self.location.origin) return;
  // API 始终走网络，不缓存、不拦截
  if (url.pathname.startsWith('/api/')) return;
  // 仅处理 /mobile/ 作用域（与 sw.js 所在目录一致）
  if (url.pathname.indexOf('/mobile/') !== 0) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put('/mobile/index.html', copy));
          return res;
        })
        .catch(() => caches.match('/mobile/index.html').then((r) => r || caches.match('/mobile/')))
    );
    return;
  }

  // 其它静态资源（manifest / 图标等）：stale-while-revalidate
  event.respondWith(
    caches.match(req).then((cached) => {
      const network = fetch(req)
        .then((res) => {
          if (res && res.status === 200 && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
