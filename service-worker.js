/* Service worker của Cờ Tướng (bản điện thoại).
 * - Lưu sẵn toàn bộ ứng dụng (giao diện, dữ liệu khai cục, máy cờ, biểu tượng) để chạy offline.
 * - Thêm header COOP/COEP cho mọi phản hồi: máy cờ WebAssembly cần SharedArrayBuffer (chạy nhiều luồng),
 *   mà GitHub Pages không cho tự đặt header.
 * - Bản mới được tải ngầm, chỉ áp dụng khi anh bấm "Cập nhật ngay".
 * Hai dòng VERSION và PRECACHE được scripts/finish-build.mjs điền khi đóng gói.
 */
const VERSION = '1.10.2-81b3f66ca7';
const PRECACHE = [
  "./assets/index-BfOkNa_G.css",
  "./assets/index-D_g1RDIA.js",
  "./engine/net/net.json",
  "./engine/pikafish/pikafish.js",
  "./engine/pikafish/pikafish.wasm",
  "./engine/pikafish/worker.js",
  "./engine/stockfish.js",
  "./engine/stockfish.wasm",
  "./engine/stockfish.worker.js",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-512.png",
  "./icons/icon.svg",
  "./index.html",
  "./manifest.json"
];
const CACHE = 'co-tuong-' + VERSION;

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      // cache: 'reload' để không lấy nhầm bản cũ trong bộ nhớ đệm HTTP
      await cache.addAll(PRECACHE.map((u) => new Request(u, { cache: 'reload' })));
      // Lần cài đầu tiên: dùng ngay. Các lần cập nhật: chờ anh bấm "Cập nhật ngay".
      if (!self.registration.active) await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) if (key.startsWith('co-tuong-') && key !== CACHE) await caches.delete(key);
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

function isolate(resp) {
  if (!resp || resp.status === 0 || resp.type === 'opaque' || resp.type === 'opaqueredirect') return resp;
  const headers = new Headers(resp.headers);
  headers.set('Cross-Origin-Opener-Policy', 'same-origin');
  headers.set('Cross-Origin-Embedder-Policy', 'require-corp');
  headers.set('Cross-Origin-Resource-Policy', 'same-origin');
  return new Response(resp.body, { status: resp.status, statusText: resp.statusText, headers });
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // Các phần mạng NNUE của Pikafish (50 MB) do ứng dụng tự tải và lưu riêng (netStore.ts)
  if (/\/engine\/net\/[^/]+\.part\d+$/.test(url.pathname)) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      // Mở ứng dụng (mọi đường dẫn trong phạm vi) → trang chính đã lưu
      if (req.mode === 'navigate') {
        const page = (await cache.match('./index.html')) || (await cache.match('./'));
        if (page) return isolate(page);
        try {
          return isolate(await fetch(req));
        } catch {
          return new Response('Chưa tải xong ứng dụng. Hãy mở lại khi có mạng.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
        }
      }
      const hit = await cache.match(req, { ignoreSearch: true });
      if (hit) return isolate(hit);
      try {
        const resp = await fetch(req);
        if (resp.ok && resp.type === 'basic') cache.put(req, resp.clone());
        return isolate(resp);
      } catch {
        return new Response('', { status: 504 });
      }
    })(),
  );
});
