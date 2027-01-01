// Kuaförüm Ali — hafif PWA Service Worker
const CACHE = 'ka-v5';
const SHELL = [
  './',
  './index.html',
  './panel.html',
  './stil.css',
  './ayar.js',
  './ortak.js',
  './qr.js',
  './musteri.js',
  './panel.js',
  './manifest.json',
  './panel-manifest.json',
  './ikon-kucuk.png',
  './ikon-192.png',
];

const skipHost = h =>
  h.endsWith('supabase.co') ||
  h.endsWith('cloudflare.com') ||
  h === 'fonts.googleapis.com' ||
  h === 'fonts.gstatic.com';

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE).then(c => c.addAll(SHELL)).catch(() => {}).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (u.origin !== location.origin || skipHost(u.hostname)) return;

  // Görseller: stale-while-revalidate
  if (/\.(webp|png|jpe?g|svg|ico)$/i.test(u.pathname)) {
    e.respondWith(
      caches.open(CACHE).then(async c => {
        const hit = await c.match(req);
        const net = fetch(req).then(res => {
          if (res.ok) c.put(req, res.clone());
          return res;
        }).catch(() => hit);
        return hit || net;
      })
    );
    return;
  }

  // HTML / JS / CSS: network-first (güncellemeler hemen yansısın)
  e.respondWith(
    fetch(req)
      .then(res => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req).then(r => r || (req.mode === 'navigate' ? caches.match('./index.html') : undefined)))
  );
});
