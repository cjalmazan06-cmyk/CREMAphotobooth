const CACHE = 'photobooth-v33';
const FILES = ['./', 'index.html', 'themes.js', 'output.js', 'extras.js', 'app.js', 'printer.js', 'kiosk.js', 'stickers.js', 'manifest.webmanifest', 'icon.svg', 'mobile.js', 'icon-192.png', 'icon-512.png', 'icon-maskable.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(
  ks.filter(k => k.startsWith('photobooth-') && k !== CACHE).map(k => caches.delete(k))))));
self.addEventListener('fetch', e => e.respondWith(caches.match(e.request).then(r => r || fetch(e.request))));
