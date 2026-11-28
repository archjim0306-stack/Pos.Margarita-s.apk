// Margarita's POS — copia de la app en el teléfono para poder abrirla sin internet.
// · La app (index.html): primero intenta la red (para recibir actualizaciones); si no hay señal
//   o tarda más de 4 s, abre la copia guardada.
// · Librerías (Firebase, Chart.js, Excel, fuentes): se guardan una vez y se usan desde el teléfono.
// · Los datos NO pasan por aquí: Firestore los guarda y sincroniza por su cuenta.
const VERSION = 'mgpos-v1';
const APP = ['./', './index.html'];
const LIBS = [
  'https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js',
  'https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js',
  'https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.0/chart.umd.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js',
  'https://fonts.googleapis.com/css2?family=Cinzel:wght@400;600;700&family=Cormorant+Garamond:ital,wght@0,400;0,600;1,400&family=Lato:wght@300;400;700&family=Roboto:ital,wght@0,400;0,700;1,400&family=Open+Sans:ital,wght@0,400;0,700;1,400&family=Montserrat:ital,wght@0,400;0,700;1,400&family=Playfair+Display:ital,wght@0,400;0,700;1,400&family=Merriweather:ital,wght@0,400;0,700;1,400&family=Source+Code+Pro:wght@400;700&family=Oswald:wght@400;700&family=Raleway:ital,wght@0,400;0,700;1,400&family=PT+Serif:ital,wght@0,400;1,400&display=swap'
];
const HOSTS_LIBS = ['www.gstatic.com', 'cdnjs.cloudflare.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(VERSION);
    await Promise.allSettled(APP.map(u => c.add(new Request(u, { cache: 'reload' }))));
    await Promise.allSettled(LIBS.map(u => c.add(new Request(u, { mode: 'cors', credentials: 'omit' }))));
    self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith('mgpos-') && k !== VERSION).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

function conLimite(promesa, ms) {
  return new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error('timeout')), ms);
    promesa.then(v => { clearTimeout(t); res(v); }, e => { clearTimeout(t); rej(e); });
  });
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // La app: red primero, copia guardada si no hay señal
  if (req.mode === 'navigate' || (url.origin === self.location.origin && /\/(index\.html)?$/.test(url.pathname))) {
    e.respondWith((async () => {
      const c = await caches.open(VERSION);
      const red = fetch(req).then(r => {
        if (r && r.ok) c.put('./index.html', r.clone()).catch(() => {});
        return r;
      });
      try {
        return await conLimite(red, 4000);
      } catch (_) {
        const copia = await c.match('./index.html') || await c.match('./');
        if (copia) { red.catch(() => {}); return copia; }
        return red; // sin copia todavía: esperar a la red
      }
    })());
    return;
  }

  // Librerías y fuentes: desde el teléfono; si no están, se descargan y se guardan
  if (HOSTS_LIBS.includes(url.hostname)) {
    e.respondWith((async () => {
      const c = await caches.open(VERSION);
      const copia = await c.match(req, { ignoreVary: true });
      if (copia) return copia;
      const r = await fetch(req);
      if (r && (r.ok || r.type === 'opaque')) c.put(req, r.clone()).catch(() => {});
      return r;
    })());
  }
  // Todo lo demás (Firestore, etc.) pasa directo
});
