// Offline support: network first so updates arrive, cache as the fallback.
const CACHE = 'gravity-garden-1';
const CDN = 'https://cdn.jsdelivr.net/npm/three@0.170.0/';
const FILES = [
  './', 'index.html', 'style.css', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png',
  ...['main', 'physics', 'input', 'kit', 'scenery', 'worlds', 'economy', 'audio', 'marble', 'circuits', 'ui'].map(n => `js/${n}.js`),
  ...['build/three.module.js', 'examples/jsm/utils/BufferGeometryUtils.js', 'examples/jsm/environments/RoomEnvironment.js',
    ...['EffectComposer', 'RenderPass', 'UnrealBloomPass', 'OutputPass', 'ShaderPass', 'MaskPass', 'Pass'].map(n => `examples/jsm/postprocessing/${n}.js`),
    ...['CopyShader', 'LuminosityHighPassShader', 'OutputShader'].map(n => `examples/jsm/shaders/${n}.js`)].map(p => CDN + p),
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const pinned = e.request.url.startsWith(CDN);
  const fromNetwork = () => fetch(e.request).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return res;
  });
  e.respondWith(pinned
    ? caches.match(e.request).then(hit => hit || fromNetwork())
    : fromNetwork().catch(() => caches.match(e.request, { ignoreSearch: true })));
});
