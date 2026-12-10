/* Schietkaart Rotem – werken zonder internet
 * Pagina's: eerst internet (altijd de nieuwste versie); lukt dat niet binnen 4 seconden, dan de bewaarde kopie.
 * Bibliotheken (Firebase, grafieken, PDF, QR): vaste versies, dus eerst de bewaarde kopie.
 * De database en het inloggen gaan nooit via de bewaarde kopie: die verzoeken laat dit bestand ongemoeid.
 */
const CACHE = 'schietkaart-v1';
const PAGINAS = ['./', 'index.html', 'ipad.html', 'beheer.html', 'uitslag.html', 'handleiding.html'];
const BIBLIOTHEKEN = [
  'https://cdn.jsdelivr.net/npm/firebase@10.12.2/firebase-app-compat.js',
  'https://cdn.jsdelivr.net/npm/firebase@10.12.2/firebase-auth-compat.js',
  'https://cdn.jsdelivr.net/npm/firebase@10.12.2/firebase-database-compat.js',
  'https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.1/chart.umd.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js',
  'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js',
  'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js'
];
const CDN = ['cdn.jsdelivr.net', 'cdnjs.cloudflare.com'];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    // elk bestand apart: als er één niet lukt, worden de andere toch bewaard
    await Promise.all([
      ...PAGINAS.map(u => c.add(new Request(u, { cache: 'reload' })).catch(() => {})),
      ...BIBLIOTHEKEN.map(u => fetch(u, { mode: 'cors' }).then(r => { if (r.ok) return c.put(u, r); }).catch(() => {}))
    ]);
    self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

function metTijdslimiet(belofte, ms){
  return new Promise((ok, nok) => {
    const t = setTimeout(() => nok(new Error('te traag')), ms);
    belofte.then(r => { clearTimeout(t); ok(r); }, err => { clearTimeout(t); nok(err); });
  });
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;            // o.a. de versiecontrole (HEAD) en alle schrijfacties
  const url = new URL(req.url);

  // eigen pagina's en bestanden: eerst internet, anders de bewaarde kopie
  if (url.origin === self.location.origin) {
    e.respondWith((async () => {
      const c = await caches.open(CACHE);
      const netwerk = fetch(req).then(r => { if (r && r.ok) c.put(req, r.clone()); return r; });
      try {
        return await metTijdslimiet(netwerk, 4000);
      } catch (err) {
        const kopie = await c.match(req, { ignoreSearch: true });
        if (kopie) { netwerk.catch(() => {}); return kopie; }
        return netwerk;                           // geen kopie: dan toch op het internet wachten
      }
    })());
    return;
  }

  // bibliotheken van de CDN: vaste versies, dus eerst de bewaarde kopie
  if (CDN.includes(url.hostname)) {
    e.respondWith((async () => {
      const c = await caches.open(CACHE);
      const kopie = await c.match(req.url);
      if (kopie) return kopie;
      let r;
      try { r = await fetch(req.url, { mode: 'cors' }); } catch (e) { r = await fetch(req); }
      if (r && r.ok) c.put(req.url, r.clone());
      return r;
    })());
  }
  // al de rest (database, inloggen, Google) gaat gewoon naar het internet
});
