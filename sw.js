// guarda la app en el teléfono para que abra en la cancha sin señal.
// La página: primero internet, preguntándole al servidor si cambió (así los arreglos llegan a la primera); si en 3 s no contesta, la guardada.
// Logo e imágenes: la guardada, y se actualiza por detrás. version.txt nunca se guarda: con él la app sabe si hay versión nueva.
const C = 'belugas';
// el campo 3D y sus animaciones, 30-nov: al cambiar este archivo el teléfono vuelve a bajar todo lo de abajo
// lo que la app del teléfono necesita para abrir sin señal: la página, las fuentes, los logos y los retratos; el campo 3D de cada rival, las piezas
// de las animaciones, la línea de tiempo (series.html) y el Resumen (resumen.html). ipad.html es la app de antes (respaldo)
const EQUIPOS = ['belugas', 'only-fins', 'triple-t', 'bucaneros', 'destroyers', 'kickass', 'bulldogs', 'lobos-its', 'kaffies', 'ultimos-aztecas', 'los-fantasmas', 'panini'];
const FIJOS = ['./', 'logo.webp', 'letras.webp', 'icon.png', 'archivos/corona-3d.png',
  'archivos/fuentes/inter-var.woff2', 'archivos/fuentes/barlowcondensed-800.woff2', 'archivos/fuentes/barlowcondensed-900.woff2',
  ...EQUIPOS.map(x => `archivos/equipos/${x}-256.png`), ...['nico', 'rodrigo', 'mau', 'iker', 'mario', 'jaime', 'uri', 'ian', 'patrick', 'juanpi', 'leo', 'jose', 'juancho', 'jj'].map(x => `archivos/jugadores/${x}.jpg`), 'ipad.html',
  'series.html', 'resumen.html', 'campo/campo.css', 'campo/datos.js', 'campo/campo3d.js', 'campo/cuentas.mjs', 'campo/balon-giro.webp',
  ...['campo-c', 'campo-c-2'].flatMap(x => [`campo/${x}.webp`, `campo/${x}-1200.webp`]),
  ...EQUIPOS.filter(x => x !== 'belugas' && x !== 'triple-t').flatMap(x => [`campo/rivales/campo-c-${x}.webp`, `campo/rivales/campo-c-${x}-2.webp`]),   // el de Triple T es el de fábrica
  'anim/animaciones.js', 'anim/animaciones.css', ...['balon', 'bandera', 'botita', 'confeti', 'guante'].map(x => `anim/piezas/${x}.webp`)];
self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(c => c.addAll(FIJOS))); self.skipWaiting() });
self.addEventListener('activate', e => e.waitUntil(clients.claim()));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url), nav = e.request.mode === 'navigate';
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.endsWith('/version.txt')) return;
  const net = caches.open(C).then(c => fetch(nav ? new Request(e.request.url, {cache: 'no-cache'}) : e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r }));
  e.waitUntil(net.catch(() => {}));
  const saved = () => caches.match(e.request, {ignoreSearch: true});
  if (nav) e.respondWith(Promise.race([net, new Promise(r => setTimeout(r, 3000))]).then(r => r || saved()).catch(saved));
  else e.respondWith(saved().then(hit => hit || net));
});
