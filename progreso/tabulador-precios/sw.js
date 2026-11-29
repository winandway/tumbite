/* global self, caches, URL, fetch, location */
/* Divoox · Tabulador de precios: funciona sin conexión con lo ya visto. */
const VERSION = 'tabulador-v10';
const BASE = [
  './',
  'index.html',
  'manifest.webmanifest',
  'iconos/icono-192.png',
  'iconos/icono-512.png',
  'iconos/icono-maskable-512.png',
  'iconos/apple-touch-icon.png',
  'iconos/favicon-32.png',
  'letras/montserrat.woff2',
  'letras/poppins-600.woff2',
  'letras/poppins-700.woff2',
  'letras/poppins-800.woff2',
];
self.addEventListener('install', (e) => {
  e.waitUntil(
    caches
      .open(VERSION)
      .then((c) => c.addAll(BASE))
      .then(() => self.skipWaiting()),
  );
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});
self.addEventListener('fetch', (e) => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const url = new URL(r.url);
  // La página: primero la red (para ver lo nuevo) y, sin señal, la copia guardada.
  if (r.mode === 'navigate') {
    e.respondWith(
      fetch(r)
        .then((res) => {
          const copia = res.clone();
          caches.open(VERSION).then((c) => c.put('./', copia));
          return res;
        })
        .catch(() => caches.match('./').then((x) => x || caches.match('index.html'))),
    );
    return;
  }
  // Íconos y letras (servidas desde aquí): lo guardado primero y se renueva por detrás.
  const propio = url.origin === location.origin && url.pathname.startsWith('/tabulador-precios/');
  const letras = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (!propio && !letras) return;
  e.respondWith(
    caches.open(VERSION).then((c) =>
      c.match(r).then((guardado) => {
        const red = fetch(r)
          .then((res) => {
            if (res.ok || res.type === 'opaque') c.put(r, res.clone());
            return res;
          })
          .catch(() => guardado);
        return guardado || red;
      }),
    ),
  );
});
