// Service worker de la Fusión App MYA.
// - Páginas: primero red; si no hay conexión, la última copia o la página «sin conexión».
// - Estáticos propios (/_next/static, iconos, marca): caché primero.
// - La API (otro origen o /api) NUNCA se guarda en caché: los datos del taller siempre en vivo.
const VERSION = 'mya-v1';
const SIN_CONEXION = '/sin-conexion';

self.addEventListener('install', (evento) => {
  evento.waitUntil(
    caches.open(VERSION).then((c) => c.addAll([SIN_CONEXION, '/icono-192.png', '/brand/emblema.png'])).then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    caches
      .keys()
      .then((claves) => Promise.all(claves.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (evento) => {
  const peticion = evento.request;
  if (peticion.method !== 'GET') return;
  const url = new URL(peticion.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api')) return;

  if (peticion.mode === 'navigate') {
    evento.respondWith(
      fetch(peticion)
        .then((resp) => {
          const copia = resp.clone();
          caches.open(VERSION).then((c) => c.put(peticion, copia));
          return resp;
        })
        .catch(() => caches.match(peticion).then((r) => r ?? caches.match(SIN_CONEXION))),
    );
    return;
  }

  const estatico =
    url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/brand/') || /^\/icono-.*\.png$/.test(url.pathname);
  if (estatico) {
    evento.respondWith(
      caches.match(peticion).then(
        (r) =>
          r ??
          fetch(peticion).then((resp) => {
            if (resp.ok) {
              const copia = resp.clone();
              caches.open(VERSION).then((c) => c.put(peticion, copia));
            }
            return resp;
          }),
      ),
    );
  }
});
