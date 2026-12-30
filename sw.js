// Offline cache for Light. Bump VERSION when files change.
const VERSION = 'light-v3.18.1';
const FILES = [
  './', './index.html', './css/styles.css', './js/app.js', './js/content.js', './js/core.js', './js/store.js',
  './js/util.js', './js/charts.js', './js/feed.js', './js/content-extra.js', './js/icons.js', './js/fitness.js', './js/plan.js', './js/figures.js', './js/stories.js', './js/health.js', './js/i18n.js', './js/i18n-tl.js', './js/tech.js', './js/time.js', './js/screen.js', './js/me.js', './js/habits.js', './js/habits-seed.js', './js/deep.js', './js/nav.js', './js/gcal.js', './js/config.js',
  './manifest.webmanifest', './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-512.png', './icons/apple-touch-icon.png',
  './js/voice.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Network first (so updates show up), cache fallback (so it works offline).
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  // Only Light's own files. Google sign-in and Calendar requests go straight to Google and are never cached.
  if (new URL(e.request.url).origin !== self.location.origin) return;
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' })
      .then((res) => {
        const copy = res.clone();
        caches.open(VERSION).then((c) => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request).then((r) => r || caches.match('./index.html')))
  );
});

// Tapping a notification (e.g. "focus session complete") opens the app.
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      const c = list.find((w) => 'focus' in w);
      return c ? c.focus() : self.clients.openWindow('./');
    })
  );
});
