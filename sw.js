/* Mis finanzas · permite instalar la app y abrirla aunque no haya señal (los datos se ven igual). */
const CACHE = 'mf-2.0.1';
const BASICOS = ['./', 'index.html', 'app.js?v=2.0.1', 'estilos.css?v=2.0.1', 'rejilla.js?v=2.0.1',
  'tema.js?v=2.0.1', 'arranque.js?v=2.0.1', 'trabajador.js?v=2.0.1', 'python.json?v=2.0.1',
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
  ev.respondWith(caches.open(CACHE).then(async (c) => {
    const guardada = await c.match(ev.request);
    const red = fetch(ev.request).then((r) => { if (r.ok) c.put(ev.request, r.clone()); return r; });
    if (guardada) { if (propio) red.catch(() => {}); return guardada; }
    return red;
  }));
});
