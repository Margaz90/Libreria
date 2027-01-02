/* Service worker della Libreria di Diego.
   - File dell'app (v93): copia sul telefono prima, così l'app si apre subito anche con poca rete; la prima volta dalla rete.
     Una versione nuova (VERSION) si scarica intera all'installazione, fresca dal server, e arriva con «Aggiorna».
   - Font, Firebase e copertine: copia locale prima, rete solo la prima volta.
   - Ricerche su Google Books: sempre dalla rete. */
const VERSION = "v122.1";
const SHELL = `libreria-shell-${VERSION}`;
const ASSETS = "libreria-asset-v1";
const LIBS = "libreria-lib-v1"; // lettore ISBN, font e Firebase: restano in cache tra una versione e l'altra, così funziona anche offline
const SHELL_FILES = ["./", "index.html", "style.css", "app.js", "cloud.js", "manifest.webmanifest", "icon-192.png", "apple-touch-icon.png"]; // senza icon-512 (v121): serve solo installando l'app; cloud.js (v93): sincronizzazione sempre della stessa versione dell'app
const MAX_ASSETS = 400;

self.addEventListener("install", e => {
  // cache: "reload": i file della versione nuova vengono dal server, non dalla memoria del browser (GitHub Pages la tiene 10 minuti)
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(SHELL_FILES.map(u => new Request(u, { cache: "reload" })))));
});

self.addEventListener("activate", e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith("libreria-shell-") && k !== SHELL).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener("message", e => {
  if (e.data === "skip-waiting") self.skipWaiting();
  if (e.data === "version" && e.ports[0]) e.ports[0].postMessage(VERSION); // mostrata in Altro → Backup
});

async function trim(cacheName, max) {
  const c = await caches.open(cacheName);
  const keys = await c.keys();
  for (let i = 0; i < keys.length - max; i++) await c.delete(keys[i]);
}

async function networkFirst(req) {
  const cache = await caches.open(SHELL);
  try {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 4000);
    // I file caricati dopo (v93): il server li ricontrolla sempre, così una versione nuova non si tiene una copia vecchia del browser
    const res = await fetch(req.mode === "navigate" ? req : new Request(req.url, { cache: "no-cache" }), { signal: ctl.signal });
    clearTimeout(timer);
    if (res.ok) cache.put(req, res.clone());
    return res;
  } catch {
    return (await cache.match(req, { ignoreSearch: true })) ||
           (req.mode === "navigate" ? await cache.match("index.html") : Response.error());
  }
}

// File dell'app (v93): la copia di questa versione se c'è, altrimenti la rete (che la mette in copia).
async function copiaPrima(req) {
  const hit = await (await caches.open(SHELL)).match(req, { ignoreSearch: true });
  return hit || networkFirst(req);
}

// Font e Firebase (v113): chiesti in modo da vedere se il server ha risposto bene, e tenuti in copia solo in quel caso. Prima una
// risposta con un errore restava in copia per sempre. Una copia vecchia, di cui non si sa se è buona, si usa solo se la rete non risponde.
async function libreria(req) {
  const cache = await caches.open(LIBS), hit = await cache.match(req, { ignoreVary: true });
  if (hit && hit.type !== "opaque") return hit;
  try {
    const res = await fetch(new Request(req.url, { mode: "cors", credentials: "omit" }));
    if (res.ok) { cache.put(req, res.clone()).catch(() => {}); return res; }
    return hit || res;
  } catch { return hit || fetch(req).catch(() => Response.error()); }
}

async function cacheFirst(req, cacheName = ASSETS) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(req);
  if (hit) return hit;
  try {
    const res = await fetch(req);
    if (res.ok || res.type === "opaque") { cache.put(req, res.clone()); if (cacheName === ASSETS) trim(ASSETS, MAX_ASSETS); }
    return res;
  } catch { return Response.error(); }
}

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin) {
    if (url.pathname.endsWith(".xlsx")) return; // modello Excel (v92): sempre dalla rete, mai sostituito da index.html
    if (url.pathname.startsWith("/__/")) return; // pagine di accesso di Firebase (sito Firebase, v90): sempre dalla rete, mai in cache né sostituite da index.html
    if (url.pathname.endsWith("zxing.min.js")) { e.respondWith(cacheFirst(req, LIBS)); return; }
    e.respondWith(copiaPrima(req));
    return;
  }
  if (url.hostname === "www.googleapis.com") return; // ricerche: solo rete
  // Font e SDK di Firebase (v108): nella cache delle librerie, che non si sfoltisce; tra le copertine sparivano per primi
  if (url.hostname.endsWith("fonts.googleapis.com") || url.hostname.endsWith("fonts.gstatic.com") || url.hostname === "cdn.jsdelivr.net") {
    e.respondWith(libreria(req));
    return;
  }
  if (url.hostname.endsWith("books.google.com") || url.hostname.endsWith("books.googleusercontent.com") ||
      url.hostname.endsWith("covers.openlibrary.org") || url.hostname.endsWith("archive.org") ||
      url.hostname.endsWith("mzstatic.com")) {
    e.respondWith(cacheFirst(req));
  }
});
