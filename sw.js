/* Mis finanzas · permite instalar la app y abrirla aunque no haya señal (los datos se ven igual). */
const CACHE = 'mf-2.5.0';
const BASICOS = ['./', 'index.html', 'app.js?v=2.5.0', 'estilos.css?v=2.5.0', 'rejilla.js?v=2.5.0',
  'tema.js?v=2.5.0', 'arranque.js?v=2.5.0', 'trabajador.js?v=2.5.0', 'python.json?v=2.5.0',
  'logo.svg', 'icono-192.png', 'manifest.webmanifest'];

self.addEventListener('install', (ev) => {
  ev.waitUntil(caches.open(CACHE).then((c) => c.addAll(BASICOS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (ev) => {
  ev.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('mf-') && k !== CACHE)
    .map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (ev) => {
  const url = new URL(ev.request.url);
  if (ev.request.method !== 'GET') return;
  const propio = url.origin === location.origin;
  const motor = url.hostname === 'cdn.jsdelivr.net';
  if (!propio && !motor) return;               // la nube (Supabase) siempre va directo
  if (propio && (ev.request.mode === 'navigate' || !url.search)) {
    // la página y lo que no tiene versión: primero internet (para tener siempre lo último), si no hay, lo guardado
    ev.respondWith(fetch(ev.request, { cache: 'no-cache' }).then((r) => {
      if (r.ok) caches.open(CACHE).then((c) => c.put(ev.request, r.clone()));
      return r;
    }).catch(() => caches.match(ev.request, { ignoreSearch: ev.request.mode === 'navigate' })));
    return;
  }
  ev.respondWith(caches.open(CACHE).then(async (c) => {
    const guardada = await c.match(ev.request);
    const red = fetch(ev.request).then((r) => { if (r.ok) c.put(ev.request, r.clone()); return r; });
    if (guardada) { if (propio) red.catch(() => {}); return guardada; }
    return red;
  }));
});
