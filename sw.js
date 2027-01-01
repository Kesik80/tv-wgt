/* WGT Generator TV — Service Worker
   Нужен, чтобы Chrome предлагал установку и приложение открывалось офлайн.
   HTML/JS — сначала сеть, картинки — сначала кэш, /api/ и чужие домены не кэшируются.
   При изменении списка CORE подними CACHE. */

const CACHE = 'tvwgt-v1';

const CORE = [
  '/', '/index.html', '/gen.js', '/build.js', '/tv.js', '/install.js', '/console.js',
  '/lib/jszip.min.js', '/icons/manifest.json', '/icons/icon-192.png', '/icons/icon-512.png'
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE)
      // по одному: addAll падает целиком, если хоть один файл недоступен
      .then(c => Promise.all(CORE.map(u => c.add(u).catch(err => {
        console.warn('[sw] не закэшировал', u, err);
      }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

const isAsset = url => /\.(png|jpg|jpeg|svg|ico|webp|woff2?)$/i.test(url.pathname);

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;   // иконки сайтов и прочие чужие домены
  if (url.pathname.startsWith('/api/')) return;      // прокси — только сеть

  // Иконки и шрифты: сначала кэш
  if (isAsset(url)) {
    e.respondWith(
      caches.match(req).then(hit => hit || fetch(req).then(r => {
        if (r.ok) {
          const copy = r.clone();
          caches.open(CACHE).then(c => c.put(req, copy));
        }
        return r;
      }))
    );
    return;
  }

  // Всё остальное: сначала сеть, офлайн — из кэша.
  // Ключ кэша — без ?query: иначе каждая ссылка вида /?что-то=…
  // ложилась бы отдельной копией страницы и кэш рос бы бесконечно.
  const key = url.origin + url.pathname;
  e.respondWith(
    fetch(req).then(r => {
      if (r.ok && r.type === 'basic') {
        const copy = r.clone();
        caches.open(CACHE).then(c => c.put(key, copy));
      }
      return r;
    }).catch(() => caches.match(key).then(hit => {
      if (hit) return hit;
      // index.html подставляем только для переходов по страницам —
      // скрипту или JSON вместо них HTML не нужен
      return req.mode === 'navigate' ? caches.match('/index.html') : Response.error();
    }))
  );
});
