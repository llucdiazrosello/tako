// Operación Tako — service worker: caché básica + notificaciones push.
const VERSION = 'tako-v16';
const SHELL = ['./', 'index.html', 'style.css', 'js/boot.js', 'js/obs.js', 'js/app.js', 'js/api.js', 'js/content.js', 'js/media.js', 'js/config.js',
  'manifest.webmanifest', 'icons/icon-192.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Red primero (siempre la última versión); si no hay conexión, lo guardado.
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const isImage = url.pathname.includes('/img/');
  if (isImage) {
    e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); }
      return res;
    })));
    return;
  }
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); }
    return res;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});

self.addEventListener('push', e => {
  let data = { title: '🌮 Operación Tako', body: 'Hay novedades en el Tako.' };
  try { data = { ...data, ...e.data.json() }; } catch {}
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window' });
    wins.forEach(w => w.postMessage('refresh'));
    await self.registration.showNotification(data.title, {
      body: data.body, icon: 'icons/icon-192.png', badge: 'icons/badge-96.png',
      tag: data.tag || 'tako', renotify: true, data: { url: './' },
    });
  })());
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of wins) if ('focus' in w) return w.focus();
    return self.clients.openWindow(e.notification.data?.url || './');
  })());
});
