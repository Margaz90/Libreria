/* Libreria di Diego — PWA
   Dati salvati sul dispositivo (localStorage), ricerca libri e copertine da Google Books e Open Library. */
(() => {
  "use strict";

  const LS_KEY = "libreria-diego-v1";
  // Chiave per Google Books: limitata al sito dell'app e alla sola Books API.
  const GBOOKS_KEY = "AIzaSyDsTZ7a1APohAMSTQ_eUuVOKKwoe7ozeLE";
  const BINDINGS = ["#7E2E2A", "#2D4F45", "#23395B", "#A06A1F", "#4B5563", "#5B3557", "#1F6266", "#9A4A28", "#3F4A2B", "#6B2F3F"];
  const STATUS = { "in-lettura": "In lettura", "letto": "Letti", "da-leggere": "Da leggere", "interrotto": "Interrotti", "desiderato": "Lista dei desideri" };
  // <regole>
  const STATUS_ONE = { "in-lettura": "In lettura", "letto": "Letto", "da-leggere": "Da leggere", "interrotto": "Interrotto", "desiderato": "Desiderato" };
  const FIELDS = ["title", "author", "year", "pages", "genre", "status", "rating", "started", "finished", "finishedYear", "notes", "quote", "callNo", "synopsis", "color", "isbn", "cover", "noCover", "spine", "spineRatio", "page", "pageStep", "coverManual", "added", "updated", "spineAt", "series", "seriesNo", "seriesNext", "seriesManual", "finishedAuto", "letture", "stopped"];
  // </regole>
  const GENRES_EN = { "Fiction": "Narrativa", "Biography & Autobiography": "Biografia", "History": "Storia", "Science": "Scienza", "Juvenile Fiction": "Ragazzi", "Young Adult Fiction": "Ragazzi", "True Crime": "True crime", "Poetry": "Poesia", "Philosophy": "Filosofia", "Business & Economics": "Economia", "Travel": "Viaggi", "Psychology": "Psicologia", "Comics & Graphic Novels": "Fumetti", "Cooking": "Cucina", "Religion": "Religione", "Political Science": "Politica", "Self-Help": "Crescita personale", "Social Science": "Scienze sociali", "Literary Criticism": "Saggistica", "Music": "Musica", "Sports & Recreation": "Sport", "Art": "Arte", "Drama": "Teatro" };

  const state = { books: [], view: "libreria", mode: "dorsi", filter: "tutti", q: "", sort: "recenti", coverJob: null, limit: {} };
  const PAGE = 15; // libri mostrati per volta in ogni scaffale e nelle copertine: il resto si apre con "Mostra altri"
  let statsOld = false; // anni precedenti aperti nelle Statistiche
  const resetLimits = () => { state.limit = {}; statsOld = false; };
  const FILTERS = [["tutti", "Tutti"], ["in-lettura", "In lettura"], ["letto", "Letti"], ["da-leggere", "Da leggere"], ["interrotto", "Interrotti"], ["desiderato", "Desideri"]];
  // Interrotti (v119): scaffale, filtro e voce laterale ci sono solo se c'è almeno un libro lasciato a metà.
  const haInterrotti = () => state.books.some(b => b.status === "interrotto");
  const filtri = () => FILTERS.filter(([k]) => k !== "interrotto" || haInterrotti());

  /* ---------- utilità ---------- */
  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const hash = s => { let h = 0; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) | 0; return Math.abs(h); };
  const colorOf = b => (b.color && /^#[0-9a-f]{6}$/i.test(b.color)) ? b.color : BINDINGS[hash(b.title + b.author) % BINDINGS.length];
  const starStr = n => n > 0 ? "★".repeat(n) + "☆".repeat(5 - n) : "";
  const yearOf = d => (d && /^\d{4}/.test(d)) ? Number(d.slice(0, 4)) : null;
  const fmtDate = d => { if (!d) return ""; const [y, m, g] = d.split("-"); return g ? `${g}/${m}/${y}` : d; };
  const keyOf = b => (String(b.title || "") + "|" + String(b.author || "")).toLowerCase().trim();
  const newId = () => "b" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  // Serie: chiave dei nomi, riga «Serie · N», etichetta, bollino.
  // <regole>
  const SER = ["series", "seriesNo", "seriesNext"], volNo = x => parseFloat(x.seriesNo);
  const seriesKey = s => String(s || "").toLowerCase().replace(/\s+/g, " ").trim();
  // </regole>
  const serLabel = b => b.series ? b.series + (b.seriesNo ? " · " + b.seriesNo : "") : "";
  const serAria = b => b.seriesNo ? `, ${esc(b.series)} numero ${esc(b.seriesNo)}` : "";
  const snoHTML = b => b.seriesNo ? `<span class="sno${/\.|.../.test(b.seriesNo) ? " long" : ""}" aria-hidden="true">${esc(b.seriesNo)}</span>` : "";
  const surname3 = a => { const p = String(a || "").trim().split(/\s+/); return (p[p.length - 1] || "").replace(/[^A-Za-zÀ-ÿ]/g, "").slice(0, 3).toUpperCase(); };

  function toast(msg, action, opts = {}) {
    document.querySelectorAll(".toast").forEach(t => t.remove());
    const t = document.createElement("div"); t.className = "toast"; t.setAttribute("role", "status");
    const span = document.createElement("span"); span.textContent = msg; t.append(span);
    let ab;
    if (action) { ab = document.createElement("button"); ab.textContent = action.label; ab.onclick = () => { t.remove(); action.run(); }; t.append(ab); }
    document.body.append(t);
    // Messaggi della sincronizzazione (opts.top), sul telefono: in alto, così non coprono il menu in basso.
    // Sotto la barra di ricerca se è attaccata in cima, altrimenti in cima allo schermo (sotto l'avviso «Nuova versione», se c'è).
    if (opts.top && innerWidth < 1024) {
      const tb = $("#toolbar"), r = tb && tb.getBoundingClientRect(), up = $(".update-bar"), ur = up && up.getBoundingClientRect();
      const y = r && r.height && r.top <= 1 ? r.bottom + 8 : ur && ur.height ? ur.bottom + 8 : 0;
      t.classList.add("top"); if (y) t.style.top = y + "px";
    }
    if (ab && opts.focus) ab.focus();
    setTimeout(() => {
      if (ab && document.activeElement === ab) { // il focus non resta nel vuoto: torna all'hero o al filtro attivo
        const h = $("#hero");
        const to = (!h.hidden && $("button, [tabindex='0']", h)) || $('[data-filter][aria-checked="true"], [data-filter][aria-pressed="true"]');
        if (to) to.focus();
      }
      t.remove();
    }, opts.ms || (action ? 10000 : 2800));
  }

  /* ---------- impostazioni ---------- */
  const SET_KEY = "libreria-settings";
  function getSet() { try { return JSON.parse(localStorage.getItem(SET_KEY) || "{}") || {}; } catch { return {}; } }
  function setSet(patch) {
    const v = { ...getSet(), ...patch };
    if (patch.goals) v.goalsAt = Date.now(); // quando è cambiato l'obiettivo: serve per capire quale versione è più recente
    try { localStorage.setItem(SET_KEY, JSON.stringify(v)); } catch {}
    if (patch.goals) cloudHook("goals");
    return v;
  }
  // Data di oggi nel fuso del dispositivo (toISOString darebbe quella di Greenwich: dopo mezzanotte risulterebbe ieri).
  // <regole>
  const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
  // </regole>
  // Dove gira l'app (v90): sul sito Firebase l'accesso con Google funziona anche nell'app installata su iPhone.
  // <regole>
  const SITI = { "mylibrary-2ea05.web.app": "firebase", "mylibrary-2ea05.firebaseapp.com": "firebase", "margaz90.github.io": "vecchio" };
  // L'anteprima (docs/anteprima-passi.md) si comporta come il sito vero; se il canale scade, Firebase gli dà un indirizzo nuovo (v109).
  const sitoDi = h => { const k = String(h || "").toLowerCase(); return Object.hasOwn(SITI, k) ? SITI[k] : /^mylibrary-2ea05--anteprima-[a-z0-9]+\.web\.app$/.test(k) ? "firebase" : "altro"; };
  // v100: un errore (codice di Firebase, del browser o nostro) diventa una frase con la soluzione; il codice resta solo se sconosciuto.
  const SPIEGA = [
    [/^rete$|network-request-failed|unavailable|deadline-exceeded|failed to fetch|offline/i, "manca la connessione: riprova quando sei online"],
    [/requests-from-referer|unauthorized-domain|unauthorized-continue-uri|api-key-not-valid|operation-not-allowed/i, "l'accesso non è abilitato da questo indirizzo: apri l'app dal link che ti ha mandato Diego"],
    [/invalid-action-code|expired-action-code/i, "il link è scaduto o è già stato usato: chiedine uno nuovo"],
    [/invalid-email|missing-email/i, "l'indirizzo email non sembra corretto"],
    [/too-many-requests|quota-exceeded|resource-exhausted/i, "troppe richieste: aspetta qualche minuto e riprova"],
    [/popup-closed-by-user|cancelled-popup-request|user-cancelled/i, "l'accesso è stato annullato"],
    [/popup-blocked/i, "il browser ha bloccato la finestra di Google: riprova o usa il link via email"],
    [/permission-denied|non-invitato/i, "non hai il permesso: forse l'invito è stato tolto, chiedi a Diego"],
    [/requires-recent-login|^rientra$/i, "per sicurezza esci, rientra e riprova"],
    [/missing initial state|web-storage-unsupported/i, "il browser blocca i dati dell'accesso: usa il link via email"],
  ];
  const spiega = e => {
    const c = String((e && typeof e === "object" ? e.code || e.message : e) || "").trim();
    const hit = c && SPIEGA.find(([re]) => re.test(c));
    return hit ? hit[1] : `riprova tra poco (codice: ${c.length > 60 ? c.slice(0, 60) + "…" : c || "sconosciuto"})`;
  };
  // v102: le fonti dei libri che non hanno risposto, con il loro nome («google-503» → «Google Books non risponde»).
  const FONTI_NOMI = { google: "Google Books", apple: "Apple Books", openlibrary: "Open Library", wikidata: "Wikidata" };
  // v115: il limite giornaliero della chiave di Google Books («google-giorno») si dice a parte, con l'ora in cui riparte.
  const limiteGoogle = msg => /per day/i.test(msg || "") ? "giorno" : /per minute/i.test(msg || "") ? "minuto" : "";
  const ORA_CALIFORNIA = new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", hour: "numeric", hourCycle: "h23" });
  const ripartenzaGoogle = (ora = Date.now()) => { // la quota riparte a mezzanotte in California (di solito le 9:00 in Italia)
    let t = Math.floor(ora / 36e5) * 36e5 + 36e5;
    while (Number(ORA_CALIFORNIA.format(t)) !== 0) t += 36e5;
    return t;
  };
  const limiteTesto = (ora = Date.now()) => {
    const d = new Date(ripartenzaGoogle(ora));
    return `Google Books ha raggiunto il limite giornaliero di ricerche e riparte ${d.getDate() === new Date(ora).getDate() ? "oggi" : "domani"} alle ${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`;
  };
  const fontiGiu = errs => {
    const tutti = (errs || []).filter(Boolean).map(String), codici = tutti.filter(c => c !== "google-giorno");
    if (codici.length < tutti.length) return [limiteTesto(), fontiGiu(codici)].filter(Boolean).join("; ");
    if (!codici.length) return "";
    const nomi = [...new Set(codici.map(c => FONTI_NOMI[c.split("-")[0]]).filter(Boolean))];
    if (!nomi.length) return "alcune fonti non rispondono";
    return (nomi.length > 1 ? nomi.slice(0, -1).join(", ") + " e " + nomi[nomi.length - 1] + " non rispondono" : nomi[0] + " non risponde") + " in questo momento";
  };
  // </regole>
  const SITO = window.libreriaSito || sitoDi(location.hostname); // libreriaSito solo nei test
  // Su invito (v94): l'amministratore (Diego) per uid; stesso elenco in firestore.rules.
  const ADMIN_UIDS = ["46AtxF1piJQGsWcqm665Wjf6nFA3"];
  const isAdmin = uid => ADMIN_UIDS.includes(uid);
  // Nome nell'intestazione (v95): «Libreria di {nome}». Copia locale per disegnarlo subito; il nome vero sta nel cloud (users/{uid}/meta/profilo).
  const NOME_KEY = "libreria-nome";
  const pulisciNome = n => String(n || "").replace(/\s+/g, " ").trim().slice(0, 60);
  const leggiNome = () => { try { return localStorage.getItem(NOME_KEY) || ""; } catch { return ""; } };
  const nomeLibreria = () => { const n = leggiNome(); return n ? "Libreria di " + n : isAdmin(cloudInfo().uid) ? "Libreria di Margaira Diego" : "La mia libreria"; };
  function mostraNome() {
    const el = document.querySelector(".exlibris"); if (el) el.textContent = nomeLibreria();
  }
  // Chi è connesso e l'ultima email usata (solo per riconoscere il dispositivo, nessun dato dei libri).
  const CLOUD_KEY = "libreria-cloud";
  const cloudInfo = () => { try { return JSON.parse(localStorage.getItem(CLOUD_KEY) || "{}") || {}; } catch { return {}; } };
  const setCloudInfo = patch => { try { localStorage.setItem(CLOUD_KEY, JSON.stringify({ ...cloudInfo(), ...patch })); } catch {} };
  // Libri eliminati da comunicare al cloud (subito se sei connesso, altrimenti al prossimo accesso).
  const TOMB_KEY = "libreria-tombs";
  const getTombs = () => { try { return JSON.parse(localStorage.getItem(TOMB_KEY) || "{}") || {}; } catch { return {}; } };
  const setTombs = t => { try { localStorage.setItem(TOMB_KEY, JSON.stringify(t)); } catch {} };
  function cloudHook(name, id) { const c = window.libreriaCloud; if (c && c.connected) c[name](id); }

  /* ---------- archivio sul dispositivo ---------- */
  // Le foto dei dorsi stanno in chiavi separate: così l'elenco principale resta leggero da salvare.
  const SPINE_KEY = id => "libreria-spine-" + id;
  const spineWritten = new Map();
  // v113: foto che non sono rimaste su questo dispositivo (memoria piena). Il cloud non le cancella, le rimanda (cloud.js).
  const fotoPerse = new Set(), fotoAvvisate = new Set();
  function load() {
    let v = [];
    try { v = JSON.parse(localStorage.getItem(LS_KEY) || "[]"); if (!Array.isArray(v)) v = []; } catch { v = []; }
    for (const b of v) {
      if (!b.updated) b.updated = b.added || 1;
      if (b.spine && !b.spineAt) b.spineAt = b.updated;
      if (b.spine && b.spine !== 1) { spineWritten.set(b.id, null); continue; } // dati vecchi: verranno spostati al prossimo salvataggio
      if (b.spine === 1) { try { const d = localStorage.getItem(SPINE_KEY(b.id)); if (d) { b.spine = d; spineWritten.set(b.id, d); } else { delete b.spine; fotoPerse.add(b.id); } } catch { delete b.spine; fotoPerse.add(b.id); } }
    }
    return v;
  }
  function persist() {
    clearTimeout(persistTimer); persistTimer = null;
    const scrivi = (k, v) => { try { localStorage.setItem(k, v); return true; } catch { return false; } };
    const togli = k => { try { localStorage.removeItem(k); } catch {} };
    const ids = new Set(), foto = [];
    const slim = state.books.map(b => {
      if (!b.spine) return b;
      ids.add(b.id); if (spineWritten.get(b.id) !== b.spine) foto.push(b);
      return { ...b, spine: 1 };
    });
    for (const id of [...spineWritten.keys()]) if (!ids.has(id)) { togli(SPINE_KEY(id)); spineWritten.delete(id); }
    // v113: prima l'elenco dei libri, poi le foto: una foto che non ci sta non blocca le altre modifiche.
    // Se non ci sta nemmeno l'elenco si libera la memoria delle Novità, che si ricostruisce da sola.
    const elenco = JSON.stringify(slim);
    if (!scrivi(LS_KEY, elenco) && !(togli(NOV_INFO), scrivi(LS_KEY, elenco)) && !(togli(NOV_KEY), scrivi(LS_KEY, elenco))) {
      toast("Spazio esaurito sul dispositivo: esporta un backup ed elimina qualche libro."); return false;
    }
    let nuove = 0;
    for (const b of foto) {
      const k = SPINE_KEY(b.id);
      if (scrivi(k, b.spine) || (togli(k), scrivi(k, b.spine))) { spineWritten.set(b.id, b.spine); fotoAvvisate.delete(b.id); continue; }
      spineWritten.set(b.id, null); // si riprova al prossimo salvataggio
      if (!fotoAvvisate.has(b.id)) { fotoAvvisate.add(b.id); nuove++; }
    }
    if (nuove) toast("Spazio esaurito: la foto del dorso non resta su questo dispositivo. I libri sono salvati.", null, { ms: 6000 });
    return true;
  }
  // Salvataggio raggruppato: più modifiche ravvicinate diventano una sola scrittura.
  let persistTimer = null;
  function schedulePersist() { clearTimeout(persistTimer); persistTimer = setTimeout(persist, 700); }
  document.addEventListener("visibilitychange", () => { if (document.hidden && persistTimer) persist(); });
  window.addEventListener("pagehide", () => { if (persistTimer) persist(); });
  // <regole>
  function clean(b) {
    const out = {};
    for (const k of FIELDS) if (b[k] !== undefined && b[k] !== null && b[k] !== "") out[k] = b[k];
    out.title = String(out.title || "Senza titolo");
    out.status = STATUS_ONE[out.status] ? out.status : "da-leggere";
    if (out.year) out.year = Number(out.year) || undefined;
    if (out.pages) out.pages = Number(out.pages) || undefined;
    // Date di lettura solo come AAAA-MM-GG: arrivano anche da file importati e dal cloud, e finiscono nella pagina.
    for (const k of ["started", "finished", "stopped"]) if (out[k] !== undefined && !(typeof out[k] === "string" && /^\d{4}-\d{2}-\d{2}$/.test(out[k]))) delete out[k];
    // Solo l'anno di lettura, per i libri letti senza data di fine: vale solo un anno plausibile e mai insieme alla data.
    if (out.finishedYear !== undefined) { const y = Number(out.finishedYear); if (out.finished || !Number.isInteger(y) || y < 1900 || y > new Date().getFullYear()) delete out.finishedYear; else out.finishedYear = y; }
    // Salto dell'ultima pagina scritta (per «+N»): intero tra 1 e 2000.
    if (out.pageStep !== undefined) { const n = Number(out.pageStep); if (!Number.isInteger(n) || n < 1 || n > 2000) delete out.pageStep; else out.pageStep = n; }
    if (out.spine && !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(out.spine)) { delete out.spine; delete out.spineRatio; }
    // Serie ≤ 80, seguito ≤ 200, numero ≥ 0 (max 6 caratteri); senza serie niente numero né seguito.
    for (const [k, n] of [["series", 80], ["seriesNext", 200]]) if (out[k] !== undefined) { const v = String(out[k]).replace(/\s+/g, " ").trim().slice(0, n); if (v) out[k] = v; else delete out[k]; }
    if (out.seriesNo !== undefined) { const v = String(out.seriesNo).trim().replace(",", "."); if (v.length <= 6 && /^\d+(\.\d+)?$/.test(v)) out.seriesNo = v; else delete out.seriesNo; }
    if (!out.series) { delete out.seriesNo; delete out.seriesNext; }
    if (out.seriesManual !== true) delete out.seriesManual;
    if (out.finishedAuto !== true || !out.finished) delete out.finishedAuto; // fine messa dall'app (oggi o stima): la sostituisce la stima dall'inizio
    // Letture passate (v117), dalla più vecchia: solo date valide. Una lettura senza date resta come {}: conta nel totale.
    if (out.letture !== undefined) {
      const l = (Array.isArray(out.letture) ? out.letture : []).filter(x => x && typeof x === "object" && !Array.isArray(x)).slice(-50).map(x => {
        const d = v => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v), n = {}, y = Number(x.finishedYear);
        if (d(x.started) && !(d(x.finished) && x.finished < x.started)) n.started = x.started;
        if (d(x.finished)) n.finished = x.finished; else if (Number.isInteger(y) && y >= 1900 && y <= new Date().getFullYear()) n.finishedYear = y;
        return n;
      });
      if (l.length) out.letture = l; else delete out.letture;
    }
    out.rating = Math.max(0, Math.min(5, Number(out.rating) || 0));
    if (!out.added) out.added = Date.now();
    return out;
  }
  // Regole della lettura (v76): cambio di stato, coerenza dei campi, anno in cui un libro risulta letto.
  // Le usano menu rapido, «Finito!», «Inizia», scheda, import, cloud e obiettivo: lo stesso gesto dà lo stesso risultato ovunque.
  // Funzioni pure: restituiscono una copia e non salvano. `oggi` è AAAA-MM-GG.
  const lettura = {
    // Il libro dopo il passaggio allo stato `st`.
    passa(b, st, oggi) {
      const nb = { ...b, status: st };
      const ril = st === "in-lettura" && lettura.rilettura(b, oggi);
      if (ril) { nb.letture = lettura.archivia(b); delete nb.finished; delete nb.finishedYear; delete nb.page; } // la lettura di prima resta, si riparte da zero
      if (st !== b.status) {
        // A Letto: la data di oggi (messa dall'app), mai se si conosce già la fine o l'anno.
        if (st === "letto" && !nb.finished && !nb.finishedYear) { nb.finished = oggi; nb.finishedAuto = true; }
        // A In lettura: una rilettura riparte da oggi; un libro nuovo da oggi se non ha già un inizio.
        if (st === "in-lettura" && (ril || !nb.started)) nb.started = oggi;
        if (st === "interrotto") nb.stopped = oggi; // v119: quando è stata lasciata; si corregge nella scheda
      }
      if (st === "letto" && Number(nb.pages) > 0) nb.page = Number(nb.pages); // letto = tutte le pagine
      return lettura.sistema(nb);
    },
    // Riletture (v117): un Letto rimesso In lettura è una rilettura, tranne se l'app l'ha segnato finito proprio oggi (un ripensamento).
    rilettura: (b, oggi) => b.status === "letto" && !(b.finishedAuto && b.finished === oggi),
    archivia: b => { const x = {}; for (const k of ["started", "finished", "finishedYear"]) if (b[k]) x[k] = b[k]; return [...(b.letture || []), x]; },
    annullaRilettura(b) {
      if (b.status === "letto" || !(b.letture || []).length) return b;
      const nb = { ...b, status: "letto", letture: b.letture.slice(0, -1) };
      delete nb.started; delete nb.finished; delete nb.finishedYear; delete nb.finishedAuto;
      Object.assign(nb, b.letture[b.letture.length - 1]);
      if (!nb.letture.length) delete nb.letture;
      if (Number(nb.pages) > 0) nb.page = Number(nb.pages); else delete nb.page;
      return lettura.sistema(nb);
    },
    // Un file con una lettura che è già tra quelle passate (o «letto» senza dire quando) è più vecchio della rilettura.
    giaRicordata(b, file) {
      const l = b.letture || [], anno = x => x.finishedYear || Number((x.finished || "").slice(0, 4));
      if (file.status !== "letto" || !l.length || (file.letture || []).length >= l.length) return false;
      if (file.finished) return l.some(x => x.finished === file.finished) || (!!b.started && file.finished < b.started);
      return !file.finishedYear || l.some(x => anno(x) === file.finishedYear);
    },
    giaLetto: b => b.status === "letto" || (b.letture || []).length > 0,
    // Quante letture finite in un anno, riletture comprese (obiettivo): come le Statistiche.
    lettiNel: (books, anno, oggi) => books.reduce((t, b) => t + [b, ...(b.letture || []).map(x => ({ ...x, status: "letto" }))].filter(x => lettura.annoLetto(x, oggi) === anno).length, 0),
    // Coerenza: fine, anno e fine automatica solo per un libro letto (mai fine e anno insieme); un letto con una pagina
    // scritta ha letto tutte le pagine (senza pagina scritta resta senza: la scheda mostra comunque il totale).
    sistema(b) {
      const nb = { ...b };
      if (nb.status !== "letto") { delete nb.finished; delete nb.finishedYear; delete nb.finishedAuto; }
      else if (Number(nb.pages) > 0 && nb.page !== undefined) nb.page = Number(nb.pages);
      if (nb.status !== "interrotto") delete nb.stopped;
      if (nb.finished) delete nb.finishedYear;
      if (!nb.finished) delete nb.finishedAuto;
      return nb;
    },
    // Anno di lettura come nelle Statistiche: la fine se valida e non futura, altrimenti «solo l'anno» se plausibile.
    annoLetto(b, oggi) {
      if (b.status !== "letto") return null;
      if (typeof b.finished === "string" && /^\d{4}-\d{2}-\d{2}$/.test(b.finished) && b.finished <= oggi) return Number(b.finished.slice(0, 4));
      const fy = Number(b.finishedYear);
      return Number.isInteger(fy) && fy >= 1900 && fy <= Number(oggi.slice(0, 4)) ? fy : null;
    },
  };
  window.libreriaLettura = Object.freeze(lettura);
  // Il libro com'è salvato: formato (clean) e regole della lettura.
  const tidy = b => lettura.sistema(clean(b));
  // v113: Salva da una scheda mentre il libro è cambiato altrove (altro dispositivo, lavori in sottofondo): `ora` è il libro
  // di adesso, `base` la scheda com'era all'apertura, `mio` com'è ora. Restano le modifiche di `ora`, più quelle fatte nella
  // scheda. I campi che vanno insieme (stato e date, serie, copertina, foto) si prendono tutti dalla stessa parte.
  const INSIEME = [["status", "started", "finished", "finishedYear", "finishedAuto", "stopped", "letture"], ["series", "seriesNo", "seriesNext", "seriesManual"], ["cover", "noCover", "coverManual"], ["spine", "spineRatio", "spineAt"]];
  function unisciLibro(ora, base, mio) {
    const val = v => (v === undefined || v === null || v === false || v === 0 ? "" : typeof v === "object" ? JSON.stringify(v) : String(v)), out = { ...ora };
    const soli = FIELDS.filter(k => k !== "added" && k !== "updated" && !INSIEME.some(g => g.includes(k))).map(k => [k]);
    for (const g of [...INSIEME, ...soli]) {
      const cambia = x => g.some(k => k !== "letture" && val(base[k]) !== val(x[k]));
      let tieni = !cambia(mio); // i campi del gruppo restano quelli di `ora`
      if (g.includes("letture")) { // riletture (v117): si uniscono voce per voce, quelle tolte e quelle aggiunte da una parte e dall'altra
        const meno = (a, b) => { const r = (b || []).map(val); return (a || []).filter(x => { const i = r.indexOf(val(x)); if (i >= 0) r.splice(i, 1); return i < 0; }); };
        const nuoveOra = meno(ora.letture, base.letture), nuoveMie = meno(meno(mio.letture, base.letture), nuoveOra), l = meno(ora.letture, meno(base.letture, mio.letture));
        if (!tieni && cambia(ora) && val(ora.letture) !== val(base.letture)) { // rilettura iniziata o annullata altrove: vince, ma una data corretta qui va alla lettura giusta
          tieni = true;
          const i = l.map(val).lastIndexOf(val(lettura.archivia(base).pop()));
          if (base.status === "letto" && nuoveOra.length && i >= 0) { if (nuoveMie.length) l[i] = nuoveMie[0]; else if (mio.status === "letto") l[i] = lettura.archivia(mio).pop(); }
          if (base.status === "letto") nuoveMie.length = 0; // è la stessa lettura già archiviata altrove, o ancora attuale là: mai due volte
        }
        l.push(...nuoveMie);
        if (l.length) out.letture = l; else delete out.letture;
      }
      if (tieni) continue;
      for (const k of g) if (k === "letture") continue; else if (mio[k] === undefined) delete out[k]; else out[k] = mio[k];
    }
    return out;
  }
  // </regole>
  // Campi che spostano un libro (scaffale, ordine, filtro): se cambiano si ridisegna, altrimenti basta il suo dorso.
  // Un solo elenco per l'app e per il cloud (libreriaHost.moved); la serie conta solo nell'ordine Autore o con una ricerca attiva.
  const SPOSTA = ["status", "title", "author", "rating", "finished", "started", "added", "genre", "pages", "letture", "stopped"];
  const nz = v => (v === undefined || v === null || v === "" ? null : typeof v === "object" ? JSON.stringify(v) : v);
  const sposta = (a, b) => [...SPOSTA, ...(state.sort === "autore" || state.q ? ["series", "seriesNo"] : [])].some(k => nz(a[k]) !== nz(b[k])); // la ricerca guarda anche la serie
  // Unico modo di salvare un libro (v77): il libro passato sostituisce quello salvato (un campo assente sparisce),
  // passa da formato e regole della lettura (tidy), prende un `updated` nuovo, si scrive sul dispositivo e va al cloud.
  // ridisegno: "auto" (solo il dorso se il libro non si sposta, altrimenti tutto), "libro" (solo il dorso),
  // "hero" (letture in corso e obiettivo), "nessuno" (ridisegna chi chiama). Restituisce il libro salvato.
  function salvaLibro(b, { ridisegno = "auto" } = {}) {
    const data = tidy(b);
    let id = b.id; const i = id ? state.books.findIndex(x => x.id === id) : -1;
    const prev = i >= 0 ? state.books[i] : null;
    data.updated = Date.now();
    if (data.spine && (!prev || prev.spine !== data.spine)) data.spineAt = data.updated;
    if (!id) id = newId();
    const nb = { ...data, id };
    if (nb.spine) fotoPerse.delete(id);
    if (i >= 0) state.books[i] = nb; else state.books.push(nb);
    schedulePersist();
    if (ridisegno === "auto") {
      if (prev && state.view !== "stats" && nb.status !== "in-lettura" && !sposta(prev, nb)) { patchBook(id); renderTally(); }
      else render();
    } else if (ridisegno === "libro") patchBook(id);
    else if (ridisegno === "hero") { renderHero(); renderTally(); }
    cloudHook("changed", id);
    return nb;
  }
  window.libreriaSalva = Object.freeze({ salva: salvaLibro, sposta });
  // Pagina rapida: salva e ridisegna solo l'hero. add = pagine da aggiungere, to = pagina esatta;
  // manual (campo numerico o cursore) ricorda il salto in pageStep. «Annulla» ripristina page e pageStep di prima di questo gesto.
  function pageQuick(id, { add, to, manual } = {}) {
    const prev = state.books.find(x => x.id === id); if (!prev) return;
    const oldPage = Math.max(0, Number(prev.page) || 0), tot = Number(prev.pages) || 0;
    let v = Math.max(0, Math.round(Number(to !== undefined ? to : oldPage + (add || 0)) || 0));
    if (tot) v = Math.min(v, tot);
    const jump = v - oldPage;
    const step = manual && jump >= 1 && jump <= 2000 ? jump : prev.pageStep;
    if (v === oldPage && step === prev.pageStep) return; // niente da salvare
    const before = { page: prev.page, pageStep: prev.pageStep };
    const apply = (page, pageStep, undo) => {
      const k = state.books.findIndex(x => x.id === id); if (k < 0) return;
      if (undo && state.books[k].status !== "in-lettura") return; // già finito o spostato: Annulla non tocca la pagina
      const ae = document.activeElement, fk = ae && ae.closest && ae.closest("#hero") ? ["data-add", "data-repeat"].find(a => ae.hasAttribute(a)) : null;
      salvaLibro({ ...state.books[k], page, pageStep }, { ridisegno: "hero" });
      if (fk) { const sel = fk === "data-add" ? `[data-add][data-id-add="${CSS.escape(id)}"]` : `[${fk}="${CSS.escape(id)}"]`; const nb = $("#hero " + sel); if (nb) nb.focus({ preventScroll: true }); }
    };
    apply(v, step);
    toast("Pagina " + v, { label: "Annulla", run: () => apply(before.page, before.pageStep, true) });
  }
  function addMany(list, { update = false } = {}) {
    const known = new Map(state.books.map(b => [keyOf(b), b]));
    let added = 0, updated = 0, skipped = 0; const ids = [];
    for (const raw of list) {
      if (!raw || !raw.title) continue;
      const cur = known.get(keyOf(raw)), now = Date.now();
      if (cur && !update) { skipped++; continue; }
      if (cur) {
        // «Aggiorna»: cambiano solo i campi presenti nel file (validi); gli altri restano come sono. clean() da solo
        // riempirebbe stato e voto mancanti con «Da leggere» e 0, e riporterebbe indietro i libri.
        const c = clean(raw), merged = { ...cur };
        const given = k => raw[k] !== undefined && raw[k] !== null && raw[k] !== "" && c[k] !== undefined && (k !== "status" || STATUS_ONE[raw.status]);
        const passata = given("status") && lettura.giaRicordata(cur, c); // la rilettura in corso (o già finita) resta com'è
        for (const k of FIELDS) if (given(k) && !(passata && (k === "page" || INSIEME[0].includes(k)))) merged[k] = c[k];
        // Campi che vanno insieme: una fine dal file non è «messa dall'app»; una serie nuova non tiene numero e seguito della vecchia.
        if (!passata && given("finished") && !given("finishedAuto")) delete merged.finishedAuto;
        if (given("series") && c.series !== cur.series) ["seriesNo", "seriesNext"].forEach(k => { if (!given(k)) delete merged[k]; });
        const nb = salvaLibro({ ...merged, id: cur.id, added: cur.added || now }, { ridisegno: "nessuno" });
        known.set(keyOf(nb), nb); ids.push(nb.id); updated++;
      } else {
        const { id: _fileId, ...fresh } = raw; // libro nuovo: sempre un id nuovo, mai quello scritto nel file
        const b = salvaLibro(fresh, { ridisegno: "nessuno" });
        known.set(keyOf(b), b); ids.push(b.id); added++;
      }
    }
    render(); // un solo ridisegno alla fine
    return { added, updated, skipped };
  }
  // Stesso libro? Per ISBN; altrimenti titolo e autore; se il file non ha l'autore, basta il titolo.
  const baseTitle = t => norm(String(t || "").split(/[.:]/)[0]); // "Joe Country. Le indagini…" = "Joe Country"
  const samePurchase = (x, raw) => (raw.isbn && x.isbn && String(x.isbn) === String(raw.isbn)) || keyOf(x) === keyOf(raw) || (!raw.author && baseTitle(x.title) === baseTitle(raw.title));
  // Acquisti: un libro nuovo va in Da leggere; uno già nella lista dei desideri passa in Da leggere; gli altri non si toccano.
  function addPurchases(list) {
    const ids = [], newIds = [];
    let added = 0, moved = 0;
    for (const raw of list) {
      if (!raw || !raw.title) continue;
      const i = state.books.findIndex(x => samePurchase(x, raw));
      if (i < 0) {
        const { id: _fileId, ...fresh } = raw;
        const b = salvaLibro({ ...fresh, status: "da-leggere" }, { ridisegno: "nessuno" });
        ids.push(b.id); newIds.push(b.id); added++;
      } else if (state.books[i].status === "desiderato") {
        salvaLibro({ ...state.books[i], status: "da-leggere" }, { ridisegno: "nessuno" }); ids.push(state.books[i].id); moved++;
      }
    }
    render(); // un solo ridisegno alla fine
    return { added, moved, newIds };
  }
  // Tutte le informazioni su un libro: prima per ISBN (Google Books, Open Library), poi per titolo e autore
  // (Apple Books Italia, Google Books, Open Library), così basta che una fonte risponda.
  // <regole>
  // Lingua di un testo dalle parole più comuni (italiano, inglese, francese, spagnolo, tedesco); "" se il testo è corto o incerto.
  const PAROLE = {
    it: ["il", "lo", "gli", "di", "che", "e", "un", "una", "per", "non", "con", "del", "della", "nel", "sono", "è", "si", "suo", "sua", "tra"],
    en: ["the", "and", "of", "to", "in", "is", "that", "with", "his", "her", "for", "was", "on", "as", "by", "he", "she", "does"],
    fr: ["le", "les", "et", "des", "du", "une", "est", "dans", "que", "pour", "sur", "pas", "qui", "il", "sa", "se", "entre"],
    es: ["el", "los", "las", "y", "que", "en", "una", "es", "por", "con", "para", "su", "del", "se", "lo"],
    de: ["der", "die", "das", "und", "ist", "nicht", "mit", "ein", "eine", "den", "zu", "von", "sie", "auf", "dem"],
  };
  function linguaTesto(t) {
    const w = String(t || "").toLowerCase().match(/[a-zàâçèéêëìîïòôùûüäöß]+/g) || [];
    if (w.length < 8) return "";
    const n = Object.entries(PAROLE).map(([l, ps]) => { const set = new Set(ps); return [l, w.filter(x => set.has(x)).length]; }).sort((a, b) => b[1] - a[1]);
    return n[0][1] >= 3 && n[0][1] > n[1][1] ? n[0][0] : "";
  }
  // Lingua di un risultato: quella del testo della trama se si riconosce, altrimenti quella dichiarata dalla fonte.
  const linguaDi = h => linguaTesto(h.synopsis) || String(h.lang || "").slice(0, 2).toLowerCase();
  // Lingua dell'edizione di un risultato: quella dichiarata (Google), «it» per Apple Books Italia e per Open Library con
  // la lingua italiana, altrimenti quella della trama (v82).
  const linguaEdizione = h => String(h.lang || "").slice(0, 2).toLowerCase() || (h.ita ? "it" : "") || linguaTesto(h.synopsis);
  // Il primo elemento di una lista ordinata la cui edizione è nella lingua voluta; altrimenti il primo (lista vuota: null).
  const primaNellaLingua = (list, lingua) => list.find(h => linguaEdizione(h) === lingua) || list[0] || null;
  // La trama migliore fra i risultati dello stesso libro: la prima nella lingua voluta, altrimenti la prima che c'è.
  function tramaMigliore(hits, lingua) {
    const con = (hits || []).filter(h => h && h.synopsis);
    return (con.find(h => linguaDi(h) === lingua) || con[0] || {}).synopsis || "";
  }
  // </regole>
  // <regole>
  // ---- Novità per te (v84): gusti, scarti, motivazioni, voto. Funzioni pure. ----
  const nomeAutore = a => String(a || "").split(",")[0].trim();
  const chiaveAutore = a => norm(nomeAutore(a)).split(" ").pop() || "";
  const cognomeDi = a => nomeAutore(a).split(/\s+/).pop() || "";
  // Da dove partono le novità: fino a 15 autori (5★=3, 4★=2, 3★=1, In lettura o Da leggere=1; esclusi quelli con media sotto 3)
  // e i 5 generi più letti fra i Letti con almeno 3 stelle.
  function gustiDi(books) {
    const A = new Map(), G = new Map();
    for (const b of books || []) {
      const k = chiaveAutore(b.author), r = Number(b.rating) || 0;
      if (k) {
        const a = A.get(k) || { nome: nomeAutore(b.author), chiave: k, punti: 0, letti: 0, libri: 0, somma: 0, votati: 0, migliore: null, ultimo: "" };
        if (b.status !== "desiderato") a.libri++;
        if (lettura.giaLetto(b)) {
          a.letti++; if (r > 0) { a.somma += r; a.votati++; }
          a.punti += r >= 5 ? 3 : r === 4 ? 2 : r === 3 ? 1 : 0;
          if (r > 0 && (!a.migliore || r > a.migliore.rating)) a.migliore = { title: b.title, rating: r };
          if (String(b.finished || "") > a.ultimo) a.ultimo = String(b.finished);
        } else if (b.status === "in-lettura" || b.status === "da-leggere") a.punti += 1;
        A.set(k, a);
      }
      const g = String(b.genre || "").trim();
      if (lettura.giaLetto(b) && r >= 3 && g) { const gk = g.toLowerCase(), x = G.get(gk) || { nome: g, n: 0 }; x.n++; G.set(gk, x); }
    }
    const autori = [...A.values()].filter(a => a.punti > 0 && !(a.votati && a.somma / a.votati < 3))
      .sort((x, y) => y.punti - x.punti || y.ultimo.localeCompare(x.ultimo)).slice(0, 15)
      .map(({ nome, chiave, punti, letti, libri, migliore }) => ({ nome, chiave, punti, letti, libri, migliore }));
    const generi = [...G.values()].sort((a, b) => b.n - a.n || a.nome.localeCompare(b.nome, "it")).slice(0, 8); // 3 per «generi», gli altri per «da scoprire» (v85)
    return { autori, generi };
  }
  const idNovita = h => parseIsbn(h.isbn) || norm(h.title) + "|" + chiaveAutore(h.author);
  // Il voto dei lettori da mostrare: fra le fonti con almeno 20 voti e media tra 0 e 5, quella con più voti.
  function votoMostrato(fonti) {
    const ok = (fonti || []).filter(f => f && Number.isFinite(Number(f.media)) && Number(f.media) > 0 && Number(f.media) <= 5 && Number(f.voti) >= 20);
    if (!ok.length) return null;
    const f = ok.reduce((a, x) => Number(x.voti) > Number(a.voti) ? x : a);
    return { media: Number(f.media), voti: Number(f.voti), fonte: f.fonte };
  }
  const dataBreve = (iso, oggi) => { const d = new Date(iso + "T12:00"); return `${d.getDate()} ${MONTHS[d.getMonth()]}${iso.slice(0, 4) !== oggi.slice(0, 4) ? " " + iso.slice(0, 4) : ""}`; };
  // Perché ti proponiamo un libro (o un'uscita).
  function perche(h, gusti, oggi) {
    const C = cognomeDi(h.author), a = (gusti.autori || []).find(x => x.chiave === chiaveAutore(h.author));
    if (h.uscita && a) return `Nuovo di ${C}: ${h.uscita > oggi ? "esce" : "uscito"} il ${dataBreve(h.uscita, oggi)}`;
    if (a && a.migliore && a.migliore.rating >= 4) return `Dello stesso autore di «${a.migliore.title}», a cui hai dato ${a.migliore.rating} stelle`;
    if (a) return `Di ${C}, come ${a.libri === 1 ? "il libro" : "gli " + a.libri + " libri"} che hai`;
    const g = (gusti.generi || []).find(x => x.nome.toLowerCase() === String(h.genere || "").trim().toLowerCase());
    if (g) return g.n === 1 ? `Hai letto un libro di genere ${g.nome.toLowerCase()}` : `Hai letto ${g.n} ${g.nome.toLowerCase()}`;
    return "";
  }
  // Stesso libro (v85): stesso ISBN, oppure stesso autore e almeno una parte del titolo in comune
  // (parti divise da «.», «:», « - », di almeno 8 caratteri, o il titolo intero): «Across the sand. Oltre le dune» = «Oltre le dune».
  // Calcoli ripetuti su migliaia di coppie: si fanno una volta per titolo o autore (v85).
  const ricorda = f => { const m = new Map(); return x => { const k = String(x ?? ""); if (!m.has(k)) { if (m.size > 5000) m.clear(); m.set(k, f(k)); } return m.get(k); }; };
  const chiaveM = ricorda(a => chiaveAutore(a)), interoM = ricorda(t => titleCore(t)); // titleCore è definita più avanti nel file
  const partiM = ricorda(t => String(t).split(/[.:]| - /).map(titleCore).filter(x => x.length >= 8));
  // Basta che il titolo intero di uno sia una parte dell'altro: le parti in comune da sole (nome della serie, «A Thriller»,
  // «Le indagini del commissario…») non bastano.
  function stessoLibro(a, b) {
    const ia = parseIsbn(a.isbn), ib = parseIsbn(b.isbn);
    if (ia && ib && ia === ib) return true;
    const ka = chiaveM(a.author); if (!ka || ka !== chiaveM(b.author)) return false;
    const fa = interoM(a.title), fb = interoM(b.title);
    return !!fa && !!fb && (fa === fb || partiM(b.title).includes(fa) || partiM(a.title).includes(fb) || sameTitle(a.title, b.title));
  }
  // «Ce l'ho già?» (v120): il libro della libreria che corrisponde a quello cercato. Certo = stesso ISBN (10 e 13 cifre
  // valgono uguale) o stesso titolo e autore; altrimenti «forse» (altra edizione). I posseduti prima dei desiderati.
  const isbnLungo = s => { const i = parseIsbn(s); return i.length === 10 ? isbn13From10(i) : i; };
  function ceLHoGia(books, c) {
    const i = isbnLungo(c.isbn), t = norm(c.title), a = norm(c.author), tutti = [...books].sort((x, y) => (x.status === "desiderato") - (y.status === "desiderato"));
    const certo = (i && tutti.find(b => isbnLungo(b.isbn) === i)) || (t && a && tutti.find(b => norm(b.title) === t && norm(b.author) === a));
    if (certo) return { libro: certo, certo: true };
    const forse = t && a && tutti.find(b => stessoLibro(b, c));
    return forse ? { libro: forse, certo: false } : null;
  }
  // Testo scritto a mano: il titolo intero, da solo o con parole dell'autore.
  function giaPerTesto(books, q) {
    const testo = ` ${norm(q)} `, articoli = ["il", "lo", "la", "i", "gli", "le", "l", "un", "uno", "una", "the", "a", "an"];
    return [...books].sort((x, y) => (x.status === "desiderato") - (y.status === "desiderato")).find(b => {
      const note = norm(b.author).split(" ").concat(articoli);
      return [norm(b.title), titleCore(b.title)].some(t => t && testo.includes(` ${t} `) && testo.replace(` ${t} `, " ").split(" ").every(w => !w || note.includes(w)));
    }) || null;
  }
  function doveSta(b) {
    if (b.status === "in-lettura") return "In lettura" + (b.page ? `, a pag. ${b.page}${b.pages ? " di " + b.pages : ""}` : "");
    if (b.status === "interrotto") return fermoA(b).replace(/\.$/, "");
    if (b.status !== "letto") return b.status === "desiderato" ? "Da acquistare" : "Tra i Da leggere";
    const n = (b.letture || []).length + 1, q = isoOk(b.finished) ? (/^-0[48]/.test(b.finished.slice(4)) ? "ad " : "a ") + quandoLetto({ finished: b.finished }) : b.finishedYear ? "nel " + b.finishedYear : "";
    return "Letto" + (n > 1 ? ` ${n} volte${q ? ", l'ultima" : ""}` : "") + (q ? " " + q : "");
  }
  const annoNov = h => Number(h.year || h.edYear) || (h.uscita ? Number(String(h.uscita).slice(0, 4)) : 0); // le fonti danno edYear
  // Riedizione: parola nel titolo, o lo stesso libro dello stesso autore con un anno più vecchio di almeno uno.
  const RIEDIZIONE = /\b(nuova edizione|edizione speciale|edizione illustrata|edizione (per l'|dell')anniversario|tascabile|deluxe|ristampa|new edition|anniversary edition|reissue|special edition)\b/i;
  // Più vecchio di almeno un anno: con due date vere almeno 365 giorni, altrimenti un anno di differenza.
  const piuVecchio = (x, h) => /^\d{4}-\d{2}-\d{2}$/.test(x.uscita || "") && /^\d{4}-\d{2}-\d{2}$/.test(h.uscita || "")
    ? (new Date(h.uscita) - new Date(x.uscita)) / 864e5 >= 365 : !!annoNov(x) && !!annoNov(h) && annoNov(x) <= annoNov(h) - 1;
  // Solo fra edizioni nella stessa lingua: la prima traduzione italiana di un libro straniero è una novità in Italia.
  function riedizione(h, tutti) {
    if (RIEDIZIONE.test(h.title || "")) return true;
    return (tutti || []).some(x => x !== h && (!x.lingua || !h.lingua || x.lingua === h.lingua) && piuVecchio(x, h) && stessoLibro(x, h));
  }
  // Lingua di un risultato per le novità: dichiarata, poi dalla trama, poi «italiano» di Apple e Open Library (Apple lo dichiara sempre).
  const linguaNov = h => String(h.lang || "").slice(0, 2).toLowerCase() || linguaTesto(h.synopsis) || (h.ita ? "it" : "");
  // Uscite (nella lingua del telefono), originali (uscite dei tuoi autori in un'altra lingua, max 6) e proposte in tre gruppi
  // 4 + 4 + 4 («autori», «generi», «scoperta»; max 2 per autore e per genere; posti liberi agli altri gruppi; ordine per voto).
  function novitaDa(risultati, books, oggi, lingua, gusti) {
    const BOX = /\b(cofanetto|box|collection|antologia|omnibus)\b/i;
    const isoOk2 = d => /^\d{4}-\d{2}-\d{2}$/.test(d) && !isNaN(new Date(d + "T12:00")) && new Date(d + "T12:00").toISOString().slice(0, 10) === d;
    const tuoi = new Map(); (books || []).forEach(b => { const k = chiaveAutore(b.author); if (k && b.status !== "desiderato") tuoi.set(k, (tuoi.get(k) || false) || lettura.giaLetto(b)); });
    const validi = (risultati || []).filter(r => r && String(r.title || "").trim() && String(r.author || "").trim() && !BOX.test(r.title))
      .map(r => ({ ...r, uscita: isoOk2(String(r.uscita || "")) ? r.uscita : "", voti: (r.voti || []).slice(), lingua: linguaNov(r) || lingua }));
    const perAutore = new Map(); validi.forEach(h => { const k = chiaveM(h.author); if (!perAutore.has(k)) perAutore.set(k, []); perAutore.get(k).push(h); });
    validi.forEach(h => { h.ried = riedizione(h, perAutore.get(chiaveM(h.author))); h.nuova = h.ried ? "" : h.uscita; }); // solo fra libri dello stesso autore
    // Confronti solo con i libri dello stesso autore o con lo stesso ISBN (stessoLibro non ne riconosce altri): v111, più veloce.
    const indice = () => { const a = new Map(), i = new Map(), metti = (m, k, x) => { if (k) { if (!m.has(k)) m.set(k, []); m.get(k).push(x); } };
      return { metti: x => { metti(a, chiaveM(x.author), x); metti(i, parseIsbn(x.isbn), x); }, simili: h => (i.get(parseIsbn(h.isbn)) || []).concat(a.get(chiaveM(h.author)) || []) }; };
    const lib = indice(); (books || []).forEach(lib.metti);
    const uniti = [], uIdx = indice(), pos = new Map();
    for (const h of validi) {
      if (lib.simili(h).some(b => stessoLibro(b, h))) continue; // già in libreria o nella lista dei desideri
      const d = uIdx.simili(h).filter(x => x.lingua === h.lingua && stessoLibro(x, h)).sort((x, y) => pos.get(x) - pos.get(y))[0]; // stessa opera in un'altra lingua: libri diversi
      if (!d) { pos.set(h, uniti.length); uniti.push(h); uIdx.metti(h); continue; }
      const senzaIsbn = !parseIsbn(d.isbn);
      for (const k of ["isbn", "cover", "synopsis", "uscita", "year", "edYear", "pages", "genere"]) if (!d[k] && h[k]) d[k] = h[k];
      if (senzaIsbn && parseIsbn(d.isbn)) uIdx.metti(d); // ora si trova anche per ISBN
      d.voti.push(...h.voti); if (h.nuova > (d.nuova || "")) d.nuova = h.nuova; // la data che conta è quella di un'edizione che non è una riedizione
    }
    const voce = (h, extra = {}) => ({ id: idNovita(h), title: h.title, author: h.author, isbn: parseIsbn(h.isbn), cover: h.cover || "", year: annoNov(h) || undefined,
      pages: h.pages, synopsis: h.synopsis || "", uscita: h.nuova || "", genere: h.genere || "", voto: votoMostrato(h.voti), perche: perche({ ...h, uscita: h.nuova || "" }, gusti, oggi), autoreLetto: tuoi.get(chiaveAutore(h.author)) === true, ...extra });
    const da = addDays(oggi, -90), a = addDays(oggi, 365), fut = x => x.uscita > oggi;
    const ordUscite = (x, y) => fut(x) !== fut(y) ? (fut(x) ? -1 : 1) : fut(x) ? x.uscita.localeCompare(y.uscita) : y.uscita.localeCompare(x.uscita);
    const nuova = h => tuoi.has(chiaveM(h.author)) && h.nuova && h.nuova >= da && h.nuova <= a;
    const uscite = uniti.filter(h => nuova(h) && h.lingua === lingua).map(h => voce(h)).sort(ordUscite);
    const inLingua = validi.filter(h => h.lingua === lingua);
    // Lingua originale di un autore (v86): quella della sua edizione straniera più vecchia (a parità, la più frequente).
    const origDi = new Map();
    for (const [k, l] of perAutore) {
      const st = l.filter(h => h.lingua && h.lingua !== lingua); if (!st.length) continue;
      const conta = new Map(); st.forEach(h => conta.set(h.lingua, (conta.get(h.lingua) || 0) + 1));
      const vecchio = st.filter(h => annoNov(h)).sort((x, y) => annoNov(x) - annoNov(y) || conta.get(y.lingua) - conta.get(x.lingua))[0];
      origDi.set(k, vecchio ? vecchio.lingua : [...conta].sort((x, y) => y[1] - x[1])[0][0]);
    }
    const originali = uniti.filter(h => nuova(h) && h.lingua !== lingua && h.lingua === origDi.get(chiaveM(h.author)) && !inLingua.some(x => stessoLibro(x, h))) // solo la lingua originale; già uscito anche in italiano: no
      .map(h => voce(h, { id: "o:" + idNovita(h) })).sort(ordUscite).slice(0, 6);
    // Proposte: solo nella lingua del telefono, mai libri ancora da uscire, mai uscite.
    const top = (gusti.generi || []).slice(0, 3).map(g => g.nome.toLowerCase()), altri = (gusti.generi || []).slice(3, 8).map(g => g.nome.toLowerCase());
    const gruppoDi = h => {
      const au = (gusti.autori || []).find(x => x.chiave === chiaveAutore(h.author)), g = String(h.genere || "").toLowerCase();
      if (au) return au.libri === 1 ? "scoperta" : "autori";
      if (tuoi.has(chiaveAutore(h.author))) return ""; // autore escluso dai gusti (voti bassi)
      return top.includes(g) ? "generi" : altri.includes(g) ? "scoperta" : "";
    };
    const anno = Number(oggi.slice(0, 4));
    const cand = uniti.filter(h => h.lingua === lingua && !nuova(h) && !(h.nuova && h.nuova > oggi)).map(h => ({ h, g: gruppoDi(h), v: votoMostrato(h.voti), y: annoNov(h) || anno })).filter(c => c.g)
      .sort((p, q) => (q.v ? q.v.media : -1) - (p.v ? p.v.media : -1) || q.y - p.y);
    const GR = ["autori", "generi", "scoperta"], scelti = [], perA = new Map(), perG = new Map();
    const prende = (c, riempi = false) => { // max 2 per autore; per genere max 2 al primo giro, 4 in tutto riempiendo i posti liberi
      const ka = chiaveM(c.h.author), kg = String(c.h.genere || "").toLowerCase();
      if ((perA.get(ka) || 0) >= 2 || (kg && (perG.get(kg) || 0) >= (riempi ? 4 : 2))) return false;
      perA.set(ka, (perA.get(ka) || 0) + 1); if (kg) perG.set(kg, (perG.get(kg) || 0) + 1); scelti.push(c); return true;
    };
    for (const g of GR) { let n = 0; for (const c of cand) if (n < 4 && c.g === g && !scelti.includes(c) && prende(c)) n++; }
    for (const g of GR) for (const c of cand) if (scelti.length < 12 && c.g === g && !scelti.includes(c)) prende(c, true); // posti liberi
    const proposte = GR.flatMap(g => scelti.filter(c => c.g === g)).map(c => voce(c.h, { gruppo: c.g }));
    // Riserva (v109): prende il posto delle proposte finite nella lista dei desideri; max 3 per autore contando le proposte.
    const riserva = [];
    for (const c of cand) {
      const ka = chiaveM(c.h.author);
      if (riserva.length >= 24 || scelti.includes(c) || (perA.get(ka) || 0) >= 3) continue;
      perA.set(ka, (perA.get(ka) || 0) + 1); riserva.push(voce(c.h, { gruppo: c.g }));
    }
    return { uscite, originali, proposte, riserva };
  }
  // Libri scartati dalle Novità (v114), uniti tra questo dispositivo (`qui`) e il cloud (`la`): per ognuno vince la voce più
  // recente. `via: 1` è un libro rimesso: resta come segno, così anche gli altri dispositivi lo rimettono.
  function unisciScartati(qui, la) {
    const pulito = o => Object.fromEntries(Object.entries(o || {}).filter(([k, s]) => k && s && String(s.title || "").trim() && Number(s.at) > 0)
      .map(([k, s]) => [k, { title: String(s.title).slice(0, 200), author: String(s.author || "").slice(0, 200), isbn: parseIsbn(s.isbn) || "", at: Number(s.at), via: s.via ? 1 : 0 }]));
    const a = pulito(qui), b = pulito(la), nuovi = Object.keys(b).filter(k => !a[k] || b[k].at > a[k].at);
    const tutti = Object.entries({ ...a, ...Object.fromEntries(nuovi.map(k => [k, b[k]])) }).sort((x, y) => y[1].at - x[1].at).slice(0, 500);
    return { tutti: Object.fromEntries(tutti), cambiato: nuovi.length > 0, manda: Object.fromEntries(Object.entries(a).filter(([k, s]) => !b[k] || s.at > b[k].at)) };
  }
  // Uscite già mostrate: si dimenticano quelle uscite più di 90 giorni fa.
  function pulisciViste(viste, oggi) {
    const da = addDays(oggi, -90), out = {};
    for (const [k, d] of Object.entries(viste || {})) if (String(d) >= da) out[k] = d;
    return out;
  }
  // </regole>
  async function fetchInfo(b, errors = {}, rounds = 2) { // rounds: giri di Google per l'ISBN (2 in sottofondo, tutti da «Aggiorna informazioni»)
    const isbn = String(b.isbn || "").replace(/[^\dXx]/g, "");
    const byIsbn = isbn ? await settle([
      () => googleSearch("isbn:" + isbn, { italian: false, max: 3, rounds }).then(tag("Google Books")),
      () => openLibrarySearch("isbn:" + isbn, "", 3).then(tag("Open Library")),
      () => wikidataSearch(isbn).then(tag("Wikidata"))
    ], errors) : [];
    const idHit = byIsbn.find(x => x.author) || byIsbn[0];
    const author = b.author || (idHit && idHit.author) || "";
    const last = cognome(author);
    const t = String(b.title || "").split(/[.:]/)[0].trim(); // "Joe Country. Le indagini…" → "Joe Country"
    const byTitle = t ? await settle([
      () => appleSearch(`${t} ${last}`.trim(), 8).then(tag("Apple Books")),
      () => googleSearch(`intitle:"${t}"` + (last ? ` inauthor:${last}` : ""), { max: 6 }).then(tag("Google Books")),
      () => openLibrarySearch(t, last).then(tag("Open Library"))
    ], errors) : [];
    // Senza autore accetto solo titoli uguali, per non prendere un libro diverso con un titolo simile.
    const ref = { ...b, title: t, author };
    const ranked = byTitle.filter(x => author ? sameAuthor(author, x.author) : baseTitle(x.title) === baseTitle(t))
      .map(x => ({ ...x, score: itScore(ref, x) })).filter(x => x.score >= 2)
      .sort((p, q) => q.score - p.score);
    const pool = [...byIsbn, ...ranked];
    if (!pool.length) return null;
    const pick = k => (pool.find(x => x[k]) || {})[k];
    const guess = c => /covers\.openlibrary\.org\/b\/isbn\//.test(c); // copertina "a tentativo" per ISBN: solo se non c'è altro
    // Copertina: prima l'edizione nella lingua del telefono (v82); a parità, l'ordine di prima (ISBN, titolo e autore, tentativo per ISBN).
    const covs = [...byIsbn.filter(x => x.cover && !guess(x.cover)), ...ranked.filter(x => x.cover), ...pool.filter(x => x.cover)];
    const cover = (primaNellaLingua(covs, LINGUA) || {}).cover || "";
    return {
      author: (idHit && idHit.author) || (ranked[0] && ranked[0].author) || "",
      edYear: pick("edYear"), pages: pick("pages"), genre: pick("genre"), synopsis: tramaMigliore(pool, LINGUA) || undefined, // prima nella lingua del telefono
      isbn: isbn || pick("isbn") || "", cover
    };
  }
  // Completa autore, anno, pagine, genere e copertina per ISBN, in sottofondo: l'app resta usabile.
  const enrich = { busy: false };
  // Generazione dei dati: il ripristino di una copia la incrementa e i lavori in sottofondo partiti prima si fermano.
  let dataGen = 0;
  function fermaLavori() {
    dataGen++; enrich.busy = false; state.coverJob = null; novita.busy = novita.completa = false;
    const line = $("#enrich"); if (line) line.hidden = true;
  }
  // Riempie i campi vuoti con quanto trovato da fetchInfo e salva; il dorso o la copertina compaiono subito.
  // Restituisce il libro salvato (un oggetto nuovo: chi continua a lavorarci usa questo).
  function fillInfo(b0, hit) {
    const b = { ...b0 };
    if (!b.author && hit.author) b.author = hit.author;
    if (!b.year && hit.edYear) b.year = hit.edYear;
    if (!b.pages && hit.pages) b.pages = hit.pages;
    if (!b.genre && hit.genre) b.genre = hit.genre;
    if (!b.synopsis && hit.synopsis) b.synopsis = hit.synopsis;
    if (!b.isbn && hit.isbn) b.isbn = hit.isbn;
    if (!b.callNo && b.author) b.callNo = surname3(b.author);
    if (!b.cover && !b.noCover && hit.cover) b.cover = hit.cover;
    return salvaLibro(b, { ridisegno: "libro" });
  }
  async function enrichBooks(ids) {
    if (enrich.busy) { toast("Aggiornamento già in corso."); return; }
    enrich.busy = true;
    const gen = dataGen, line = $("#enrich");
    const errors = {}, sc = new Map(); let fixed = 0, missed = 0, ser = 0, wdMiss = 0; // wdMiss: libri senza ricerca della serie per Wikidata
    for (let k = 0; k < ids.length; k++) {
      if (line) { line.hidden = false; line.textContent = `Aggiornamento informazioni dei libri: ${k + 1} di ${ids.length}`; }
      let b = state.books.find(x => x.id === ids[k]);
      if (b && (!b.author || (!b.cover && !b.noCover))) {
        const errs = {};
        const hit = await fetchInfo(b, errs).catch(() => null);
        if (gen !== dataGen) return; // copia ripristinata nel frattempo
        b = state.books.find(x => x.id === ids[k]); // il libro di adesso: eliminato nel frattempo → non lo risalvo
        if (!b) continue;
        if (hit && (hit.author || hit.cover)) { b = fillInfo(b, hit); fixed++; } else {
          missed++;
          Object.entries(errs).forEach(([c, n]) => { errors[c] = (errors[c] || 0) + n; });
        }
      }
      if (b && !b.series && !b.seriesManual) { // anche la serie, se Wikidata non è in pausa (anche per un'altra ricerca)
        let wdErr = fonti.inPausa("wikidata");
        const r = wdErr ? null : await findSeries(b, sc).catch(e => { wdErr = /^wikidata-/.test(e && e.code); return null; });
        if (wdErr) wdMiss++;
        if (gen !== dataGen) return;
        const cur = state.books.find(x => x.id === ids[k]); // il libro di adesso (la ricerca dura qualche secondo)
        if (r && cur) { b = salvaLibro(applySeries(cur, r), { ridisegno: "libro" }); ser++; }
      }
      await sleep(250);
      if (gen !== dataGen) return;
    }
    enrich.busy = false;
    if (line) line.hidden = true;
    schedulePersist(); if (ser) render(); else renderTally();
    const err = contaErrori(errors);
    toast(`Informazioni aggiornate per ${fixed} libri su ${ids.length}.` + (missed ? ` Non trovati: ${missed}${err ? " (" + err + ")" : ""}.` : "") + (wdMiss ? ` Serie non cercate per ${wdMiss} ${wdMiss === 1 ? "libro" : "libri"}: Wikidata non risponde.` : "") + notaLimite());
  }

  // «Cerca le serie»: un libro alla volta; un errore di Wikidata si conta e il giro prosegue.
  async function seriesJob() {
    if (enrich.busy) { toast("Aggiornamento già in corso."); return; }
    const ids = state.books.filter(b => b.title && (b.series ? b.status === "letto" && !b.seriesNext : !b.seriesManual)).map(b => b.id);
    if (!ids.length) { toast("Nessun libro da cercare."); return; }
    const gen = dataGen, line = $("#enrich"), cache = new Map(); let found = 0, bad = 0, down = false; // down: Wikidata in pausa
    if (fonti.inPausa("wikidata")) { toast("Wikidata non risponde: riprova tra qualche minuto (o tocca «Verifica ricerche»)."); return; } // niente copia inutile
    enrich.busy = true;
    await snapshot("Prima di «Cerca le serie»");
    if (gen !== dataGen) return; // copia ripristinata durante la copia
    for (let k = 0; k < ids.length; k++) {
      if (line) { line.hidden = false; line.textContent = `Ricerca delle serie: ${k + 1} di ${ids.length} · tieni l'app aperta`; }
      const b = state.books.find(x => x.id === ids[k]);
      const r = b && await findSeries(b, cache).catch(() => { bad++; return null; });
      if (gen !== dataGen) return; // copia ripristinata nel frattempo
      const cur = r && state.books.find(x => x.id === ids[k]);
      if (cur && applySeriesTo(cur, r, true)) found++; // una serie trovata si salva anche se intanto è scattata la pausa
      if (fonti.inPausa("wikidata")) { down = true; break; } // Wikidata giù (due errori di fila): inutile insistere
      await sleep(300);
      if (gen !== dataGen) return;
    }
    enrich.busy = false;
    if (line) line.hidden = true;
    if (found) render(); else renderTally(); // un solo ridisegno: l'ordine Autore può cambiare
    const msg = `Serie trovate per ${found} libri su ${ids.length}.`;
    toast(down ? `Wikidata non risponde: ricerca interrotta, riprova più tardi. ${msg}` : msg + (bad ? ` Wikidata non risponde ×${bad}.` : ""));
  }

  // ---- Novità per te (v84): giro settimanale in sottofondo e memoria sul dispositivo (mai nel cloud né nei backup) ----
  const NOV_KEY = "libreria-novita", SCARTI_KEY = "libreria-scartati", NOV_GIORNI = 7;
  const NOV_MOTORE = 111; // versione delle regole delle novità: se l'ultimo giro è di una versione più vecchia, aprendo la sezione si rifà (una volta)
  const NOV_USCITE = 86; // versione delle regole delle uscite (v111): un giro con regole delle proposte nuove non butta le uscite trovate prima
  // Lingua dell'edizione da Open Library (codici a tre lettere): quella del telefono se c'è tra le sue lingue, altrimenti la prima.
  const OL_LINGUE = { ita: "it", eng: "en", fre: "fr", spa: "es", ger: "de", por: "pt", dut: "nl" };
  const olLingua = l => { const c = (l || []).map(x => OL_LINGUE[x]).filter(Boolean); return c.includes(LINGUA) ? LINGUA : c[0] || ""; };
  function leggiNovita() {
    let n = null; try { n = JSON.parse(localStorage.getItem(NOV_KEY) || "null"); } catch {}
    if (novitaMem && (!n || Number(n.ultimoGiro) < novitaMem.ultimoGiro || (!(n.proposte || []).length && novitaMem.proposte.length))) n = novitaMem; // la versione completa di questa sessione
    const obj = x => x && typeof x === "object" && !Array.isArray(x) ? x : {};
    return { ultimoGiro: Number(n && n.ultimoGiro) || 0, proposte: Array.isArray(n && n.proposte) ? n.proposte : [], uscite: Array.isArray(n && n.uscite) ? n.uscite : [],
      originali: Array.isArray(n && n.originali) ? n.originali : [], // v85 (assente nelle memorie della v84)
      riserva: Array.isArray(n && n.riserva) ? n.riserva : [], googleGiu: !!(n && n.googleGiu), googleLimite: !!(n && n.googleLimite), // v109, v115
      viste: obj(n && n.viste), mostrate: obj(n && n.mostrate), aperta: Number(n && n.aperta) || 0, motore: Number(n && n.motore) || 0 };
  }
  // Memoria piena (le foto dei dorsi occupano spazio): si riprova più leggeri, e almeno si ricorda il giro e cosa è stato mostrato,
  // altrimenti il giro si ripeterebbe a ogni apertura. La copia in memoria copre la sessione.
  let novitaMem = null;
  function scriviNovita(n) {
    novitaMem = n;
    const corta = l => (l || []).map(x => ({ ...x, synopsis: String(x.synopsis || "").slice(0, 300) })), senza = l => (l || []).map(({ synopsis, ...x }) => x);
    const leggera = { ...n, riserva: [], proposte: corta(n.proposte.slice(0, 12)), uscite: corta(n.uscite), originali: corta(n.originali) }; // v111: la trama resta
    const leggerissima = { ...leggera, proposte: senza(leggera.proposte), uscite: senza(leggera.uscite), originali: senza(leggera.originali) };
    const minima = { ultimoGiro: n.ultimoGiro, motore: n.motore || 0, aperta: n.aperta || 0, viste: n.viste, mostrate: n.mostrate, proposte: [], uscite: [], originali: [], riserva: [] };
    for (const v of [n, leggera, leggerissima, minima]) { try { localStorage.setItem(NOV_KEY, JSON.stringify(v)); return; } catch {} }
  }
  const giorniNovita = n => n.googleGiu ? 1 : NOV_GIORNI; // v114: se Google non ha risposto si riprova il giorno dopo
  const novita = { busy: false, provati: new Set() }; // provati: libri di cui si sono già cercati i dettagli in questa apertura
  // Dettagli delle Novità (v111): copertina, trama, pagine, anno e ISBN cercati per i libri a cui mancano (come «Aggiorna
  // informazioni»), ricordati a parte. `ok`: le fonti hanno risposto tutte, quindi quello che manca non c'è e non si ricerca (v113: prima
  // anche una fonte giù valeva come «non trovato»). Al massimo NOV_DETTAGLI libri per apertura, contati di nuovo dopo un giro.
  const NOV_INFO = "libreria-novita-info", NOV_DETTAGLI = 12;
  const leggiInfo = () => { try { const o = JSON.parse(localStorage.getItem(NOV_INFO) || "{}"); return o && typeof o === "object" && !Array.isArray(o) ? o : {}; } catch { return {}; } };
  function scriviInfo(o) {
    const k = Object.keys(o); if (k.length > 150) k.sort((a, b) => (o[a].t || 0) - (o[b].t || 0)).slice(0, k.length - 150).forEach(x => delete o[x]);
    try { localStorage.setItem(NOV_INFO, JSON.stringify(o)); } catch {}
  }
  const conInfo = (x, info = leggiInfo()) => {
    const i = x && info[x.id]; if (!i) return x;
    return { ...x, cover: x.cover || i.cover || "", synopsis: x.synopsis || i.synopsis || "", pages: x.pages || i.pages, year: x.year || i.year, isbn: x.isbn || i.isbn || "" };
  };
  const manca = x => !x.cover || !x.synopsis;
  async function completaNovita() {
    if (novita.completa || novita.busy || enrich.busy || !navigator.onLine) return;
    const info = leggiInfo(), n = leggiNovita(), v = novitaVisibili(n);
    const lista = v.uscite.concat(v.proposte, v.originali, dallaLibreria(conScartati(), LINGUA).seguiti.map(x => conInfo(x, info))).filter(x => x && x.id && !(info[x.id] && info[x.id].ok) && !novita.provati.has(x.id) && manca(x)).slice(0, Math.max(0, NOV_DETTAGLI - novita.provati.size));
    if (!lista.length) return;
    const gen = dataGen; novita.completa = true;
    try {
      for (const x of lista) {
        novita.provati.add(x.id);
        const errori = {}, h = await fetchInfo({ title: x.title, author: x.author, isbn: x.isbn }, errori).catch(() => null);
        if (gen !== dataGen) return; // usciti dall'account nel frattempo
        const ok = !Object.keys(errori).some(c => !/^wikidata/.test(c)); // Wikidata non dà né copertine né trame
        if (!h && !ok) continue;
        const o = leggiInfo();
        o[x.id] = { t: Date.now(), ...(ok ? { ok: 1 } : {}), ...(h ? { cover: h.cover || "", synopsis: String(h.synopsis || "").slice(0, 400), pages: h.pages || undefined, year: h.edYear || undefined, isbn: h.isbn || "" } : {}) };
        scriviInfo(o);
        await sleep(window.libreriaNovitaMs ?? 300);
      }
    } finally {
      if (gen === dataGen) {
        novita.completa = false;
        if (state.view === "novita" && !sheetOpen()) render();
      }
    }
  }
  // Un giro: fino a 15 autori (Apple Books Italia e Google Books) e 5 generi (Google Books e Open Library), una richiesta alla volta.
  // Non parte offline, durante un altro lavoro in sottofondo, prima di 7 giorni (salvo forza) o con meno di 3 Letti con voto.
  async function giroNovita({ forza = false } = {}) {
    const n = leggiNovita();
    if (novita.busy || enrich.busy || state.coverJob || !navigator.onLine) return;
    if (!forza && Date.now() - n.ultimoGiro < giorniNovita(n) * 864e5) return;
    if (state.books.filter(b => b.status === "letto" && Number(b.rating) > 0).length < 3) return;
    const gusti = gustiDi(state.books), gen = dataGen, line = $("#enrich"), pausa = () => sleep(window.libreriaNovitaMs ?? 600);
    novita.busy = true; novita.fatte = 0; novita.totale = 2 * (gusti.autori.length + gusti.generi.length);
    if (line) { line.hidden = false; line.textContent = "Cerco novità per te…"; }
    if (state.view === "novita" && !sheetOpen()) render(); // v114: si vede subito che la ricerca è in corso
    const ris = []; let risposte = 0, google = 0, googleOk = 0, limite = false; // limite: quello del giorno di Google, anche a metà giro
    const prova = async (run, extra = {}, g = false) => { google += g; try { (await run()).forEach(x => ris.push({ ...x, ...extra })); risposte++; googleOk += g; } catch (e) { if (e && e.code === "google-giorno") limite = true; } if (gen !== dataGen) return; novita.fatte++; const el = $(".nov-conto"); if (el) el.textContent = contoNovita(); await pausa(); };
    try {
      for (const a of gusti.autori) {
        if (gen !== dataGen) return;
        await prova(() => appleSearch(a.nome, 25));
        await prova(() => googleSearch(`inauthor:"${a.nome}"`, { max: 20, newest: true, italian: LINGUA === "it" }), {}, true);
      }
      for (const g of gusti.generi) {
        if (gen !== dataGen) return;
        await prova(() => googleSearch(`subject:"${g.nome}"`, { max: 20, newest: true, italian: LINGUA === "it" }), { genere: g.nome }, true);
        await prova(() => openLibrarySearch("subject:" + g.nome.toLowerCase(), "", 20).then(l => l.map(x => ({ ...x, lang: x.lang || olLingua(x.lingue) }))), { genere: g.nome });
      }
      if (!risposte) novita.senzaRisposta = true;
      if (gen !== dataGen || !risposte) return; // nessuna fonte ha risposto: si tengono le novità di prima e si riprova alla prossima apertura
      const oggi = today(), out = novitaDa(ris, conScartati(), oggi, LINGUA, gusti), da = addDays(oggi, -90);
      // Le uscite restano 90 giorni, ma solo se trovate con le stesse regole: quelle di regole vecchie non sono state ricontrollate (v86).
      const tieni = (nuovi, vecchi) => { const ids = new Set(nuovi.map(x => x.id)); return nuovi.concat((n.motore >= NOV_USCITE ? vecchi : []).filter(x => x && !ids.has(x.id) && x.uscita >= da)); };
      novita.provati.clear(); // libri nuovi: di nuovo i loro dettagli
      scriviNovita({ ...n, motore: NOV_MOTORE, ultimoGiro: Date.now(), proposte: out.proposte, riserva: out.riserva, googleGiu: limite || (google > 0 && !googleOk), googleLimite: limite, uscite: tieni(out.uscite, n.uscite), originali: tieni(out.originali, n.originali).slice(0, 6), viste: pulisciViste(n.viste, oggi) });
    } finally {
      if (gen === dataGen) { // dopo «Esci» potrebbe essere già partito il giro del nuovo accesso
        novita.busy = false;
        if (line && /Cerco novità/.test(line.textContent)) line.hidden = true;
        if (state.view === "novita") render();
      }
    }
  }
  window.libreriaNovita = Object.freeze({ giro: giroNovita, leggi: leggiNovita, popup: () => mostraPopupNovita() });
  // «Non mi interessa» (v114): gli scartati valgono come libri che ci sono già, in ogni edizione che `stessoLibro` riconosce.
  let scartiMem = null; // copia della sessione: vale anche se la memoria del dispositivo è piena
  const leggiScartati = () => { if (!scartiMem) { let o = null; try { o = JSON.parse(localStorage.getItem(SCARTI_KEY) || "null"); } catch {} scartiMem = unisciScartati(o, null).tutti; } return scartiMem; };
  const scriviScartati = o => { scartiMem = o; try { localStorage.setItem(SCARTI_KEY, JSON.stringify(o)); } catch {} };
  const scartati = () => Object.entries(leggiScartati()).filter(([, s]) => !s.via).map(([k, s]) => ({ ...s, k })).sort((a, b) => b.at - a.at);
  const conScartati = () => state.books.concat(scartati().map(s => ({ title: s.title, author: s.author, isbn: s.isbn, status: "desiderato" })));
  function segnaScartati(voci) { // [[chiave, voce]]
    const o = { ...leggiScartati() }, ora = Date.now();
    for (const [k, s] of voci) o[k] = { title: s.title, author: s.author || "", isbn: parseIsbn(s.isbn) || "", via: s.via ? 1 : 0, at: Math.max(ora, ((o[k] && o[k].at) || 0) + 1) };
    scriviScartati(unisciScartati(o, null).tutti);
    render(); aggiornaPallinoNovita();
    voci.forEach(([k]) => cloudHook("scartati", k));
  }
  function scartaNovita(id) {
    const x = tutteNovita(leggiNovita()).find(y => y && y.id === id); if (!x) return;
    const posto = [...document.querySelectorAll("#main [data-no]")].findIndex(b => b.dataset.no === id);
    segnaScartati([[idNovita(x), x]]);
    const no = document.querySelectorAll("#main [data-no]"), vicino = no[Math.min(posto, no.length - 1)];
    if (posto >= 0 && vicino) vicino.focus({ preventScroll: true });
    toast("Non te lo propongo più", { label: "Annulla", run: () => rimettiNovita(idNovita(x)) });
  }
  function rimettiNovita(k) { // toglie anche le altre edizioni scartate dello stesso libro, che lo terrebbero nascosto
    const s = leggiScartati()[k]; if (!s) return;
    segnaScartati(scartati().filter(y => y.k === k || stessoLibro(y, s)).map(y => [y.k, { ...y, via: 1 }]));
  }
  // Un libro delle novità è già in libreria, nei desideri o tra gli scartati?
  const giaInLibreria = (x, tutti = conScartati()) => tutti.some(b => stessoLibro(b, x)); // anche con il titolo in due lingue (v85)
  const novitaVisibili = n => {
    const tutti = conScartati();
    const oggi = today(), fut = x => String(x.uscita || "") > oggi; // prima le future (dalla più vicina), poi le recenti (dalla più recente)
    const uscite = n.uscite.filter(x => x && x.title && !giaInLibreria(x, tutti))
      .sort((a, b) => fut(a) !== fut(b) ? (fut(a) ? -1 : 1) : fut(a) ? String(a.uscita).localeCompare(String(b.uscita)) : String(b.uscita).localeCompare(String(a.uscita)));
    const proposte = n.proposte.filter(x => x && x.title && !giaInLibreria(x, tutti));
    for (const x of n.riserva) if (proposte.length < 12 && x && x.title && !giaInLibreria(x, tutti) && !proposte.some(y => y.id === x.id)) proposte.push(x); // v109: posti liberi dalla riserva
    const originali = n.originali.filter(x => x && x.title && !giaInLibreria(x, tutti) && !uscite.some(u => stessoLibro(u, x))).sort((a, b) => String(a.uscita).localeCompare(String(b.uscita)));
    const info = leggiInfo(), ci = l => l.map(x => conInfo(x, info));
    return { uscite: ci(uscite), proposte: ci(proposte), originali: ci(originali) };
  };
  function aggiornaPallinoNovita() {
    const dot = $("#nov-dot"); if (!dot) return;
    const n = leggiNovita(), v = novitaVisibili(n);
    dot.hidden = !(v.uscite.some(x => !n.viste[x.id]) || (v.proposte.length && n.aperta < n.ultimoGiro));
  }
  // Aprire la sezione vuol dire aver visto tutto: niente più pallino né pop-up per queste uscite.
  function segnaNovitaViste() {
    const n = leggiNovita(); let cambiato = n.aperta < n.ultimoGiro;
    n.uscite.forEach(x => { if (x && x.id && !n.viste[x.id]) { n.viste[x.id] = x.uscita || today(); cambiato = true; } });
    if (cambiato) { n.aperta = Date.now(); scriviNovita(n); }
  }
  const migliaia = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, "."); // «1.350» anche con 4 cifre
  const votoTxt = v => v ? `★ ${Number(v.media).toFixed(1).replace(".", ",")} · ${migliaia(v.voti)} voti (${esc(v.fonte)})` : "";
  const azioni = x => `<div class="nov-az"><button class="btn" type="button" data-wish="${esc(x.id)}" aria-label="Metti «${esc(x.title)}» nella lista dei desideri">Lista dei desideri</button><button class="btn ghost nov-no" type="button" data-no="${esc(x.id)}" aria-label="Non mi interessa: «${esc(x.title)}»">Non mi interessa</button></div>`;
  const contoNovita = () => ` ${novita.fatte} di ${novita.totale}`; // non letto da VoiceOver, che lo ripeterebbe a ogni ricerca
  const inCorso = t => `<p class="hint nov-agg" role="status">${t}<span class="nov-conto" aria-hidden="true">${novita.busy ? contoNovita() : ""}</span></p>`;
  function renderNovita() {
    const n = leggiNovita(), v = novitaVisibili(n), oggi = today();
    const votati = state.books.filter(b => b.status === "letto" && Number(b.rating) > 0).length;
    // «Dalla tua libreria» (v109): i seguiti delle serie; la pila dei Da leggere solo se la sezione sarebbe vuota.
    const dl = dallaLibreria(conScartati(), LINGUA), info = leggiInfo();
    const cover = x => coverHTML({ id: x.id, title: x.title, author: x.author, cover: x.cover }, 200);
    // Copertina e titolo aprono la scheda di dettaglio (v87)
    const apre = (x, inner, cls = "nov-open") => `<button class="${cls}" type="button" data-nov="${esc(x.id)}" aria-label="Dettagli di «${esc(x.title)}»">${inner}</button>`;
    const tit = x => apre(x, esc(x.title), "nov-tit");
    const card = x => `<article class="nov-card"${x.gruppo ? ` data-gruppo="${esc(x.gruppo)}"` : ""}>${apre(x, cover(x))}<b>${tit(x)}</b><span>${esc(x.author)}</span>${x.voto ? `<span class="nov-voto">${votoTxt(x.voto)}</span>` : ""}${x.perche ? `<i class="nov-why">${esc(x.perche)}</i>` : ""}${azioni(x)}</article>`;
    const daLibreria = vuota => {
      const seg = dl.seguiti.filter(x => !v.proposte.concat(v.uscite).some(y => stessoLibro(y, x))).map(x => card(conInfo(x, info)));
      const pila = vuota ? dl.pila.map(({ book: b, perche }) => `<article class="nov-card"><button class="nov-open" type="button" data-libro="${esc(b.id)}" aria-label="Apri «${esc(b.title)}»">${coverHTML(b, 200)}</button><b><button class="nov-tit" type="button" data-libro="${esc(b.id)}">${esc(b.title)}</button></b><span>${esc(b.author || "")}</span><i class="nov-why">${esc(perche)}</i></article>`) : [];
      const gruppo = (titolo, l, nota = "") => l.length ? `<section class="nov-lib"><h3>${titolo}</h3>${nota}<div class="nov-grid">${l.join("")}</div></section>` : "";
      // v114: la pila ha un titolo suo, per non scambiarla per una proposta di libri già in libreria
      return gruppo("Dalla tua libreria", seg) + gruppo("Intanto, dalla tua pila", pila, `<p class="hint">${n.ultimoGiro && !novita.busy ? "Le novità sono finite: ecco qualche libro che hai già." : "Libri che hai già tra i Da leggere."}</p>`);
    };
    const sc = scartati(), scarti = sc.length ? `<details class="nov-scarti"${novita.scartiAperti ? " open" : ""}><summary>Libri scartati (${sc.length})</summary><p class="hint">Non te li propongo più. Se li rimetti, possono tornare tra le novità.</p><ul>${sc.map(s => `<li><div class="nov-t"><b>${esc(s.title)}</b><span>${esc(s.author)}</span></div><button class="btn" type="button" data-rimetti="${esc(s.k)}" aria-label="Rimetti «${esc(s.title)}»">Rimetti</button></li>`).join("")}</ul></details>` : "";
    const msg = t => `<section class="nov"><h2 class="nov-h">Novità per te</h2>${/^</.test(t) ? t : `<p class="hint">${t}</p>`}${daLibreria(true)}${scarti}</section>`;
    if (votati < 3) return msg("Dai qualche voto ai libri che hai letto: le proposte partono da lì.");
    if (!n.ultimoGiro) return msg(novita.busy ? inCorso("Sto cercando le novità per te…") + `<p class="hint">Può volerci qualche minuto: tieni aperta l'app.</p>` : novita.senzaRisposta ? "Le fonti dei libri non hanno risposto. Riprovo la prossima volta che apri l'app." : "Le novità arrivano quando sei online: le cerco una volta a settimana.");
    const giorni = Math.max(0, Math.ceil((n.ultimoGiro + giorniNovita(n) * 864e5 - Date.now()) / 864e5));
    const quando = x => x.uscita ? (x.uscita > oggi ? "esce il " : "uscito il ") + dataBreve(x.uscita, oggi) : "";
    const mini0 = x => x.cover ? cover(x) : `<div class="cover nov-nocover" style="background:${colorOf(x)}" aria-hidden="true"></div>`; // 56 px: niente scritte
    const mini = x => apre(x, mini0(x));
    const uscite = v.uscite.length ? `<h3>Uscite dei tuoi autori</h3><ul class="nov-out">${v.uscite.map(x => `<li>${mini(x)}<div class="nov-t"><b>${tit(x)}</b><span>${esc(x.author)}</span><span class="nov-when">${quando(x)}</span>${x.voto ? `<span class="nov-voto">${votoTxt(x.voto)}</span>` : ""}</div>${azioni(x)}</li>`).join("")}</ul>` : "";
    const GRUPPI = [["autori", "Dai tuoi autori"], ["generi", "Dai tuoi generi"], ["scoperta", "Da scoprire"]];
    const grp = GRUPPI.map(([g, t]) => [t, v.proposte.filter(x => x.gruppo === g)]).filter(([, l]) => l.length);
    const senza = v.proposte.filter(x => !GRUPPI.some(([g]) => g === x.gruppo)); // memorie della v84, senza gruppo
    const proposte = v.proposte.length ? `<h3>Proposte per te</h3>${grp.map(([t, l]) => `<h4>${t}</h4><div class="nov-grid">${l.map(card).join("")}</div>`).join("")}${senza.length ? `<div class="nov-grid">${senza.map(card).join("")}</div>` : ""}` : "";
    const originali = v.originali.length ? `<section class="nov-orig"><h3>In lingua originale</h3><p class="hint">Non ancora uscite in italiano.</p><ul class="nov-out">${v.originali.map(x => `<li>${mini(x)}<div class="nov-t"><b>${tit(x)}</b><span>${esc(x.author)}</span><span class="nov-when">${quando(x)}</span></div>${azioni(x)}</li>`).join("")}</ul></section>` : "";
    const libreria = daLibreria(!uscite && !proposte && !originali);
    const nulla = !uscite && !proposte && !originali && !libreria ? `<p class="hint">Per questa settimana niente di nuovo: riprovo tra ${giorni} ${giorni === 1 ? "giorno" : "giorni"}.</p>` : "";
    const fonte = n.googleGiu ? `<p class="hint nov-fonte">${n.googleLimite ? "Google Books ha raggiunto il limite giornaliero di ricerche" : "Questa settimana Google Books non ha risposto"}: le proposte sono meno del solito.${novita.busy ? "" : " Riprovo domani."}</p>` : "";
    const dAgg = new Date(n.ultimoGiro), dataAgg = `${dAgg.getDate()} ${MONTHS[dAgg.getMonth()]}`;
    const agg = novita.busy || (n.motore < NOV_MOTORE && navigator.onLine) ? inCorso("Aggiorno le novità…") : "";
    return `<section class="nov"><h2 class="nov-h">Novità per te</h2>${agg}${fonte}${uscite}${proposte}${libreria}${originali}${nulla}<p class="hint nov-foot">Aggiornate il ${dataAgg} · ${giorni ? `le prossime tra ${giorni} ${giorni === 1 ? "giorno" : "giorni"}` : "le prossime alla prossima apertura"}</p>${scarti}</section>`;
  }
  // Pop-up all'apertura (v84): uscite non viste di autori che hai letto, una volta per libro; mai sopra un'altra scheda.
  function mostraPopupNovita() {
    if (sheetOpen() || $("#porta")) return; // aspetta l'apertura successiva (e mai sopra la porta d'ingresso, v94)
    const n = leggiNovita(), oggi = today();
    const nuove = novitaVisibili(n).uscite.filter(x => x.autoreLetto && !n.viste[x.id] && !n.mostrate[x.id]);
    if (!nuove.length) return;
    const x = nuove[0], k = nuove.length - 1;
    nuove.forEach(y => { n.mostrate[y.id] = y.uscita || oggi; n.viste[y.id] = y.uscita || oggi; });
    scriviNovita(n);
    const quando = x.uscita ? (x.uscita > oggi ? "esce il " : "uscito il ") + dataBreve(x.uscita, oggi) : "";
    const sheet = openSheet(`<div class="nov-pop"><h2>Nuovo di ${esc(nomeAutore(x.author))}</h2>
      <p class="sub">«${esc(x.title)}»${quando ? ", " + quando : ""}${k ? (k === 1 ? " · e un'altra uscita" : ` · e altre ${k} uscite`) : ""}</p>
      <div class="actions"><button class="btn primary" type="button" data-pop="wish">Lista dei desideri</button><button class="btn" type="button" data-pop="vedi">Vedi le novità</button><button class="btn ghost" type="button" data-pop="chiudi">Chiudi</button></div></div>`);
    $('[data-pop="wish"]', sheet).onclick = () => { closeSheet(); aggiungiDesiderio(x.id); };
    $('[data-pop="vedi"]', sheet).onclick = () => { closeSheet(); setView("novita"); };
    $('[data-pop="chiudi"]', sheet).onclick = () => closeSheet();
  }
  const tutteNovita = n => { const info = leggiInfo(); return n.uscite.concat(n.proposte, n.originali, n.riserva, dallaLibreria(state.books, LINGUA).seguiti).map(x => conInfo(x, info)); };
  // Scheda di dettaglio di una novità (v87): solo lettura, dai dati già salvati dal giro (anche offline).
  function apriDettaglioNovita(id) {
    const n = leggiNovita(), x = tutteNovita(n).find(y => y && y.id === id); if (!x) return;
    const oggi = today();
    const quando = x.uscita ? (x.uscita > oggi ? "Esce il " : "Uscito il ") + dataBreve(x.uscita, oggi) : x.year ? "Pubblicato nel " + x.year : "";
    const dati = [quando, x.pages ? x.pages + " pagine" : "", x.genere || ""].filter(Boolean).map(esc).join(" · ");
    const sheet = openSheet(`<div class="nov-det">
      <div class="nov-det-top">${coverHTML({ id: x.id, title: x.title, author: x.author, cover: x.cover }, 300)}<div><h2>${esc(x.title)}</h2><p class="sub">${esc(x.author)}</p>
      ${dati ? `<p class="nov-det-dati">${dati}</p>` : ""}${x.voto ? `<p class="nov-voto">${votoTxt(x.voto)}</p>` : ""}</div></div>
      ${x.perche ? `<p class="nov-why">${esc(x.perche)}</p>` : ""}
      ${x.synopsis ? `<section><h3>Trama</h3><p class="synopsis">${esc(x.synopsis)}</p></section>` : ""}
      ${x.isbn ? `<p class="hint">ISBN ${esc(x.isbn)}</p>` : ""}
      <div class="actions"><button class="btn primary" type="button" data-det="wish">Lista dei desideri</button><button class="btn" type="button" data-det="no">Non mi interessa</button><button class="btn ghost" type="button" data-det="chiudi">Chiudi</button></div></div>`);
    $('[data-det="wish"]', sheet).onclick = () => { closeSheet(); aggiungiDesiderio(x.id); };
    $('[data-det="no"]', sheet).onclick = () => { closeSheet(); scartaNovita(x.id); };
    $('[data-det="chiudi"]', sheet).onclick = () => closeSheet();
  }
  // «Lista dei desideri» da una novità: il libro entra completo e sparisce dalla sezione; «Annulla» lo toglie.
  function aggiungiDesiderio(id) {
    const n = leggiNovita(), x = tutteNovita(n).find(y => y && y.id === id); if (!x) return;
    const nb = salvaLibro({ title: x.title, author: x.author, series: x.series || undefined, seriesNo: x.seriesNo || undefined, isbn: x.isbn || undefined, cover: x.cover || undefined, year: x.year || undefined, pages: x.pages || undefined, synopsis: x.synopsis || undefined, status: "desiderato", rating: 0 });
    seriesLater(nb.id);
    toast("Nella lista dei desideri", { label: "Annulla", run: () => removeBook(nb.id) });
  }

  function removeBook(id) {
    const t = getTombs(); t[id] = Date.now(); setTombs(t);
    state.books = state.books.filter(x => x.id !== id); schedulePersist(); render(); cloudHook("removed", id);
  }
  // v102: «Libro eliminato» con «Annulla»: il libro torna com'era (stesso id, foto del dorso compresa) e il cloud lo riceve di nuovo.
  function eliminaConAnnulla(id) {
    const copia = state.books.find(x => x.id === id); if (!copia) return;
    removeBook(id);
    toast("Libro eliminato", { label: "Annulla", run: () => {
      if (state.books.some(x => x.id === id)) return;
      const t = getTombs(); delete t[id]; setTombs(t);
      state.books.push({ ...copia, updated: Date.now() }); schedulePersist(); render(); cloudHook("changed", id);
      toast("Libro ripristinato");
    } });
  }

  /* ---------- copie prima delle operazioni su molti libri (IndexedDB) ---------- */
  // Ogni copia: { id = at (ms), at, label, books } senza le foto dei dorsi; si tengono le ultime 3.
  async function copies(mode, fn) {
    const db = await new Promise((res, rej) => {
      const r = indexedDB.open("libreria-copie", 1);
      // su WebKit l'apertura a volte non risponde: meglio nessuna copia che un import bloccato
      let late = false;
      const t = setTimeout(() => { late = true; rej(new Error("timeout")); }, 1500);
      r.onupgradeneeded = () => r.result.createObjectStore("copie", { keyPath: "id" });
      r.onsuccess = () => { clearTimeout(t); if (late) r.result.close(); else res(r.result); }; // aperto in ritardo: lo chiudo
      r.onerror = r.onblocked = () => { clearTimeout(t); rej(r.error); };
    });
    return new Promise((res, rej) => {
      const t = db.transaction("copie", mode), q = fn(t.objectStore("copie"));
      t.oncomplete = () => { db.close(); res(q && q.result); };
      t.onerror = t.onabort = () => { db.close(); rej(t.error); };
    });
  }
  let lastCopy = 0;
  // Non blocca mai l'operazione: se IndexedDB manca o fallisce restituisce false.
  async function snapshot(label) {
    try {
      const at = lastCopy = Math.max(Date.now(), lastCopy + 1);
      const books = state.books.map(b => { const c = { ...clean(b), id: b.id }; delete c.spine; delete c.spineRatio; delete c.spineAt; return c; });
      await copies("readwrite", s => { s.put({ id: at, at, label, books }); const k = s.getAllKeys(); k.onsuccess = () => k.result.slice(0, -3).forEach(x => s.delete(x)); });
      return true;
    } catch { return false; }
  }
  const listSnapshots = async () => ((await copies("readonly", s => s.getAll())) || []).reverse().map(c => ({ id: c.id, at: c.at, label: c.label, count: c.books.length, ids: c.books.map(b => b.id) }));
  const when = at => { const d = new Date(at), z = n => String(n).padStart(2, "0"); return `${z(d.getDate())}/${z(d.getMonth() + 1)} alle ${z(d.getHours())}:${z(d.getMinutes())}`; };
  async function restoreSnapshot(id) {
    let c; try { c = await copies("readonly", s => s.get(id)); } catch {}
    if (!c) return false; // letta prima della nuova copia: con 3 copie quella nuova cancellerebbe la più vecchia
    fermaLavori(); // «Completa autori e copertine» e la ricerca delle copertine riempirebbero di nuovo i libri
    await snapshot("Prima del ripristino");
    const now = Date.now(), cur = new Map(state.books.map(b => [b.id, b])), keep = new Set(c.books.map(b => b.id)), t = getTombs();
    const gone = state.books.filter(b => !keep.has(b.id)).map(b => b.id);
    gone.forEach(x => { t[x] = now; }); keep.forEach(x => delete t[x]); setTombs(t); // come removeBook, ma con un solo render
    state.books = c.books.map(b => {
      // Unica scrittura fuori da salvaLibro, di proposito: la copia torna com'era (solo clean, niente regole della lettura).
      const o = cur.get(b.id) || {}, nb = { ...clean(b), id: b.id, updated: now };
      for (const k of ["spine", "spineRatio", "spineAt"]) if (o[k]) nb[k] = o[k];
      return nb;
    });
    schedulePersist(); render();
    gone.forEach(x => cloudHook("removed", x)); keep.forEach(x => cloudHook("changed", x));
    toast("Libreria riportata al " + when(c.at));
    return true;
  }

  /* ---------- Google Books / Open Library ---------- */
  function normVolume(v) {
    const i = v.volumeInfo || {};
    const ids = i.industryIdentifiers || [];
    const isbn = (ids.find(x => x.type === "ISBN_13") || ids.find(x => x.type === "ISBN_10") || {}).identifier || "";
    let cover = (i.imageLinks && (i.imageLinks.thumbnail || i.imageLinks.smallThumbnail)) || "";
    if (cover) cover = cover.replace(/^http:/, "https:").replace("&edge=curl", "");
    if (!cover && isbn) cover = `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg?default=false`;
    const cat = (i.categories || [])[0] || "";
    const desc = String(i.description || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    return {
      title: [i.title, i.subtitle && i.subtitle.length < 40 ? i.subtitle : ""].filter(Boolean).join(". "),
      author: (i.authors || []).join(", "),
      edYear: yearOf(i.publishedDate || ""),
      pages: i.pageCount || undefined,
      genre: GENRES_EN[cat] || (cat && !/fiction|general/i.test(cat) ? cat : ""),
      synopsis: desc.length > 420 ? desc.slice(0, 400).replace(/\s\S*$/, "") + "…" : desc,
      isbn, cover, lang: i.language || "", ita: i.language === "it",
      uscita: /^\d{4}-\d{2}-\d{2}$/.test(i.publishedDate || "") ? i.publishedDate : "", // per le novità (v84)
      voti: i.ratingsCount ? [{ media: i.averageRating, voti: i.ratingsCount, fonte: "Google Books" }] : []
    };
  }
  // --- fonte 1: Google Books ---
  // Il messaggio con cui Google spiega l'errore (per capire la causa).
  async function googleMsg(r) { try { const j = await r.json(); return j && j.error ? j.error.message : ""; } catch { return ""; } }
  // Google ha rifiutato (429, 403) o è giù (503): quanto aspettare prima di richiederlo. `nostra`: richiesta fatta con la chiave
  // (senza, la quota è comune a tutti e non dice niente della nostra). `guasto`: veniva da un 503, quindi il rifiuto è passeggero.
  function fermaGoogle(status, msg = "", { nostra = true, guasto = false } = {}) {
    const limite = nostra && status !== 503 ? limiteGoogle(msg) : "";
    const until = limite === "giorno" ? ripartenzaGoogle() : Date.now() + (limite === "minuto" ? 60e3 : status === 503 || guasto ? 5 * 60e3 : 864e5);
    state.googleDown = { code: limite === "giorno" ? limite : status, until };
    return { code: "google-" + state.googleDown.code, msg };
  }
  // Da aggiungere ai messaggi delle ricerche finché dura il limite del giorno.
  const notaLimite = () => state.googleDown && state.googleDown.code === "giorno" && Date.now() < state.googleDown.until ? ` ${limiteTesto()}.` : "";
  const contaErrori = errs => Object.entries(errs).filter(([k]) => k !== "google-giorno").map(([k, n]) => `${k} ×${n}`).join(", ");
  async function googleSearch(q, { italian = true, max = 12, rounds, onTry, newest = false } = {}) {
    if (/^isbn:/.test(q)) return googleIsbn(q.slice(5), { max, rounds, onTry });
    if (state.googleDown && Date.now() < state.googleDown.until) throw { code: "google-" + state.googleDown.code };
    const url = "https://www.googleapis.com/books/v1/volumes?key=" + GBOOKS_KEY + "&printType=books&maxResults=" + max +
      (italian ? "&langRestrict=it" : "") + (newest ? "&orderBy=newest" : "") + "&q=" + encodeURIComponent(q);
    let r;
    try { r = await fetchT(url); } catch { throw { code: "google-rete" }; }
    let nostra = true, guasto = false;
    // 503 passeggero: riprovo con la chiave dopo una pausa, poi senza (la quota senza chiave è comune a tutti e quasi sempre finita)
    for (const u of [url, url.replace("key=" + GBOOKS_KEY + "&", "")]) {
      if (r.status !== 503) break;
      guasto = true; nostra = u === url; await sleep(1200);
      try { r = await fetchT(u); } catch { throw { code: "google-rete" }; }
    }
    if (r.status === 429 || r.status === 403 || r.status === 503) throw fermaGoogle(r.status, await googleMsg(r), { nostra, guasto });
    if (!r.ok) throw { code: "google-" + r.status, msg: await googleMsg(r) };
    const j = await r.json();
    return (j.items || []).map(normVolume).filter(x => x.title);
  }
  // ISBN su Google: per lo stesso ISBN Google risponde a caso con il libro, con «0 risultati» o con un 503 (misurato
  // sull'iPhone di Diego). Quindi giri di tre richieste in parallelo (ISBN-13, ISBN-10, ISBN-13), distanziati sempre di più
  // (i disturbi di Google durano qualche secondo), fino a `rounds` giri: vince la prima con risultati; 0, 503 e il limite
  // al minuto si ritentano; quota del giorno o chiave rifiutata fermano tutto come nelle altre ricerche.
  // Ogni richiesta ha un quotaUser diverso (parametro standard di Google): l'indirizzo cambia e nessuna cache ripete lo «0».
  const ISBN_WAIT = [0, 800, 1500, 2500, 4000];
  async function googleIsbn(i, { max = 12, rounds = ISBN_WAIT.length, onTry } = {}) { // rounds: 2 nei completamenti in sottofondo (meno richieste)
    if (state.googleDown && Date.now() < state.googleDown.until) throw { code: "google-" + state.googleDown.code };
    const alt = i.length === 13 ? isbn10From13(i) : isbn13From10(i), forms = [i, alt || i, i];
    const url = f => "https://www.googleapis.com/books/v1/volumes?key=" + GBOOKS_KEY + "&printType=books&maxResults=" + max +
      "&quotaUser=ml" + Math.random().toString(36).slice(2, 10) + "&q=" + encodeURIComponent("isbn:" + f);
    const one = f => fetchT(url(f), { cache: "no-store" }).then(async r => {
      if (r.ok) return { r, j: await r.json().catch(() => null) };
      return { r, msg: r.status === 429 || r.status === 403 ? await googleMsg(r) : "" };
    }, () => ({}));
    let answered = false, lastBad = null;
    for (let k = 0; k < rounds; k++) {
      if (k) { if (onTry) onTry(k + 1, rounds); await sleep(ISBN_WAIT[k] || 4000); }
      const res = await Promise.all(forms.map(one));
      const hit = res.find(x => x.j && (x.j.items || []).length);
      if (hit) return hit.j.items.map(normVolume).filter(x => x.title);
      const stop = res.find(x => x.r && (x.r.status === 403 || (x.r.status === 429 && !/minute/i.test(x.msg))));
      if (stop) throw fermaGoogle(stop.r.status, stop.msg);
      if (res.some(x => x.j)) answered = true;
      lastBad = res.find(x => x.r && !x.r.ok) || lastBad;
    }
    if (answered) return []; // Google ha risposto (anche solo una volta) senza il libro
    if (lastBad && (lastBad.r.status === 503 || lastBad.r.status === 429)) throw fermaGoogle(lastBad.r.status, lastBad.msg);
    throw { code: lastBad ? "google-" + lastBad.r.status : "google-rete" };
  }

  // --- fonte 2: Apple Books (negozio italiano, via JSONP) ---
  let jsonpN = 0;
  // Ogni richiesta ha un tempo massimo: su iPhone una risposta può non arrivare mai (cambio di rete, app in pausa).
  function fetchT(url, opts = {}) {
    const c = new AbortController(), t = setTimeout(() => c.abort(), window.libreriaNetMs || 20000);
    return fetch(url, { ...opts, signal: c.signal }).finally(() => clearTimeout(t));
  }
  function jsonp(url, ms = 8000) {
    return new Promise((resolve, reject) => {
      const cb = "__mlcb" + (++jsonpN) + "_" + Date.now();
      const s = document.createElement("script");
      const done = (fn, v) => { clearTimeout(t); delete window[cb]; s.remove(); fn(v); };
      const t = setTimeout(() => done(reject, { code: "apple-timeout" }), ms);
      window[cb] = data => done(resolve, data);
      s.onerror = () => done(reject, { code: "apple-rete" });
      s.src = url + (url.includes("?") ? "&" : "?") + "callback=" + cb;
      document.head.append(s);
    });
  }
  async function appleSearch(term, max = 10) {
    const isbn = parseIsbn(term); // per un ISBN c'è la ricerca apposita (lookup), più precisa del testo libero
    const j = await jsonp(isbn ? "https://itunes.apple.com/lookup?country=it&isbn=" + (isbn.length === 10 ? isbn13From10(isbn) : isbn)
      : "https://itunes.apple.com/search?media=ebook&entity=ebook&country=it&lang=it_it&limit=" + max + "&term=" + encodeURIComponent(term));
    return (j.results || []).map(r => ({
      title: r.trackName || "", author: r.artistName || "",
      edYear: yearOf(r.releaseDate || ""), pages: undefined,
      genre: (r.genres || []).find(g => !/^(Libri|Books)$/i.test(g)) || "",
      synopsis: String(r.description || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 400),
      isbn: isbn || "", lang: "", ita: true,
      cover: r.artworkUrl100 ? r.artworkUrl100.replace(/\/\d+x\d+bb\./, "/600x900bb.") : "",
      uscita: String(r.releaseDate || "").slice(0, 10), // per le novità (v84)
      voti: r.userRatingCount ? [{ media: r.averageUserRating, voti: r.userRatingCount, fonte: "Apple Books" }] : []
    })).filter(x => x.title);
  }

  // --- fonte 3: Open Library ---
  async function openLibrarySearch(title, author, max = 8) {
    const byIsbn = /^isbn:/.test(title), bySubject = /^subject:/.test(title); // subject: per le novità (v84)
    const url = "https://openlibrary.org/search.json?limit=" + max + "&fields=title,author_name,first_publish_year,number_of_pages_median,cover_i,isbn,language,ratings_average,ratings_count" +
      (byIsbn ? "&isbn=" + encodeURIComponent(title.slice(5)) : bySubject ? "&sort=new&subject=" + encodeURIComponent(title.slice(8)) : "&title=" + encodeURIComponent(title) + (author ? "&author=" + encodeURIComponent(author) : ""));
    let r;
    try { r = await fetchT(url); } catch { throw { code: "openlibrary-rete" }; }
    if (!r.ok) throw { code: "openlibrary-" + r.status };
    const j = await r.json();
    return (j.docs || []).map(d => ({
      title: d.title || "", author: (d.author_name || []).join(", "),
      edYear: d.first_publish_year, pages: d.number_of_pages_median, genre: "", synopsis: "",
      isbn: (d.isbn || [])[0] || "", lang: "", ita: (d.language || []).includes("ita"),
      cover: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-L.jpg` : "",
      voti: d.ratings_count ? [{ media: d.ratings_average, voti: d.ratings_count, fonte: "Open Library" }] : [],
      lingue: d.language || [] // codici delle lingue, per le novità (v84); lang resta vuoto come prima per non cambiare le altre ricerche
    })).filter(x => x.title);
  }

  // <regole>
  const norm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
  // </regole>
  function sameAuthor(a, b) {
    const la = norm(a).split(" ").pop(), lb = norm(b);
    return !la || lb.includes(la);
  }

  // Ricerca per il campo "Cerca il libro": prova le fonti in ordine e unisce i risultati.
  // --- fonte 4: Wikidata (solo per ISBN: gratuita, senza chiave, risposte in JSON) ---
  async function wikidataSearch(isbn) {
    return (await wdSparql(`SELECT ?edLabel ?authorLabel ?date ?pages WHERE { ${wdIsbn(isbn)}
OPTIONAL { ?ed wdt:P50 ?author. } OPTIONAL { ?ed wdt:P577 ?date. } OPTIONAL { ?ed wdt:P1104 ?pages. }
SERVICE wikibase:label { bd:serviceParam wikibase:language "it,en". } } LIMIT 5`)).map(b => ({
      title: wv(b.edLabel) || "", author: wv(b.authorLabel) || "",
      edYear: b.date ? yearOf(b.date.value) : undefined, pages: b.pages ? Number(b.pages.value) || undefined : undefined,
      genre: "", synopsis: "", isbn, lang: "", ita: false, cover: ""
    })).filter(x => x.title);
  }
  // <regole>
  // ISBN con i trattini, in ogni divisione (come su Wikidata).
  const wdIsbn = isbn => { isbn = isbn.toUpperCase(); const i13 = isbn.length === 13 ? isbn : isbn13From10(isbn), i10 = isbn.length === 10 ? isbn : isbn10From13(isbn), o = [];
    for (const [p, s] of [[i13.slice(0, 3) + "-", i13.slice(3)], ["", i10]]) if (s) for (let i = 1; i < 6; i++) for (let j = i + 1; j < 9; j++) o.push(`"${p}${s.slice(0, i)}-${s.slice(i, j)}-${s.slice(j, 9)}-${s[9]}"`);
    return `VALUES ?i { ${o.join(" ")} } ?ed wdt:P212|wdt:P957 ?i.`; };
  // Conversione tra ISBN-10 e ISBN-13 (stessa cifra di controllo ISBN-10 e EAN-13).
  const isbn13From10 = i => { const core = "978" + i.slice(0, 9); const s = [...core].reduce((t, c, k) => t + Number(c) * (k % 2 ? 3 : 1), 0); return core + ((10 - (s % 10)) % 10); };
  const isbn10From13 = i => { if (!i.startsWith("978")) return ""; const core = i.slice(3, 12); const s = [...core].reduce((t, c, k) => t + Number(c) * (10 - k), 0); const c = (11 - (s % 11)) % 11; return core + (c === 10 ? "X" : String(c)); };
  // ISBN scritto in qualunque modo (spazi, trattini, prefisso «ISBN», X finale): il codice pulito, altrimenti "".
  const parseIsbn = s => { const c = String(s || "").replace(/^\s*ISBN[:\s-]*/i, "").replace(/[\s-]/g, "").toUpperCase(); return /^(\d{9}[\dX]|\d{13})$/.test(c) ? c : ""; };
  // </regole>
  // Salute delle fonti (v78). Wikidata: dopo due errori 429/503 di fila dello stesso servizio (interrogazioni o ricerca
  // degli autori: sono due servizi diversi) va in pausa per 5 minuti in tutta l'app: Cerca le serie, Completa autori e
  // copertine, Aggiorna informazioni, Nuovo libro. Durante la pausa l'errore è lo stesso che l'ha causata, come per Google.
  // Google ha la sua pausa (state.googleDown); «Verifica ricerche» toglie entrambe.
  const PAUSA_FONTE = 5 * 60e3;
  const salute = { wikidata: { errori: { query: 0, api: 0 }, primo: { query: 0, api: 0 }, pausaFino: 0, codice: 503 } };
  const fonti = {
    inPausa: nome => Date.now() < salute[nome].pausaFino,
    stato: nome => ({ pausaFino: salute[nome].pausaFino, codice: salute[nome].codice, errori: { ...salute[nome].errori } }),
    riprova: nome => { const x = salute[nome]; x.pausaFino = 0; Object.keys(x.errori).forEach(k => { x.errori[k] = 0; }); },
  };
  window.libreriaFonti = Object.freeze({ stato: fonti.stato, riprova: fonti.riprova });
  async function wdGet(url) {
    const w = salute.wikidata, srv = /query\.wikidata\.org/.test(url) ? "query" : "api";
    if (fonti.inPausa("wikidata")) throw { code: "wikidata-" + w.codice };
    let r;
    try { r = await fetchT(url, { headers: { Accept: "application/sparql-results+json, application/json" } }); } catch { throw { code: "wikidata-rete" }; }
    if (r.status === 429 || r.status === 503) { // «di fila»: entro 2 minuti dal primo errore e senza altre risposte in mezzo
      if (!w.errori[srv] || Date.now() - w.primo[srv] > 2 * 60e3) { w.errori[srv] = 0; w.primo[srv] = Date.now(); }
      if (++w.errori[srv] >= 2) { w.pausaFino = Date.now() + PAUSA_FONTE; w.codice = r.status; w.errori[srv] = 0; }
      throw { code: "wikidata-" + r.status };
    }
    w.errori[srv] = 0; // qualunque altra risposta interrompe la serie di errori
    if (!r.ok) throw { code: "wikidata-" + r.status };
    return r.json();
  }
  const wdSparql = q => wdGet("https://query.wikidata.org/sparql?format=json&query=" + encodeURIComponent(q)).then(j => j.results.bindings || []);
  const wv = x => x && !/^Q\d+$/.test(x.value) ? x.value : undefined; // niente codici Q
  // Serie in due passi (una sola interrogazione con etichette e GROUP BY va oltre i 30 s di Wikidata):
  // C1 = opere e dichiarazioni di serie (ordine dei join fissato), C2 = etichette degli elementi trovati.
  const WDL = `"it","en","mul","fr","de","es","pt","nl","sv","da","nb","fi","pl","cs"`;
  const qid = x => { const m = x && /\/(Q\d+)$/.exec(x.value); return m ? m[1] : ""; };
  const wdSer = `?st a wikibase:BestRank. ?st ps:P179 ?ser.
OPTIONAL { ?st pq:P1545 ?no } OPTIONAL { ?st pq:P156 ?nx } OPTIONAL { ?work wdt:P1545 ?n2 } OPTIONAL { ?work wdt:P156 ?x2 }`;
  // Etichette (tutte le lingue di WDL) per gli elementi: Map Q → [[testo, lingua], ...].
  async function wdLabels(ids) {
    const m = new Map();
    for (let i = 0; i < ids.length; i += 300) {
      for (const r of await wdSparql(`SELECT ?x ?nm (LANG(?nm) AS ?lg) WHERE { VALUES ?x { ${ids.slice(i, i + 300).map(x => "wd:" + x).join(" ")} } { ?x rdfs:label ?nm } UNION { ?x skos:altLabel ?nm } FILTER(LANG(?nm) IN (${WDL})) }`)) {
        const k = qid(r.x), v = r.nm && r.nm.value; if (!k || !v) continue;
        if (!m.has(k)) m.set(k, []);
        m.get(k).push([v, (r.lg && r.lg.value) || r.nm["xml:lang"] || ""]);
      }
    }
    return m;
  }
  // Righe di C1 → opere { id, ed, names, series, no, it }, una per (opera, dichiarazione); names: con le etichette delle opere.
  async function wdWorks(q, names) {
    const by = new Map();
    for (const r of await wdSparql(q)) {
      const k = r.work.value + " " + (r.st ? r.st.value : ""), o = by.get(k), no = wv(r.no) || wv(r.n2);
      if (!o || (!o.no && no)) by.set(k, { id: r.work.value, ed: r.ed && r.ed.value, w: qid(r.work), ser: qid(r.ser), no, nx: qid(r.nx) || qid(r.x2) });
    }
    const ws = [...by.values()];
    if (!ws.length) return [];
    const ids = [...new Set(ws.flatMap(w => [names ? w.w : "", w.ser, w.nx]).filter(Boolean))];
    const L = ids.length ? await wdLabels(ids) : new Map(), lab = (k, ...lg) => { const l = L.get(k) || []; for (const g of lg) { const x = l.find(y => y[1] === g); if (x) return x[0]; } };
    return ws.map(w => ({ id: w.id, ed: w.ed, names: names ? [...new Set((L.get(w.w) || []).map(x => x[0]))] : [], series: w.ser ? lab(w.ser, "it", "en", "mul") : undefined, serNames: w.ser ? [...new Set((L.get(w.ser) || []).map(x => x[0]))] : [], no: w.no, it: w.nx ? lab(w.nx, "it") : undefined }));
  }
  const isbnWorks = isbn => wdWorks(`SELECT ?ed ?work ?st ?ser ?no ?nx ?n2 ?x2 WHERE { hint:Query hint:optimizer "None".
${wdIsbn(isbn)} OPTIONAL { ?ed wdt:P629 ?w0 } BIND(COALESCE(?w0, ?ed) AS ?work) FILTER NOT EXISTS { ?work wdt:P629 ?e0 }
OPTIONAL { ?work p:P179 ?st. ${wdSer} } } LIMIT 500`, false);
  // Una sola opera: 0 = nessuna, null = più d'una; t = null: senza titolo (ISBN); ser: serie già del libro (preferita).
  const pickWork = (ws, t, ser) => {
    if (t !== null && !String(t || "").trim()) return 0;
    let h = ws.filter(w => w.series && (t === null || w.names.some(n => sameTitle(n, t))));
    const ex = t === null ? [] : h.filter(w => w.names.some(n => titleCore(n) === titleCore(t)));
    if (ex.length) h = ex;
    const same = h.filter(w => ser && seriesKey(w.series) === seriesKey(ser));
    if (same.length) h = same;
    return new Set(h.map(w => w.id)).size > 1 ? null : h.find(w => w.no) || h[0] || 0;
  };
  async function authorWorks(a, cache) {
    const k = seriesKey(a);
    if (!cache.has(k)) {
      const url = "https://www.wikidata.org/w/api.php?action=wbsearchentities&format=json&language=it&uselang=it&type=item&limit=7&origin=*&search=" + encodeURIComponent(a);
      const qs = j => (j.search || []).map(x => x.id).filter(x => /^Q\d+$/.test(x)).slice(0, 3);
      let ids = qs(await wdGet(url));
      if (!ids.length) { await sleep(1500); ids = qs(await wdGet(url)); } // a volte Wikidata rifiuta per un momento: riprovo una volta
      cache.set(k, ids.length ? await wdWorks(`SELECT ?work ?st ?ser ?no ?nx ?n2 ?x2 WHERE { hint:Query hint:optimizer "None".
VALUES ?a { ${ids.map(x => "wd:" + x).join(" ")} } ?work wdt:P50 ?a. ?work p:P179 ?st. ${wdSer}
FILTER NOT EXISTS { ?work wdt:P629 ?e0 } } LIMIT 500`, true) : []);
    }
    return cache.get(k);
  }
  // Titolo originale (Open Library).
  async function olTitle(isbn) {
    try {
      const j = await (await fetchT("https://openlibrary.org/isbn/" + isbn + ".json")).json(), k = j.works && j.works[0] && j.works[0].key;
      return String(j.translation_of || (/^\/works\/OL\d+W$/.test(k) && (await (await fetchT("https://openlibrary.org" + k + ".json")).json()).title) || "");
    } catch { return ""; }
  }
  // Titoli originali dalla ricerca di Open Library per titolo e autore (solo risultati dello stesso autore).
  async function olTitles(t, a) {
    try {
      const j = await (await fetchT("https://openlibrary.org/search.json?limit=3&fields=title,author_name&q=" + encodeURIComponent(t + " " + a))).json(), sn = titleCore(a.split(/\s+/).pop());
      return [...new Set((j.docs || []).filter(d => (d.author_name || []).some(n => titleCore(n).includes(sn))).map(d => String(d.title || "")).filter(x => x && !sameTitle(x, t)))];
    } catch { return []; }
  }
  // Seguito solo con un'edizione italiana.
  async function itEdition(t, a) {
    for (const f of [() => appleSearch(t + " " + a, 5), () => googleSearch(t + " " + a, { max: 5 })]) {
      try { if ((await f()).some(x => sameTitle(x.title, t) && sameAuthor(a, x.author || ""))) return true; } catch {}
    }
    return false;
  }
  // Serie: 1) ISBN, 2) autore, 3) titolo originale.
  async function findSeries(b, cache = new Map()) {
    const isbn = parseIsbn(b.isbn), a = String(b.author || "").split(",")[0].trim();
    let w = 0;
    if (isbn) {
      const ws = await isbnWorks(isbn);
      if (ws.length && !ws.some(x => x.series) && ws.some(x => x.ed && x.ed !== x.id)) return null; // l'ISBN porta a un'opera senza serie
      w = pickWork(ws, null, b.series);
    }
    if (w === 0 && a && b.title) {
      const ws = await authorWorks(a, cache);
      w = pickWork(ws, b.title, b.series);
      if (w === 0 && isbn && ws.length) { const t = await olTitle(isbn); if (t) w = pickWork(ws, t, b.series); }
      if (w === 0 && ws.length) for (const t of await olTitles(b.title, a)) { w = pickWork(ws, t, b.series); if (w !== 0) break; } // senza ISBN (libri Goodreads)
    }
    if (!w) return null;
    const r = { series: w.series };
    if (w.serNames && w.serNames.length) r.names = w.serNames; // la serie in tutte le lingue: per riconoscere il nome già usato in libreria
    if (w.no) r.no = w.no;
    if (w.it && await itEdition(w.it, a)) r.next = w.it;
    return r;
  }
  // Copia con la serie trovata, rispettando seriesManual; onlyNext: solo il seguito (libro che ha già la serie).
  function applySeries(b, r, onlyNext) {
    const o = { ...b }, s = r.series ? seriesName(r.series, r.names || []) : "";
    if (!onlyNext && !b.seriesManual && s) {
      if (seriesKey(s) !== seriesKey(b.series)) { delete o.seriesNo; delete o.seriesNext; }
      o.series = s; if (r.no) o.seriesNo = r.no;
    }
    if (r.next && s && seriesKey(o.series) === seriesKey(s)) o.seriesNext = r.next;
    return o;
  }
  // Salva la serie trovata (un solo salvataggio e un solo cloudHook); true se è cambiato qualcosa.
  function applySeriesTo(b, r, quiet) { // quiet: niente ridisegno completo, lo fa chi chiama alla fine
    const nb = clean(applySeries(b, r, !!b.series)), ob = clean(b); // confronto dopo clean(): un numero che clean() toglie non è un cambio
    if (!SER.some(k => nb[k] !== ob[k])) return false;
    salvaLibro({ ...nb, id: b.id }, { ridisegno: quiet ? "libro" : "auto" }); return true;
  }
  // Nuovo libro: serie in sottofondo.
  function seriesLater(id) {
    const b = state.books.find(x => x.id === id);
    if (b && navigator.onLine) findSeries(b).then(r => {
      const cur = state.books.find(x => x.id === id);
      if (!r || !cur) return;
      const had = !!cur.series; // se trovata adesso, lo dico (il nome è quello già usato in libreria, se c'è)
      const nb = applySeriesTo(cur, r) && !had && state.books.find(x => x.id === id);
      if (nb && nb.series) toast(`«${nb.title}»: serie ${nb.series}${nb.seriesNo ? " · " + nb.seriesNo : ""}`);
    }).catch(() => {});
  }
  async function searchBooks(q, { onTry } = {}) { // onTry(n, tot): Google sta ritentando un ISBN (per la riga di stato)
    const errors = []; let out = [];
    const isbn = parseIsbn(q);
    const google = async () => {
      if (isbn) return googleSearch("isbn:" + isbn, { italian: false, onTry }); // un ISBN identifica già l'edizione
      const it = await googleSearch(q);
      return it.length ? it : googleSearch(q, { italian: false }); // alcune edizioni italiane non hanno la lingua indicata
    };
    const tries = [
      google,
      () => appleSearch(isbn || q),
      () => openLibrarySearch(isbn ? "isbn:" + isbn : q, ""),
      () => (isbn ? wikidataSearch(isbn) : Promise.resolve([]))
    ];
    for (const t of tries) {
      try { out = out.concat(await t()); } catch (e) { errors.push(e && e.code); }
      if (out.filter(x => x.cover).length >= 6) break;
    }
    if (!out.length && errors.length === tries.length) throw { code: errors.join(", ") };
    // Prima le edizioni italiane (l'ordine tra le altre resta quello delle fonti).
    const isIt = x => x.lang === "it" || !!x.ita;
    const res = out.sort((a, b) => (isIt(b) ? 1 : 0) - (isIt(a) ? 1 : 0)).slice(0, 15);
    res.errors = errors.filter(Boolean); // fonti che non hanno risposto: servono a dire la verità quando non si trova nulla
    return res;
  }

  function originalTitle(b) {
    const m = /Titolo originale: (.+?)\.(?:\s|$)/.exec(b.synopsis || "");
    return m && !/nessuna edizione/.test(m[1]) ? m[1] : "";
  }
  // Quanto un risultato sembra l'edizione italiana del libro: titolo italiano uguale, lingua italiana, negozio italiano.
  function itScore(b, x) {
    const t = norm(b.title), xt = norm(x.title), orig = norm(originalTitle(b));
    let sc = 0;
    if (xt && t && (xt === t || xt.startsWith(t + " ") || t.startsWith(xt + " "))) sc += 4;
    else if (xt && t && (xt.includes(t) || t.includes(xt))) sc += 2;
    // Edizione nella lingua del telefono: con la lingua dichiarata (Google) come prima; per Apple e Open Library (v82) solo se
    // anche il titolo corrisponde, così un altro libro dello stesso autore non supera la soglia.
    if (x.lang ? x.lang.slice(0, 2).toLowerCase() === LINGUA : sc > 0 && linguaEdizione(x) === LINGUA) sc += 3;
    if (orig && orig !== t && xt && (xt === orig || xt.startsWith(orig))) sc -= 3;
    if (x.src === "Apple Books") sc += 1;
    return sc;
  }
  async function settle(jobs, errors) {
    const res = await Promise.allSettled(jobs.map(j => j()));
    return res.flatMap(r => {
      if (r.status === "fulfilled") return r.value;
      const code = r.reason && r.reason.code; if (code && errors) errors[code] = (errors[code] || 0) + 1;
      return [];
    });
  }
  const tag = src => list => list.map(x => ({ ...x, src }));
  // Lingua del telefono (prime due lettere, «it» se non si sa): la trama si cerca prima in questa lingua (v80).
  const LINGUA = (() => { try { return String(navigator.language || "it").slice(0, 2).toLowerCase() || "it"; } catch { return "it"; } })();
  // Nuovo libro: se il risultato scelto non ha la trama nella lingua del telefono, la prende da un altro risultato dello stesso libro.
  function conTrama(hit, all) {
    const ok = h => h && h.synopsis && linguaDi(h) === LINGUA;
    if (ok(hit)) return hit;
    const alt = all.find(h => h !== hit && ok(h) && sameTitle(h.title, hit.title) && sameAuthor(hit.author || "", h.author || ""));
    return alt ? { ...hit, synopsis: alt.synopsis } : hit;
  }
  // Cognome del primo autore, per le ricerche («Mario Rossi, Luca Bianchi» → «Rossi»).
  const cognome = a => String(a || "").split(",")[0].trim().split(/\s+/).pop() || "";
  async function findCover(b, errors) {
    const last = cognome(b.author); // con più autori, il primo
    const orig = originalTitle(b);
    const ok = list => list.filter(x => x.cover && sameAuthor(b.author, x.author))
      .map(x => ({ ...x, score: itScore(b, x) })).sort((p, q) => q.score - p.score);
    // 1) edizioni italiane: Apple Books Italia, Google Books in italiano, Open Library con il titolo italiano
    const first = ok(await settle([
      () => appleSearch(`${b.title} ${last}`, 8).then(tag("Apple Books")),
      () => googleSearch(`intitle:"${b.title}"` + (last ? ` inauthor:${last}` : ""), { max: 6 }).then(tag("Google Books")),
      () => openLibrarySearch(b.title, last).then(tag("Open Library"))
    ], errors));
    if (first.length && first[0].score >= 2) return first[0];
    // 2) ripiego: titolo originale
    const second = orig ? ok(await settle([
      () => googleSearch(`intitle:"${orig}"` + (last ? ` inauthor:${last}` : ""), { italian: false, max: 6 }).then(tag("Google Books")),
      () => openLibrarySearch(orig, last).then(tag("Open Library"))
    ], errors)) : [];
    return first[0] || second[0] || null;
  }
  // Copertine alternative per un libro: fino a 6, dalle tre fonti, solo dello stesso autore.
  async function coverCandidates(b) {
    const last = cognome(b.author); // con più autori, il primo
    const orig = originalTitle(b);
    const jobs = [
      appleSearch(`${b.title} ${last}`, 8).then(r => r.map(x => ({ ...x, src: "Apple Books" }))),
      googleSearch(`intitle:"${b.title}"` + (last ? ` inauthor:${last}` : ""), { max: 8 }).then(r => r.map(x => ({ ...x, src: "Google Books" }))),
      openLibrarySearch(b.title, last).then(r => r.map(x => ({ ...x, src: "Open Library" }))),
      orig ? openLibrarySearch(orig, last).then(r => r.map(x => ({ ...x, src: "Open Library" }))) : Promise.resolve([])
    ];
    const all = (await Promise.allSettled(jobs)).flatMap(r => r.status === "fulfilled" ? r.value : []);
    const seen = new Set(), out = [];
    all.filter(x => x.cover && sameAuthor(b.author, x.author))
      .map(x => ({ ...x, score: itScore(b, x) }))
      .sort((p, q) => q.score - p.score)
      .forEach(x => { if (out.length < 6 && !seen.has(x.cover)) { seen.add(x.cover); out.push({ ...x, it: x.score >= 4 || x.lang === "it" }); } });
    return out;
  }

  async function runCoverJob(onProgress, { redo = false } = {}) {
    if (state.coverJob) return;
    if (!navigator.onLine) { toast("Serve una connessione per cercare le copertine."); return; }
    const todo = redo ? state.books.filter(b => !b.coverManual && !b.spine) : state.books.filter(b => !b.cover && !b.noCover);
    if (!todo.length) { toast("Tutti i libri hanno già una copertina."); return; }
    const job = state.coverJob = { done: 0, total: todo.length, found: 0 }, gen = dataGen;
    const errors = {};
    try {
      for (const b of todo) {
        const hit = await findCover(b, errors);
        if (gen !== dataGen) return; // copia ripristinata nel frattempo: niente più modifiche né messaggi
        const cur = state.books.find(x => x.id === b.id);
        if (cur && hit && cur.cover !== hit.cover) {
          salvaLibro({ ...cur, cover: hit.cover, isbn: cur.isbn || hit.isbn, pages: cur.pages || hit.pages }, { ridisegno: "libro" });
          state.coverJob.found++;
        } else if (cur && hit) state.coverJob.found++;
        state.coverJob.done++;
        if (state.coverJob.done % 10 === 0) schedulePersist();
        onProgress && onProgress(state.coverJob);
        await sleep(200);
        if (gen !== dataGen) return;
      }
    } finally {
      if (gen !== dataGen) onProgress && onProgress(null); // fermato dal ripristino: niente salvataggio né messaggio
      else {
        const { found, done } = job; state.coverJob = null;
        persist(); render(); onProgress && onProgress(null);
        const errs = contaErrori(errors);
        toast(`Copertine trovate: ${found} su ${done}.` + (found < done && errs ? ` Errori: ${errs}.` : "") + notaLimite());
      }
    }
  }

  /* ---------- vista ---------- */
  const SHELF_ORDER = { daleggere: ["da-leggere", "in-lettura", "letto", "interrotto", "desiderato"] }; // con "Da leggere prima" cambia anche l'ordine degli scaffali
  const shelfOrder = () => SHELF_ORDER[state.sort] || Object.keys(STATUS);
  function sorted(list) {
    const recenti = (a, b) => (b.finished || b.stopped || b.started || "").localeCompare(a.finished || a.stopped || a.started || "") || (b.added || 0) - (a.added || 0);
    const rank = st => shelfOrder().indexOf(st);
    // Stesso autore: prima le serie (nome, numero), poi gli altri per titolo.
    const no = x => x.seriesNo ? volNo(x) : 1e9;
    const bySeries = (a, b) => (!!b.series - !!a.series) || (a.series ? seriesKey(a.series).localeCompare(seriesKey(b.series), "it") || no(a) - no(b) : 0);
    const by = {
      recenti,
      daleggere: (a, b) => rank(a.status) - rank(b.status) || recenti(a, b),
      autore: (a, b) => (surname3(a.author) + a.author).localeCompare(surname3(b.author) + b.author, "it") || bySeries(a, b) || a.title.localeCompare(b.title, "it"),
      titolo: (a, b) => a.title.localeCompare(b.title, "it"),
      voto: (a, b) => (b.rating || 0) - (a.rating || 0) || a.title.localeCompare(b.title, "it")
    }[state.sort];
    // I libri in lettura vengono sempre per primi, qualunque sia l'ordine scelto.
    return [...list].sort((a, b) => (b.status === "in-lettura") - (a.status === "in-lettura") || by(a, b));
  }
  function visible() {
    const q = norm(state.q);
    return q ? state.books.filter(b => norm(b.title + " " + (b.author || "") + " " + (b.genre || "") + " " + (b.series || "")).includes(q)) : state.books;
  }

  // Le copertine scaricate sono grandi (fino a 600x900): per dorsi e griglia ne chiedo una versione piccola.
  function thumb(url, w) {
    if (!url) return url;
    if (/mzstatic\.com/.test(url)) return url.replace(/\/\d+x\d+bb\./, `/${w}x${Math.round(w * 1.5)}bb.`);
    if (/covers\.openlibrary\.org/.test(url)) return url.replace(/-L\.jpg/, w <= 180 ? "-M.jpg" : "-L.jpg");
    return url;
  }
  function coverHTML(b, w = 300, sno = false) {
    const c = colorOf(b);
    const pat = ["repeating-linear-gradient(45deg, rgba(255,255,255,.07) 0 2px, transparent 2px 12px)",
                 "radial-gradient(circle at 70% 30%, rgba(255,255,255,.14) 0 18%, transparent 19%)",
                 "repeating-linear-gradient(0deg, rgba(0,0,0,.08) 0 1px, transparent 1px 9px)",
                 "linear-gradient(160deg, rgba(255,255,255,.12), transparent 55%)"][hash(b.genre || b.title) % 4];
    const img = b.cover ? `<img src="${esc(thumb(b.cover, w))}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.parentNode.classList.remove('photo');this.remove()">` : "";
    return `<div class="cover${b.cover ? " photo" : ""}" style="background:${c}"><div class="pat" style="background:${pat}"></div>
      <div class="ct">${esc(b.title)}</div><div class="ca">${esc(b.author || "")}</div>${img}${sno ? snoHTML(b) : ""}</div>`;
  }

  // v122: il libro in 3D, solo CSS. "pagine" mostra il taglio con il segnalibro al punto di lettura (hero), "dorso" mostra il dorso (scheda).
  // Spesso quanto le sue pagine; le facce oltre alla copertina sono decorative.
  function libro3dHTML(b, lato) {
    const { tot, pg } = progressOf(b), k = Math.min(.36, .1 + (tot || 280) / 3200).toFixed(3);
    const tinta = b.cover ? `<img src="${esc(thumb(b.cover, 120))}" alt="" decoding="async" referrerpolicy="no-referrer" onerror="this.remove()">` : "";
    const sp = b.spine ? `<span class="sp foto" aria-hidden="true" style="background-image:url('${b.spine}')"></span>` : `<span class="sp" aria-hidden="true">${tinta}<span>${esc(b.title)}</span></span>`;
    const facce = lato === "dorso" ? sp : `<span class="bk" aria-hidden="true">${tinta}</span><span class="pg" aria-hidden="true">${tot && pg ? "<b></b>" : ""}</span>`;
    return `<div class="b3 ${lato}" style="--k:${k};--c:${colorOf(b)};--pct:${tot ? 100 * Math.min(pg, tot) / tot : 0}%"><span class="om"></span><div class="in">${facce}${coverHTML(b)}</div></div>`;
  }
  const rcoverHTML = b => `<button class="rcover" data-id="${esc(b.id)}" aria-label="Apri ${esc(b.title)}">${libro3dHTML(b, "pagine")}</button>`;
  // Luce del colore del libro dietro l'intestazione della scheda
  const aloneHTML = b => `<div class="alone" aria-hidden="true" style="--c:${colorOf(b)}">${b.cover ? `<img src="${esc(thumb(b.cover, 120))}" alt="" decoding="async" referrerpolicy="no-referrer" onerror="this.remove()">` : ""}</div>`;

  function renderTally() {
    const y = new Date().getFullYear();
    const t = today(), done = lettura.lettiNel(state.books, y, t); // come le Statistiche
    const goal = (getSet().goals || {})[y] || 0;
    const pct = goal ? Math.min(1, done / goal) : 0;
    const C = 2 * Math.PI * 19;
    const ring = `<svg viewBox="0 0 48 48" width="48" height="48" aria-hidden="true"><circle cx="24" cy="24" r="19" class="ring-bg"/>` +
      (goal && done ? `<circle cx="24" cy="24" r="19" class="ring-fg" stroke-dasharray="${(C * pct).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 24 24)"/>` : "") +
      `<text x="24" y="28.5" text-anchor="middle">${done}</text></svg>`;
    $("#tally").innerHTML = `<button class="goal" id="goal-btn" type="button">${ring}<span class="goal-txt">${goal
        ? `<b>${done} di ${goal}</b> libri nel ${y}<em>${goalPace(done, goal, y)}</em>`
        : `<b>${done} libri</b> letti nel ${y}<em>Tocca per fissare un obiettivo</em>`}</span></button>`;
    $("#goal-btn").onclick = openGoal;
  }
  function goalPace(done, goal, y) {
    if (done >= goal) return "Obiettivo raggiunto!";
    const now = new Date(), end = new Date(y, 11, 31), start = new Date(y, 0, 1);
    const expected = Math.round(goal * (now - start) / (end - start));
    const left = goal - done, weeks = Math.max(1, Math.round((end - now) / 6048e5));
    const perMonth = Math.max(1, Math.round(left / weeks * 4.3));
    // Sul telefono si vede solo "ne mancano N": il ritmo mensile resta sul computer.
    return done >= expected ? `In linea · ne mancano ${left}` : `Ne mancano ${left}<span class="pace-extra"> · circa ${perMonth} al mese</span>`;
  }
  function openGoal(o) {
    const y = new Date().getFullYear();
    const goals = getSet().goals || {};
    const sheet = openSheet(`${indietroSe(o)}<h2>Obiettivo ${y}</h2>
      <p class="hint">Quanti libri vuoi leggere quest'anno? Contano quelli segnati come letti con una data di fine nel ${y}.</p>
      <div class="field"><label for="g-n">Libri</label><input id="g-n" type="number" inputmode="numeric" min="1" max="365" value="${goals[y] || ""}" placeholder="Es. 20"></div>
      <div class="actions"><button class="btn primary" id="g-save">Salva</button>${goals[y] ? `<button class="btn danger" id="g-del">Togli obiettivo</button>` : ""}<button class="btn ghost" id="g-close">Chiudi</button></div>`);
    collegaIndietro(sheet);
    $("#g-close", sheet).onclick = closeSheet;
    $("#g-save", sheet).onclick = () => {
      const n = parseInt($("#g-n", sheet).value, 10);
      if (!n || n < 1) { $("#g-n", sheet).focus(); return; }
      setSet({ goals: { ...goals, [y]: n } }); closeSheet(); render(); toast("Obiettivo salvato");
    };
    const del = $("#g-del", sheet); if (del) del.onclick = () => { const g = { ...goals }; delete g[y]; setSet({ goals: g }); closeSheet(); render(); };
    setTimeout(() => $("#g-n", sheet).focus(), 50);
  }

  // Suggerimenti già visti (v101): solo su questo dispositivo, mai nel cloud.
  const SUGG_KEY = "libreria-suggerimenti";
  const suggerimentoVisto = k => { try { return !!(JSON.parse(localStorage.getItem(SUGG_KEY) || "{}") || {})[k]; } catch { return false; } };
  const segnaSuggerimento = k => { try { localStorage.setItem(SUGG_KEY, JSON.stringify({ ...(JSON.parse(localStorage.getItem(SUGG_KEY) || "{}") || {}), [k]: 1 })); } catch {} };
  // v101: il gesto che non si scopre da soli, detto una volta con un messaggio temporaneo (mai sopra una scheda o un altro avviso).
  let suggTimer = null;
  function pianificaSuggerimento() {
    if (suggTimer || state.view !== "libreria" || suggerimentoVisto("pressione")) return;
    const prova = () => {
      suggTimer = null;
      if (state.view !== "libreria" || suggerimentoVisto("pressione")) return;
      if (sheetOpen() || document.querySelector(".toast")) { suggTimer = setTimeout(prova, 4000); return; } // c'è già qualcosa da leggere: riprovo dopo
      segnaSuggerimento("pressione");
      toast("Suggerimento: tieni premuto su un libro per cambiarne lo stato al volo o per eliminarlo.", null, { ms: 6000 });
    };
    suggTimer = setTimeout(prova, 1500);
  }
  // v118: primo accesso su questo dispositivo, libri ancora in arrivo dal cloud. "carica" finché non si sa cosa c'è, poi "" oppure
  // "errore"; `cloudVisto`: il cloud ha risposto, quindi se la libreria è vuota lo è davvero.
  let apertura = "", cloudVisto = false;
  function aperturaHTML() {
    const finti = [172, 190, 158, 181, 165, 198, 176, 160].map((h, i) => `<i class="finto" style="--h:${h}px;height:${h}px;width:${30 + (i * 7) % 14}px"></i>`).join("");
    return `<section class="shelf-block"><div class="shelf-head"><h2 role="status">Sto aprendo la tua libreria…</h2></div><div class="row" aria-hidden="true">${finti}</div></section>`;
  }
  function renderNotice() {
    const n = $("#notice");
    if (apertura) {
      $("#archive-dot").hidden = true; n.hidden = apertura === "carica" || !!state.books.length; n.innerHTML = "";
      if (n.hidden) return;
      n.innerHTML = `<div class="notice" role="status"><span><strong>Non riesco a caricare i tuoi libri.</strong> Controlla la connessione e riprova: i libri salvati nel cloud non si perdono.</span><span class="actions"><button class="btn primary" id="apri-riprova">Riprova</button></span></div>`;
      $("#apri-riprova").onclick = () => window.libreriaCloud && window.libreriaCloud.riprova();
      return;
    }
    $("#archive-dot").hidden = !backupDue();
    if (state.books.length) { n.hidden = true; n.innerHTML = ""; pianificaSuggerimento(); return; }
    n.hidden = false;
    // v89: dopo aver tolto l'app dalla Home i libri tornano dal cloud, quindi senza accesso «Accedi» viene prima.
    // v100: tre strade per chi parte da zero (un libro alla volta) o ha già una lista (Excel, CSV di Goodreads, backup).
    const email = cloudInfo().email;
    const aggiungi = `<button class="btn${email ? " primary" : ""}" id="vuota-add">Aggiungi il primo libro</button>`, file = `<button class="btn" id="carica-go">Carica da un file</button>`;
    n.innerHTML = email
      ? `<div class="notice"><span><strong>La tua libreria è vuota.</strong> Sei collegato come ${esc(email)}${cloudVisto ? ". Comincia dal primo libro:" : ": se avevi già dei libri nel cloud arrivano da soli. Altrimenti comincia dal primo:"} cercalo per titolo o inquadra il codice a barre. Hai già una lista? Caricala da un foglio Excel, dal CSV di Goodreads o da un backup.</span>
      <span class="actions">${aggiungi}${file}</span></div>`
      : `<div class="notice"><span><strong>La tua libreria è vuota.</strong> Hai già usato MyLibrary? Accedi con la stessa email e i tuoi libri tornano dal cloud. Altrimenti comincia dal primo libro o carica la tua lista da un file.</span>
      <span class="actions"><button class="btn primary" id="vuota-sync">Accedi e riprendi i libri</button>${aggiungi}${file}</span></div>`;
    $("#carica-go").onclick = openCarica;
    $("#vuota-add").onclick = () => openAdd();
    const sy = $("#vuota-sync"); if (sy) sy.onclick = openSync;
  }
  function backupDue() {
    const last = getSet().lastBackup;
    return state.books.length > 0 && (!last || Date.now() - last > 30 * 864e5);
  }

  // Dorso: foto vera se l'hai scattata, altrimenti una striscia della copertina, altrimenti il dorso disegnato.
  // Libro letto con il periodo di lettura da aggiornare: manca quando l'ha finito (data o almeno l'anno) oppure le date non sono coerenti.
  const needsDates = b => b.status === "letto" && ((!b.finished && !b.finishedYear) || !!dateProblem(b.started || "", b.finished || ""));
  // v83: un libro Letto deve avere le stelle; senza, ha lo stesso pallino delle date mancanti.
  const senzaVoto = b => b.status === "letto" && !(Number(b.rating) > 0);
  const daAggiornare = b => needsDates(b) || senzaVoto(b);
  const STALE = "periodo di lettura da aggiornare";
  const staleText = b => needsDates(b) && senzaVoto(b) ? "periodo di lettura e voto da aggiornare" : senzaVoto(b) ? "voto da aggiungere" : STALE;
  const badgeHTML = b => daAggiornare(b) ? `<i class="badge" aria-hidden="true"></i>` : ""; // v99: pallino senza «!», il dettaglio è nella scheda
  // Letto più volte (v117): «2×» in cima al dorso, accanto alle stelle in Copertine.
  const nVolte = b => b.status === "letto" && b.letture ? b.letture.length + 1 : 0;
  const volteHTML = b => nVolte(b) ? `<i class="volte" aria-hidden="true">${nVolte(b)}×</i>` : "";
  const volteAria = b => nVolte(b) ? `, letto ${nVolte(b)} volte` : "";
  function spineHTML(b, tag = "button", dim) { // dim: { w (%), h (px) } per le mensole delle Statistiche
    const p = Math.min(Number(b.pages) || 280, 900);
    const h = dim ? dim.h : Math.round(132 + p / 900 * 72);
    let w = dim ? dim.w : Math.round(26 + p / 900 * 24) + "px";
    const attrs = tag === "button" ? `data-id="${esc(b.id)}" aria-label="${esc(b.title)}${dim ? ", " : " di "}${esc(b.author || "")}${serAria(b)}${dim ? "" : volteAria(b)}${!dim && daAggiornare(b) ? ", " + staleText(b) : ""}"` : `aria-hidden="true"`;
    const stale = !dim && tag === "button" && daAggiornare(b), sno = snoHTML(b), bd = (stale ? badgeHTML(b) : "") + sno + (dim ? "" : volteHTML(b)), ser = (sno ? " ser" : "") + (!dim && nVolte(b) ? " ril" : "");
    const last = String(b.author || "").trim().split(/\s+/).pop() || "";
    if (b.spine) {
      if (b.spineRatio && !dim) w = Math.max(16, Math.min(80, Math.round(h * b.spineRatio))) + "px";
      return `<${tag} class="spine photo${ser}${stale ? " stale" : ""}" ${attrs} style="--h:${h}px;height:${h}px;width:${w};background-image:url('${b.spine}')"><span class="gloss"></span>${bd}</${tag}>`;
    }
    const text = `<span class="t">${esc(b.title)}</span><span class="au">${esc(last)}</span>`;
    if (b.cover) {
      return `<${tag} class="spine fromcover${ser}${stale ? " stale" : ""}" ${attrs} style="--h:${h}px;height:${h}px;width:${w};background:${colorOf(b)}">
        <span class="tinta"><img src="${esc(thumb(b.cover, 120))}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.closest('.spine').classList.remove('fromcover');this.parentNode.remove()"></span><span class="shade"></span>${text}${bd}</${tag}>`;
    }
    return `<${tag} class="spine${ser}${stale ? " stale" : ""}" ${attrs} style="--h:${h}px;height:${h}px;width:${w};background:${colorOf(b)}">
      <span class="band a"></span>${text}<span class="band b"></span>${bd}</${tag}>`;
  }

  function progressOf(b) {
    const tot = Number(b.pages) || 0, pg = Math.max(0, Number(b.page) || 0);
    return { tot, pg, pct: tot ? Math.min(100, Math.round(pg / tot * 100)) : 0 };
  }
  // Sezione in alto con i libri in lettura (sempre visibile con "Tutti" e "In lettura", in entrambe le viste).
  function renderHero() {
    const hero = $("#hero");
    const reading = sorted(state.books.filter(b => b.status === "in-lettura"));
    const lib = state.view === "libreria", f = state.filter;
    const show = reading.length && (f === "tutti" || f === "in-lettura") && lib;
    // Senza letture in corso: «Cosa leggo adesso?», salvo «Non ora».
    const list = !reading.length && lib && (f === "tutti" || f === "da-leggere") && !nx.off ? nextList() : [];
    hero.hidden = !show && !list.length;
    if (hero.contains(document.activeElement)) document.activeElement.blur(); // niente cursore su un elemento che sto sostituendo
    if (hero.hidden) { hero.innerHTML = ""; return; }
    hero.setAttribute("aria-label", show ? "Libri in lettura" : "Il prossimo libro");
    if (show) { hero.innerHTML = readingCards(reading); wireMain(hero); } else { hero.innerHTML = nextHTML(list); wireNext(hero); }
  }
  // Proposte mostrate: restano le stesse finché i libri sono ancora in pila; «Altre proposte» le esclude (esaurita la pila si ricomincia).
  const nx = { ex: [], list: [], off: false, sel: null };
  function nextList(more) {
    if (more) { nx.ex.push(...nx.list.map(x => x.book.id)); nx.sel = null; }
    const pile = state.books.filter(b => b.status === "da-leggere");
    if (more || !nx.list.length || nx.list.some(x => !pile.some(b => b.id === x.book.id))) {
      nx.list = nextBooks(state.books, nx.ex);
      if (!nx.list.length) { nx.ex = []; nx.list = nextBooks(state.books); }
    }
    return nx.list = nx.list.map(x => ({ ...x, book: pile.find(b => b.id === x.book.id) || x.book })); // dati aggiornati (titolo, copertina…)
  }
  const tabLabel = (list, i) => { const k = list[i].kind; return k === "affine" ? "Affine" : k === "vecchio" ? "Il più vecchio" : list.slice(0, i).some(x => x.kind === "caso") ? "Ancora a caso" : "A caso"; };
  const critLabel = (list, i) => { const k = list[i].kind; return k === "affine" ? "Affine ai tuoi gusti" : k === "vecchio" ? "Il più vecchio in pila" : list.slice(0, i).some(x => x.kind === "caso") ? "Ancora a caso" : "Scelto a caso"; };
  function nextHTML(list, h = "h3", sel = null) {
    const hero = h === "h3", px = hero ? "nh-" : "ns-", n = list.length;
    if (hero && sel === null) sel = nx.sel;
    const more = state.books.filter(b => b.status === "da-leggere").length > n, at = Math.max(0, list.findIndex(x => x.book.id === sel));
    const tabs = n < 2 ? "" : `<div class="ntabs${hero ? " ndots" : ""}" role="tablist" aria-label="Criteri della proposta" style="--nt:${n}">${list.map(({ book: b }, i) => `<button class="ntab" type="button" role="tab" id="${px}t${i}" aria-controls="${px}p${i}" aria-selected="${i === at}" tabindex="${i === at ? 0 : -1}" data-tab="${esc(b.id)}">${hero ? `<span class="sr">${tabLabel(list, i)}</span>` : tabLabel(list, i)}</button>`).join("")}</div>`;
    const cards = list.map(({ book: b, reason }, i) => `<div class="ncard" data-next="${esc(b.id)}" ${n < 2 ? 'role="region" aria-label="Proposta"' : `role="tabpanel" id="${px}p${i}" aria-labelledby="${px}t${i}" tabindex="0"`}${i === at ? "" : " hidden"}>
        <div class="nhead">${hero && n > 1 ? `<span class="ncrit">${critLabel(list, i)}</span>` : ""}<span class="call">${b.callNo ? `<span class="sr">Segnatura </span>${esc(b.callNo)}` : ""}</span>${n < 2 ? "" : `<span class="n" aria-hidden="true">${i + 1} di ${n}</span>`}</div>
        <div class="nbody"><div><b>${esc(b.title)}</b>${b.author ? `<span class="au">${esc(b.author)}</span>` : ""}</div>${coverHTML(b, 120)}<span class="why">${esc(reason)}</span>${(m => m ? `<span class="meta">${esc(m)}</span>` : "")([serLabel(b), b.pages && b.pages + " pagine", b.genre].filter(Boolean).join(" · "))}</div>
        <span class="hole" aria-hidden="true"></span></div>`).join("");
    const cur = list[at].book;
    const chiudi = hero ? `<button class="nchiudi" type="button" data-n="later" id="n-later" aria-label="Non ora" title="Non ora"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>` : "";
    // v105: nell'hero le linguette diventano puntini sotto la scheda (restano linguette per VoiceOver) e «Non ora» una × accanto al titolo
    return `<section class="next${hero ? " compatta" : ""}"><div class="nsec"><${h}>Cosa leggo adesso?</${h}>${chiudi}</div><div class="drawer${n > 1 ? " many" : ""}">${hero ? "" : tabs}<div class="nstack">${cards}</div></div>${hero ? tabs : ""}
      <div class="nfoot"><button class="btn primary" type="button" data-start="${esc(cur.id)}" aria-label="Inizia ${esc(cur.title)}">Inizia</button>${more ? `<button class="btn" type="button" data-n="more"${hero ? ' id="n-more"' : ""}>Altre proposte</button>` : "<span></span>"}${hero ? "" : `<button class="btn ghost" type="button" data-n="later">Chiudi</button>`}</div></section>`;
  }
  function announce(text) {
    let l = $("#n-live"); if (!l) { l = document.createElement("div"); l.id = "n-live"; l.className = "sr"; l.setAttribute("aria-live", "polite"); document.body.append(l); }
    l.textContent = text;
  }
  const flipCard = c => { if (!c) return; c.classList.remove("flip"); void c.offsetWidth; c.classList.add("flip"); };
  function wireNext(root, sheet) {
    const tabs = [...root.querySelectorAll(".ntab")], cards = [...root.querySelectorAll(".ncard")], start = $("[data-start]", root);
    let cur = Math.max(0, tabs.findIndex(t => t.getAttribute("aria-selected") === "true"));
    const pick = (id, anim) => {
      cur = Math.max(0, cards.findIndex(c => c.dataset.next === id));
      cards.forEach((c, i) => c.hidden = i !== cur);
      tabs.forEach((t, i) => { t.setAttribute("aria-selected", i === cur); t.tabIndex = i === cur ? 0 : -1; });
      start.dataset.start = id; start.setAttribute("aria-label", "Inizia " + $("b", cards[cur]).textContent);
      if (!sheet) nx.sel = id;
      if (anim) flipCard(cards[cur]);
    };
    const go = (i, focus) => { i = (i + tabs.length) % tabs.length; pick(tabs[i].dataset.tab, true); if (focus) tabs[i].focus(); };
    tabs.forEach(t => t.onclick = () => pick(t.dataset.tab, true));
    const tl = $("[role=tablist]", root);
    if (tl) tl.onkeydown = e => {
      const i = tabs.indexOf(document.activeElement), to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
      if (i < 0 || to === undefined) return;
      e.preventDefault(); go(to, true);
    };
    const stack = $(".nstack", root);
    if (stack && tabs.length > 1) {
      let g = null;
      stack.addEventListener("pointerdown", e => {
        if (g || e.pointerType === "mouse" || e.clientX < 24 || e.clientX > innerWidth - 24) { if (g) g = null; return; } // un secondo dito annulla il gesto
        g = { id: e.pointerId, x: e.clientX, y: e.clientY };
      }, { passive: true });
      stack.addEventListener("pointercancel", () => { g = null; }, { passive: true });
      stack.addEventListener("pointerup", e => {
        if (!g || g.id !== e.pointerId) return;
        const dx = e.clientX - g.x, dy = e.clientY - g.y; g = null;
        if (Math.abs(dx) >= 48 && Math.abs(dx) >= 2 * Math.abs(dy)) go(cur + (dx < 0 ? 1 : -1));
      }, { passive: true });
    }
    start.onclick = () => startNext(start.dataset.start, sheet);
    const m = $("[data-n=more]", root);
    if (m) m.onclick = () => {
      nextList(true); if (sheet) fillNext(root); else renderHero();
      flipCard($(".ncard", root)); announce("Nuove proposte: " + nx.list.map(x => x.book.title).join(", "));
      const n = $("[data-n=more]", root); if (n) n.focus();
    };
    $("[data-n=later]", root).onclick = () => {
      if (sheet) { closeSheet(); return; }
      nx.off = true; renderHero();
      toast("Proposte nascoste", { label: "Annulla", run: () => { nx.off = false; renderHero(); const f = $("#hero [role=tab][aria-selected=true]") || $("#hero [data-start]"); if (f) f.focus(); } }, { focus: true });
    };
  }
  function fillNext(sheet) { sheet.innerHTML = nextHTML(nextList(), "h2"); wireNext(sheet, true); }
  // «Inizia» con Annulla: rimette i campi di lettura com'erano prima (assenti restano assenti).
  const NX_FIELDS = ["status", "started", "finished", "finishedYear", "finishedAuto", "letture", "stopped", "page", "pageStep"];
  function startNext(id, sheet) {
    const b = state.books.find(x => x.id === id), before = {};
    if (sheet) closeSheet();
    if (!b || b.status !== "da-leggere") { renderHero(); return; }
    NX_FIELDS.forEach(f => { if (f in b) before[f] = b[f]; });
    setStatus(b, "in-lettura");
    const short = b.title.length > 40 ? b.title.slice(0, 40) + "…" : b.title;
    toast("In lettura: «" + short + "»", { label: "Annulla", run: () => {
      const k = state.books.findIndex(x => x.id === id), cur = state.books[k];
      if (!cur || cur.status !== "in-lettura") { toast("Non annullato: «" + short + "» è cambiato nel frattempo"); return; }
      const nb = { ...cur }; NX_FIELDS.forEach(f => delete nb[f]);
      salvaLibro({ ...nb, ...before, id }, { ridisegno: "nessuno" }); nx.sel = id;
      refreshChanged([{ id, from: "in-lettura", to: "da-leggere", moved: true }]);
      const f = $("#hero [role=tab][aria-selected=true]") || $("#hero [data-start]"); if (f) f.focus();
    } }, { focus: true });
  }
  // Pagina rapida sotto la barra: cursore (solo con pagine totali), +10 e «+N» (ultimo salto scritto a mano).
  function pquickHTML(b) {
    const id = esc(b.id), t = esc(b.title), step = Number(b.pageStep) || 0;
    return `<span class="pquick"><button class="btn" type="button" data-add="10" data-id-add="${id}" aria-label="Aggiungi 10 pagine a ${t}">+10</button>${step ? `<button class="btn" type="button" data-repeat="${id}" aria-label="Aggiungi ${step} pagine a ${t}">+${step}</button>` : ""}</span>`;
  }
  // Libro in lettura in primo piano: copertina (apre la scheda), titolo, serie e autore; sotto, a tutta larghezza, cursore e pagina (si salvano da soli).
  function readingCards(books) {
    if (!books.length) return "";
    return `<div class="reading">${books.map(b => {
      const { tot, pg, pct } = progressOf(b);
      return `<article class="rcard">
        ${rcoverHTML(b)}
        <div class="rbody">
          <span class="rlabel">In lettura adesso</span>
          <h3>${esc(b.title)}</h3><p class="rmeta">${esc(b.author || "")}</p>${b.series ? `<p class="rmeta rser">${esc(serLabel(b))}</p>` : ""}
        </div>
        <div class="rctl">
          ${tot ? `<input type="range" min="0" max="${tot}" value="${Math.min(pg, tot)}" style="--pct:${100 * Math.min(pg, tot) / tot}%" data-range="${esc(b.id)}" aria-label="Avanzamento di ${esc(b.title)}" aria-valuetext="pagina ${Math.min(pg, tot)} di ${tot}">` : ""}
          <div class="prow">
            <label class="pin">pag. <input type="number" inputmode="numeric" min="0" ${tot ? `max="${tot}"` : ""} value="${pg || ""}" placeholder="0" data-page="${esc(b.id)}" aria-label="Pagina attuale di ${esc(b.title)}"></label>
            <span class="hint">${tot ? `di ${tot} · ${pct}%` : "pagine totali non note"}</span>
            ${pquickHTML(b)}
          </div>
          ${tot && pg >= tot ? `<button class="btn primary" data-finish="${esc(b.id)}">Finito! Segna come letto</button>` : ""}
        </div></article>`;
    }).join("")}</div>`;
  }
  function renderShelves(list) {
    // Le letture in corso stanno in alto, nella sezione "hero": negli scaffali non le ripeto.
    const order = (state.filter === "tutti" ? shelfOrder() : [state.filter]).filter(st => st !== "in-lettura" && (st !== "interrotto" || haInterrotti()));
    return order.map(st => shelfHTML(st, list)).join("");
  }
  // v103: sul telefono l'obiettivo dell'anno sta sullo scaffale «Letti», con un anello piccolo (il riquadro dell'obiettivo resta sul computer).
  function obiettivoScaffaleHTML() {
    const y = new Date().getFullYear(), t = today(), done = lettura.lettiNel(state.books, y, t);
    const goal = (getSet().goals || {})[y] || 0, c = 2 * Math.PI * 9.5, pct = goal ? Math.min(1, done / goal) : 0;
    const ring = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5" class="ring-bg${goal ? "" : " vuoto"}"/>${goal && done ? `<circle cx="12" cy="12" r="9.5" class="ring-fg" stroke-dasharray="${(c * pct).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 12 12)"/>` : ""}</svg>`;
    const label = goal ? `Obiettivo ${y}: ${done} di ${goal} libri` : `${done} libri letti nel ${y}: tocca per fissare un obiettivo`;
    return `<button class="obiettivo-sc" type="button" data-goal aria-label="${label}" title="${label}">${ring}<span>${goal ? `<b>${done} di ${goal}</b> nel ${y}` : `<b>${done}</b> nel ${y}`}</span></button>`;
  }
  function shelfHTML(st, list) {
    const all = sorted(list.filter(b => b.status === st));
    const books = st === "in-lettura" ? all : all.slice(0, state.limit[st] || PAGE); // le letture in corso sono poche: le mostro tutte
    const spines = books.map(b => spineHTML(b)).join("");
    const more = all.length - books.length;
    const moreBtn = st === "in-lettura" ? "" : pagerHTML(st, books.length, all.length);
    return `<section class="shelf-block" data-shelf="${st}"><div class="shelf-head"><h2>${STATUS[st]}</h2>${st === "da-leggere" && all.length ? `<button class="btn choose" type="button" data-choose>Scegli per me</button>` : ""}${st === "letto" ? obiettivoScaffaleHTML() : ""}<span>${all.length} ${all.length === 1 ? "volume" : "volumi"}</span></div>
      ${st === "in-lettura" ? readingCards(books) : ""}
      ${st === "in-lettura" && books.length ? "" : `<div class="row">${spines || `<div class="empty-shelf">${st === "in-lettura" ? "Nessun libro in lettura. Tieni premuto un dorso per iniziarne uno." : st === "desiderato" ? "Nessun desiderio. Con + Libro puoi salvare un libro nella lista dei desideri." : "Scaffale vuoto."}</div>`}</div>`}
      ${moreBtn}</section>`;
  }
  function setStatus(b0, st, extra = {}) {
    // Il libro com'è adesso: chi chiama (menu rapido aperto, hero) può tenere una copia superata da un salvataggio in sottofondo.
    const b = state.books.find(x => x.id === b0.id) || b0;
    // v83: a Letto solo con le stelle; senza, prima si chiedono (chiudendo senza sceglierle il libro resta com'era).
    if (st === "letto" && b.status !== "letto" && !(Number(b.rating) > 0) && !("rating" in extra)) { chiediStelle(b, n => setStatus(b, st, { ...extra, rating: n })); return; }
    cambiaLettura(b, lettura.passa({ ...b, ...extra }, st, today()));
  }
  function cambiaLettura(b, nb) {
    const st = nb.status; salvaLibro(nb);
    // Se il cambio toglie delle date (fine, anno, vecchio inizio) o riguarda un interrotto, un tocco sbagliato si recupera con «Annulla».
    const lost = ["started", "finished", "finishedYear", "letture"].some(k => b[k] && b[k] !== nb[k]) || (nb.letture && nb.letture !== b.letture) || [st, b.status].includes("interrotto");
    if (!lost) { toast(`Spostato in ${STATUS[st]}`); return; }
    const id = b.id, before = {}; NX_FIELDS.forEach(f => { if (f in b) before[f] = b[f]; });
    toast(`Spostato in ${STATUS[st]}`, { label: "Annulla", run: () => {
      const cur = state.books.find(x => x.id === id);
      if (!cur || cur.status !== st) { toast("Non annullato: il libro è cambiato nel frattempo"); return; }
      const back = { ...cur }; NX_FIELDS.forEach(f => delete back[f]);
      salvaLibro({ ...back, ...before });
      toast(`Rimesso in ${STATUS[before.status] || ""}`.trim());
    } });
  }

  // «Quante stelle?»: scheda piccola con le 5 stelle; onPick(n) solo se ne scegli una.
  function chiediStelle(b, onPick) {
    const sheet = openSheet(`<div class="ask-rate"><h2>Quante stelle?</h2><p class="sub">«${esc(b.title)}» passa tra i letti.</p>
      <div class="rate" id="q-rate">${[1, 2, 3, 4, 5].map(n => `<button type="button" data-n="${n}" aria-label="${n} ${n === 1 ? "stella" : "stelle"}">★</button>`).join("")}</div>
      <p class="verdict" id="q-verdict" aria-live="polite"></p>
      <div class="actions"><button class="btn" type="button" id="q-rate-skip">Senza voto</button><button class="btn ghost" type="button" id="q-rate-no">Annulla</button></div></div>`);
    const bs = sheet.querySelectorAll("#q-rate button");
    bs.forEach(btn => {
      const n = Number(btn.dataset.n);
      const show = () => { bs.forEach(x => x.classList.toggle("on", Number(x.dataset.n) <= n)); $("#q-verdict", sheet).textContent = verdict(n, "letto"); };
      btn.onpointerenter = show; btn.onfocus = show;
      btn.onclick = () => { closeSheet(); onPick(n); };
    });
    $("#q-rate-skip", sheet).onclick = () => { closeSheet(); onPick(0); };
    $("#q-rate-no", sheet).onclick = () => closeSheet();
    bs[0].focus();
  }
  function cardHTML(b) {
    return `<button class="card" data-id="${esc(b.id)}" aria-label="${esc(b.title)} di ${esc(b.author || "")}${serAria(b)}${volteAria(b)}${daAggiornare(b) ? ", " + staleText(b) : ""}">${coverHTML(b, 300, true)}${badgeHTML(b)}
      <div class="meta">${b.rating ? `<span class="stars">${starStr(b.rating)}</span>` : ""}${volteHTML(b)}</div></button>`;
  }
  function renderCovers(list) {
    const all = sorted(list), shown = all.slice(0, state.limit.covers || PAGE);
    return `<div class="covers">${shown.map(cardHTML).join("")}</div>${pagerHTML("covers", shown.length, all.length)}`;
  }
  // Pulsanti sotto uno scaffale o alle copertine: mostra altri, nascondi, con il conteggio.
  function pagerHTML(key, shown, total) {
    if (total <= PAGE) return "";
    const next = Math.min(PAGE, total - shown);
    return `<div class="pager" role="group" aria-label="Mostra più o meno libri">
      <span class="pager-count">${shown} di ${total}</span>
      <span class="pager-actions">${shown < total ? `<button class="pager-btn primary" type="button" data-more="${key}">Mostra altri ${next}</button>` : ""}${shown > PAGE ? `<button class="pager-btn" type="button" data-less="${key}">Nascondi</button>` : ""}</span>
    </div>`;
  }

  // Tutti i numeri delle Statistiche, solo dai libri letti. Funzione pura: nessun accesso alla pagina.
  // Una data di fine nel futuro vale come nessuna data; senza data vale l'eventuale anno di lettura (finishedYear).
  // <regole>
  function computeStats(books, oggi) {
    const iso = new Date(oggi - oggi.getTimezoneOffset() * 6e4).toISOString().slice(0, 10), thisYear = oggi.getFullYear();
    const isDate = d => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && d <= iso;
    const riga = b => {
      const fin = isDate(b.finished) ? b.finished : "";
      const fy = Number(b.finishedYear);
      const year = fin ? Number(fin.slice(0, 4)) : (Number.isInteger(fy) && fy >= 1900 && fy <= thisYear ? fy : null);
      return { b, fin, year, pages: Number(b.pages) > 0 ? Number(b.pages) : 0, rating: Number(b.rating) > 0 ? Math.min(5, Math.round(b.rating)) : 0 };
    };
    // Riletture (v117): `volte` ha una riga per ogni lettura (anni, mesi, giorni, pagine), `read` una per libro (totale, voti,
    // autori, generi). Una lettura passata è il libro com'era allora: con le sue date e senza le altre letture.
    const volte = [], read = [];
    for (const b of books) {
      const { letture = [], ...solo } = b, righe = letture.map(x => { const { started, finished, finishedYear, finishedAuto, ...resto } = solo; return riga({ ...resto, ...x, status: "letto" }); });
      const attuale = b.status === "letto" ? riga(letture.length ? solo : b) : null;
      if (attuale) righe.push(attuale);
      if (righe.length) { volte.push(...righe); read.push(righe[righe.length - 1]); }
      if (attuale) attuale.attuale = true;
    }
    // Più recente prima: data di fine (o anno), poi ultima modifica.
    const recent = (x, y) => ((y.fin || (y.year ? y.year + "-00" : "")).localeCompare(x.fin || (x.year ? x.year + "-00" : ""))) || ((y.b.updated || 0) - (x.b.updated || 0));
    const avg = list => { const r = list.filter(x => x.rating); return r.length ? r.reduce((t, x) => t + x.rating, 0) / r.length : null; };
    const sum = list => list.reduce((t, x) => t + x.pages, 0);
    const months = list => { const m = Array(12).fill(0); list.forEach(x => { if (x.fin) m[Number(x.fin.slice(5, 7)) - 1]++; }); return m; };
    const groups = (list, key) => { const m = new Map(); list.forEach(x => { const k = String(x.b[key] || "").trim(); if (k) { if (!m.has(k)) m.set(k, []); m.get(k).push(x); } }); return [...m].map(([name, xs]) => ({ name, xs })); };
    const day = d => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 864e5;
    const timed = volte.filter(x => x.fin && isDate(x.b.started)).map(x => ({ book: x.b, days: day(x.fin) - day(x.b.started) + 1 })).filter(t => t.days >= 1 && t.days <= 730);
    const ratings = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }; read.forEach(x => { if (x.rating) ratings[x.rating]++; });
    const mo = months(volte);
    const sempre = {
      read: read.length, riletture: volte.length - read.length, pages: sum(volte), avgRating: avg(read), unrated: read.filter(x => !x.rating).length, ratings,
      fiveStars: read.filter(x => x.rating === 5).sort(recent).map(x => x.b),
      days: timed.length ? {
        count: timed.length, avg: Math.round(timed.reduce((t, x) => t + x.days, 0) / timed.length),
        fastest: timed.reduce((a, x) => x.days < a.days ? x : a), slowest: timed.reduce((a, x) => x.days > a.days ? x : a),
      } : null,
      months: mo, monthsCount: mo.reduce((t, n) => t + n, 0),
      authors: groups(read, "author").map(g => ({ name: g.name, count: g.xs.length, pages: sum(g.xs), avgRating: avg(g.xs), books: g.xs.slice().sort(recent).map(x => x.b) }))
        .sort((a, b) => b.count - a.count || b.pages - a.pages || a.name.localeCompare(b.name, "it")).slice(0, 6),
      genres: groups(read, "genre").map(g => ({ name: g.name, count: g.xs.length }))
        .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "it")).slice(0, 6),
    };
    // Il più presente dell'anno; a parità quello letto più di recente.
    const top = (list, key) => { const g = groups(list, key).map(g => ({ name: g.name, count: g.xs.length, last: g.xs.slice().sort(recent)[0] })); g.sort((a, b) => b.count - a.count || recent(a.last, b.last)); return g[0] ? { name: g[0].name, count: g[0].count } : null; };
    const byYear = new Map(); volte.forEach(x => { if (x.year) { if (!byYear.has(x.year)) byYear.set(x.year, []); byYear.get(x.year).push(x); } });
    const anni = [...byYear].sort((a, b) => b[0] - a[0]).map(([year, xs]) => {
      const best = xs.filter(x => x.rating).sort((a, b) => b.rating - a.rating || recent(a, b))[0];
      return { year, count: xs.length, pages: sum(xs), avgRating: avg(xs), months: months(xs), topAuthor: top(xs, "author"), topGenre: top(xs, "genre"), best: best ? best.b : null, books: xs.sort(recent).map(x => x.b) };
    });
    return { sempre, anni, noYear: read.filter(x => x.attuale && !x.year && !(x.b.finished > iso)).length, future: read.filter(x => x.attuale && !x.year && x.b.finished > iso).length, racconti: [thisYear - 1, thisYear - 2].filter(y => byYear.has(y)) };
  }
  // Misure di un dorso sulla mensola: unità (larghezza relativa), larghezza in % della fila, altezza in px.
  function statDim(b) {
    const p = Number(b.pages) || 0, u = p > 0 ? Math.min(44, Math.max(20, Math.round(p / 14))) : 20;
    return { u, w: (u / 3.4).toFixed(2) + "%", h: p > 0 ? Math.round(84 + Math.min(p, 900) / 900 * 32) : 92 };
  }
  // Divide i libri in file da al più 300 unità (mai file vuote).
  function ysRows(list) {
    const rows = []; let cur = [], tot = 0;
    list.forEach(b => { const u = statDim(b).u; if (cur.length && tot + u > 300) { rows.push(cur); cur = []; tot = 0; } cur.push(b); tot += u; });
    if (cur.length) rows.push(cur);
    return rows;
  }
  window.libreriaStats = Object.freeze({ compute: computeStats, dim: statDim, rows: ysRows });
  // </regole>

  // <regole>
  const MONTHS = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
  const num = n => Number(n).toLocaleString("it-IT");
  // Prossimo volume dopo b (pura): il primo non letto, o il seguito confermato se manca; after = volume precedente.
  function nextInSeries(b, books) {
    const no = volNo, n = no(b), key = seriesKey(b.series);
    if (!key || isNaN(n)) return null;
    const vols = books.filter(x => seriesKey(x.series) === key && no(x) >= n).sort((x, y) => no(x) - no(y));
    const nx = vols.find(x => no(x) > n && !lettura.giaLetto(x)), i = nx ? vols.indexOf(nx) : vols.length;
    const top = vols[i - 1] || b, t = no(top); // ultimo prima di nx (o il più alto)
    if (nx && no(nx) - t <= 1) return { book: nx, after: top }; // nessun buco
    if (top.seriesNext && !books.some(x => sameTitle(x.title, top.seriesNext))) return { title: top.seriesNext, after: top, ...(Number.isInteger(t) ? { no: String(t + 1) } : {}) };
    return nx ? { book: nx, after: top } : null;
  }
  // Il prossimo libro: fino a tre proposte dalla pila (affine all'ultimo letto, la più vecchia, a caso). Funzione pura.
  function nextBooks(books, exclude = [], rnd = Math.random) {
    const add = b => { const n = Number(b.added); return isFinite(n) && n > 0 ? n : 0; };
    const pile = books.filter(b => b.status === "da-leggere" && !exclude.includes(b.id)).sort((a, b) => add(a) - add(b));
    const out = [], take = (b, kind, reason) => { out.push({ book: b, kind, reason }); pile.splice(pile.indexOf(b), 1); };
    const k = (b, f) => String(b[f] || "").trim().toLowerCase(); // mai abbinare valori vuoti
    const last = books.filter(b => b.status === "letto").sort((a, b) => String(b.finished || "").localeCompare(String(a.finished || "")) || (b.updated || 0) - (a.updated || 0)).slice(0, 3);
    const gap = []; // serie con un volume mancante: i successivi non sono «affini»
    for (const r of last) { // prima il seguito di una serie (anche solo per titolo)
      const s = nextInSeries(r, books), nb = s ? s.book : r.seriesNext && pile.find(b => sameTitle(b.title, r.seriesNext));
      if (s && (s.title || !pile.includes(s.book))) gap.push(b => seriesKey(b.series) === seriesKey(r.series) && volNo(b) > volNo(s.after));
      if (nb && pile.includes(nb)) { take(nb, "affine", s ? `Il #${nb.seriesNo} di ${r.series}, dopo il #${s.after.seriesNo}` : `Il seguito di «${r.title}»`); break; }
    }
    const aff = pile.filter(b => !gap.some(g => g(b)));
    if (!out.length) for (const f of ["author", "genre"]) {
      const r = last.find(r => k(r, f) && aff.some(b => k(b, f) === k(r, f)));
      if (r) {
        const v = String(r[f]).trim(), who = /,| e |\bvari\b/i.test(v) ? v : v.split(/\s+/).pop(); // più autori: il nome intero, non l'ultima parola
        take(aff.find(b => k(b, f) === k(r, f)), "affine", f === "author" ? `Dopo «${r.title}», ancora ${who}` : `Stesso genere di «${r.title}»: ${v}`); break;
      }
    }
    if (pile.length) { const b = pile[0], d = new Date(add(b)); take(b, "vecchio", add(b) ? `In pila da ${MONTHS[d.getMonth()]} ${d.getFullYear()}` : "Da più tempo in pila"); }
    while (out.length < 3 && pile.length) take(pile[Math.floor(rnd() * pile.length) % pile.length], "caso", "A caso");
    return out;
  }
  // Un libro della tua libreria sembra in italiano? La trama, se se ne riconosce la lingua; altrimenti il titolo: niente parole
  // inglesi tipiche e almeno un terzo delle parole che finisce in vocale («Slow Horses» no, «Il ritorno di Jack Reacher» sì). v110.
  const EN_TITOLO = new Set(["the", "of", "and", "with", "from", "for", "to", "on", "at", "by", "an", "my", "your", "his", "her", "our", "their", "is", "are", "was", "this", "that", "what", "how", "who", "when", "where"]);
  const FUNZ_IT = new Set(["per", "con", "non", "del", "nel", "dal", "sul", "col"]);
  function pareItaliano(titolo, trama) {
    const l = linguaTesto(trama); if (l) return l === "it";
    const w = String(titolo || "").toLowerCase().match(/[a-zàâçèéêëìîïòôùûü]+/g) || [];
    if (w.some(x => EN_TITOLO.has(x))) return false;
    const pieni = w.filter(x => x.length > 2 && !FUNZ_IT.has(x));
    return !pieni.length || pieni.filter(x => /[aeiouàèéìòù]$/.test(x)).length * 3 >= pieni.length;
  }
  // «Dalla tua libreria» nelle Novità (v109): i seguiti confermati dei Letti che non hai ancora (max 4, dal letto più di recente)
  // e la pila scelta come in «Cosa leggo adesso?» (la sezione la mostra solo se altrimenti sarebbe vuota). Funzione pura.
  function dallaLibreria(books, lingua = "it") {
    const ok = (t, tr) => lingua !== "it" || pareItaliano(t, tr); // v110: solo libri in italiano
    const seguiti = [];
    const letti = books.filter(b => lettura.giaLetto(b) && b.seriesNext && ok(b.seriesNext)).sort((a, b) => String(b.finished || "").localeCompare(String(a.finished || "")));
    for (const b of letti) {
      if (seguiti.length >= 4) break;
      if (books.some(x => sameTitle(x.title, b.seriesNext)) || seguiti.some(x => sameTitle(x.title, b.seriesNext))) continue;
      const n = Number(b.seriesNo);
      seguiti.push({ id: "s:" + (b.id || norm(b.title)), title: b.seriesNext, author: b.author || "", perche: `Il seguito di «${b.title}»`,
        ...(b.series ? { series: b.series } : {}), ...(b.series && Number.isInteger(n) && String(b.seriesNo).trim() !== "" ? { seriesNo: String(n + 1) } : {}) });
    }
    return { seguiti, pila: nextBooks(books.filter(b => b.status !== "da-leggere" || ok(b.title, b.synopsis)), [], () => 0).map(x => ({ book: x.book, perche: x.reason })) };
  }
  window.libreriaNext = Object.freeze({ next: nextBooks });
  // Stesso libro: senza articolo né sottotitolo; per inizio solo da 8 caratteri.
  const titleCore = t => norm(String(t || "").split(/:| - /)[0]).replace(/^(il|lo|la|i|gli|le|l|un|uno|una|the|a|an) /, "");
  function sameTitle(a, b) {
    let x = titleCore(a), y = titleCore(b);
    if (!x || !y) return false;
    if (x.length > y.length) [x, y] = [y, x];
    return x === y || (x.length >= 8 && y.startsWith(x + " "));
  }
  // </regole>

  const dec = n => n == null ? "–" : n.toFixed(1).replace(".", ",");
  const plural = (n, one, many) => `${num(n)} ${n === 1 ? one : many}`;
  // Barra orizzontale con il numero accanto; il valore più alto in --accent.
  const hbar = (label, n, max, title = "") => `<div class="hbar"><span class="hl"${title ? ` title="${esc(title)}"` : ""}>${label}</span><span class="ht"><i class="${n === max ? "top" : ""}" style="width:${max ? Math.round(n / max * 100) : 0}%"></i></span><em>${num(n)}</em></div>`;
  function monthsHTML(m) {
    const max = Math.max(...m);
    return `<div class="months" aria-hidden="true">${m.map(n => `<i class="${n && n === max ? "top" : ""}" style="height:${max ? Math.round(n / max * 100) : 0}%"></i>`).join("")}</div>
      <div class="mlab" aria-hidden="true">${MONTHS.map(x => `<span>${x[0].toUpperCase()}</span>`).join("")}</div>
      <p class="sr">${m.map((n, i) => n ? `${MONTHS[i]} ${n}` : "").filter(Boolean).join(", ")}</p>`;
  }
  const STARS_IT = ["", "una stella", "due stelle", "tre stelle", "quattro stelle", "cinque stelle"];
  const inMese = m => (/^[aeiou]/.test(m) ? "ad " : "a ") + m;
  const elenco = xs => xs.length < 2 ? xs.join("") : xs.slice(0, -1).join(", ") + " e " + xs[xs.length - 1];
  // Mini-dorsi (uno per libro, al massimo 20) accanto a un autore.
  function miniSpines(books) {
    return `<span class="mini" aria-hidden="true">${books.slice(0, 20).map(b => { const p = Number(b.pages) || 0; return `<i style="height:${p > 0 ? 18 + Math.round(Math.min(p, 900) / 900 * 10) : 20}px;background:${colorOf(b)}"></i>`; }).join("")}</span>`;
  }
  // La frase in cima: ogni pezzo compare solo se vero e significativo.
  function ledeHTML(S) {
    const B = t => `<b>${t}</b>`, one = S.read === 1;
    let t = `Hai letto ${one ? B("un") + " libro" : B(num(S.read)) + " libri"}${S.riletture ? `, più ${S.riletture === 1 ? "una rilettura" : `${B(num(S.riletture))} riletture`}` : ""}${S.pages ? `, ${B(num(S.pages))} pagine${one && !S.riletture ? "" : " in tutto"}` : ""}.`;
    const rated = Object.values(S.ratings).reduce((x, y) => x + y, 0), mx = Math.max(...Object.values(S.ratings)), tops = [1, 2, 3, 4, 5].filter(n => S.ratings[n] === mx);
    const mid = [];
    if (rated >= 3 && tops.length === 1) mid.push(`il voto che dai più spesso è ${B(STARS_IT[tops[0]])}, a ${B(num(mx))} ${mx === 1 ? "libro" : "libri"}`);
    const A = S.authors;
    if (A[0] && A[0].count >= 2 && (!A[1] || A[0].count > A[1].count)) mid.push(`l'autore che torna di più è ${B(esc(A[0].name))}, con ${B(num(A[0].count))} titoli`);
    if (mid.length) { const m = mid.join("; "); t += " " + m[0].toUpperCase() + m.slice(1) + "."; }
    const mm = Math.max(...S.months), tm = S.months.map((n, i) => n === mm ? i : -1).filter(i => i >= 0);
    if (S.monthsCount >= 3 && tm.length === 1) t += ` Il mese in cui finisci più libri è ${B(MONTHS[tm[0]])}.`;
    return `<p class="stats-lede">${t}</p>`;
  }
  // Mensola di un anno: dorsi toccabili sul legno, file da 300 unità, paginata come gli scaffali.
  function yearHTML(a, racconto) {
    const shown = a.books.slice(0, state.limit["y" + a.year] || PAGE);
    const nums = plural(a.count, "libro", "libri") + (a.pages ? `, ${num(a.pages)} pagine` : "");
    const d = [a.topAuthor && a.topAuthor.count >= 2 ? `Autore dell'anno <b>${esc(a.topAuthor.name)}</b>` : "", a.topGenre && a.topGenre.count >= 2 ? `Genere <b>${esc(a.topGenre.name)}</b>` : "",
      a.best && a.count >= 2 ? `Il preferito: <b>${esc(a.best.title)}</b>, ${STARS_IT[Math.min(5, Math.round(a.best.rating))]}` : ""].filter(Boolean);
    return `<section class="ys" data-year="${a.year}" aria-labelledby="ys-${a.year}">
      <div class="ys-head"><div><h3 class="ys-n" id="ys-${a.year}" tabindex="-1">${a.year}</h3>
        <p class="ys-m">${nums}${a.avgRating ? `, <span aria-hidden="true">★</span><span class="sr">voto medio</span> ${dec(a.avgRating)}` : ""}</p></div>
        ${racconto ? `<button class="story-btn" type="button" data-story="${a.year}" aria-label="Il racconto del ${a.year}">Il racconto</button>` : ""}</div>
      <div class="ys-shelf${racconto ? " ribbon" : ""}" role="group" aria-label="${a.year}: ${nums}">${ysRows(shown).map(r => `<div class="ys-row">${r.map(b => spineHTML(b, "button", statDim(b))).join("")}</div>`).join("")}</div>
      ${pagerHTML("y" + a.year, shown.length, a.books.length)}
      ${d.length ? `<p class="ys-d">${d.join(". ")}.</p>` : ""}
    </section>`;
  }
  let statsLast = null; // ultimi calcoli, per ridisegnare una sola mensola
  function renderStats(st) {
    const S = st.sempre, curY = new Date().getFullYear(), old = st.anni.filter(a => a.year < curY - 1); // si vedono l'anno in corso (se ha libri) e il passato
    if (!S.read) return `<div class="stats"><p class="stats-empty">Quando segnerai un libro come Letto, qui compariranno le tue statistiche</p></div>`;
    const blk = (key, title, small, body, cls = "") => `<section class="sblk${cls}" data-panel="${key}"><h3>${title}${small ? ` <small>${small}</small>` : ""}</h3>${body}</section>`;
    const maxR = Math.max(...Object.values(S.ratings)), rated = Object.values(S.ratings).reduce((x, y) => x + y, 0), f5 = S.fiveStars.map(b => `<b>${esc(b.title)}</b>`);
    const voti = (rated ? [5, 4, 3, 2, 1].map(n => hbar(`<span class="stars" role="img" aria-label="${n} ${n === 1 ? "stella" : "stelle"}">${"★".repeat(n)}</span>`, S.ratings[n], maxR)).join("") : "") +
      `<p class="hint">${rated ? "" : "Dai un voto dalla scheda del libro per vedere come giudichi le tue letture."}${f5.length ? `Cinque stelle a ${f5.length > 3 ? f5.slice(0, 3).join(", ") + ` e altri ${f5.length - 3}` : elenco(f5)}.` : ""}${S.unrated && rated ? ` ${plural(S.unrated, "libro senza voto", "libri senza voto")}.` : ""}</p>`;
    const D = S.days;
    const tempo = D ? `<div class="tm"><b>${D.avg}</b><span>${D.avg === 1 ? "giorno" : "giorni"} in media per libro</span></div>
        <p class="hint">${D.count === 1 ? `Su un solo libro: <b>${esc(D.fastest.book.title)}</b>.` : `Il più veloce <b>${esc(D.fastest.book.title)}</b>, ${D.fastest.days} ${D.fastest.days === 1 ? "giorno" : "giorni"}. Il più lento <b>${esc(D.slowest.book.title)}</b>, ${D.slowest.days}.`}</p>`
      : `<p class="hint">Aggiungi «Iniziato il» e «Finito il» nella scheda dei libri per sapere quanto tempo ti serve per finirne uno.</p>`;
    const mxm = Math.max(...S.months), tms = S.months.map((n, i) => n === mxm ? MONTHS[i] : "").filter(Boolean);
    const mesi = S.monthsCount ? `${monthsHTML(S.months)}<p class="hint">${tms.length === 1 ? `Leggi di più ${inMese(tms[0])}: ${plural(mxm, "libro", "libri")}.` : tms.length <= 3 ? `Leggi di più ${inMese(elenco(tms))}: ${mxm} libri ciascuno.` : ""}</p>`
      : `<p class="hint">Aggiungi «Finito il» nella scheda dei libri per vedere in quali mesi leggi di più.</p>`;
    const autori = S.authors.length ? `<ul class="list">${S.authors.map(a => `<li><div><b title="${esc(a.name)}">${esc(a.name)}</b><span>${plural(a.count, "libro", "libri")}${a.pages ? `, ${num(a.pages)} pagine` : ""}${a.avgRating ? `, ★ ${dec(a.avgRating)}` : ""}</span></div>${miniSpines(a.books)}</li>`).join("")}</ul>`
      : `<p class="hint">Aggiungi l'autore nella scheda dei libri.</p>`;
    const maxG = S.genres.length ? S.genres[0].count : 0;
    const generi = S.genres.length ? S.genres.map(g => hbar(esc(g.name), g.count, maxG, g.name)).join("") : `<p class="hint">Aggiungi il genere nella scheda dei libri.</p>`;
    return `<div class="stats"><h2 class="stats-title" tabindex="-1">Statistiche</h2>${ledeHTML(S)}
      <div class="stats-cols"><div class="stats-years"><h2 class="sr">Anno per anno</h2>
        ${st.anni.filter(a => a.year >= curY - 1).map(a => yearHTML(a, st.racconti.includes(a.year))).join("")}
        ${old.length ? `<button class="btn ys-more" id="ys-more" type="button" aria-expanded="${statsOld}" aria-controls="ys-old">${statsOld ? "Nascondi gli anni precedenti" : `Mostra gli anni precedenti (${old.length})`}</button><div class="ys-old" id="ys-old"${statsOld ? "" : " hidden"}>${old.map(a => yearHTML(a, st.racconti.includes(a.year))).join("")}</div>` : ""}
        ${st.future ? `<p class="hint stats-future">${st.future === 1 ? "1 libro letto ha" : `${num(st.future)} libri letti hanno`} una data di fine nel futuro: correggila dalla scheda del libro per vederlo negli anni.</p>` : ""}
        ${st.noYear ? `<div class="stats-noyear">${st.noYear === 1 ? "Un libro letto non ha l'anno" : `${num(st.noYear)} libri letti non hanno l'anno`}: se vuoi, aggiungilo dalla scheda del libro e comparirà sulla sua mensola.</div>` : ""}
      </div><div class="sempre"><h2 class="sr">Sempre</h2>
        ${blk("autori", "Autori", "", autori, " span2")}
        ${blk("tempo", "Tempo di lettura", D ? plural(D.count, "libro con le date", "libri con le date") : "", tempo)}
        ${blk("mesi", "Mesi", S.monthsCount ? plural(S.monthsCount, "libro con la data di fine", "libri con la data di fine") : "", mesi)}
        ${blk("voti", "Voti", rated ? `${plural(rated, "libro votato", "libri votati")} · media ${dec(S.avgRating)}` : "nessun voto", voti, " span2")}
        ${blk("generi", "Generi", "", generi, " span2")}
      </div></div></div>`;
  }

  // Racconto a schermo intero di un anno appena concluso: schermate da sfogliare, senza avanzamento automatico.
  function openStory(year) {
    const now = new Date(), a = computeStats(state.books, now).anni.find(x => x.year === year);
    if (!a) return;
    const Y = computeStats(a.books, now).sempre, opener = document.activeElement;
    const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    const slide = (key, body) => `<section class="slide" data-s="${key}">${body}</section>`;
    const list = [slide("copertina", `<p class="big">${year}</p><p class="mid">Hai messo sullo scaffale <b>${a.count === 1 ? "un libro" : a.count + " libri"}</b>.</p><p class="sm">Tocca a destra per continuare</p>`),
      slide("numeri", `<p class="kick">I numeri</p><p class="big">${num(a.count)}</p><p class="mid">${a.count === 1 ? "libro letto" : "libri letti"}</p>${a.pages ? `<p class="big small">${num(a.pages)}</p><p class="mid">pagine</p><p class="sm">In media ${num(Math.max(1, Math.round(a.pages / (leap ? 366 : 365))))} pagine al giorno, tutti i giorni.</p>` : ""}`)];
    if (a.count >= 3) {
      const D = Y.days, topM = a.months.indexOf(Math.max(...a.months));
      if (Y.monthsCount) list.push(slide("mese", `<p class="kick">Il mese più letto</p><p class="big small">${MONTHS[topM][0].toUpperCase() + MONTHS[topM].slice(1)}</p><p class="mid">${plural(a.months[topM], "libro finito", "libri finiti")}</p>${monthsHTML(a.months)}`));
      if (D) list.push(slide("tempo", `<p class="kick">Tempo di lettura</p><p class="big">${D.avg}</p><p class="mid">${D.avg === 1 ? "giorno" : "giorni"} in media per libro</p><p class="sm">Il più veloce: ${esc(D.fastest.book.title)}, in ${plural(D.fastest.days, "giorno", "giorni")}.</p>`));
      if (a.topAuthor) list.push(slide("autore", `<p class="kick">L'autore dell'anno</p><p class="mid name">${esc(a.topAuthor.name)}</p><p class="sm">${plural(a.topAuthor.count, "libro letto", "libri letti")}</p>`));
      if (a.topGenre) list.push(slide("genere", `<p class="kick">Il genere dell'anno</p><p class="mid name">${esc(a.topGenre.name)}</p><p class="sm">${plural(a.topGenre.count, "libro", "libri")} su ${num(a.count)}</p>`));
      if (a.best) list.push(slide("preferito", `<p class="kick">Il preferito del ${year}</p><p class="mid name">${esc(a.best.title)}</p><p class="sm">${esc(a.best.author || "")}</p><p class="stars" role="img" aria-label="${Math.round(a.best.rating)} ${Math.round(a.best.rating) === 1 ? "stella" : "stelle"}">${starStr(Math.round(a.best.rating))}</p>`));
      if (a.avgRating != null) { const mx = Math.max(...Object.values(Y.ratings)); list.push(slide("voti", `<p class="kick">I tuoi voti</p><p class="big">★ ${dec(a.avgRating)}</p><p class="mid">voto medio</p><div class="story-votes">${[5, 4, 3, 2, 1].map(n => hbar(`<span role="img" aria-label="${n} stelle">${"★".repeat(n)}</span>`, Y.ratings[n], mx)).join("")}</div>`)); }
    }
    list.push(slide("chiusura", `<p class="kick">Il tuo ${year}</p><p class="mid">${plural(a.count, "libro", "libri")}, un anno da ricordare.</p><button class="story-done" type="button">Chiudi</button>`));
    // Palco: i libri dell'anno fino a 170 unità (al massimo 12); il preferito c'è sempre, al posto dell'ultimo.
    const stage = []; let tot = 0;
    for (const b of a.books) { const u = statDim(b).u; if (stage.length >= 12 || tot + u > 170) break; stage.push(b); tot += u; }
    if (a.best && !stage.includes(a.best)) { if (stage.length) stage[stage.length - 1] = a.best; else stage.push(a.best); }
    const stageHTML = stage.map((b, k) => spineHTML(b, "span", { w: (statDim(b).u * 0.53).toFixed(2) + "%", h: statDim(b).h }).replace("<span ", `<span${b === a.best && list.some(x => x.includes('data-s="preferito"')) ? " data-best" : ""} `).replace('style="', `style="--i:${k};`)).join("");
    const el = document.createElement("div");
    el.id = "story"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", `Il tuo ${year}`); el.tabIndex = -1;
    el.innerHTML = `<div class="story-bars" aria-hidden="true">${list.map(() => "<i></i>").join("")}</div>
      <div class="story-top"><span>Il tuo anno da lettore</span><button class="story-close" type="button" aria-label="Chiudi il racconto">✕</button></div>
      <div class="story-body">${list.join("")}</div><div class="story-stage" aria-hidden="true">${stageHTML}</div><p class="sr story-live" aria-live="polite"></p>
      <div class="story-nav"><button class="story-prev" type="button" aria-label="Schermata precedente">‹</button><span class="story-count"></span><button class="story-next" type="button" aria-label="Schermata successiva">›</button></div>`;
    document.body.append(el); document.body.style.overflow = "hidden";
    const slides = [...el.querySelectorAll(".slide")], bars = [...el.querySelectorAll(".story-bars i")];
    let i = 0;
    const show = n => {
      i = Math.max(0, Math.min(slides.length - 1, n));
      slides.forEach((x, k) => x.hidden = k !== i);
      bars.forEach((x, k) => x.classList.toggle("on", k <= i));
      const k = slides[i].querySelector(".kick"), body = slides[i].textContent.replace(/\s+/g, " ").trim();
      $(".story-live", el).textContent = `Schermata ${i + 1} di ${slides.length}: ${k ? k.textContent + ". " + body.slice(k.textContent.length).trim() : body}`.slice(0, 240);
      $(".story-count", el).textContent = `${i + 1} di ${slides.length}`;
      const bk = $("[data-best]", el); if (bk) bk.classList.toggle("out", slides[i].dataset.s === "preferito");
      $(".story-prev", el).disabled = i === 0; $(".story-next", el).disabled = i === slides.length - 1;
      const a = document.activeElement; // un pulsante disattivato o nascosto perderebbe il focus: lo riporto sul racconto
      if (a && a !== el && el.contains(a) && (a.disabled || !a.offsetParent)) el.focus();
    };
    const close = () => {
      document.removeEventListener("keydown", keys, true); el.remove(); document.body.style.overflow = "";
      if (opener && opener.isConnected) opener.focus({ preventScroll: true });
      else { const c = document.querySelector(`[data-story="${year}"]`); if (c) c.focus({ preventScroll: true }); }
    };
    function keys(e) {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); }
      else if (e.key === "ArrowRight") { e.preventDefault(); show(i + 1); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); show(i - 1); }
      else if (e.key === "Tab") { // il focus resta nel racconto
        const f = [...el.querySelectorAll("button:not([disabled])")].filter(b => b.offsetParent);
        if (!f.length) return;
        const at = f.indexOf(document.activeElement);
        if (at < 0) { e.preventDefault(); (e.shiftKey ? f[f.length - 1] : f[0]).focus(); }
        else if (e.shiftKey && at === 0) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && at === f.length - 1) { e.preventDefault(); f[0].focus(); }
      }
    }
    document.addEventListener("keydown", keys, true);
    el.addEventListener("click", e => {
      if (e.target.closest(".story-close, .story-done")) return close();
      if (e.target.closest(".story-prev")) return show(i - 1);
      if (e.target.closest(".story-next")) return show(i + 1);
      if (e.target.closest(".story-nav")) return;
      const r = el.getBoundingClientRect();
      show(e.clientX < r.left + r.width / 3 ? i - 1 : i + 1); // tocco: terzo sinistro indietro, il resto avanti
    });
    let x0 = null; // scorrimento orizzontale
    el.addEventListener("touchstart", e => { x0 = e.touches[0].clientX; }, { passive: true });
    el.addEventListener("touchend", e => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; x0 = null; if (Math.abs(dx) > 50) { e.preventDefault(); show(i + (dx < 0 ? 1 : -1)); } });
    show(0); el.focus();
  }

  // Menu: filtri a pillole (telefono), scaffali nella colonna laterale (computer), sezione attiva, vista dorsi/copertine.
  function renderNav() {
    const n = { tutti: state.books.length }; for (const b of state.books) n[b.status] = (n[b.status] || 0) + 1;
    const lib = state.view === "libreria";
    $("#pills").innerHTML = filtri() // tutti i filtri sempre presenti (tranne Interrotti): il controllo segmentato non cambia forma
      .map(([k, l]) => `<button type="button" class="pill" role="radio" data-filter="${k}" aria-checked="${state.filter === k}">${l}<b>${n[k] || 0}</b></button>`).join("");
    $("#side-shelves").innerHTML = `<span class="label">Scaffali</span>` + filtri()
      .map(([k, l]) => `<button type="button" class="shelf-link" data-filter="${k}" aria-pressed="${lib && state.filter === k}">${l}<em>${n[k] || 0}</em></button>`).join("");
    $("#n-all").textContent = n.tutti || "";
    document.querySelectorAll("#dock [data-view]").forEach(t => t.setAttribute("aria-current", t.dataset.view === state.view ? "page" : "false"));
    document.querySelectorAll(".viewsw [data-mode]").forEach(x => x.setAttribute("aria-checked", String(x.dataset.mode === state.mode)));
    sfumaFiltri();
  }
  // v104: sul telefono i filtri che non ci stanno sfumano verso destra (invece di un taglio a metà parola); in fondo la sfumatura sparisce.
  function sfumaFiltri() { const p = $("#pills"); if (!p) return; p.classList.toggle("scorre", p.scrollWidth - p.clientWidth - p.scrollLeft > 2); p.classList.toggle("scorre-sx", p.scrollLeft > 2); }
  $("#pills").addEventListener("scroll", sfumaFiltri, { passive: true });
  addEventListener("resize", sfumaFiltri);
  function render() {
    mostraNome();
    if (apertura === "errore" && state.books.length) apertura = ""; // arrivati da soli
    if (state.filter === "interrotto" && !haInterrotti()) state.filter = "tutti"; // l'ultimo è stato ripreso, finito o eliminato
    document.body.classList.toggle("in-apertura", !!apertura);
    renderTally(); renderNotice(); renderNav(); renderHero();
    const main = $("#main");
    if (apertura) { $("#hero").hidden = true; main.innerHTML = apertura === "carica" ? aperturaHTML() : ""; return; }
    const sk = state.view === "stats" ? statsFocusKey() : null;
    if (state.view === "stats") main.innerHTML = renderStats(statsLast = computeStats(state.books, new Date())); // la ricerca non vale qui: la sua barra è nascosta
    else if (state.view === "novita") {
      const n = leggiNovita();
      if (n.ultimoGiro && n.motore < NOV_MOTORE && !novita.busy) setTimeout(() => giroNovita({ forza: true }).catch(() => {}), 0); // regole nuove: rifà il giro (una volta)
      // v91: mai fatto un giro (installazione nuova: all'avvio la libreria era vuota, i libri sono arrivati dopo dal cloud): parte ora, una volta per sessione
      else if (!n.ultimoGiro && !novita.busy && !novita.senzaRisposta && navigator.onLine) setTimeout(() => giroNovita().catch(() => {}), 0); // se esce subito (altri lavori, pochi voti) riprova al prossimo ridisegno; se le fonti non rispondono, alla prossima apertura dell'app
      main.innerHTML = renderNovita(); segnaNovitaViste();
      if (!novita.completa) setTimeout(() => completaNovita().catch(() => {}), 0); // v111: dettagli mancanti
    }
    else {
      const list = visible().filter(b => state.filter === "tutti" || b.status === state.filter);
      if (state.mode === "dorsi") main.innerHTML = renderShelves(visible()); // gli scaffali da mostrare li sceglie renderShelves
      else main.innerHTML = list.length ? renderCovers(list) : `<p class="hint">${state.q.trim() ? "Nessun libro corrisponde alla ricerca." : "Nessun libro in questo scaffale."}</p>`;
    }
    $("#toolbar").hidden = state.view === "stats" || state.view === "novita";
    $(".viewsw-m").hidden = state.view !== "libreria"; // v99: Dorsi/Copertine vale solo per la libreria
    $("#cerca-apri").hidden = state.view !== "libreria";
    if (cercaInUso()) apriCerca(true);
    aggiornaPallinoNovita();
    wireMain(main);
    if (sk) statsFocusRestore(sk);
  }
  // Ridisegnando le Statistiche il focus non si perde: torna sul dorso (o sul titolo dell'anno, o su «Statistiche»).
  const sheetOpen = () => !!document.querySelector("#scrim:not(.closing)");
  function statsFocusKey() {
    const inYs = el => el && el.closest && el.closest("#main section.ys");
    const a = document.activeElement;
    const el = inYs(a) ? a : sheetOpen() && inYs(lastFocus) ? lastFocus : null;
    if (!el) return null;
    const sec = el.closest("section.ys");
    return { id: el.dataset ? el.dataset.id || null : null, year: Number(sec.dataset.year) };
  }
  function statsFocusRestore(k) {
    const m = $("#main"), dorso = k.id && `[data-id="${CSS.escape(k.id)}"]`,
      t = (dorso && (m.querySelector(`section.ys[data-year="${k.year}"] ${dorso}`) || m.querySelector(`section.ys ${dorso}`))) || m.querySelector(`#ys-${k.year}`) || m.querySelector(".stats-title");
    if (!t) return;
    const box = t.closest("#ys-old"); // il libro è finito in un anno nascosto: si aprono gli anni precedenti
    if (box && box.hidden) { statsOld = true; box.hidden = false; const ym = $("#ys-more"); if (ym) { ym.setAttribute("aria-expanded", "true"); ym.textContent = "Nascondi gli anni precedenti"; } }
    if (sheetOpen()) lastFocus = t; else t.focus({ preventScroll: true });
  }
  function wireMain(root) {
    root.querySelectorAll("[data-wish]").forEach(btn => btn.onclick = () => aggiungiDesiderio(btn.dataset.wish)); // novità (v84)
    root.querySelectorAll("[data-no]").forEach(btn => btn.onclick = () => scartaNovita(btn.dataset.no)); // v114
    root.querySelectorAll("[data-rimetti]").forEach(btn => btn.onclick = () => { rimettiNovita(btn.dataset.rimetti); const s = $(".nov-scarti summary"); if (s) s.focus({ preventScroll: true }); toast("Può tornare tra le novità"); });
    const scartiBox = root.querySelector(".nov-scarti"); if (scartiBox) scartiBox.ontoggle = () => { novita.scartiAperti = scartiBox.open; };
    root.querySelectorAll("[data-nov]").forEach(btn => btn.onclick = () => apriDettaglioNovita(btn.dataset.nov)); // dettaglio (v87)
    root.querySelectorAll("[data-libro]").forEach(btn => btn.onclick = () => { const b = state.books.find(x => x.id === btn.dataset.libro); if (b) openBook(b); }); // «Dalla tua libreria» (v109)
    root.querySelectorAll("[data-story]").forEach(btn => btn.onclick = () => openStory(Number(btn.dataset.story)));
    const ym = root.querySelector("#ys-more");
    if (ym) ym.onclick = () => { statsOld = !statsOld; const box = $("#ys-old"); box.hidden = !statsOld; ym.setAttribute("aria-expanded", statsOld); ym.textContent = statsOld ? "Nascondi gli anni precedenti" : `Mostra gli anni precedenti (${box.querySelectorAll("section.ys").length})`; };
    root.querySelectorAll("[data-goal]").forEach(btn => btn.onclick = openGoal);
    root.querySelectorAll("[data-choose]").forEach(btn => btn.onclick = () => { const s = openSheet(""); fillNext(s); $("button", s).focus(); });
    root.querySelectorAll("[data-id]").forEach(wireItem);
    root.querySelectorAll("[data-more]").forEach(btn => btn.onclick = () => {
      const key = btn.dataset.more;
      state.limit[key] = (state.limit[key] || PAGE) + PAGE;
      if (/^y\d{4}$/.test(key)) { const n = replaceYear(Number(key.slice(1))); const f = n && (n.querySelector("[data-more]") || n.querySelector("[data-less]")); if (f) f.focus({ preventScroll: true }); return; }
      if (key === "covers") { swapIn(); render(); } else replaceShelf(key);
    });
    root.querySelectorAll("[data-less]").forEach(btn => btn.onclick = () => {
      const key = btn.dataset.less;
      state.limit[key] = PAGE;
      if (/^y\d{4}$/.test(key)) {
        const n = replaceYear(Number(key.slice(1)));
        if (n) { const f = n.querySelector("[data-more]"); if (f) f.focus({ preventScroll: true }); if (n.getBoundingClientRect().top < 0) n.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); }
        return;
      }
      if (key === "covers") { render(); $("#toolbar").scrollIntoView({ block: "start" }); return; }
      const sh = document.querySelector(`[data-shelf="${key}"]`);
      replaceShelf(key);
      // Chiudendo la lista torno all'inizio dello scaffale, senza restare in fondo a una lista corta.
      const now = document.querySelector(`[data-shelf="${key}"]`);
      if (now && now.getBoundingClientRect().top < 0) now.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    });
    root.querySelectorAll("[data-page]").forEach(inp => inp.onchange = () => {
      const b = state.books.find(x => x.id === inp.dataset.page); if (!b) return;
      const v = Math.max(0, parseInt(inp.value, 10) || 0);
      pageQuick(b.id, { to: v, manual: true });
    });
    root.querySelectorAll("[data-add]").forEach(btn => btn.onclick = () => pageQuick(btn.dataset.idAdd, { add: Number(btn.dataset.add) }));
    root.querySelectorAll("[data-repeat]").forEach(btn => btn.onclick = () => { const b = state.books.find(x => x.id === btn.dataset.repeat); if (b && b.pageStep) pageQuick(b.id, { add: b.pageStep }); });
    root.querySelectorAll("[data-range]").forEach(r => {
      // Durante il trascinamento cambio solo il numero mostrato; salvo al rilascio.
      r.oninput = () => { const n = root.querySelector(`[data-page="${CSS.escape(r.dataset.range)}"]`); if (n) n.value = r.value; r.setAttribute("aria-valuetext", `pagina ${r.value} di ${r.max}`); for (const e of [r, r.closest(".rcard")?.querySelector(".b3")]) e?.style.setProperty("--pct", 100 * r.value / r.max + "%"); };
      r.onchange = () => pageQuick(r.dataset.range, { to: Number(r.value), manual: true });
    });
    root.querySelectorAll("[data-finish]").forEach(btn => btn.onclick = () => { const b = state.books.find(x => x.id === btn.dataset.finish); if (b) setStatus(b, "letto"); });
  }
  // Modifiche arrivate dal cloud: aggiorno solo le parti che cambiano, senza ridisegnare tutta la pagina (niente sfarfallio).
  // list = [{ id, from, to, moved, added }]: from/to sono lo stato prima e dopo, moved se cambia qualcosa che sposta il libro.
  function refreshChanged(list) {
    if (!list.length) return;
    schedulePersist(); // i dati ricevuti vanno salvati sul dispositivo in ogni caso
    // Le proposte (da leggere) si vedono solo senza letture in corso: altrimenti non ridisegno l'hero, che toglierebbe il focus dalla pagina.
    const reading = state.books.some(b => b.status === "in-lettura");
    if (list.some(x => [x.from, x.to].includes("in-lettura") || x.removed || (!reading && [x.from, x.to].includes("da-leggere")))) renderHero();
    const main = $("#main");
    const visibleNow = () => visible().filter(b => state.filter === "tutti" || b.status === state.filter);
    const focused = document.activeElement;
    if (state.view === "stats" || list.some(x => x.added || x.removed) || haInterrotti() !== !!$("#pills [data-filter=interrotto]") || (state.mode !== "dorsi" && list.some(x => x.moved))) { render(); return; }
    if (state.mode !== "dorsi") { // copertine: solo le copertine cambiate
      list.forEach(x => patchBookSafe(x.id, focused)); renderTally(); renderNav(); return;
    }
    const shelves = new Set();
    for (const x of list) {
      if (x.moved || x.from !== x.to) { if (x.from) shelves.add(x.from); if (x.to) shelves.add(x.to); }
      else patchBookSafe(x.id, focused);
    }
    for (const st of shelves) {
      const old = main.querySelector(`[data-shelf="${st}"]`);
      if (!old || old.contains(focused)) continue; // non tocco lo scaffale mentre stai scrivendo dentro
      replaceShelf(st);
    }
    renderTally(); renderNav();
  }
  // Ridisegna una sola mensola dell'anno da statsLast (niente ricalcolo); restituisce la nuova sezione.
  function replaceYear(year) {
    const old = $("#main").querySelector(`section.ys[data-year="${year}"]`), a = statsLast && statsLast.anni.find(x => x.year === year);
    if (!old || !a) return null;
    const t = document.createElement("template"); t.innerHTML = yearHTML(a, statsLast.racconti.includes(year)).trim();
    const n = t.content.firstElementChild; old.replaceWith(n); wireMain(n); return n;
  }
  function replaceShelf(st) {
    const main = $("#main"), old = main.querySelector(`[data-shelf="${st}"]`);
    if (!old) return;
    const list = visible().filter(b => state.filter === "tutti" || b.status === state.filter);
    const t = document.createElement("template"); t.innerHTML = shelfHTML(st, list).trim();
    const n = t.content.firstElementChild; old.replaceWith(n); wireMain(n);
  }
  function patchBookSafe(id, focused) {
    if (focused && focused.dataset && focused.dataset.page === id) return; // non cambio la pagina che stai scrivendo
    patchBook(id);
  }

  function wireItem(el) {
    el.onclick = () => { if (el.dataset.lp === "1") { el.dataset.lp = ""; return; } const b = state.books.find(x => x.id === el.dataset.id); if (b) openBook(b); };
    wireLongPress(el);
  }
  // Sostituisce solo gli elementi di un libro (dorso, copertina) senza ridisegnare la pagina.
  function patchBook(id) {
    const b = state.books.find(x => x.id === id); if (!b) return;
    if ($(`#hero [data-next="${CSS.escape(id)}"]`)) renderHero();
    document.querySelectorAll(`#main [data-id="${CSS.escape(id)}"], #hero [data-id="${CSS.escape(id)}"]`).forEach(el => {
      let html = null;
      if (el.classList.contains("spine")) html = spineHTML(b);
      else if (el.classList.contains("card")) html = cardHTML(b);
      else if (el.classList.contains("rcover")) html = rcoverHTML(b);
      if (!html) return;
      const t = document.createElement("template"); t.innerHTML = html.trim();
      const n = t.content.firstElementChild; el.replaceWith(n); wireItem(n);
    });
  }

  // Pressione prolungata su un dorso o una copertina: menu rapido per cambiare stato.
  function wireLongPress(el) {
    let t = null, x0 = 0, y0 = 0;
    const cancel = () => { clearTimeout(t); t = null; };
    el.addEventListener("pointerdown", e => {
      x0 = e.clientX; y0 = e.clientY; cancel();
      t = setTimeout(() => { t = null; el.dataset.lp = "1"; const b = state.books.find(x => x.id === el.dataset.id); if (el.closest("section.ys")) el.focus({ preventScroll: true }); if (b) openQuick(b); }, 480);
    });
    el.addEventListener("pointermove", e => { if (t && Math.hypot(e.clientX - x0, e.clientY - y0) > 10) cancel(); });
    ["pointerup", "pointerleave", "pointercancel"].forEach(ev => el.addEventListener(ev, cancel));
    el.addEventListener("contextmenu", e => e.preventDefault());
  }
  function openQuick(b) {
    segnaSuggerimento("pressione"); // il gesto è stato scoperto: niente suggerimento
    const sheet = openSheet(`<div class="quick">
      <div class="quick-top">${coverHTML(b)}<div><h2>${esc(b.title)}</h2><div class="sub">${esc(b.author || "")}</div>${b.status === "interrotto" ? `<div class="sub">${esc(fermoA(b))}</div>` : ""}</div></div>
      <div class="quick-list">${["da-leggere", "in-lettura", "letto"].map(k => `<button class="btn${b.status === k ? " current" : ""}" data-st="${k}" ${b.status === k ? "disabled" : ""}>${{ "da-leggere": b.status === "desiderato" ? "Ho acquistato" : "Da leggere", "in-lettura": b.status === "letto" ? "Rileggilo" : b.status === "interrotto" ? "Riprendi la lettura" : "Inizia a leggerlo", "letto": "Letto" }[k]}${b.status === k ? " · ora qui" : ""}</button>`).join("")}${b.status === "in-lettura" ? `<button class="btn" type="button" data-st="interrotto">Lascialo a metà</button>` : ""}${b.letture && b.status !== "letto" ? `<button class="btn" type="button" data-annulla-ril>Annulla la rilettura</button>` : ""}</div>
      <div class="actions"><button class="btn" id="q-open">Apri la scheda</button><button class="btn ghost" id="q-close">Chiudi</button></div>
      <div class="actions q-del-row"><button class="btn danger" id="q-del" type="button">Elimina</button></div></div>`);
    sheet.querySelectorAll("[data-st]").forEach(btn => btn.onclick = () => { closeSheet(); setStatus(b, btn.dataset.st); });
    const ar = $("[data-annulla-ril]", sheet);
    if (ar) ar.onclick = () => { closeSheet(); const x = state.books.find(y => y.id === b.id) || b; cambiaLettura(x, lettura.annullaRilettura(x)); };
    $("#q-open", sheet).onclick = () => { closeSheet(); openBook(state.books.find(x => x.id === b.id) || b); };
    // Eliminazione in due tocchi, come nella scheda del libro.
    const del = $("#q-del", sheet);
    del.onclick = () => {
      if (!del.dataset.armed) { del.dataset.armed = "1"; del.textContent = "Conferma eliminazione"; return; }
      eliminaConAnnulla(b.id); closeSheet();
    };
    $("#q-close", sheet).onclick = closeSheet;
  }

  /* ---------- schede ---------- */
  let lastFocus = null, sheetGuard = null, sheetCancel = null;
  function openSheet(html, cls = "") {
    lastFocus = document.activeElement; sheetGuard = null;
    document.querySelectorAll(".toast").forEach(t => t.remove());
    const layer = $("#layer");
    layer.innerHTML = `<div class="scrim" id="scrim"><div class="sheet${cls ? " " + cls : ""}" role="dialog" aria-modal="true">${html}</div></div>`;
    $("#scrim").onclick = e => { if (e.target.id === "scrim") dismissSheet(); };
    document.addEventListener("keydown", escClose);
    document.body.style.overflow = "hidden";
    // v108: per VoiceOver e tastiera la scheda prende il nome dal suo titolo, il focus entra e lo sfondo diventa inerte
    const sheet = $(".sheet", layer), h = $("h1, h2", sheet);
    if (h) { h.id = h.id || "sheet-t"; h.tabIndex = -1; sheet.setAttribute("aria-labelledby", h.id); } else sheet.tabIndex = -1;
    $(".wrap").inert = $("#dock").inert = true;
    (h || sheet).focus({ preventScroll: true });
    return sheet;
  }
  function escClose(e) { if (e.key === "Escape") dismissSheet(); }
  // Ricorda lo stato iniziale dei campi: se l'utente chiude (sfondo, Esc, Chiudi) dopo aver cambiato qualcosa, chiede cosa fare.
  function guardSheet(sheet, save, extra = () => "") {
    const snap = () => JSON.stringify([...sheet.querySelectorAll("input:not([type=file]):not(#s-q), textarea")].map(i => i.value)) + extra();
    const first = snap();
    sheetGuard = { dirty: () => snap() !== first, save };
  }
  // then: dopo la chiusura, anche con Salva o Scarta.
  function dismissSheet(then) {
    const sheet = $("#layer .sheet"), go = typeof then == "function" && then;
    if (!sheet || !sheetGuard || !sheetGuard.dirty()) { closeSheet(); go && go(); return; }
    let bar = $(".unsaved", sheet);
    if (!bar) {
      bar = document.createElement("div"); bar.className = "unsaved"; bar.setAttribute("role", "alert");
      bar.innerHTML = `<span>Hai modifiche non salvate.</span><span class="actions"><button class="btn primary" type="button" data-u="save">Salva</button><button class="btn danger" type="button" data-u="drop">Scarta</button><button class="btn ghost" type="button" data-u="back">Continua</button></span>`;
      bar.onclick = e => {
        const u = e.target.dataset && e.target.dataset.u; if (!u) return;
        if (u === "drop") { closeSheet(); bar.go && bar.go(); }
        else if (u === "back") bar.remove();
        else { bar.remove(); sheetGuard.save(); sheetGuard || bar.go && bar.go(); }
      };
      sheet.append(bar);
    }
    bar.go = go;
    bar.querySelector("button").focus();
  }
  function closeSheet() {
    const cancel = sheetCancel; sheetCancel = null; if (cancel) cancel();
    sheetGuard = null;
    if (stopScan) stopScan();
    document.removeEventListener("keydown", escClose); document.body.style.overflow = "";
    $(".wrap").inert = $("#dock").inert = false;
    const scrim = $("#scrim");
    const done = () => { if (scrim && scrim.isConnected) scrim.remove(); };
    if (scrim && !matchMedia("(prefers-reduced-motion: reduce)").matches) { scrim.classList.add("closing"); setTimeout(done, 180); } else done();
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  }

  const VERDICTS = ["", "Non mi è piaciuto", "Così così", "Mi è piaciuto", "Bellissimo", "Lo rileggerei"];
  const verdict = (n, status) => n >= 1 && n <= 5 ? VERDICTS[n] : status === "letto" ? "Tocca una stella per dare il voto" : "Il voto, quando vuoi";
  const rateHTML = b => `<div class="field rate-f"><span class="label">Voto</span><div class="rate" id="f-rate">${[1, 2, 3, 4, 5].map(n => `<button type="button" data-n="${n}" class="${(b.rating || 0) >= n ? "on" : ""}" aria-label="${n} stelle">★</button>`).join("")}</div><p class="verdict" id="f-verdict" aria-live="polite">${verdict(b.rating || 0, b.status || "letto")}</p></div>`;
  // Blocchi della lettura: stato, voto (se Letto), date, pagina; poi citazione, note e voto (se non Letto). Usati dalla scheda del libro e da Nuovo libro.
  function readingHead(b, rate = true) {
    return `<div class="rf rf-head">
      <div class="field"><span class="sr" id="f-status-l">Stato</span>
        <input type="hidden" id="f-status" value="${esc(b.status || "da-leggere")}">
        <div class="seg" role="radiogroup" aria-labelledby="f-status-l">${["da-leggere", "in-lettura", "letto"].map(k => `<button type="button" role="radio" data-v="${k}" aria-checked="${b.status === k}">${STATUS_ONE[k]}</button>`).join("")}<span class="seg-ink"></span></div>
      </div>
      ${rate ? rateHTML(b) : ""}
      <div class="period" id="f-period">
        <p class="sr" id="f-period-sr"></p>
        <p class="pline"><span class="pw pl" id="f-pw-lead" aria-hidden="true" hidden></span><span class="pc" id="f-pc-start"><span class="pw" aria-hidden="true"></span><label class="dt"><span class="dv" aria-hidden="true"></span><input id="f-started" type="date" aria-label="Iniziato il" value="${esc(b.started || "")}"></label></span><span class="pc" id="f-pc-end"><span class="pw" aria-hidden="true"></span><label class="dt"><span class="dv" aria-hidden="true"></span><input id="f-finished" type="date" aria-label="Finito il" value="${esc(b.finished || "")}"${b.finishedAuto ? ' data-auto="1"' : ""}${b.status === "letto" ? "" : " disabled"}></label></span><span class="pc" id="f-pc-stop" hidden><span class="pw" aria-hidden="true"></span><label class="dt"><span class="dv" aria-hidden="true"></span><input id="f-stopped" type="date" aria-label="Interrotto il" value="${esc(b.stopped || "")}"></label></span></p>
        <p class="psub" id="f-psub" hidden></p>
        <button class="btn" type="button" id="f-riprendi" hidden>Riprendi la lettura</button>
        <p class="hint" id="f-pend-hint" hidden>La data di fine si sceglie quando lo segni come letto.</p>
        <p class="hint err" id="f-date-err" role="alert" hidden></p>
        <p class="hint" id="f-date-est" hidden>Fine stimata: 20 giorni dopo l'inizio, modificala se serve.</p>
        <div class="field" id="f-year-row"${b.status === "letto" && !b.finished ? "" : " hidden"}><label for="f-year">oppure solo l'anno</label><input id="f-year" type="number" inputmode="numeric" min="1900" max="${new Date().getFullYear()}" value="${esc(b.finishedYear || "")}" placeholder="es. 2019" aria-describedby="f-year-err"><p class="hint err" id="f-year-err" role="alert" hidden></p></div>
        ${needsDates(b) ? `<p class="hint stale-note" id="s-stale"><i class="badge inline" aria-hidden="true">!</i><span>Periodo di lettura da aggiornare: ${b.finished || b.finishedYear ? esc(dateProblem(b.started || "", b.finished || "").msg) : "aggiungi la data di fine, o almeno l'anno."}</span></p>` : ""}
        ${senzaVoto(b) ? `<p class="hint stale-note" id="s-stale-voto"><i class="badge inline" aria-hidden="true">!</i><span>Manca il voto: scegli le stelle sotto la copertina.</span></p>` : ""}
      </div>
      <div class="volte-l" id="f-volte" hidden></div>
      <div class="pblk" id="f-pblk">
        <div class="pbig"><label for="f-page">pag.</label> <input id="f-page" type="number" inputmode="numeric" min="0" value="${esc(b.status === "letto" && b.pages ? b.pages : b.page || "")}" placeholder="${b.pages ? "su " + b.pages : ""}"> <span id="f-pof"></span></div>
        <input type="range" id="f-range" min="0" max="${esc(b.pages || 0)}" value="${esc(b.page || 0)}" aria-label="Avanzamento di ${esc(b.title || "")}">
        <div class="pq"><button type="button" class="btn" id="f-p10" aria-label="Aggiungi 10 pagine a ${esc(b.title || "")}">+10</button><button type="button" class="btn" id="f-pstep" data-step="${esc(b.pageStep || "")}" aria-label="Aggiungi ${esc(b.pageStep || "")} pagine a ${esc(b.title || "")}"${b.pageStep ? "" : " hidden"}>+${esc(b.pageStep || "")}</button></div>
        <button type="button" class="lascia" id="f-lascia" hidden>Lascialo a metà</button>
      </div>
    </div>`;
  }
  function readingMemo(b) {
    return `<div class="rf rf-memo">
      <div class="field quote"><label class="sr" for="f-quote">Citazione preferita</label><span class="qm" aria-hidden="true">«</span><textarea id="f-quote" placeholder="«Una frase da ricordare»">${esc(b.quote || "")}</textarea><span class="qm qe" aria-hidden="true">»</span></div>
      <div class="field notes"><label for="f-notes">Le tue note</label><textarea id="f-notes" placeholder="Cosa ti è rimasto di questo libro?">${esc(b.notes || "")}</textarea></div>
    </div>`;
  }
  // Trama ridotta a 4 righe: «…» compare solo se il testo non ci sta.
  function synClamp(sheet) {
    const sy = $("#s-syn", sheet), m = $("#s-syn-more", sheet); if (!sy || !m) return;
    requestAnimationFrame(() => { m.hidden = !sy.classList.contains("open") && sy.scrollHeight <= sy.clientHeight + 1; });
  }
  // Copertina del frontespizio e quella di «Sullo scaffale» insieme.
  const lookCover = b => coverHTML(b).replace('class="cover', 'class="looks-cover cover');
  function coverSync(sheet, b) {
    const a = $(".sheet-top .b3", sheet); if (a) a.outerHTML = libro3dHTML(b, "dorso");
    const h = $(".sheet-top .alone", sheet); if (h) h.outerHTML = aloneHTML(b);
    const l = $(".looks-cover", sheet); if (l) l.outerHTML = lookCover(b);
  }
  function dataFields(b) {
    return `
      <div class="field"><label for="d-title">Titolo</label><input id="d-title" value="${esc(b.title || "")}" autocomplete="off"></div>
      <div class="field"><label for="d-author">Autore</label><input id="d-author" value="${esc(b.author || "")}" autocomplete="off"></div>
      <div class="grid-serie">
        <div class="field"><label for="d-series">Serie</label><input id="d-series" list="series-list" maxlength="80" value="${esc(b.series || "")}" autocomplete="off"></div>
        <div class="field"><label for="d-series-no">N.</label><input id="d-series-no" inputmode="decimal" maxlength="6" value="${esc(b.seriesNo || "")}" autocomplete="off"></div>
      </div>
      <datalist id="series-list">${[...seriesNames().values()].sort((x, y) => x.localeCompare(y, "it")).map(s => `<option value="${esc(s)}">`).join("")}</datalist>
      <div class="grid2">
        <div class="field"><label for="d-year">Anno</label><input id="d-year" inputmode="numeric" value="${esc(b.year || "")}"></div>
        <div class="field"><label for="d-pages">Pagine</label><input id="d-pages" inputmode="numeric" value="${esc(b.pages || "")}"></div>
      </div>
      <div class="grid2">
        <div class="field"><label for="d-genre">Genere</label><input id="d-genre" value="${esc(b.genre || "")}"></div>
        <div class="field"><label for="d-call">Segnatura</label><input id="d-call" value="${esc(b.callNo || "")}" placeholder="Facoltativa"></div>
      </div>`;
  }
  // `esistente`: scheda di un libro già in libreria. Lì cambiare lo stato è un passaggio (regole di lettura): l'inizio
  // si aggiorna subito, così si vede prima di salvare. In Nuovo libro no: non c'è uno stato di partenza.
  function wireRating(sheet, holder, { esistente = false } = {}) {
    const seg = $(".seg", sheet);
    const s0 = $("#f-started", sheet), f0 = $("#f-finished", sheet), st0 = $("#f-status", sheet);
    const orig = esistente && s0 && f0 && st0 ? { st: st0.value, started: s0.value, finished: f0.value, auto: f0.dataset.auto, page: $("#f-page", sheet).value } : null;
    if (orig) wireVolte(sheet, holder, orig);
    if (orig) [s0, f0].forEach(el => el.addEventListener("change", () => { el.dataset.hand = "1"; })); // date scelte a mano: non le rimetto com'erano
    if (seg) {
      const sync = () => { const on = seg.querySelector('[aria-checked="true"]'); const ink = seg.querySelector(".seg-ink");
        if (on && ink) { ink.style.width = on.offsetWidth + "px"; ink.style.transform = `translateX(${on.offsetLeft - 3}px)`; ink.style.opacity = 1; } };
      seg.querySelectorAll("button").forEach(btn => btn.onclick = () => {
        if (btn.dataset.v === $("#f-status", sheet).value) return; // stato già scelto: niente da cambiare
        seg.querySelectorAll("button").forEach(x => x.setAttribute("aria-checked", String(x === btn)));
        const lasciato = $("#f-status", sheet).value;
        $("#f-status", sheet).value = btn.dataset.v; sync();
        const fin = $("#f-finished", sheet); // la data di fine ha senso solo per un libro letto
        if (orig) { // come lettura.passa, a partire dallo stato con cui si è aperta la scheda
          const v = btn.dataset.v, back = v === orig.st;
          if (orig.st === "letto") { // le date corrette mentre era Letto valgono per quella lettura; tornando a Letto si ritrovano
            // Un inizio dopo la fine di prima (o vicino a oggi, se non c'era una fine) è già quello della rilettura: la fine l'ha spostata l'app.
            if (lasciato === "letto") {
              const prima = holder.finished || (holder.finishedYear ? holder.finishedYear + "-12-31" : ""), nuova = f0.dataset.auto && (prima ? s0.value > prima : f0.value === today());
              Object.assign(orig, { started: s0.value, finished: f0.value, auto: f0.dataset.auto });
              delete f0.dataset.hand;
              if (nuova) s0.dataset.hand = "1";
              else {
                const y = f0.value ? "" : $("#f-year", sheet).value.trim(), metti = (k, x) => { if (String(holder[k] || "") !== String(x || "")) { if (x) holder[k] = x; else delete holder[k]; } };
                metti("started", s0.value); metti("finished", f0.value); metti("finishedAuto", f0.dataset.auto ? true : "");
                if (!y || (Number(y) >= 1900 && Number(y) <= new Date().getFullYear())) metti("finishedYear", y && Number(y));
                delete s0.dataset.hand;
              }
            } else if (back) delete s0.dataset.hand;
          }
          if (!s0.dataset.hand) { s0.value = s0.dataset.ok = back ? orig.started : (v === "in-lettura" && (lettura.rilettura(holder, today()) || !orig.started) ? today() : orig.started); s0.max = today(); }
          if (back && v === "letto" && !f0.dataset.hand && !s0.dataset.hand) { f0.value = f0.dataset.ok = orig.finished; if (orig.auto) f0.dataset.auto = orig.auto; else delete f0.dataset.auto; }
        }
        if (fin) { fin.disabled = btn.dataset.v !== "letto"; if (fin.disabled) { fin.value = ""; fin.dataset.ok = ""; } fin.min = $("#f-started", sheet).value || ""; }
        if (orig) { // una rilettura riparte senza pagina
          const pg = $("#f-page", sheet), ril = btn.dataset.v === "in-lettura" && lettura.rilettura(holder, today());
          if (ril && pg) { pg.value = pg.dataset.orig = ""; pg.readOnly = false; } else if (pg && orig.st === "letto") { pg.value = pg.dataset.orig = orig.page; pg.readOnly = false; }
          sheet.syncVolte();
        }
        syncYearRow(sheet); syncPage(sheet); syncPeriod(sheet);
        const vd = $("#f-verdict", sheet); if (vd) vd.textContent = verdict(holder.rating || 0, btn.dataset.v);
      });
      const fin = $("#f-finished", sheet); if (fin) fin.addEventListener("input", () => syncYearRow(sheet));
      wireDates(sheet); wireDateSlots(sheet);
      const dp = $("#d-pages", sheet); if (dp) dp.addEventListener("input", () => syncPage(sheet));
      syncPage(sheet);
      requestAnimationFrame(sync);
    }
    sheet.querySelectorAll("#f-rate button").forEach(btn => btn.onclick = () => {
      const n = Number(btn.dataset.n); holder.rating = holder.rating === n ? 0 : n;
            sheet.querySelectorAll("#f-rate button").forEach(x => x.classList.toggle("on", Number(x.dataset.n) <= holder.rating));
      const vd = $("#f-verdict", sheet); if (vd) vd.textContent = verdict(holder.rating, ($("#f-status", sheet) || { value: "letto" }).value);
    });
  }
  // Elenco delle letture (v117): nella scheda, sotto le date, dalla più recente; per un Letto c'è anche quella attuale, con le date
  // scritte sopra. Cambiando stato mostra già come sarà dopo «Salva». Ogni lettura finita si può togliere.
  function syncVolte(sheet, b, nota = "") {
    const box = $("#f-volte", sheet); if (!box) return;
    const st = $("#f-status", sheet).value, passate = b.letture || [], ril = st === "in-lettura" && lettura.rilettura(b, today());
    const righe = ril ? lettura.archivia(b) : [...passate], n = righe.length + (st === "letto" ? 1 : 0), elenco = righe.length > 0;
    if (st === "letto") righe.push({ started: $("#f-started", sheet).value, finished: $("#f-finished", sheet).value, finishedYear: $("#f-year", sheet).value.trim() });
    box.hidden = !elenco && !nota;
    const html = (elenco ? `<h3>${st === "letto" ? `Letto ${n} volte` : `Già letto ${n === 1 ? "una volta" : n + " volte"}`}</h3><ul>${righe.map((x, i) => {
      const q = quandoLetto(x), g = x.started && x.finished ? dayDiff(x.started, x.finished) + 1 : 0, nome = i ? `La ${i + 1}ª` : "La prima";
      return `<li><span>${nome}: ${esc(q)}</span><span class="gg">${g > 0 ? (g === 1 ? "1 giorno" : g + " giorni") : ""}</span>${ril && i >= passate.length ? "" : `<button type="button" data-togli="${i}" aria-label="Togli la lettura: ${esc(q)} (${nome.toLowerCase()})">Togli</button>`}</li>`;
    }).reverse().join("")}</ul>` : "") + (nota ? `<p class="hint" role="status">${nota}</p>` : "");
    if (box.dataset.html !== html) { box.innerHTML = html; box.dataset.html = html; }
  }
  function wireVolte(sheet, b, orig) {
    let nota = "";
    sheet.syncVolte = () => syncVolte(sheet, b, nota); // la richiama syncPeriod, quando cambiano le date
    sheet.syncVolte();
    $("#f-volte", sheet).onclick = e => { // si tiene con Salva
      const t = e.target.closest("[data-togli]"); if (!t) return;
      const i = Number(t.dataset.togli), ultima = i === b.letture.length, x = ultima ? b.letture[i - 1] : null; // tolta quella attuale, torna attuale quella prima
      b.letture = b.letture.filter((_, k) => k !== (ultima ? i - 1 : i)); if (!b.letture.length) delete b.letture;
      nota = "Lettura tolta: tocca Salva per confermare.";
      if (ultima) {
        const s0 = $("#f-started", sheet), f0 = $("#f-finished", sheet);
        ["started", "finished", "finishedYear", "finishedAuto"].forEach(k => delete b[k]);
        Object.assign(b, x, { status: "letto" });
        Object.assign(orig, { st: "letto", started: x.started || "", finished: x.finished || "", auto: undefined, page: b.pages || "" });
        s0.value = s0.dataset.ok = orig.started; f0.value = f0.dataset.ok = orig.finished; f0.min = orig.started;
        [s0, f0].forEach(el => { delete el.dataset.hand; delete el.dataset.auto; el.removeAttribute("aria-invalid"); });
        $("#f-year", sheet).value = x.finishedYear || ""; $("#f-date-err", sheet).hidden = $("#f-date-est", sheet).hidden = true;
        syncYearRow(sheet); syncPage(sheet); syncPeriod(sheet);
      } else sheet.syncVolte();
      const f = $("#f-volte button", sheet) || $("#s-save", sheet); f.focus({ preventScroll: true });
    };
  }
  // Coerenza delle date di lettura: né nel futuro, la fine non prima dell'inizio. `edited` dice quale campo si sta cambiando.
  function dateProblem(started, finished, edited = "finished") {
    const t = today();
    if (finished && finished > t) return { field: "finished", msg: "La data di fine non può essere nel futuro." };
    if (started && started > t) return { field: "started", msg: "La data di inizio non può essere nel futuro." };
    if (started && finished && finished < started)
      return edited === "started" ? { field: "started", msg: "La data di inizio non può seguire quella di fine." } : { field: "finished", msg: "La data di fine non può precedere quella di inizio." };
    return null;
  }
  function wireDates(sheet) {
    const sta = $("#f-started", sheet), fin = $("#f-finished", sheet), err = $("#f-date-err", sheet), est = $("#f-date-est", sheet), yr = $("#f-year", sheet);
    if (!sta || !fin) return;
    const say = (field, msg) => { err.hidden = !msg; err.textContent = msg || ""; [sta, fin].forEach(x => x.removeAttribute("aria-invalid")); if (msg && field) field.setAttribute("aria-invalid", "true"); };
    const limits = () => { const t = today(); sta.max = t; fin.min = sta.value || ""; fin.max = t; }; // l'inizio può superare la fine: la fine si sposta
    [sta, fin].forEach(el => {
      el.dataset.ok = el.value; // ultimo valore coerente: se la nuova scelta non lo è, si torna a questo
      el.addEventListener("change", () => {
        // Nuovo inizio dopo la fine già scritta: tengo l'inizio e sposto la fine (sotto), invece di rifiutare la scelta.
        const moved = el === sta && sta.value && fin.value && !fin.disabled && sta.value > fin.value && sta.value <= today();
        if (moved) fin.value = "";
        const pr = dateProblem(sta.value, fin.value, el === sta ? "started" : "finished");
        if (pr) { el.value = el.dataset.ok; say(el, pr.msg); } else { el.dataset.ok = el.value; say(null); }
        est.hidden = true;
        if (el === fin) delete fin.dataset.auto; // fine scelta a mano: non la tocco più
        // Libro letto senza fine (o con la fine messa dall'app) né anno: dall'inizio stimo la fine 20 giorni dopo (mai oltre oggi).
        if (el === sta && sta.value && !pr && (!fin.value || fin.dataset.auto) && !fin.disabled && !(yr && yr.value)) {
          const d = new Date(sta.value + "T12:00"); d.setDate(d.getDate() + 20);
          const v = new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
          fin.value = fin.dataset.ok = v < today() ? v : today(); fin.dataset.auto = "1"; est.hidden = false;
          est.textContent = (moved ? "Fine spostata a 20 giorni dopo il nuovo inizio" : "Fine stimata: 20 giorni dopo l'inizio") + ", modificala se serve.";
        }
        limits(); syncYearRow(sheet); syncPeriod(sheet);
      });
    });
    limits();
    // v119: la data di interruzione non può essere nel futuro né prima dell'inizio; una scelta sbagliata torna com'era.
    const stop = $("#f-stopped", sheet); stop.dataset.ok = stop.value; stop.max = today();
    [sta, stop].forEach(el => el.addEventListener("change", () => {
      if ($("#f-status", sheet).value !== "interrotto") return;
      stop.removeAttribute("aria-invalid");
      const pr = stopProblem(sheet, el === sta ? "started" : "stopped");
      if (pr) { el.value = el.dataset.stopOk ?? el.defaultValue; el.dataset.ok = el.value; say(el, pr.msg); } else { el.dataset.stopOk = el.dataset.ok = el.value; if (el === stop) say(null); }
      syncPeriod(sheet);
    }));
  }
  function stopProblem(sheet, edited) {
    const S = $("#f-started", sheet).value, F = $("#f-stopped", sheet).value;
    if ($("#f-status", sheet).value !== "interrotto" || !F) return null;
    if (F > today()) return { field: "stopped", msg: "La data di interruzione non può essere nel futuro." };
    if (S && F < S) return edited === "started" ? { field: "started", msg: "La data di inizio non può seguire quella di interruzione." } : { field: "stopped", msg: "La data di interruzione non può precedere quella di inizio." };
    return null;
  }
  function badDates(sheet) {
    const sta = $("#f-started", sheet), fin = $("#f-finished", sheet);
    if (!sta || !fin) return false;
    const pr = dateProblem(sta.value, fin.disabled ? "" : fin.value) || stopProblem(sheet);
    if (!pr) return false;
    const err = $("#f-date-err", sheet), el = pr.field === "started" ? sta : pr.field === "stopped" ? $("#f-stopped", sheet) : fin;
    err.hidden = false; err.textContent = pr.msg; el.setAttribute("aria-invalid", "true"); el.focus();
    return true;
  }
  // Riscrive solo testi e `hidden` della frase delle date, del ritmo e dei suggerimenti: i campi data non si ricreano mai.
  function syncPeriod(sheet) {
    const st0 = $("#f-status", sheet), per = $("#f-period", sheet); if (!st0 || !per) { syncColophon(sheet); return; }
    const st = st0.value, yv = $("#f-year", sheet), y = yv ? Number(yv.value.trim()) : 0;
    sheet.dataset.st = st; // lo stile nasconde citazione, note e voto per i Da leggere
    const started = $("#f-started", sheet).value, finished = $("#f-finished", sheet).value, pages = parseInt($("#d-pages", sheet).value, 10) || 0;
    const r = periodText({ status: st, started, finished, year: Number.isInteger(y) && y >= 1900 && y <= new Date().getFullYear() ? y : "", pages, page: $("#f-page", sheet).value, stopped: $("#f-stopped", sheet).value });
    const lead = $("#f-pw-lead", sheet); lead.textContent = r.lead; lead.hidden = !r.lead;
    [["#f-pc-start", r.showStart, r.startWord, r.startText], ["#f-pc-end", r.showEnd, r.endWord, r.endText], ["#f-pc-stop", r.showStop, r.stopWord, r.stopText]].forEach(([id, show, word, text]) => {
      const c = $(id, sheet); c.hidden = !show; c.querySelector(".pw").textContent = word; c.querySelector(".dv").textContent = text;
    });
    let sub = r.sub;
    if (st === "in-lettura") { const t = today(); sub = paceText(readingPace({ started, page: parseInt($("#f-page", sheet).value, 10) || 0, pages }, t), t); }
    const ps = $("#f-psub", sheet); ps.textContent = sub; ps.hidden = !sub || st === "da-leggere";
    $("#f-pend-hint", sheet).hidden = st !== "in-lettura";
    $("#f-riprendi", sheet).hidden = st !== "interrotto";
    $("#f-period-sr", sheet).textContent = r.sr + (st === "in-lettura" && sub ? " " + sub : "");
    if (sheet.syncVolte) sheet.syncVolte();
    syncColophon(sheet);
  }
  // Colophon: dati del libro (dai campi della scheda) e chiusa «Finito di leggere…». Non c'è in Nuovo libro.
  const MFMT = new Intl.DateTimeFormat("it-IT", { month: "long", year: "numeric" });
  function syncColophon(sheet) {
    const colo = $("#s-colo", sheet); if (!colo) return;
    const val = id => ($(id, sheet).value || "").trim(), facts = $("#s-colo-facts", sheet), rows = [];
    const row = (...parts) => { const p = document.createElement("p"); parts.forEach(x => { if (typeof x === "string") p.append(x); else { const b = document.createElement("b"); b.textContent = x.t; if (x.mono) b.className = "mono"; p.append(b); } }); rows.push(p); };
    const year = val("#d-year"), pages = parseInt(val("#d-pages"), 10) || 0, genre = val("#d-genre"), call = val("#d-call"), isbn = colo.dataset.isbn || "";
    if (year) row("Pubblicato nel ", { t: year });
    if (pages && genre) row({ t: String(pages) }, (pages === 1 ? " pagina, " : " pagine, ") + genre.toLowerCase());
    else if (pages) row({ t: String(pages) }, pages === 1 ? " pagina" : " pagine");
    else if (genre) row(genre[0].toUpperCase() + genre.slice(1));
    if (call) row("Segnatura ", { t: call, mono: true });
    if (isbn) row("ISBN ", { t: isbn });
    if (!rows.length) row("Nessun dato del libro: aggiungili con «Modifica i dati del libro».");
    facts.replaceChildren(...rows);
    const f = $("#f-status", sheet), st = f ? f.value : colo.dataset.st, S = f ? $("#f-started", sheet).value : "", F = f ? $("#f-finished", sheet).value : "", yv = $("#f-year", sheet) ? Number($("#f-year", sheet).value.trim()) : 0;
    let l1 = "Nella lista dei desideri";
    if (st === "letto") l1 = isoOk(F) ? "Finito di leggere nel mese di " + MFMT.format(new Date(F + "T12:00")) : Number.isInteger(yv) && yv >= 1900 && yv <= new Date().getFullYear() ? "Finito di leggere nel " + yv : "Finito di leggere (data da aggiungere)";
    else if (st === "in-lettura") l1 = isoOk(S) ? "In lettura dal mese di " + MFMT.format(new Date(S + "T12:00")) : "In lettura";
    else if (st === "da-leggere") l1 = "In attesa di essere letto";
    else if (st === "interrotto") { const X = $("#f-stopped", sheet).value; l1 = "Lasciato a metà" + (isoOk(X) ? " nel mese di " + MFMT.format(new Date(X + "T12:00")) : ""); }
    $(".l1", colo).textContent = l1;
    $(".l2", colo).textContent = nomeLibreria().replace(/^Libreria di /, "nella libreria di ").replace(/^La mia libreria$/, "nella mia libreria");
  }
  // Data toccabile: il campo vero è sovrapposto e trasparente; sul computer il clic apre il calendario con showPicker().
  function wireDateSlots(sheet) {
    ["#f-started", "#f-finished", "#f-stopped"].forEach(id => {
      const el = $(id, sheet); if (!el) return;
      const open = () => { try { el.showPicker(); } catch {} };
      el.addEventListener("click", open);
      el.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") open(); });
    });
    sheet.querySelectorAll("#f-year, #f-page, [id^=d-]").forEach(el => el.addEventListener("input", () => syncPeriod(sheet)));
    syncPeriod(sheet);
  }
  // «oppure solo l'anno» solo per un libro letto senza data di fine
  function syncYearRow(sheet) { const r = $("#f-year-row", sheet); if (r) r.hidden = !($("#f-status", sheet).value === "letto" && !$("#f-finished", sheet).value); }
  // Un libro letto ha letto tutte le pagine: la pagina attuale segue il totale (e non si cambia a mano).
  function syncPage(sheet) {
    const pg = $("#f-page", sheet); if (!pg) return;
    if (pg.dataset.orig === undefined) pg.dataset.orig = pg.value;
    const tot = parseInt($("#d-pages", sheet) && $("#d-pages", sheet).value, 10) || 0, st = $("#f-status", sheet).value, done = st === "letto" && tot > 0;
    if (done) { pg.readOnly = true; pg.value = tot; } else { if (pg.readOnly) pg.value = pg.dataset.orig; pg.readOnly = false; } // si riprende il valore di apertura solo tornando da Letto
    pg.placeholder = tot ? "su " + tot : "";
    const blk = $("#f-pblk", sheet); if (blk) blk.hidden = st !== "in-lettura";
    const rg = $("#f-range", sheet), cur = parseInt(pg.value, 10) || 0, pct = tot ? Math.min(100, Math.round(cur / tot * 100)) : 0;
    if (rg) { rg.hidden = !tot; rg.max = tot; rg.value = cur; rg.style.setProperty("--pct", (tot ? Math.min(100, cur / tot * 100) : 0) + "%"); rg.setAttribute("aria-valuetext", `pagina ${cur} di ${tot}`); }
    const pof = $("#f-pof", sheet); if (pof) pof.textContent = tot ? `di ${tot} · ${pct}%` : "di ?";
  }
  // Cursore, +10 e +N nella scheda: cambiano solo il campo della pagina (si salva con Salva) e non toccano `pageStep`.
  function wirePageCtl(sheet) {
    const pg = $("#f-page", sheet); if (!pg) return;
    const fire = () => pg.dispatchEvent(new Event("input", { bubbles: true }));
    const add = n => { const tot = parseInt($("#d-pages", sheet).value, 10) || 0, v = (parseInt(pg.value, 10) || 0) + n; pg.value = tot ? Math.min(v, tot) : v; fire(); };
    $("#f-range", sheet).addEventListener("input", e => { pg.value = e.target.value; fire(); });
    $("#f-p10", sheet).onclick = () => add(10);
    const st = $("#f-pstep", sheet); st.onclick = () => add(Number(st.dataset.step) || 0);
    pg.addEventListener("input", () => syncPage(sheet));
  }
  // «Solo l'anno» scritto ma fuori da 1900–anno corrente: avviso sotto il campo e niente salvataggio.
  // v83: un libro Letto si salva solo con le stelle (scheda e Nuovo libro).
  // v107: il voto è facoltativo. Chi salva un libro appena passato a Letto senza stelle non viene fermato:
  // un avviso dopo il salvataggio offre «Dai le stelle» (il pallino «voto da aggiungere» resta come promemoria).
  const nuovoSenzaVoto = (sheet, holder) => { const st = $("#f-status", sheet); return !!st && st.value === "letto" && !(Number(holder.rating) > 0) && holder.status !== "letto"; };
  const avvisoSenzaVoto = (id, testo) => toast(testo + " · senza voto", { label: "Dai le stelle", run: () => { const x = state.books.find(y => y.id === id); if (x) chiediStelle(x, n => { const y = n && state.books.find(z => z.id === id); if (y) salvaLibro({ ...y, rating: n }); }); } });
  function badYear(sheet) {
    const row = $("#f-year-row", sheet), inp = $("#f-year", sheet), err = $("#f-year-err", sheet);
    if (!row || !inp) return false;
    const v = inp.value.trim(), y = Number(v), max = new Date().getFullYear();
    const bad = !row.hidden && v !== "" && !(Number.isInteger(y) && y >= 1900 && y <= max);
    err.hidden = !bad; err.textContent = bad ? `Scrivi un anno tra 1900 e ${max}, oppure lascia vuoto.` : "";
    if (bad) { inp.setAttribute("aria-invalid", "true"); inp.focus(); } else inp.removeAttribute("aria-invalid");
    return bad;
  }
  function readReading(sheet, b) {
    if (!$("#f-status", sheet)) return; // un libro nella lista dei desideri non ha campi di lettura
    const was = b.status, st = $("#f-status", sheet).value;
    if ((st === "in-lettura" || st === "interrotto") && lettura.rilettura(b, today())) b.letture = lettura.archivia(b); // prima di riscrivere le date
    b.status = st;
    b.started = $("#f-started", sheet).value; b.finished = $("#f-finished", sheet).value;
    b.finishedAuto = $("#f-finished", sheet).dataset.auto ? true : undefined;
    b.stopped = st !== "interrotto" ? undefined : $("#f-stopped", sheet).value || (was === "interrotto" ? undefined : today());
    if (b.status !== "letto") b.finished = ""; // la fine vale solo per un libro letto
    const y = $("#f-year", sheet); b.finishedYear = y && b.status === "letto" && !b.finished ? y.value.trim() : undefined;
    b.notes = $("#f-notes", sheet).value.trim(); b.quote = $("#f-quote", sheet).value.trim();
    const pg = parseInt($("#f-page", sheet).value, 10); b.page = pg >= 0 ? pg : undefined;
    const tot = parseInt($("#d-pages", sheet) && $("#d-pages", sheet).value, 10) || b.pages;
    if (b.status === "letto" && tot) b.page = tot; // letto = tutte le pagine
    if (b.status === "letto" && was !== "letto" && !b.finished && !b.finishedYear) { b.finished = today(); b.finishedAuto = true; }
  }
  function readData(sheet, b) {
    b.title = $("#d-title", sheet).value.trim() || b.title;
    b.author = $("#d-author", sheet).value.trim();
    b.year = parseInt($("#d-year", sheet).value, 10) || undefined;
    b.pages = parseInt($("#d-pages", sheet).value, 10) || undefined;
    b.genre = $("#d-genre", sheet).value.trim();
    b.callNo = $("#d-call", sheet).value.trim().toUpperCase();
    // Serie o N. cambiati a mano: niente più ricerche, seguito da rifare.
    const name = seriesName($("#d-series", sheet).value), no = $("#d-series-no", sheet).value.trim().replace(",", ".");
    if (seriesKey(name) !== seriesKey(b.series) || no !== String(b.seriesNo || "")) {
      b.series = name; b.seriesNo = no; b.seriesNext = ""; b.seriesManual = true;
    }
  }
  // Nomi già usati (prima forma trovata): un nome uguale prende quella forma. Il confronto largo ignora accenti, punteggiatura,
  // articoli e parole come «saga», «ciclo», «series» («Slough House series» = «Slough House»).
  const seriesLoose = v => { const k = norm(v).replace(/\b(the|il|lo|la|i|gli|le|l|series|serie|saga|ciclo|cycle|trilogia|trilogy|sequence)\b/g, " ").replace(/\s+/g, " ").trim(); return k || seriesKey(v); };
  function seriesNames(key = seriesKey) {
    const m = new Map();
    for (const b of state.books) if (b.series && !m.has(key(b.series))) m.set(key(b.series), b.series);
    return m;
  }
  // Nome scritto a mano: confronto stretto. Nome da Wikidata (alts: la stessa serie in altre lingue): confronto largo,
  // e se uno dei nomi è già in libreria vince quello.
  const seriesName = (v, alts) => {
    if (!alts) return seriesNames().get(seriesKey(v)) || v.trim();
    const m = seriesNames(seriesLoose); for (const x of [v, ...alts]) { const f = m.get(seriesLoose(x)); if (f) return f; } return v.trim();
  };
  function fillData(sheet, hit, b, { keepYear = false } = {}) {
    if (hit.title) $("#d-title", sheet).value = hit.title;
    if (hit.author) $("#d-author", sheet).value = hit.author;
    if (!keepYear && hit.edYear && !$("#d-year", sheet).value) $("#d-year", sheet).value = hit.edYear;
    if (hit.pages) { $("#d-pages", sheet).value = hit.pages; $("#d-pages", sheet).dispatchEvent(new Event("input")); }
    if (hit.genre && !$("#d-genre", sheet).value) $("#d-genre", sheet).value = hit.genre;
    if (!$("#d-call", sheet).value && hit.author) $("#d-call", sheet).value = surname3(hit.author);
    if (hit.cover) { b.cover = hit.cover; delete b.noCover; }
    if (hit.isbn) b.isbn = hit.isbn;
    if (hit.synopsis) {
      const head = (b.synopsis || "").split("\n")[0];
      b.synopsis = [/^Titolo originale|^Serie/.test(head) ? head : "", hit.synopsis].filter(Boolean).join("\n");
    }
    coverSync(sheet, { ...b, title: hit.title || b.title, author: hit.author || b.author });
    const colo = $("#s-colo", sheet); if (colo) colo.dataset.isbn = b.isbn || "";
    syncPeriod(sheet);
  }

  function searchBlock(prefill, scan = false) {
    return `<div class="field"><label for="s-q">Cerca il libro</label>
        <div class="search"><input id="s-q" type="search" value="${esc(prefill || "")}" placeholder="Titolo, autore o ISBN" autocomplete="off"><button class="btn" id="s-go" type="button">Cerca</button>${scan ? `<button class="btn" id="s-scan" type="button" aria-label="Scansiona il codice a barre"><svg class="ico-scan" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8V5h3M17 5h3v3M20 16v3h-3M7 19H4v-3M8 9v6M11 9v6M14 9v6M17 9v6"/></svg>Codice</button>` : ""}</div></div>
      <div class="scanner" id="s-scanner" hidden><video id="s-video" playsinline muted></video><div class="scan-frame"></div><button class="btn" id="s-scan-stop" type="button">Chiudi fotocamera</button></div>
      <div class="status-line" id="s-status" aria-live="polite"></div>
      ${scan ? '<div id="s-gia" role="status"></div>' : ""}
      <div class="results" id="s-results"></div>`;
  }
  let zxingP = null, stopScan = null;
  function loadZXing() {
    return zxingP || (zxingP = new Promise((resolve, reject) => {
      const sc = document.createElement("script"); sc.src = "zxing.min.js";
      sc.onload = () => window.ZXing ? resolve(window.ZXing) : reject();
      sc.onerror = () => { zxingP = null; reject(); };
      document.head.append(sc);
    }));
  }
  function wireSearch(sheet, onPick) {
    const input = $("#s-q", sheet), status = $("#s-status", sheet), box = $("#s-results", sheet);
    const gia = $("#s-gia", sheet); // solo in Nuovo libro (v120)
    const titoloGia = g => (g.certo ? "" : "Forse ") + (g.libro.status === "desiderato" ? (g.certo ? "È" : "è") + " nella lista dei desideri" : (g.certo ? "Ce" : "ce") + " l'hai già");
    const mostraGia = g => {
      if (!gia) return;
      if (!g) { gia.innerHTML = ""; return; }
      const b = g.libro, v = b.status === "letto" && b.rating;
      gia.innerHTML = `<div class="gia"><p><b>${titoloGia(g)}</b><span>«${esc(b.title)}»${b.author ? ", " + esc(b.author) : ""}</span><span>${esc(doveSta(b))}${v ? ` <span class="stars" role="img" aria-label="${v} ${v === 1 ? "stella" : "stelle"}">${"★".repeat(v)}</span>` : ""}</span></p><button class="link" type="button">Apri la scheda</button></div>`;
      $("button", gia).onclick = () => dismissSheet(() => { const ora = state.books.find(x => x.id === b.id); if (ora) openBook(ora); });
    };
    let results = [], seq = 0; // seq: una risposta lenta di una ricerca vecchia non deve sovrascrivere quella nuova
    const go = async () => {
      const q = input.value.trim(); if (!q) { status.textContent = "Scrivi un titolo, un autore o un ISBN."; return; }
      const isbn = parseIsbn(q), testo = gia && !isbn && giaPerTesto(state.books, q);
      const qui = gia && (isbn ? ceLHoGia(state.books, { isbn }) : testo && { libro: testo, certo: false });
      mostraGia(qui);
      if (!navigator.onLine) {
        seq++; box.innerHTML = "";
        status.textContent = qui ? "Sei offline: ho guardato solo tra i tuoi libri." : gia && isbn ? "Sei offline: non trovo questo codice tra i tuoi libri, ma potresti avere un'altra edizione. Puoi compilare i campi a mano." : "Sei offline: compila i campi a mano.";
        return;
      }
      const mine = ++seq;
      status.textContent = "Cerco tra le edizioni italiane…"; box.innerHTML = "";
      try {
        const found = await searchBooks(q, { onTry: (n, tot) => { if (mine === seq) status.textContent = `Cerco… Google risponde a intermittenza: tentativo ${n} di ${tot}, aspetta qualche secondo.`; } });
        if (mine !== seq) return;
        results = found;
        status.textContent = results.length ? "Tocca il tuo libro: copertina e dati arrivano da soli." + notaLimite()
          : parseIsbn(q) && !results.errors.length ? "Nessuna fonte conosce questo ISBN."
          : "Nessun risultato: " + (fontiGiu(results.errors) || "prova con meno parole") + ". Riprova più tardi o inserisci il libro a mano.";

        const trovati = results.map(r => gia ? ceLHoGia(state.books, r) : null);
        if (isbn && !(qui && qui.certo)) mostraGia(trovati.find(g => g && g.certo) || trovati.find(Boolean));
        box.innerHTML = results.map((r, i) => `<button class="result" type="button" data-i="${i}">
          ${r.cover ? `<img src="${esc(r.cover)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<span class="noimg"></span>`}
          <div><b>${esc(r.title)}</b><span>${esc(r.author || "Autore sconosciuto")}${r.edYear ? " · " + r.edYear : ""}${r.pages ? " · " + r.pages + " pp." : ""}${r.isbn ? " · ISBN " + esc(r.isbn) : ""}${r.lang && r.lang !== "it" ? " · " + r.lang.toUpperCase() : ""}</span>${trovati[i] ? `<span class="tag-gia">${titoloGia(trovati[i])}</span>` : ""}</div></button>`).join("");
        box.querySelectorAll(".result").forEach(el => el.onclick = () => { const r = results[Number(el.dataset.i)]; mostraGia(gia && ceLHoGia(state.books, r)); onPick(conTrama(r, results)); box.innerHTML = ""; status.textContent = "Dati inseriti: controllali prima di salvare."; });
        if (!results.length && parseIsbn(q)) { // le fonti possono avere il libro senza il suo ISBN: si cerca per titolo e autore
          const alt = document.createElement("button");
          alt.type = "button"; alt.className = "btn"; alt.id = "s-title"; alt.textContent = "Cerca per titolo e autore";
          alt.onclick = () => { box.innerHTML = ""; status.textContent = ""; input.value = ""; input.placeholder = "Titolo e autore, es. Underworld DeLillo"; input.focus(); };
          box.append(alt);
        }
      } catch (e) {
        if (mine !== seq) return;
        status.textContent = "Ricerca non riuscita: " + (/google-giorno/.test(e && e.code) ? fontiGiu(e.code.split(", ")) : spiega(e)) + ". Puoi anche inserire il libro a mano.";
      }
    };
    $("#s-go", sheet).onclick = go;
    const scanBtn = $("#s-scan", sheet);
    if (scanBtn) {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) scanBtn.hidden = true;
      scanBtn.onclick = async () => {
        const box2 = $("#s-scanner", sheet), video = $("#s-video", sheet);
        status.textContent = "Avvio la fotocamera…"; scanBtn.disabled = true;
        let stream = null, timer = null;
        const stop = () => { clearInterval(timer); stream && stream.getTracks().forEach(t => t.stop()); stream = null; video.srcObject = null; box2.hidden = true; scanBtn.disabled = false; stopScan = null; };
        try {
          const ZX = await loadZXing();
          const hints = new Map(); hints.set(ZX.DecodeHintType.POSSIBLE_FORMATS, [ZX.BarcodeFormat.EAN_13]);
          const core = new ZX.MultiFormatReader(); core.setHints(hints);
          // Apro la fotocamera io e faccio partire il video: così l'anteprima compare subito anche su iPhone.
          stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
          video.setAttribute("playsinline", ""); video.muted = true; video.srcObject = stream;
          box2.hidden = false;
          await video.play();
          stopScan = stop;
          $("#s-scan-stop", sheet).onclick = () => { stopScan && stopScan(); status.textContent = ""; };
          status.textContent = "Inquadra il codice a barre sul retro del libro.";
          // Ogni 300 ms prendo un'immagine dal video e cerco il codice: funziona anche quando il video parte dopo il tocco.
          const canvas = document.createElement("canvas"), ctx = canvas.getContext("2d", { willReadFrequently: true });
          timer = setInterval(() => {
            if (!video.videoWidth) return;
            canvas.width = video.videoWidth; canvas.height = video.videoHeight;
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            let res = null;
            try { res = core.decode(new ZX.BinaryBitmap(new ZX.HybridBinarizer(new ZX.HTMLCanvasElementLuminanceSource(canvas)))); }
            catch { return; } // nessun codice in questa immagine: riprovo
            const code = res.getText();
            if (!/^97[89]\d{10}$/.test(code)) { status.textContent = "Questo non è un ISBN: inquadra il codice sul retro, quello che inizia con 978 o 979."; return; }
            stop(); input.value = code; go();
          }, 300);
        } catch (e) {
          stop();
          status.textContent = e && e.name === "NotAllowedError"
            ? "Non ho il permesso di usare la fotocamera: consentilo quando te lo chiede, oppure scrivi l'ISBN a mano."
            : "Non riesco ad avviare la fotocamera. Scrivi l'ISBN a mano: lo trovi sopra il codice a barre.";
        }
      };
    }
    input.onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); go(); } };
  }

  // Riduce la foto, la mette in verticale (testo dal basso verso l'alto, come nei libri italiani) e la salva come JPEG leggero.
  function processSpine(src, extraRotate = 0) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const url = typeof src === "string" ? src : URL.createObjectURL(src);
      img.onload = () => {
        const w = img.naturalWidth, h = img.naturalHeight;
        let deg = (w > h ? -90 : 0) + extraRotate;
        deg = ((deg % 360) + 360) % 360;
        const swap = deg === 90 || deg === 270;
        const W0 = swap ? h : w, H0 = swap ? w : h;
        const scale = Math.min(1, 640 / H0);
        const cw = Math.max(1, Math.round(W0 * scale)), ch = Math.max(1, Math.round(H0 * scale));
        const c = document.createElement("canvas"); c.width = cw; c.height = ch;
        const ctx = c.getContext("2d");
        ctx.translate(cw / 2, ch / 2); ctx.rotate(deg * Math.PI / 180);
        ctx.drawImage(img, -w * scale / 2, -h * scale / 2, w * scale, h * scale);
        if (typeof src !== "string") URL.revokeObjectURL(url);
        resolve({ dataUrl: c.toDataURL("image/jpeg", 0.72), ratio: +(cw / ch).toFixed(3) });
      };
      img.onerror = () => { if (typeof src !== "string") URL.revokeObjectURL(url); reject(); };
      img.src = url;
    });
  }

  // «Prossimo della serie» nella scheda di un libro letto.
  const NEXT_ST = { "da-leggere": "in pila", desiderato: "nella lista dei desideri", "in-lettura": "in lettura", interrotto: "lasciato a metà" };
  function snextHTML(b) {
    const r = b.status === "letto" && nextInSeries(b, state.books), x = r && r.book, no = x ? x.seriesNo : r && r.no;
    if (!r) return "";
    const t = `<b>${no ? "#" + esc(no) + " " : ""}${esc(x ? x.title : r.title)}</b>`;
    return `<div class="snext"><span class="lab">Prossimo della serie</span>${x ? `<button class="snb" type="button" data-next-open="${esc(x.id)}">${t} <span class="st">· ${NEXT_ST[x.status]} <span aria-hidden="true">›</span></span></button>` : `<span>${t} <span class="st">· non ce l'hai</span></span><button class="btn" type="button" data-wish-next="${esc(r.title)}"${r.no ? ` data-no="${esc(r.no)}"` : ""} aria-label="Aggiungi «${esc(r.title)}» alla lista dei desideri">Lista dei desideri</button>`}</div>`;
  }
  // ---- Scheda «Frontespizio»: frasi delle date e ritmo di lettura (funzioni pure) ----
  // <regole>
  const DFMT = new Intl.DateTimeFormat("it-IT", { day: "numeric", month: "long", year: "numeric" });
  const isoOk = s => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(new Date(s + "T12:00"));
  const longDate = (iso, year = true) => { if (!isoOk(iso)) return ""; const t = DFMT.format(new Date(iso + "T12:00")); return year ? t : t.replace(/\s\d{4}$/, ""); };
  const dayDiff = (a, b) => Math.round((new Date(b + "T12:00") - new Date(a + "T12:00")) / 864e5);
  const addDays = (iso, n) => { const d = new Date(iso + "T12:00"); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const prep = (base, iso) => { const g = isoOk(iso) ? Number(iso.slice(8)) : 0; return g === 8 || g === 11 ? ({ il: "l'", dal: "dall'", al: "all'" })[base] : base + " "; };
  const nPages = n => n + (n === 1 ? " pagina" : " pagine");
  // Quando è stata una lettura passata: «marzo 2019», «ottobre – novembre 2026», «2017», «senza data».
  function quandoLetto({ started, finished, finishedYear }) {
    const m = d => MONTHS[Number(d.slice(5, 7)) - 1], y = d => d.slice(0, 4);
    if (!isoOk(finished)) return finishedYear ? String(finishedYear) : "senza data";
    const fine = `${m(finished)} ${y(finished)}`;
    if (!isoOk(started) || started.slice(0, 7) === finished.slice(0, 7)) return fine;
    return `${m(started)}${y(started) === y(finished) ? "" : " " + y(started)} – ${fine}`;
  }
  // Libro lasciato a metà (v119): «Interrotto a pag. 120 di 740.», con la data «Interrotto il 3 marzo 2026 a pag. 120 di 740.»
  function fermoA({ page, pages, stopped }) {
    const t = Number(pages) > 0 ? Number(pages) : 0, p = Number(page) > 0 ? Number(page) : 0;
    return "Interrotto" + (isoOk(stopped) ? " " + prep("il", stopped) + longDate(stopped) : "") + (p ? ` a pag. ${t ? Math.min(p, t) + " di " + t : p}` : "") + ".";
  }
  function periodText({ status, started, finished, year, pages, page, stopped }) {
    const S = isoOk(started) ? started : "", F = isoOk(finished) ? finished : "", ph = "scegli la data", pg = Number(pages) > 0 ? Number(pages) : 0;
    const r = { lead: "", startWord: "", startText: ph, endWord: "", endText: ph, showStart: false, showEnd: false, showStop: false, stopWord: "", stopText: ph, sub: "", sr: "" };
    if (status === "da-leggere") { r.lead = "Ancora da iniziare."; r.sr = r.lead; return r; }
    if (status === "in-lettura") {
      r.showStart = true; r.startWord = "In lettura " + prep("dal", S); if (S) r.startText = longDate(S);
      r.sr = "In lettura " + (S ? prep("dal", S) + longDate(S) : "dal: data da scegliere") + "."; return r; // «dall'8», come sullo schermo
    }
    if (status === "interrotto") {
      r.lead = fermoA({ page, pages }); r.showStart = true; r.startWord = "Iniziato " + prep("il", S); if (S) r.startText = longDate(S);
      const X = isoOk(stopped) ? stopped : ""; r.showStop = true; r.stopWord = " e interrotto " + prep("il", X); if (X) r.stopText = longDate(X);
      r.sr = `${r.lead} Iniziato ${S ? prep("il", S) + longDate(S) : "il: data da scegliere"}${X ? ", interrotto " + prep("il", X) + longDate(X) : ""}.`; return r;
    }
    if (status !== "letto") return r;
    r.showStart = r.showEnd = true; r.sub = ""; // le pagine stanno già nell'intestazione
    const y = year && !F ? Number(year) : 0, sx = S ? longDate(S) : "", fx = F ? longDate(F) : "";
    if (S && F) {
      const n = dayDiff(S, F) + 1;
      r.startWord = "Letto " + prep("dal", S); r.endWord = " " + prep("al", F);
      r.startText = longDate(S, S.slice(0, 4) !== F.slice(0, 4)); r.endText = fx;
      r.sub = n < 1 ? "" : n === 1 ? "In un giorno" : n + " giorni";
      r.sr = `Letto ${prep("dal", S)}${sx} ${prep("al", F)}${fx}${n < 1 ? "" : n === 1 ? ", in un giorno" : ", " + n + " giorni"}.`; return r;
    }
    if (y) r.lead = "Letto nel " + y + ".";
    r.startWord = "Iniziato " + prep("il", S); r.endWord = " e finito " + prep("il", F);
    if (S) r.startText = sx; if (F) r.endText = fx;
    r.sr = (r.lead ? r.lead + " " : "") + `Iniziato ${S ? prep("il", S) + sx : "il: data da scegliere"}; finito ${F ? prep("il", F) + fx : "il: data da scegliere"}.`;
    return r;
  }
  function readingPace({ started, page, pages }, oggi) {
    if (!isoOk(started) || started > oggi) return { why: "no-start" };
    const day = dayDiff(started, oggi) + 1, pt = Number(pages) || 0, pa = Number(page) || 0;
    if (day === 1) return { why: "today", day };
    if (pt <= 0) return { why: "no-pages", day };
    if (pa <= 0) return { why: "no-page", day };
    if (pa >= pt) return { why: "done", day };
    const perDay = pa / day, left = pt - pa, n = Math.ceil(left / perDay);
    if (day > 730 || perDay < 1 || perDay > 300 || n > 365) return { why: "odd", day, perDay, left };
    return { why: "ok", day, perDay, left, eta: addDays(oggi, n) };
  }
  function paceText(r, oggi) {
    const d = `${r.day}º giorno di lettura`;
    switch (r.why) {
      case "no-start": return "Scegli la data di inizio: qui comparirà quando potresti finirlo.";
      case "today": return "Primo giorno di lettura: la stima compare da domani.";
      case "no-pages": return d + ". Aggiungi le pagine totali in «Modifica i dati del libro» per sapere quando lo finisci.";
      case "no-page": return d + ". Scrivi a che pagina sei per sapere quando lo finisci.";
      case "done": return d + ": sei all'ultima pagina, segnalo come Letto.";
      case "ok": {
        const when = r.eta === addDays(oggi, 1) ? "domani" : "verso " + prep("il", r.eta) + longDate(r.eta, r.eta.slice(0, 4) !== oggi.slice(0, 4));
        return `${d}, circa ${nPages(Math.round(r.perDay))} al giorno: a questo ritmo lo finisci ${when}.`;
      }
      default: return d + ".";
    }
  }
  // </regole>
  function openBook(book) {
    const b = { ...book };
    const synB = `<section class="syn-b" id="s-syn-b"${b.synopsis ? "" : " hidden"}><h3>Trama</h3><p class="synopsis" id="s-syn">${esc(b.synopsis || "")}</p><button class="syn-more" id="s-syn-more" type="button" aria-expanded="false" aria-label="Mostra tutta la trama" hidden>…</button></section>`;
    const colo = `<section class="colo" id="s-colo" data-st="${esc(b.status || "")}" data-isbn="${esc(b.isbn || "")}">
        <div id="s-colo-facts"></div>
        <p id="s-colo-fin"><span class="l1"></span><span class="l2"></span></p>
        <div class="refresh"><button class="btn" id="s-refresh" type="button">Aggiorna informazioni</button><div class="status-line" id="s-ref-status" aria-live="polite"></div></div>
        <details class="edit"><summary>Modifica i dati del libro</summary><div class="inner">
          ${searchBlock(b.title + " " + (b.author || ""))}
          ${dataFields(b)}
          <div class="actions"><button class="btn" id="cv-clear" type="button">${b.cover ? "Usa copertina disegnata" : "Nessuna copertina trovata"}</button></div>
        </div></details>
      </section>`;
    const looks = `<section class="looks"><h3>Sullo scaffale</h3>
        <div class="looks-grid">
          <div class="looks-l">${lookCover(b)}<button class="btn" id="cv-more" type="button">Altra copertina</button></div>
          <div class="looks-r">
            <div class="spine-prev" id="sp-prev">${spineHTML(b, "div")}</div>
            <label class="btn" for="sp-file">${b.spine ? "Cambia foto del dorso" : "Fotografa il dorso"}</label>
            <input type="file" id="sp-file" accept="image/*" hidden>
            <span class="actions"><button class="btn" id="sp-rot" type="button">Ruota</button><button class="btn danger" id="sp-del" type="button">Rimuovi</button></span>
          </div>
        </div>
        <div class="status-line" id="cv-status" aria-live="polite"></div>
        <div class="cover-picks" id="cv-picks" hidden></div>
        <p class="hint">Per il dorso: inquadra solo il dorso, da vicino e con buona luce. Va bene anche in orizzontale: lo raddrizzo io.</p>
      </section>`;
    const nx = snextHTML(b);
    const body = b.status === "desiderato"
      ? `${synB}<div class="wish-box"><p class="hint">Nella lista dei desideri. Quando lo compri:</p><button class="btn primary" id="s-bought" type="button">Ho acquistato: passa a Da leggere</button></div>${colo}${looks}`
      : b.status === "da-leggere" ? `${synB}${readingHead(b, false)}${readingMemo(b)}${colo}${looks}`
      : `${synB}${readingHead(b, false)}${readingMemo(b)}${nx}${colo}${looks}`;
    const sheet = openSheet(`
      <button class="x" id="s-close" type="button" aria-label="Chiudi la scheda">✕</button>
      <header class="sheet-top">${aloneHTML(b)}<div class="stc">${libro3dHTML(b, "dorso")}${rateHTML(b)}</div><div>
        <h2>${esc(b.title)}</h2><div class="sub">${esc(b.author || "Autore sconosciuto")}</div>
        ${b.series ? `<button class="sserie" type="button" data-series>${esc(serLabel(b))}</button>` : ""}
        <div class="kv">${b.callNo ? `<span class="callno">${esc(b.callNo)}</span>` : ""}${b.year ? `<span>${esc(b.year)}</span>` : ""}${b.pages ? `<span>${esc(b.pages)} pp.</span>` : ""}${b.genre ? `<span>${esc(b.genre)}</span>` : ""}</div>
      </div></header>
      <div class="fp-main">${body}</div>
      <div class="sheet-bar"><button class="btn danger" id="s-del">Elimina</button><button class="btn primary" id="s-save">Salva</button></div>`, "book");
    sheet.dataset.st = b.status || "da-leggere"; // il voto si vede solo per i Letto
    wireRating(sheet, b, { esistente: true }); wirePageCtl(sheet); syncColophon(sheet); synClamp(sheet);
    $("#s-syn-more", sheet).onclick = e => { const o = $("#s-syn", sheet).classList.toggle("open"); e.currentTarget.setAttribute("aria-expanded", o); e.currentTarget.setAttribute("aria-label", o ? "Mostra meno trama" : "Mostra tutta la trama"); e.currentTarget.textContent = o ? "Mostra meno" : "…"; };
    if (!$("#f-status", sheet)) sheet.querySelectorAll("[id^=d-]").forEach(el => el.addEventListener("input", () => syncColophon(sheet))); // Desiderato: niente blocchi della lettura
    wireSearch(sheet, hit => fillData(sheet, hit, b, { keepYear: true }));
    const spPrev = $("#sp-prev", sheet), spRot = $("#sp-rot", sheet), spDel = $("#sp-del", sheet);
    const spSync = () => { spPrev.innerHTML = spineHTML(b, "div"); coverSync(sheet, b); spRot.hidden = spDel.hidden = !b.spine; };
    spSync();
    $("#sp-file", sheet).onchange = async e => {
      const f = e.target.files[0]; if (!f) return;
      try { const r = await processSpine(f); b.spine = r.dataUrl; b.spineRatio = r.ratio; spSync(); toast("Foto pronta: tocca Salva per tenerla."); }
      catch { toast("Non riesco a leggere questa foto. Riprova con un'altra."); }
      e.target.value = "";
    };
    spRot.onclick = async () => { const r = await processSpine(b.spine, 180); b.spine = r.dataUrl; b.spineRatio = r.ratio; spSync(); };
    spDel.onclick = () => { delete b.spine; delete b.spineRatio; spSync(); };
    const cvMore = $("#cv-more", sheet), cvPicks = $("#cv-picks", sheet), cvStatus = $("#cv-status", sheet);
    let cands = [];
    const drawPicks = () => {
      cvPicks.hidden = false;
      cvPicks.innerHTML = cands.map((c, i) => `<button type="button" class="pick${c.cover === b.cover ? " on" : ""}" data-i="${i}" aria-label="Copertina ${i + 1}${c.src ? " da " + c.src : ""}">
          <img src="${esc(c.cover)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.parentNode.remove()"><span>${c.it ? "🇮🇹 " : ""}${esc(c.src || "")}</span></button>`).join("") +
        `<button type="button" class="pick none${!b.cover ? " on" : ""}" data-i="-1">${coverHTML({ ...b, cover: "" })}<span>Disegnata</span></button>`;
      cvPicks.querySelectorAll(".pick").forEach(el => el.onclick = () => {
        const i = Number(el.dataset.i);
        if (i < 0) { delete b.cover; b.noCover = true; } else { b.cover = cands[i].cover; delete b.noCover; }
        b.coverManual = true;
        cvPicks.querySelectorAll(".pick").forEach(x => x.classList.toggle("on", x === el));
        coverSync(sheet, b);
        spSync(); cvStatus.textContent = "Tocca Salva per tenere questa copertina.";
      });
    };
    cvMore.onclick = async () => {
      if (!navigator.onLine) { cvStatus.textContent = "Serve una connessione per cercare le copertine."; return; }
      cvMore.disabled = true; cvStatus.textContent = "Cerco le copertine…";
      cands = await coverCandidates(b);
      if (b.cover && !cands.some(c => c.cover === b.cover)) cands.unshift({ cover: b.cover, src: "attuale" });
      cvStatus.textContent = cands.length > (b.cover ? 1 : 0) ? "Tocca quella che preferisci." : "Non ho trovato altre copertine: prova a correggere titolo o autore in Modifica i dati del libro.";
      drawPicks(); cvMore.disabled = false; cvMore.textContent = "Cerca di nuovo";
    };
    // Aggiorna informazioni: cerca il libro su tutte le fonti e riempie la scheda; si conferma con Salva.
    const refBtn = $("#s-refresh", sheet), refSt = $("#s-ref-status", sheet);
    refBtn.onclick = async () => {
      if (!navigator.onLine) { refSt.textContent = "Serve una connessione per aggiornare le informazioni."; return; }
      const cur = { ...b }; readData(sheet, cur); // usa titolo e autore come sono ora nei campi
      refBtn.disabled = true; refSt.textContent = "Cerco le informazioni…";
      const errors = {};
      const info0 = await fetchInfo(cur, errors, ISBN_WAIT.length).catch(() => null), info = info0 || {};
      let wdDown = false; // serie scritta a mano con il seguito: niente da cercare
      const sr = cur.seriesManual && cur.seriesNext ? null : await findSeries({ ...cur, author: cur.author || info.author, isbn: cur.isbn || info.isbn }).catch(e => { wdDown = /^wikidata-/.test(e && e.code); return null; });
      const wdNote = wdDown ? " Wikidata non risponde: serie non cercata."
        : !sr && !cur.series ? " Serie: Wikidata non collega questo libro a una serie (se ne fa parte, scrivila in Modifica i dati del libro)." : "";
      refBtn.disabled = false;
      if (!info0 && !sr) {
        const err = Object.keys(errors).filter(k => k !== "google-giorno").join(", ");
        refSt.textContent = `Nessuna informazione trovata${err ? " (" + err + ")" : ""}. Prova a correggere titolo o autore in Modifica i dati del libro.` + wdNote + notaLimite();
        return;
      }
      const got = [];
      const put = (id, v, label, onlyEmpty) => {
        const el = $(id, sheet);
        if (!v || String(el.value) === String(v) || (onlyEmpty && el.value.trim())) return;
        el.value = v; el.dispatchEvent(new Event("input")); got.push(label);
      };
      put("#d-author", info.author, "autore");
      put("#d-year", info.edYear, "anno", true); // l'anno può essere quello della prima edizione: non lo sovrascrivo
      put("#d-pages", info.pages, "pagine");
      put("#d-genre", info.genre, "genere", true);
      put("#d-call", info.author && surname3(info.author), "segnatura", true);
      if (info.isbn && !b.isbn) { b.isbn = info.isbn; $("#s-colo", sheet).dataset.isbn = b.isbn; got.push("ISBN"); }
      if (info.synopsis && !(b.synopsis || "").includes(info.synopsis)) {
        const head = (b.synopsis || "").split("\n")[0];
        b.synopsis = [/^Titolo originale|^Serie/.test(head) ? head : "", info.synopsis].filter(Boolean).join("\n");
        const syn = $("#s-syn", sheet); syn.textContent = b.synopsis; $("#s-syn-b", sheet).hidden = false; synClamp(sheet); got.push("trama");
      }
      if (sr) { // si tiene con Salva
        const nb = applySeries(cur, sr);
        if (nb.series !== cur.series || nb.seriesNo !== cur.seriesNo) { $("#d-series", sheet).value = b.series = nb.series; $("#d-series-no", sheet).value = b.seriesNo = nb.seriesNo || ""; b.seriesNext = nb.seriesNext; got.push("serie"); }
        if (nb.seriesNext && nb.seriesNext !== b.seriesNext) { b.seriesNext = nb.seriesNext; got.push("seguito"); }
      }
      if (info.cover && info.cover !== b.cover && !b.coverManual) { b.cover = info.cover; delete b.noCover; cvc.disabled = false; got.push("copertina"); }
      coverSync(sheet, { ...b, author: $("#d-author", sheet).value });
      $(".sheet-top .sub", sheet).textContent = $("#d-author", sheet).value || "Autore sconosciuto";
      spSync(); syncPeriod(sheet);
      if (got.some(g => ["autore", "anno", "pagine", "genere", "segnatura", "serie"].includes(g))) $("details.edit", sheet).open = true;
      refSt.textContent = (got.length ? `Aggiornati: ${got.join(", ")}. Tocca Salva per tenerli.` : "Le informazioni sono già aggiornate.") + wdNote + notaLimite();
    };
    const cvc = $("#cv-clear", sheet);
    cvc.disabled = !b.cover;
    cvc.onclick = () => { delete b.cover; b.noCover = true; cvc.disabled = true; coverSync(sheet, b); };
    $("#s-close", sheet).onclick = dismissSheet;
    const ser = $("[data-series]", sheet); // serie → ricerca nella libreria
    if (ser) ser.onclick = () => dismissSheet(() => searchFor(book.series));
    const nxo = $("[data-next-open]", sheet), wn = $("[data-wish-next]", sheet);
    if (nxo) nxo.onclick = () => dismissSheet(() => { const x = state.books.find(y => y.id === nxo.dataset.nextOpen); if (x) openBook(x); });
    if (wn) wn.onclick = () => dismissSheet(() => { // desiderato, poi copertina e dati in sottofondo
      const cur = state.books.find(x => x.id === book.id) || book, get = id => state.books.find(x => x.id === id);
      const id = salvaLibro({ title: wn.dataset.wishNext, author: cur.author, series: cur.series, seriesNo: wn.dataset.no, status: "desiderato", rating: 0 }).id;
      fetchInfo(get(id)).then(h => { const x = get(id); if (x && h && (h.author || h.cover)) { fillInfo(x, h); } }).catch(() => {});
      toast("Aggiunto alla lista dei desideri", { label: "Annulla", run: () => removeBook(id) });
    });
    $("#s-save", sheet).onclick = () => {
      if (badYear(sheet) || badDates(sheet)) return;
      const senza = nuovoSenzaVoto(sheet, b);
      readReading(sheet, b); readData(sheet, b);
      const live = state.books.find(x => x.id === b.id);
      if (!live) { // v113: eliminato altrove a scheda aperta: non ricompare da solo
        closeSheet(); toast(`«${b.title}» è stato eliminato da un altro dispositivo.`, { label: "Rimettilo", run: () => salvaLibro(b) }); return;
      }
      const salvato = salvaLibro(live === book ? b : unisciLibro(live, base, b)); // cambiato altrove a scheda aperta: si uniscono le modifiche
      closeSheet(); if (senza) avvisoSenzaVoto(b.id, "Salvato tra i Letti"); else toast(salvato.status === "interrotto" && book.status !== "interrotto" ? "Spostato in Interrotti" : "Salvato");
    };
    // Lasciare a metà e riprendere (v119): un tocco solo, che salva anche le altre modifiche fatte nella scheda.
    const lascia = $("#f-lascia", sheet), riprendi = $("#f-riprendi", sheet);
    if (lascia) { lascia.hidden = b.status !== "in-lettura"; lascia.onclick = () => { if (badYear(sheet) || badDates(sheet)) return; $("#f-status", sheet).value = "interrotto"; $("#s-save", sheet).click(); }; }
    if (riprendi) riprendi.onclick = () => { $(".seg [data-v=in-lettura]", sheet).click(); $("#s-save", sheet).click(); };
    const bought = $("#s-bought", sheet);
    if (bought) bought.onclick = () => { const cur = state.books.find(x => x.id === b.id) || b; closeSheet(); setStatus(cur, "da-leggere"); };
    const del = $("#s-del", sheet);
    del.onclick = () => {
      if (!del.dataset.armed) { del.dataset.armed = "1"; del.textContent = "Conferma eliminazione"; return; }
      eliminaConAnnulla(b.id); closeSheet();
    };
    const base = { ...book }; readReading(sheet, base); readData(sheet, base); // la scheda com'è all'apertura, letta come farà «Salva»
    guardSheet(sheet, () => $("#s-save", sheet).click(), () => JSON.stringify(b));
  }
  window.libreriaScheda = Object.freeze({ period: periodText, pace: readingPace, paceText });

  function openAdd({ scan = false } = {}) {
    const b = { status: "da-leggere", rating: 0 };
    const sheet = openSheet(`
      <h2>Nuovo libro</h2>
      ${searchBlock("", true)}
      <div class="sheet-top" hidden id="a-prev"></div>
      <div class="cover-edit" id="a-cov" hidden>
        <div class="cover-head"><span class="label">Copertina</span><button class="btn" id="a-cv-more" type="button">Scegli un'altra copertina</button></div>
        <div class="status-line" id="a-cv-status" aria-live="polite"></div>
        <div class="cover-picks" id="a-cv-picks" hidden></div>
      </div>
      <p class="a-mano-riga"><button class="link" id="a-mano" type="button">Inserisci a mano</button></p>
      <div class="a-corpo" id="a-corpo" hidden>
      ${dataFields(b)}
      ${readingHead(b)}${readingMemo(b)}
      </div>
      <div class="actions"><button class="btn primary" id="a-save" hidden>Aggiungi alla libreria</button><button class="btn" id="a-wish" type="button" hidden>Lista dei desideri</button><button class="btn ghost" id="a-cancel">Annulla</button></div>`);
    wireRating(sheet, b); wirePageCtl(sheet);
    // v100: all'inizio solo la ricerca; campi e pulsanti per salvare dopo il primo risultato o con «Inserisci a mano».
    const mostraCorpo = () => { ["#a-corpo", "#a-save", "#a-wish"].forEach(x => { $(x, sheet).hidden = false; }); $(".a-mano-riga", sheet).hidden = true; };
    $("#a-mano", sheet).onclick = () => { mostraCorpo(); $("#d-title", sheet).focus(); };
    wireSearch(sheet, hit => {
      mostraCorpo();
      const prev = $("#a-prev", sheet); prev.hidden = false; $("#a-cov", sheet).hidden = false; // v99: la scelta della copertina compare dopo il primo risultato
      prev.innerHTML = `${coverHTML({ ...hit })}<div><p class="synopsis">${esc(hit.synopsis || "")}</p></div>`;
      fillData(sheet, hit, b);
    });
    // Copertine alternative già nella scheda di inserimento (stesso criterio della scheda di modifica).
    const cvMore = $("#a-cv-more", sheet), cvPicks = $("#a-cv-picks", sheet), cvStatus = $("#a-cv-status", sheet);
    const showCover = () => { const prev = $("#a-prev", sheet); prev.hidden = false; prev.innerHTML = `${coverHTML({ ...b })}<div><p class="synopsis">${esc(b.synopsis || "")}</p></div>`; };
    cvMore.onclick = async () => {
      readData(sheet, b);
      if (!b.title) { cvStatus.textContent = "Scrivi prima il titolo, poi cerco le copertine."; return; }
      if (!navigator.onLine) { cvStatus.textContent = "Serve una connessione per cercare le copertine."; return; }
      cvMore.disabled = true; cvStatus.textContent = "Cerco le copertine…";
      const cands = await coverCandidates(b);
      if (b.cover && !cands.some(c => c.cover === b.cover)) cands.unshift({ cover: b.cover, src: "attuale" });
      cvStatus.textContent = cands.length ? "Tocca quella che preferisci." : "Non ho trovato copertine: prova a correggere titolo o autore.";
      cvPicks.hidden = !cands.length;
      cvPicks.innerHTML = cands.map((c, i) => `<button type="button" class="pick${c.cover === b.cover ? " on" : ""}" data-i="${i}" aria-label="Copertina ${i + 1}${c.src ? " da " + c.src : ""}">
          <img src="${esc(c.cover)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.parentNode.remove()"><span>${c.it ? "🇮🇹 " : ""}${esc(c.src || "")}</span></button>`).join("") +
        `<button type="button" class="pick none${!b.cover ? " on" : ""}" data-i="-1">${coverHTML({ ...b, cover: "" })}<span>Disegnata</span></button>`;
      cvPicks.querySelectorAll(".pick").forEach(el => el.onclick = () => {
        const i = Number(el.dataset.i);
        if (i < 0) { delete b.cover; b.noCover = true; } else { b.cover = cands[i].cover; delete b.noCover; }
        b.coverManual = true;
        cvPicks.querySelectorAll(".pick").forEach(x => x.classList.toggle("on", x === el));
        showCover(); cvStatus.textContent = "Tocca Aggiungi per tenere questa copertina.";
      });
      cvMore.disabled = false; cvMore.textContent = "Cerca di nuovo";
    };
    const sb = $("#s-scan", sheet);
    // La fotocamera può partire solo da un tocco dell'utente: la pressione prolungata apre la scheda con il pulsante ISBN in evidenza.
    if (sb && !sb.hidden) loadZXing().catch(() => {}); // libreria del lettore pronta prima del tocco
    if (scan && sb && !sb.hidden) toast("Tocca «Codice» per inquadrare il codice a barre");
    if (!scan) setTimeout(() => { const a = document.activeElement; if (!a || !sheet.contains(a) || !a.matches("input, textarea, select")) $("#s-q", sheet).focus(); }, 50); // non rubo il cursore a un campo già scelto
    $("#a-cancel", sheet).onclick = dismissSheet;
    $("#a-save", sheet).onclick = () => {
      if (badYear(sheet) || badDates(sheet)) return;
      const senza = nuovoSenzaVoto(sheet, b);
      readData(sheet, b);
      if (!$("#d-title", sheet).value.trim()) { $("#s-status", sheet).textContent = "Il titolo è obbligatorio."; $("#d-title", sheet).focus(); return; }
      readReading(sheet, b);
      if (state.books.some(x => keyOf(x) === keyOf(b))) { toast("Questo libro è già nella libreria."); return; }
      const nid = salvaLibro(b).id; seriesLater(nid); closeSheet(); if (senza) avvisoSenzaVoto(nid, "Aggiunto ai Letti"); else toast("Aggiunto alla libreria");
    };
    $("#a-wish", sheet).onclick = () => {
      readData(sheet, b);
      if (!$("#d-title", sheet).value.trim()) { $("#s-status", sheet).textContent = "Il titolo è obbligatorio."; $("#d-title", sheet).focus(); return; }
      if (state.books.some(x => keyOf(x) === keyOf(b))) { toast("Questo libro è già nella libreria."); return; }
      b.status = "desiderato";
      seriesLater(salvaLibro(b).id); closeSheet(); toast("Aggiunto alla lista dei desideri");
    };
    guardSheet(sheet, () => $("#a-save", sheet).click(), () => JSON.stringify(b));
  }

  // «Altro» (v96): riquadro del profilo con l'obiettivo, poi «I miei libri» e «Strumenti»; ogni voce apre una pagina con «‹ Altro».
  const ICONE = {
    carica: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
    backup: '<path d="M12 15V4M7 9l5-5 5 5M5 20h14"/>',
    annulla: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
    copertine: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6"/>',
    inv: '<circle cx="9" cy="8" r="3.5"/><path d="M3 20c.8-3.5 3.3-5 6-5s5.2 1.5 6 5M17 8v6M14 11h6"/>',
    nome: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4.5-6 8-6s7 2 8 6"/>',
    privacy: '<path d="M12 3 5 6v5c0 4.5 3 8 7 10 4-2 7-5.5 7-10V6z"/>',
    aiuto: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.3a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.2-2.4 3.6M12 17h.01"/>',
  };
  const voce = (m, titolo, sotto, cls = "") => `<button type="button" data-m="${m}" class="vr ${cls}"><i class="ic" aria-hidden="true"><svg viewBox="0 0 24 24">${ICONE[m] || ""}</svg></i><span class="vt"><b>${titolo}</b><span>${sotto}</span></span></button>`;
  const indietro = `<button type="button" class="indietro">‹ Altro</button>`;
  const collegaIndietro = sheet => { const b = $(".indietro", sheet); if (b) b.onclick = openMore; };
  const indietroSe = o => o && o.daAltro === true ? indietro : ""; // le schede aperte anche da altri punti hanno «‹ Altro» solo se arrivano da Altro
  const backupInfo = () => {
    const last = getSet().lastBackup, days = last ? Math.floor((Date.now() - last) / 864e5) : null;
    return days === null ? "Salva una copia dei tuoi libri" : days === 0 ? "Ultimo backup: oggi" : `Ultimo backup: ${days} ${days === 1 ? "giorno" : "giorni"} fa`;
  };
  function openMore() {
    const y = new Date().getFullYear(), goal = (getSet().goals || {})[y];
    const t = today(), done = lettura.lettiNel(state.books, y, t);
    const tot = state.books.filter(b => b.status !== "desiderato").length;
    const nome = nomeLibreria(), iniziale = (leggiNome() || cloud.email || "").trim().charAt(0).toUpperCase();
    const C = 2 * Math.PI * 27, pieno = goal ? Math.min(1, done / goal) * C : 0;
    const anello = goal
      ? `<svg viewBox="0 0 64 64" aria-hidden="true"><circle class="r0" cx="32" cy="32" r="27"/><circle class="r1" cx="32" cy="32" r="27" stroke-dasharray="${pieno.toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 32 32)"/><text x="32" y="34">${done}</text><text class="lab" x="32" y="45">di ${goal}</text></svg>`
      : `<svg viewBox="0 0 64 64" aria-hidden="true"><circle class="r0 vuoto" cx="32" cy="32" r="27"/><text class="piu" x="32" y="39">+</text></svg>`;
    const sheet = openSheet(`<h2>Altro</h2>
      <div class="glabel profilo-label">Account</div>
      <div class="profilo">
        <button type="button" data-m="sync" class="prof-main">
          <i class="av" aria-hidden="true">${iniziale ? esc(iniziale) : `<svg viewBox="0 0 24 24">${ICONE.nome}</svg>`}</i>
          <span class="vt"><b>${esc(nome)}</b>
            <span>${cloud.email ? `<i class="ok" aria-hidden="true"></i>Collegato · ${esc(cloud.email)}` : "Accedi per avere i libri su tutti i dispositivi"}</span>
            <span>${plural(tot, "libro", "libri")} · ${done} ${done === 1 ? "letto" : "letti"} nel ${y}</span></span>
        </button>
        <button type="button" data-m="goal" class="anello" aria-label="${goal ? `Obiettivo ${y}: ${done} di ${goal} libri` : `Fissa un obiettivo per il ${y}`}">${anello}</button>
      </div>
      <div class="goal-row">${goal ? `Obiettivo ${y} · <button type="button" class="link">Cambia</button>` : `<button type="button" class="link">Fissa un obiettivo per il ${y}</button>`}</div>
      <div class="glabel">I miei libri</div>
      <div class="menu-list">
        ${voce("carica", "Carica da un file", "Excel, CSV di Goodreads o backup")}
        ${voce("backup", "Backup", backupInfo(), backupDue() ? "due" : "")}
        ${voce("annulla", "Annulla una modifica", "Le copie salvate prima degli import")}
      </div>
      <div class="glabel">Strumenti</div>
      <div class="menu-list">
        ${voce("copertine", "Copertine e serie", "Copertine, autori e serie")}
        ${isAdmin(cloudInfo().uid) && cloud.email ? voce("inv", "Invitati", "Chi può usare MyLibrary") : ""}
      </div>
      <div class="glabel">Aiuto</div>
      <div class="menu-list">
        ${voce("aiuto", "Come funziona", "Gesti, sincronizzazione e scorciatoie")}
      </div>
      <p class="hint piede"><a href="privacy.html" target="_blank" rel="noopener">Privacy</a><span id="i-ver"></span></p>
      <div class="actions"><button class="btn ghost" id="m-close">Chiudi</button></div>`, "altro");
    appVersion().then(v => { const el = $("#i-ver", sheet); if (el && v) el.textContent = "Versione " + v; });
    const da = { daAltro: true };
    $("[data-m=sync]", sheet).onclick = () => openSync(da);
    $("[data-m=goal]", sheet).onclick = $(".goal-row .link", sheet).onclick = () => openGoal(da);
    $("[data-m=carica]", sheet).onclick = () => openCarica(da);
    $("[data-m=backup]", sheet).onclick = openBackup;
    $("[data-m=annulla]", sheet).onclick = openAnnulla;
    $("[data-m=copertine]", sheet).onclick = openCopertine;
    $("[data-m=aiuto]", sheet).onclick = openAiuto;
    const inv = $("[data-m=inv]", sheet); if (inv) inv.onclick = openInvitati;
    $("#m-close", sheet).onclick = closeSheet;
  }

  /* ---------- accesso e sincronizzazione (Firebase, caricata solo quando serve) ---------- */
  const cloud = { email: cloudInfo().email || "" };
  // v102: lo stato della sincronizzazione sempre visibile in alto, per chi è collegato.
  const NUVOLA = '<path d="M7 18h10a4 4 0 0 0 .6-7.95A5.5 5.5 0 0 0 6.9 9.2 4.4 4.4 0 0 0 7 18z"/>';
  const SYNC = {
    salvato: ["Tutto salvato nel cloud", NUVOLA + '<path d="m9.5 13.5 2 2 3.5-3.5"/>'],
    attesa: ["Modifiche in attesa di essere inviate al cloud", NUVOLA + '<path d="M12 16v-4.5M10 13.5l2-2 2 2"/>'],
    offline: ["Senza rete: le modifiche partono appena torna", NUVOLA + '<path d="M4 4l16 16"/>'],
  };
  let syncStato = null;
  function mostraSync(s) {
    if (s) syncStato = s;
    const b = $("#sync-stato"); if (!b) return;
    const k = !cloud.email ? null : !navigator.onLine ? "offline" : syncStato;
    b.hidden = !k; if (!k) return;
    b.dataset.s = k; b.setAttribute("aria-label", "Sincronizzazione: " + SYNC[k][0].toLowerCase()); b.title = SYNC[k][0];
    b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${SYNC[k][1]}</svg>`;
  }
  $("#sync-stato").onclick = () => openSync();
  addEventListener("online", () => mostraSync()); addEventListener("offline", () => mostraSync());
  mostraSync();
  const CLOUD_SCRIPTS = [
    "https://cdn.jsdelivr.net/npm/firebase@10.14.1/firebase-app-compat.js",
    "https://cdn.jsdelivr.net/npm/firebase@10.14.1/firebase-auth-compat.js",
    "https://cdn.jsdelivr.net/npm/firebase@10.14.1/firebase-firestore-compat.js",
    "cloud.js"
  ];
  let cloudLoading = null;
  function loadCloud() {
    if (window.libreriaCloud) return Promise.resolve(window.libreriaCloud);
    if (!cloudLoading) cloudLoading = CLOUD_SCRIPTS.reduce((p, src) => p.then(() => new Promise((ok, ko) => {
      const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => ko({ code: "rete" }); document.head.append(s);
    })), Promise.resolve()).then(() => window.libreriaCloud, e => { cloudLoading = null; throw e; });
    return cloudLoading;
  }
  // Ponte con cloud.js: lo strato di sincronizzazione legge e scrive i libri solo tramite queste funzioni.
  window.libreriaHost = {
    spiega, // v100: errori in italiano semplice anche in cloud.js
    books: () => state.books,
    keyOf,
    moved: sposta, // stesso elenco di salvaLibro per decidere se un libro arrivato dal cloud si sposta
    tombs: getTombs,
    clearTomb(id) { const t = getTombs(); delete t[id]; setTombs(t); },
    setLocal(id, book) {
      const i = state.books.findIndex(x => x.id === id);
      fotoPerse.delete(id);
      if (!book) { if (i >= 0) state.books.splice(i, 1); return; }
      const nb = { ...tidy(book), id }; // regole della lettura anche sui libri in arrivo, senza cambiare `updated`
      if (i >= 0) state.books[i] = nb; else state.books.push(nb);
    },
    renameLocal(from, to) {
      const b = state.books.find(x => x.id === from); if (!b) return;
      state.books = state.books.filter(x => x.id !== from); state.books.push({ ...b, id: to });
      if (fotoPerse.delete(from)) fotoPerse.add(to);
    },
    fotoPerse: () => [...fotoPerse], // v113
    rimettiFoto(id, spine, spineAt) { // foto tornata dal cloud: il libro resta com'è, `updated` compreso
      const i = state.books.findIndex(x => x.id === id); fotoPerse.delete(id);
      if (i >= 0 && !state.books[i].spine && spine) state.books[i] = { ...tidy({ ...state.books[i], spine, spineAt }), id };
    },
    refresh() { if (state.books.length) apertura = ""; schedulePersist(); render(); },
    apertura(stato) { // v118: "carica" | "" | "errore"; conta solo se qui non ci sono ancora libri
      const nuovo = state.books.length ? "" : stato, visto = !stato;
      if (nuovo === apertura && (visto === cloudVisto || state.books.length)) { cloudVisto = visto; return; }
      apertura = nuovo; cloudVisto = visto; render();
    },
    refreshChanged,
    snapshot,
    tally: () => renderTally(),
    status(msg) { const el = $("#sy-status"); if (el) el.textContent = msg; },
    error(msg) { const el = $("#sy-status"); if (el) el.textContent = msg; const info = $("#sy-info"); if (info) info.textContent = msg; else toast(msg, null, { top: true }); },
    done(msg) { if ($("#sy-status")) closeSheet(); toast(msg, null, { top: true }); },
    notice(msg) { if ($("#sy-status")) closeSheet(); toast(msg, { label: "OK", run: () => {} }, { top: true }); }, // messaggio lungo: resta 10 secondi
    connected(email) { cloud.email = email || ""; if (!email) { syncStato = null; apertura = ""; cloudVisto = false; } mostraSync(); },
    stato(s) { mostraSync(s); }, // v102: "salvato" | "attesa"
    goals: () => ({ goals: getSet().goals || {}, updated: getSet().goalsAt || 0 }),
    setGoals(goals, updated) { try { localStorage.setItem(SET_KEY, JSON.stringify({ ...getSet(), goals, goalsAt: updated })); } catch {} },
    scartati: leggiScartati, // v114
    unisciScartati(la) { // dal cloud; restituisce le voci che al cloud mancano
      const u = unisciScartati(leggiScartati(), la);
      if (u.cambiato) { scriviScartati(u.tutti); aggiornaPallinoNovita(); if (state.view === "novita" && !sheetOpen()) render(); }
      return u.manda;
    },
    info(text) { const el = $("#sy-info"); if (el) el.textContent = text; },
    askMerge,
    sito: SITO, // v90: sul sito Firebase la pagina di accesso è dello stesso sito
    isAdmin,
    ammesso(si, email) { if (!PORTA) return; if (si) { if ($("#porta")) { chiudiPorta(); render(); } } else mostraPorta("invito", email); },
    pulisci: opz => pulisciDispositivo(opz),
    nome(n) { try { const v = pulisciNome(n); if (v) localStorage.setItem(NOME_KEY, v); else localStorage.removeItem(NOME_KEY); } catch {} mostraNome(); },
    chiediNome: () => apriNome({ primaVolta: true }),
    accountLink: () => ACCOUNT_LINK
  };
  const ACCOUNT_LINK = "Questo indirizzo è già collegato con il link via email: accedi con quello.";
  // Contenuto dell'accesso (scheda «Accedi e sincronizza» e porta d'ingresso, v94): stessi campi e stessi pulsanti.
  function accessoModo() {
    // Nell'app installata su iPhone l'accesso con Google non torna all'app quando app e pagina di accesso stanno su siti diversi
    // (github.io e firebaseapp.com): lì si usa il link via email. Sul sito Firebase (v90) sono lo stesso sito: Google a pagina intera.
    const iosApp = navigator.standalone === true, aPagina = iosApp && SITO === "firebase";
    return { aPagina, googleQui: !iosApp || aPagina };
  }
  function accessoHTML() {
    const { googleQui } = accessoModo();
    return `${!googleQui
        ? `<p class="hint">Nell'app installata su iPhone, iOS non lascia completare l'accesso con Google: usa il link via email, con lo stesso indirizzo del tuo account Google. Se l'account non ha libri, l'app te lo dice.</p>`
        : `<div class="actions"><button class="btn primary" id="sy-google" disabled>Accedi con Google</button></div>`}
      <div class="field"><label class="frase" for="sy-email">${!googleQui ? "Accedi con un link via email (senza password)" : "Oppure con un link via email (senza password)"}</label><input id="sy-email" type="email" autocomplete="email" inputmode="email" placeholder="tua@email.it" value="${esc(cloudInfo().lastEmail || "")}"></div>
      <div class="actions"><button class="btn" id="sy-link" disabled>Invia il link</button></div>
      <div class="field"><label class="frase" for="sy-paste">Arrivata l'email? Tieni premuto il link, scegli «Copia» e incollalo qui. Non toccarlo: si aprirebbe un'altra pagina</label><input id="sy-paste" type="url" autocomplete="off" placeholder="https://…"></div>
      <div class="actions"><button class="btn" id="sy-paste-go" disabled>Accedi con il link</button></div>
      <div class="status-line" id="sy-status" aria-live="polite">Preparo l'accesso…</div>`;
  }
  function collegaAccesso(root, { primaVolta = false, inviato = null } = {}) { // inviato(email): la porta passa a «Guarda la posta»
    const { aPagina, googleQui } = accessoModo();
    const st = msg => { $("#sy-status", root).textContent = msg; };
    const prepara = () => loadCloud().then(() => {
      ["#sy-google", "#sy-link", "#sy-di-nuovo", "#sy-paste-go"].forEach(sel => { const b = $(sel, root); if (b) b.disabled = false; });
      st("");
    }).catch(() => {
      st(primaVolta && !navigator.onLine ? "Serve la connessione per entrare la prima volta." : "Non riesco a caricare il servizio. Controlla la connessione e riprova.");
      addEventListener("online", () => { if (root.isConnected) { st("Preparo l'accesso…"); prepara(); } }, { once: true }); // riprova quando torna la rete
    });
    prepara();
    // Il clic su Google deve partire subito (il browser blocca le finestre aperte dopo): per questo il servizio si carica quando la scheda si apre.
    if (googleQui) $("#sy-google", root).onclick = () => {
      st("Apro l'accesso con Google…");
      const lc = window.libreriaCloud;
      (aPagina ? lc.signInGoogleRedirect() : lc.signInGoogle()).catch(e => {
        const c = (e && e.code) || "errore";
        st(/account-exists-with-different-credential/.test(c) ? ACCOUNT_LINK
          : /popup-closed-by-user|cancelled-popup-request/.test(c) ? "Accesso annullato."
          : /network-request-failed/.test(c) ? "Nessuna connessione: riprova quando sei online."
          : "Accesso non riuscito: " + spiega(e) + ". Puoi usare il link via email.");
      });
    };
    $("#sy-link", root).onclick = () => {
      const email = $("#sy-email", root).value.trim();
      if (!/^\S+@\S+\.\S+$/.test(email)) { st("Scrivi un indirizzo email valido."); return; }
      st("Invio il link…");
      window.libreriaCloud.sendLink(email)
        .then(() => { setCloudInfo({ lastEmail: email }); if (inviato) inviato(email); else st("Link inviato a " + email + ". Nell'email tieni premuto il link, scegli «Copia» e incollalo qui sopra."); })
        .catch(e => st("Non riesco a inviare il link: " + spiega(e) + "."));
    };
    $("#sy-paste-go", root).onclick = () => {
      const link = $("#sy-paste", root).value.trim(), email = $("#sy-email", root).value.trim() || cloudInfo().lastEmail || "";
      if (!link) { st("Incolla il link."); return; }
      if (!email) { st("Scrivi l'email a cui hai ricevuto il link."); return; }
      st("Accedo…");
      window.libreriaCloud.finishLink(email, link).catch(() => st("Link non valido o scaduto: chiedine uno nuovo."));
    };
  }
  function openSync(o) {
    if (cloud.email) return openSyncDone();
    const sheet = openSheet(`${indietroSe(o)}<h2>Accedi e sincronizza</h2>
      <p class="hint">La libreria diventa la stessa su iPhone, iPad e computer. Funziona anche offline: le modifiche partono appena torna la rete.</p>
      ${accessoHTML()}
      <div class="actions"><button class="btn ghost" id="sy-close">Chiudi</button></div>`);
    collegaIndietro(sheet);
    $("#sy-close", sheet).onclick = closeSheet;
    collegaAccesso(sheet);
  }
  // Porta d'ingresso (v94): sui siti dell'app si entra solo con l'accesso, e solo se invitati da Diego (o se è Diego).
  // Nei test si sceglie con window.libreriaPorta; su localhost resta spenta, così le altre prove non cambiano.
  const PORTA = typeof window.libreriaPorta === "boolean" ? window.libreriaPorta : SITO !== "altro"; // nei test: vero o falso a scelta
  const INDIETRO = `<button class="indietro" type="button" data-vai="scelta">‹ Indietro</button>`;
  // Link via email chiesto da poco (v116): per copiarlo si va alla posta e l'iPhone può ricaricare l'app, che si riapre su «Guarda la posta».
  const LINK_KEY = "libreria-link";
  const linkChiesto = () => { try { const l = JSON.parse(localStorage.getItem(LINK_KEY)); return l && l.email && Date.now() - l.at < 60 * 60e3 ? l.email : ""; } catch { return ""; } };
  const segnaLink = email => { try { if (email) localStorage.setItem(LINK_KEY, JSON.stringify({ email, at: Date.now() })); else localStorage.removeItem(LINK_KEY); } catch {} };
  // Porta un passo alla volta (v116): scelta → email → posta. I campi sono quelli della scheda «Accedi» (collegaAccesso).
  function portaPassiHTML() {
    const { googleQui } = accessoModo(), email = linkChiesto() || cloudInfo().lastEmail || "";
    return `<section data-passo="scelta">
        <h1 tabindex="-1">My<span class="rib" aria-hidden="true"></span>Library</h1>
        <p class="sotto">I libri che hai letto, che stai leggendo e che leggerai.</p>
        ${guidaHomeHTML("riga")}
        ${googleQui ? `<button class="btn primary" id="sy-google" disabled>Accedi con Google</button>`
          : `<p class="hint">Nell'app installata su iPhone, iOS non lascia completare l'accesso con Google: usa il link via email, con lo stesso indirizzo del tuo account Google.</p>`}
        <button class="btn${googleQui ? "" : " primary"}" type="button" data-vai="email">Accedi con un link via email</button>
      </section>${guidaHomeHTML("passo")}
      <section data-passo="email" hidden>${INDIETRO}
        <h2 tabindex="-1">Accedi via email</h2>
        <p class="sotto">Ti mando un link: niente password.</p>
        <div class="field"><label class="frase" for="sy-email">La tua email</label><input id="sy-email" type="email" autocomplete="email" inputmode="email" placeholder="tua@email.it" value="${esc(email)}"></div>
        <button class="btn primary" id="sy-link" disabled>Invia il link</button>
        <button class="btn ghost" id="sy-gia" type="button">Ho già ricevuto il link</button>
      </section>
      <section data-passo="posta" hidden>${INDIETRO.replace("scelta", "email")}
        <h2 tabindex="-1">Guarda la posta</h2>
        <p class="sotto">Apri l'email mandata a <b id="sy-a">${esc(email)}</b>. Tieni premuto il link, scegli «Copia» e incollalo qui. Non toccarlo: si aprirebbe un'altra pagina.</p>
        <div class="field"><label class="frase" for="sy-paste">Il link dell'email</label><input id="sy-paste" type="url" autocomplete="off" placeholder="https://…"></div>
        <button class="btn primary" id="sy-paste-go" disabled>Entra</button>
        <button class="btn ghost" id="sy-di-nuovo" type="button" disabled>Non è arrivata? Invia di nuovo</button>
      </section>
      <div class="status-line" id="sy-status" aria-live="polite">Preparo l'accesso…</div>
      <p class="hint porta-privacy">Si entra su invito. <a href="privacy.html" aria-label="Privacy: cosa salva l'app e dove">Privacy</a></p>`;
  }
  function collegaPorta(el) {
    const st = msg => { $("#sy-status", el).textContent = msg; };
    const mostra = passo => el.querySelectorAll("[data-passo]").forEach(s => { s.hidden = s.dataset.passo !== passo; });
    const vai = passo => {
      if (passo !== "posta") segnaLink("");
      mostra(passo); if (!$("#sy-link", el).disabled) st(""); // finché il servizio si prepara, il messaggio resta
      el.scrollTop = 0; scrollTo(0, 0);
      $(`[data-passo=${passo}] [tabindex]`, el).focus({ preventScroll: true });
    };
    const posta = email => { segnaLink(email); $("#sy-a", el).textContent = email; vai("posta"); };
    el.querySelectorAll("[data-vai]").forEach(b => { b.onclick = () => vai(b.dataset.vai); });
    collegaAccesso(el, { primaVolta: true, inviato: email => {
      const ancora = !$("[data-passo=posta]", el).hidden;
      posta(email); if (ancora) st(`Link inviato di nuovo a ${email}. Se non lo vedi, guarda anche nello spam.`);
    } });
    $("#sy-di-nuovo", el).onclick = () => $("#sy-link", el).click();
    $("#sy-gia", el).onclick = () => {
      const email = $("#sy-email", el).value.trim();
      if (/^\S+@\S+\.\S+$/.test(email)) posta(email); else st("Scrivi prima l'email a cui l'hai ricevuto.");
    };
    if (linkChiesto()) mostra("posta");
  }
  // <solo-pwa> Guida «Aggiungi alla Home» (v116): serve solo finché MyLibrary si installa dal browser. In un'app vera non compare da sola:
  // le pagine mostrate dentro un'app non hanno i segni di un browser. Per toglierla: questo blocco, le tre chiamate a guidaHomeHTML e .guida-home / .guida-passi in style.css.
  const guidaHome = (() => { // "ios" | "android": browser da cui si installa · "ios-home": app già sulla Home · "": niente da dire
    const ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1); // iPadOS si presenta come un Mac
    if (navigator.standalone === true) return ios ? "ios-home" : "";
    if (matchMedia("(display-mode: standalone)").matches || SITO === "vecchio") return "";
    return ios ? (/Safari\//.test(ua) ? "ios" : "") : /Android/.test(ua) && !/; wv\)/.test(ua) ? "android" : "";
  })();
  let installa = null; // la richiesta di installazione che Chrome su Android mette da parte per noi
  const aggiornaInstalla = fatto => document.querySelectorAll(".guida-passi").forEach(g => {
    const b = $(".installa", g), st = $(".installata", g);
    if (b) b.hidden = !installa;
    if (st && fatto) st.textContent = "Fatto: apri MyLibrary dalla Home.";
  });
  if (guidaHome === "android") {
    addEventListener("beforeinstallprompt", e => { e.preventDefault(); installa = e; aggiornaInstalla(); });
    addEventListener("appinstalled", () => { installa = null; aggiornaInstalla(true); });
    document.addEventListener("click", e => {
      if (!e.target.closest(".installa") || !installa) return;
      const x = installa; installa = null; aggiornaInstalla(); x.prompt(); // vale una volta sola
    });
  }
  const passiHome = () => guidaHome === "ios"
    ? `<ol><li>Tocca <b>Condividi</b>. Se non lo vedi, tocca prima il pulsante <b>Altro</b> (i tre puntini).</li><li>Scegli <b>Aggiungi alla schermata Home</b>.</li><li>Lascia acceso <b>Apri come app web</b> e tocca <b>Aggiungi</b>.</li><li>Apri MyLibrary dalla Home ed <b>entra&nbsp;lì</b>.</li></ol>`
    : `<button class="btn installa" type="button"${installa ? "" : " hidden"}>Installa MyLibrary</button>
      <ol><li>Apri il menu del browser (i tre puntini).</li><li>Scegli <b>Aggiungi alla schermata Home</b> o <b>Installa</b>, e conferma.</li><li>Apri MyLibrary dalla Home.</li></ol><p class="installata" role="status"></p>`;
  const ICO_CONDIVIDI = `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M12 15V4m0 0L8.5 7.5M12 4l3.5 3.5M7 11H5.5v9h13v-9H17"/></svg>`;
  function guidaHomeHTML(dove) { // "riga" e "passo" per la porta, "aiuto" per «Come funziona»
    const installabile = guidaHome === "ios" || guidaHome === "android";
    if (dove === "riga") return installabile ? `<button class="guida-home" type="button" data-vai="home">${ICO_CONDIVIDI}<span><b>Prima mettila sulla Home</b><small>${guidaHome === "ios" ? "Così entri una volta sola" : "Si apre come un'app"}</small></span></button>` : "";
    if (dove === "passo") return installabile ? `<section class="guida-passi" data-passo="home" hidden>${INDIETRO}<h2 tabindex="-1">Mettila sulla Home</h2><p class="sotto">Si apre come un'app${guidaHome === "ios" ? ", e così entri una volta sola" : ""}.</p>${passiHome()}</section>` : "";
    return guidaHome ? `<h3>MyLibrary sulla Home</h3>${installabile ? `<div class="guida-passi">${passiHome()}</div>` : ""}${guidaHome === "android" ? "" : `<p>Se togli MyLibrary dalla Home, i libri spariscono da questo telefono. Tornano quando rientri con lo stesso account: prima controlla che la nuvola in alto dica che è tutto salvato.</p>`}` : "";
  }
  // </solo-pwa>
  function mostraPorta(tipo, email = cloudInfo().email || "") {
    if (sheetOpen()) closeSheet();
    let el = $("#porta");
    if (!el) { el = document.createElement("div"); el.id = "porta"; el.setAttribute("role", "main"); document.body.append(el); }
    document.body.classList.add("in-porta");
    el.innerHTML = tipo === "invito"
      ? `<div class="porta-box"><h1>My<span class="rib" aria-hidden="true"></span>Library</h1>
        <h2>Questa libreria è su invito.</h2>
        <p>L'indirizzo ${esc(email)} non è tra gli invitati. Chiedi a Diego di aggiungerti.</p>
        <div class="actions"><button class="btn primary" id="porta-esci">Esci e usa un altro account</button></div>
        <p class="hint">Avevi iniziato a eliminare il tuo account? Puoi finire qui: <button class="btn danger" type="button" id="porta-elimina">Elimina il mio account</button></p>
        <div class="status-line" id="porta-st" aria-live="polite"></div></div>`
      : `<div class="porta-box">${portaPassiHTML()}</div>`;
    if (tipo === "invito") segnaLink(""); // l'accesso è riuscito: il link non serve più
    if (tipo === "invito") { // v95: un'eliminazione a metà si finisce da qui (il cloud non risponde più, resta solo l'account)
      const pe = $("#porta-elimina", el);
      pe.onclick = () => {
        if (!pe.classList.contains("conferma")) { pe.classList.add("conferma"); pe.textContent = "Conferma: elimina"; $("#porta-st", el).textContent = "Definitivo: cancella il tuo account e quello che resta su questo telefono."; return; }
        pe.disabled = true;
        loadCloud().then(c => c.eliminaAccount()).then(() => toast("Account eliminato."), e => {
          pe.disabled = false; pe.classList.remove("conferma"); pe.textContent = "Elimina il mio account";
          $("#porta-st", el).textContent = e && e.code === "rientra" ? "Per sicurezza esci, accedi di nuovo e riprova." : e && e.code === "rete" ? "Serve la connessione per eliminare l'account." : "Non riesco a eliminare l'account: " + spiega(e) + ".";
        });
      };
    }
    if (tipo === "invito") $("#porta-esci", el).onclick = () => loadCloud().then(c => c.esci({ soloAccount: true })).catch(() => { $("#porta-st", el).textContent = "Non riesco a uscire: controlla la connessione e riprova."; });
    else collegaPorta(el);
  }
  function chiudiPorta() { segnaLink(""); const el = $("#porta"); if (el) el.remove(); document.body.classList.remove("in-porta"); }
  // «Esci» (v94): via dal dispositivo i dati di questo account (restano nel cloud), così un'altra persona non li vede né li riceve.
  function pulisciDispositivo({ soloAccount = false } = {}) {
    fermaLavori(); novita.provati.clear(); novita.senzaRisposta = false; state.googleDown = null; // i lavori in sottofondo dell'account che esce (Novità, copertine) non scrivono più
    if (soloAccount) { try { localStorage.removeItem(CLOUD_KEY); localStorage.removeItem(NOME_KEY); } catch {} mostraNome(); cloud.email = ""; if (PORTA) mostraPorta("accesso"); else render(); return; }
    try {
      for (const k of Object.keys(localStorage)) if (k === LS_KEY || k.startsWith("libreria-spine-") || [TOMB_KEY, CLOUD_KEY, NOV_KEY, NOV_INFO, SCARTI_KEY, NOME_KEY, SUGG_KEY].includes(k)) localStorage.removeItem(k);
    } catch {}
    try { indexedDB.deleteDatabase("libreria-copie"); } catch {} // le copie di «Annulla» contengono i libri di questo account
    try { const s = getSet(); delete s.goals; delete s.goalsAt; delete s.lastBackup; localStorage.setItem(SET_KEY, JSON.stringify(s)); } catch {} // l'obiettivo è dell'account (va nel cloud): non deve passare al prossimo
    state.books = []; fotoPerse.clear(); novitaMem = scartiMem = null; novita.scartiAperti = false; cloud.email = ""; mostraNome();
    if (PORTA) mostraPorta("accesso"); else render();
  }
  // «Come ti chiami?» (v95): al primo ingresso senza nome (link via email) e da Altro → Account → «Il tuo nome».
  function apriNome({ primaVolta = false } = {}) {
    if (primaVolta && (sheetOpen() || $("#porta"))) { setTimeout(() => apriNome({ primaVolta }), 1500); return; } // dopo l'unione o la porta
    let att = ""; try { att = localStorage.getItem(NOME_KEY) || ""; } catch {}
    const sheet = openSheet(`<h2>${primaVolta ? "Come ti chiami?" : "Il tuo nome"}</h2>
      <p class="hint">Compare in alto: «Libreria di …». Lo vedi solo tu, su tutti i tuoi dispositivi.</p>
      <div class="field"><label for="nome-in">Nome</label><input id="nome-in" type="text" autocomplete="name" maxlength="60" value="${esc(att)}"></div>
      <div class="actions"><button class="btn primary" id="nome-ok">Salva</button><button class="btn ghost" id="nome-no">${primaVolta ? "Più tardi" : "Chiudi"}</button></div>
      <div class="status-line" id="nome-st" aria-live="polite"></div>`);
    $("#nome-no", sheet).onclick = closeSheet;
    $("#nome-ok", sheet).onclick = () => {
      const n = pulisciNome($("#nome-in", sheet).value);
      if (!n) { $("#nome-st", sheet).textContent = "Scrivi un nome."; return; }
      $("#nome-st", sheet).textContent = "Salvo…";
      loadCloud().then(c => c.salvaNome(n)).then(closeSheet, e => { $("#nome-st", sheet).textContent = "Non riesco a salvarlo: " + spiega(e) + "."; });
    };
    setTimeout(() => $("#nome-in", sheet).focus(), 50);
  }
  // Invitati (v94, solo l'amministratore): elenco delle email che possono usare l'app; le regole di Firestore lo impongono.
  function openInvitati() {
    const sheet = openSheet(`${indietro}<h2>Invitati</h2>
      <p class="hint">Manda a questa persona il link dell'app: entra con Google o con il link via email usando questo indirizzo.</p>
      <div class="field"><label for="inv-email">Email da invitare</label><input id="inv-email" type="email" autocomplete="off" inputmode="email" placeholder="nome@email.it"></div>
      <div class="actions"><button class="btn primary" id="inv-add">Aggiungi</button></div>
      <div class="status-line" id="inv-st" aria-live="polite">Carico l'elenco…</div>
      <div class="ulist" id="inv-list"></div>
      <div class="actions"><button class="btn ghost" id="inv-close">Chiudi</button></div>`);
    collegaIndietro(sheet);
    const st = $("#inv-st", sheet), list = $("#inv-list", sheet);
    const carica = () => loadCloud().then(c => c.invitati()).then(l => {
      st.textContent = l.length ? `${l.length} ${l.length === 1 ? "persona invitata" : "persone invitate"}.` : "Nessuno ancora.";
      list.innerHTML = l.map(e => `<div class="urow"><span>${esc(e)}</span><button class="btn" type="button" data-togli="${esc(e)}">Togli</button></div>`).join("");
    }, e => { st.textContent = "Non riesco a leggere l'elenco: " + spiega(e) + "."; });
    carica();
    $("#inv-close", sheet).onclick = closeSheet;
    $("#inv-add", sheet).onclick = () => {
      const email = $("#inv-email", sheet).value.trim().toLowerCase();
      if (!/^\S+@\S+\.\S+$/.test(email)) { st.textContent = "Scrivi un indirizzo email valido."; return; }
      st.textContent = "Aggiungo…";
      loadCloud().then(c => c.invita(email)).then(() => { $("#inv-email", sheet).value = ""; carica(); }, e => { st.textContent = "Non riesco ad aggiungerla: " + spiega(e) + "."; });
    };
    list.onclick = e => { // togliere: due tocchi
      const b = e.target.closest("[data-togli]"); if (!b) return;
      if (!b.classList.contains("danger")) { list.querySelectorAll(".danger").forEach(x => { x.classList.remove("danger"); x.textContent = "Togli"; }); b.classList.add("danger"); b.textContent = "Conferma"; return; }
      loadCloud().then(c => c.togliInvito(b.dataset.togli)).then(carica, err => { st.textContent = "Non riesco a toglierla: " + spiega(err) + "."; });
    };
  }
  function openSyncDone() {
    const sheet = openSheet(`${indietro}<h2>Account</h2>
      <div class="menu-list">
        ${voce("nome", "Il tuo nome", esc(leggiNome() || "Come compare in alto"))}
        <div class="vr"><i class="ic" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg></i><span class="vt"><b>Email</b><span>${esc(cloud.email)}</span></span></div>
      </div>
      <p class="hint">Ogni modifica va nel cloud e arriva anche sugli altri dispositivi.</p>
      <div class="actions"><button class="btn primary" id="sy-now">Sincronizza ora</button><button class="btn" id="sy-re">Riconnetti</button></div>
      <div class="status-line" id="sy-info">Controllo lo stato…</div>
      <div class="menu-list">
        <a href="privacy.html" target="_blank" rel="noopener" class="vr"><i class="ic" aria-hidden="true"><svg viewBox="0 0 24 24">${ICONE.privacy}</svg></i><span class="vt"><b>Privacy</b><span>Cosa salva l'app e come cancellarlo</span></span></a>
      </div>
      <section class="uscita">
        <div class="glabel">Uscita</div>
        <button class="btn danger" id="sy-out">Esci da questo dispositivo</button>
        <p class="hint">I tuoi libri restano nel cloud e vengono tolti da questo dispositivo: così un'altra persona può entrare con il suo account.</p>
        ${isAdmin(cloudInfo().uid) ? "" : `<button class="btn danger" id="sy-del">Elimina il mio account</button>`}
        <div class="status-line" id="sy-status" aria-live="polite"></div>
      </section>
      <div class="actions"><button class="btn ghost" id="sy-close">Chiudi</button></div>`);
    collegaIndietro(sheet);
    $("[data-m=nome]", sheet).onclick = () => apriNome();
    $("#sy-close", sheet).onclick = closeSheet;
    loadCloud().then(c => c.refreshInfo()).catch(e => $("#sy-info", sheet).textContent = "Non riesco a controllare lo stato: " + spiega(e) + ".");
    $("#sy-now", sheet).onclick = () => loadCloud().then(c => c.syncNow()).catch(e => { $("#sy-info", sheet).textContent = "Sincronizzazione non riuscita: " + spiega(e) + "."; });
    $("#sy-re", sheet).onclick = () => loadCloud().then(c => c.reconnect()).catch(e => { $("#sy-info", sheet).textContent = "Riconnessione non riuscita: " + spiega(e) + "."; });
    const out = $("#sy-out", sheet), sst = $("#sy-status", sheet), del = $("#sy-del", sheet);
    if (del) del.onclick = () => { // v95: due tocchi, poi tutto via dal cloud e dal telefono
      if (!del.classList.contains("conferma")) {
        del.classList.add("conferma"); del.textContent = "Conferma: elimina";
        sst.textContent = "Definitivo: cancella i tuoi libri, le foto e il tuo account dal cloud e da questo telefono."; return;
      }
      const altri = ["#sy-now", "#sy-re", "#sy-out"].map(s => $(s, sheet)).filter(Boolean);
      del.disabled = true; altri.forEach(b => b.disabled = true); sst.textContent = "Elimino…"; // niente «Sincronizza ora» o «Esci» durante l'eliminazione
      loadCloud().then(c => c.eliminaAccount()).then(() => toast("Account eliminato. Grazie di aver usato MyLibrary."), e => {
        del.disabled = false; altri.forEach(b => b.disabled = false); del.classList.remove("conferma"); del.textContent = "Elimina il mio account";
        const c = e && e.code;
        sst.textContent = c === "rientra" ? "Per sicurezza, prima di eliminare l'account rientra: tocca «Esci», accedi di nuovo e torna qui."
          : c === "rete" ? "Serve la connessione per eliminare l'account."
          : c === "parziale" ? "I tuoi libri sono stati cancellati; per eliminare anche l'account esci, rientra e riprova."
          : "Non riesco a eliminare l'account: " + spiega(e) + ".";
      });
    };
    out.onclick = () => {
      if (!out.classList.contains("conferma")) { // primo tocco: chiedo conferma
        out.classList.add("conferma"); out.textContent = "Conferma: esci";
        sst.textContent = "I tuoi libri restano nel cloud; da questo telefono vengono tolti."; return;
      }
      loadCloud().then(c => c.esci()).then(() => toast("Sei uscito: i tuoi libri sono al sicuro nel cloud."), e => {
        out.classList.remove("conferma"); out.textContent = "Esci da questo dispositivo";
        sst.textContent = e && e.code === "sospeso" ? "Ci sono modifiche non ancora salvate nel cloud: collegati alla rete e riprova." : "Non riesco a uscire: " + spiega(e) + ".";
      });
    };
  }
  // Primo accesso con libri da entrambe le parti: decide l'utente. Annullare = non sincronizzare.
  function askMerge(cloudCount) {
    return new Promise(resolve => {
      const sheet = openSheet(`<h2>Unisco i libri?</h2>
        <p class="hint">Su questo dispositivo ci sono ${state.books.length} libri, nel cloud ${cloudCount}. Come procedo?</p>
        <div class="menu-list">
          <button type="button" data-c="merge"><b>Unisci (consigliato)</b><span>Per ogni libro vince la modifica più recente: non si perde nulla.</span></button>
          <button type="button" data-c="cloud"><b>Usa solo il cloud</b><span>I libri che ci sono solo su questo dispositivo vengono tolti.</span></button>
          <button type="button" data-c="device"><b>Usa solo questo dispositivo</b><span>Il cloud viene sostituito con i libri di questo dispositivo.</span></button>
        </div>
        <div class="actions"><button class="btn ghost" id="mc-no" type="button">Annulla</button></div>`);
      sheetCancel = () => resolve(null);
      sheet.querySelectorAll("[data-c]").forEach(b => b.onclick = () => { sheetCancel = null; closeSheet(); resolve(b.dataset.c); });
      $("#mc-no", sheet).onclick = closeSheet;
    });
  }

  /* ---------- importa / esporta ---------- */
  // Import dei libri (v92): testo dei file, CSV (virgola o punto e virgola), tabelle del modello Excel e di Goodreads.
  // <regole>
  // UTF-8 (il BOM si toglie da sé); se non è UTF-8 valido è il «CSV (delimitato…)» di Excel in italiano: Windows-1252.
  const decodificaTesto = bytes => { try { return new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch { return new TextDecoder("windows-1252").decode(bytes); } };
  function parseCSV(text) {
    text = String(text).replace(/^﻿/, "");
    const prima = text.split(/\r?\n/, 1)[0].replace(/"[^"]*"/g, "");
    const sep = (prima.match(/;/g) || []).length > (prima.match(/,/g) || []).length ? ";" : ",";
    const rows = []; let row = [], cur = "", q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
      else if (c === '"') q = true;
      else if (c === sep) { row.push(cur); cur = ""; }
      else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cur); rows.push(row); row = []; cur = ""; }
      else cur += c;
    }
    if (cur || row.length) { row.push(cur); rows.push(row); }
    return rows.filter(r => r.some(x => x.trim()));
  }
  const ESEMPI_MODELLO = ["Esempio: Il nome della rosa", "Esempio: Il barone rampante"]; // righe d'esempio di modello-libri.xlsx
  const COLONNE_MODELLO = { "titolo": "title", "autore": "author", "stato": "status", "voto": "rating", "data di inizio": "started", "data di fine": "finished",
    "anno di lettura": "finishedYear", "pagine": "pages", "anno di pubblicazione": "year", "genere": "genre", "isbn": "isbn", "serie": "series",
    "numero nella serie": "seriesNo", "note": "notes", "citazione": "quote", "data di interruzione": "stopped" }; // l'ultima solo nell'elenco esportato (v120)
  const STATI_MODELLO = { "da leggere": "da-leggere", "to read": "da-leggere", "in lettura": "in-lettura", "currently reading": "in-lettura", "letto": "letto", "letti": "letto", "read": "letto", "interrotto": "interrotto", "interrotti": "interrotto",
    "desiderato": "desiderato", "desiderati": "desiderato", "desiderio": "desiderato", "lista dei desideri": "desiderato" };
  // Data da una cella: numero di Excel (dal 1900, o dal 1904 nei vecchi file per Mac), AAAA-MM-GG, AAAA/MM/GG, GG/MM/AAAA (sempre giorno prima).
  // I numeri valgono come date solo nei file Excel e dal 1910 in poi (3653): un «2019» o un «5» scritti a mano non diventano 1905 o 1900.
  function dataCella(v, data1904, seriali) {
    const iso = (y, m, d) => { const s = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`; const t = new Date(s + "T12:00Z"); return !isNaN(t) && t.toISOString().slice(0, 10) === s ? s : ""; };
    let m;
    if (/^\d{1,6}(\.\d+)?$/.test(v)) { const n = Math.floor(Number(v)); if (!seriali || n < 3653 || n > 73050) return ""; const t = new Date(Date.UTC(1899, 11, 30) + (n + (data1904 ? 1462 : 0)) * 864e5); return t.toISOString().slice(0, 10); }
    if ((m = v.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T ].*)?$/))) return iso(m[1], m[2], m[3]);
    if ((m = v.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/))) return iso(m[3], m[2], m[1]);
    return "";
  }
  // Righe di una tabella (la prima = intestazioni) → libri, più gli avvisi sui valori scartati (riga del foglio, colonna, valore).
  function libriDaTabella(righe, { data1904 = false, seriali = false } = {}) {
    const h = (righe[0] || []).map(x => norm(x));
    const goodreads = h.includes("title") || h.includes("exclusive shelf") || h.includes("my rating");
    const ix = n => h.indexOf(n);
    if (goodreads) { // il CSV esportato da Goodreads, come prima della v92
      const shelf = { "read": "letto", "currently-reading": "in-lettura", "to-read": "da-leggere" };
      const libri = righe.slice(1).map(r => {
        const g = n => (ix(n) >= 0 ? String(r[ix(n)] || "").trim() : "");
        return {
          title: g("title").replace(/\s*\([^)]*#\d+[^)]*\)\s*$/, ""), author: g("author").replace(/\s+/g, " "),
          rating: Number(g("my rating")) || undefined, pages: Number(g("number of pages")) || undefined,
          year: Number(g("original publication year")) || Number(g("year published")) || undefined,
          finished: g("date read").replace(/\//g, "-"), status: shelf[g("exclusive shelf")], // voto 0 e scaffale sconosciuto = dato assente: con «aggiorna» non cambiano il libro
          notes: g("my review").replace(/<br\s*\/?>/gi, "\n")
        };
      }).filter(b => b.title).map(b => Object.fromEntries(Object.entries(b).filter(([, v]) => v !== undefined && v !== "")));
      return { libri, avvisi: [], colonne: ix("title") >= 0 };
    }
    const campo = {}; h.forEach((n, i) => { const k = COLONNE_MODELLO[n]; if (k && !(k in campo)) campo[k] = i; });
    const nome = Object.fromEntries(Object.entries(COLONNE_MODELLO).map(([n, k]) => [k, n[0].toUpperCase() + n.slice(1)]));
    nome.isbn = "ISBN";
    if (!("title" in campo) || !("author" in campo)) return { libri: [], avvisi: [], colonne: false };
    const libri = [], avvisi = [];
    righe.slice(1).forEach((r, i) => {
      const g = k => k in campo ? String(r[campo[k]] ?? "").trim() : "";
      const title = g("title"), author = g("author").replace(/\s+/g, " ");
      if (!title || ESEMPI_MODELLO.includes(title)) return;
      const b = { title, author }, no = (k, v) => avvisi.push({ riga: i + 2, colonna: nome[k], valore: v });
      const intero = (k, min, max, dest = k) => { const v = g(k); if (!v) return; const n = Number(v.replace(",", ".")); if (Number.isInteger(n) && n >= min && n <= max) b[dest] = n; else no(k, v); };
      const st = g("status"); if (st && STATI_MODELLO[norm(st)]) b.status = STATI_MODELLO[norm(st)]; else if (st) no("status", st);
      intero("rating", 1, 5);
      const annoOra = new Date().getFullYear();
      for (const k of ["started", "finished", "stopped"]) {
        const v = g(k); if (!v) continue;
        if (k === "finished" && /^\d{4}$/.test(v) && +v >= 1900 && +v <= annoOra && !g("finishedYear")) { b.finishedYear = +v; continue; } // solo l'anno: è l'anno di lettura
        const d = dataCella(v, data1904, seriali); if (d) b[k] = d; else no(k, v);
      }
      intero("finishedYear", 1000, 9999); intero("pages", 1, 100000); intero("year", -3000, 9999);
      for (const k of ["genre", "series", "notes", "quote"]) if (g(k)) b[k] = g(k);
      if (g("seriesNo")) b.seriesNo = g("seriesNo").replace(",", ".");
      const isbn = g("isbn"); if (isbn) { const c = parseIsbn(isbn); if (c) b.isbn = c; else no("isbn", isbn); }
      if (!b.status) b.status = b.finished || b.finishedYear ? "letto" : b.started ? "in-lettura" : undefined; // stato vuoto: dai dati, così le date restano
      if (!b.status) delete b.status;
      const ordine = ["title", "author", "status", "rating", "started", "finished", "finishedYear", "pages", "year", "genre", "isbn", "series", "seriesNo", "notes", "quote", "stopped"];
      libri.push(Object.fromEntries(ordine.filter(k => k in b).map(k => [k, b[k]])));
    });
    return { libri, avvisi, colonne: true };
  }
  // File Excel (.xlsx): è uno ZIP di file XML. Lo leggo senza librerie: directory centrale dello ZIP, poi «deflate-raw» del browser.
  // Elenco in Excel (v120): righe con le colonne del modello; { data } = cella con una data vera.
  const COLONNE_ELENCO = [["Titolo", 34], ["Autore", 24], ["Stato", 13], ["Voto", 7], ["Data di inizio", 14], ["Data di fine", 14], ["Anno di lettura", 15], ["Pagine", 9], ["Anno di pubblicazione", 21],
    ["Genere", 16], ["ISBN", 17], ["Serie", 20], ["Numero nella serie", 18], ["Note", 36], ["Citazione", 36], ["Data di interruzione", 19]];
  function righeElenco(books) {
    const k = b => [chiaveAutore(b.author), norm(b.author), norm(b.title)], ordine = books.map(b => [k(b), b]).sort(([x], [y]) => x[0].localeCompare(y[0]) || x[1].localeCompare(y[1]) || x[2].localeCompare(y[2]));
    const data = d => !isoOk(d) ? "" : d >= "1910" && d < "2091" ? { data: d } : d.split("-").reverse().join("/"); // fuori da questi anni dataCella non accetta i numeri
    return [COLONNE_ELENCO.map(c => c[0]), ...ordine.map(([, b]) => [b.title, b.author, STATUS_ONE[b.status], b.rating || "", data(b.started), data(b.finished), b.finishedYear || "", b.pages || "", b.year || "",
      b.genre, b.isbn, b.series, String(b.seriesNo ?? "").replace(".", ","), b.notes, b.quote, data(b.stopped)])];
  }
  // Un .xlsx senza librerie: le parti minime del formato dentro uno ZIP senza compressione.
  function creaXlsx(righe) {
    const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', NS = "http://schemas.openxmlformats.org/", MAIN = NS + "spreadsheetml/2006/main", REL = NS + "officeDocument/2006/relationships", T = "application/vnd.openxmlformats-officedocument.spreadsheetml.";
    const testo = v => String(v).replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, "").slice(0, 32767) // limite di Excel per una cella
      .replace(/_(?=x[0-9A-Fa-f]{4}_)/g, "_x005F_").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const col = i => String.fromCharCode(65 + i), ultima = col(COLONNE_ELENCO.length - 1);
    const cella = (v, c, r) => {
      const ref = col(c) + (r + 1);
      if (v === "" || v == null) return "";
      if (v.data) return `<c r="${ref}" s="2"><v>${Math.round((Date.parse(v.data + "T00:00Z") - Date.UTC(1899, 11, 30)) / 864e5)}</v></c>`;
      if (typeof v === "number") return `<c r="${ref}"><v>${v}</v></c>`;
      return `<c r="${ref}"${r ? "" : ' s="1"'} t="inlineStr"><is><t xml:space="preserve">${testo(v)}</t></is></c>`;
    };
    const files = {
      "[Content_Types].xml": `${X}<Types xmlns="${NS}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${T}sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${T}worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${T}styles+xml"/></Types>`,
      "_rels/.rels": `${X}<Relationships xmlns="${NS}package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
      "xl/workbook.xml": `${X}<workbook xmlns="${MAIN}" xmlns:r="${REL}"><sheets><sheet name="Libri" sheetId="1" r:id="rId1"/></sheets></workbook>`,
      "xl/_rels/workbook.xml.rels": `${X}<Relationships xmlns="${NS}package/2006/relationships"><Relationship Id="rId1" Type="${REL}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${REL}/styles" Target="styles.xml"/></Relationships>`,
      "xl/styles.xml": `${X}<styleSheet xmlns="${MAIN}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="14" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
      "xl/worksheets/sheet1.xml": `${X}<worksheet xmlns="${MAIN}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${COLONNE_ELENCO.map(([, w], i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols><sheetData>${righe.map((r, i) => `<row r="${i + 1}">${r.map((v, c) => cella(v, c, i)).join("")}</row>`).join("")}</sheetData><autoFilter ref="A1:${ultima}${righe.length}"/></worksheet>`
    };
    const crc = u => { let c = ~0; for (const b of u) { c ^= b; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xEDB88320 : 0); } return ~c >>> 0; };
    const parti = [], indice = []; let off = 0;
    const testa = (firma, campi) => { const v = new DataView(new ArrayBuffer(campi.reduce((n, [d]) => n + d, 4))); v.setUint32(0, firma, true); let p = 4; for (const [d, x] of campi) { d === 4 ? v.setUint32(p, x, true) : v.setUint16(p, x, true); p += d; } return new Uint8Array(v.buffer); };
    for (const [nome, xml] of Object.entries(files)) {
      const n = new TextEncoder().encode(nome), d = new TextEncoder().encode(xml);
      const comuni = [[2, 20], [2, 0], [2, 0], [2, 0], [2, 0x21], [4, crc(d)], [4, d.length], [4, d.length], [2, n.length], [2, 0]]; // 0x21 = 1 gennaio 1980
      parti.push(testa(0x04034b50, comuni), n, d);
      indice.push(testa(0x02014b50, [[2, 20], ...comuni, [2, 0], [2, 0], [2, 0], [4, 0], [4, off]]), n);
      off += 30 + n.length + d.length;
    }
    const dim = indice.reduce((t, x) => t + x.length, 0), tutto = [...parti, ...indice, testa(0x06054b50, [[2, 0], [2, 0], [2, indice.length / 2], [2, indice.length / 2], [4, dim], [4, off], [2, 0]])];
    const out = new Uint8Array(off + dim + 22); let p = 0; for (const x of tutto) { out.set(x, p); p += x.length; }
    return out;
  }
  async function leggiZip(bytes) {
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), err = () => Object.assign(new Error("zip"), { code: "zip" });
    let fine = -1;
    for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { fine = i; break; }
    if (fine < 0) throw err();
    const n = dv.getUint16(fine + 10, true); let p = dv.getUint32(fine + 16, true);
    const out = new Map(), testo = (a, b) => new TextDecoder().decode(bytes.subarray(a, b));
    for (let k = 0; k < n; k++) {
      if (p + 46 > bytes.length || dv.getUint32(p, true) !== 0x02014b50) throw err();
      const met = dv.getUint16(p + 10, true), dim = dv.getUint32(p + 20, true), ln = dv.getUint16(p + 28, true), le = dv.getUint16(p + 30, true), lc = dv.getUint16(p + 32, true), loc = dv.getUint32(p + 42, true);
      const nome = testo(p + 46, p + 46 + ln); p += 46 + ln + le + lc;
      if (loc + 30 > bytes.length || dv.getUint32(loc, true) !== 0x04034b50) throw err();
      const ini = loc + 30 + dv.getUint16(loc + 26, true) + dv.getUint16(loc + 28, true), dati = bytes.subarray(ini, ini + dim);
      if (met === 0) out.set(nome, dati);
      else if (met === 8) out.set(nome, new Uint8Array(await new Response(new Blob([dati]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer()));
    }
    return out;
  }
  // Righe del foglio «Libri» (o del primo foglio) come testi; le celle vuote, che Excel non scrive, restano "".
  function righeXlsx(files) {
    const err = () => Object.assign(new Error("xlsx"), { code: "xlsx" });
    const xml = n => { const b = files.get(n); return b ? new TextDecoder().decode(b) : ""; };
    const ent = s => s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (m, e) => e[0] === "#" ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : Number(e.slice(1)))
      : { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" }[e.toLowerCase()]).replace(/_x([0-9A-F]{4})_/g, (m, h) => String.fromCharCode(parseInt(h, 16)));
    const attr = (tag, a) => { const m = tag.match(new RegExp(`\\s${a}="([^"]*)"`)); return m ? ent(m[1]) : ""; };
    const wb = xml("xl/workbook.xml"); if (!wb) throw err();
    const data1904 = /<(?:\w+:)?workbookPr\b[^>]*\bdate1904="(?:1|true)"/.test(wb);
    const fogli = [...wb.matchAll(/<(?:\w+:)?sheet\b[^>]*>/g)].map(m => ({ nome: attr(m[0], "name"), id: attr(m[0], "r:id") }));
    const rels = new Map([...xml("xl/_rels/workbook.xml.rels").matchAll(/<Relationship\b[^>]*>/g)].map(m => [attr(m[0], "Id"), attr(m[0], "Target")]));
    const f = fogli.find(x => norm(x.nome) === "libri") || fogli[0]; if (!f) throw err();
    const t = rels.get(f.id) || ""; const foglio = xml(t.startsWith("/") ? t.slice(1) : "xl/" + t.replace(/^\.\//, "")); if (!foglio) throw err();
    const testiSi = s => ent([...s.replace(/<(?:\w+:)?rPh\b[\s\S]*?<\/(?:\w+:)?rPh>/g, "").matchAll(/<(?:\w+:)?t\b[^>]*?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?t>)/g)].map(m => m[1] || "").join("")); // anche <t/> vuoto
    const condivise = [...xml("xl/sharedStrings.xml").matchAll(/<(?:\w+:)?si\b[^>]*?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?si>)/g)].map(m => testiSi(m[1] || ""));
    const col = r => { let n = 0; for (const c of (r.match(/^[A-Z]+/) || [""])[0]) n = n * 26 + c.charCodeAt(0) - 64; return n - 1; };
    const righe = []; let rAuto = 0;
    for (const m of foglio.matchAll(/<(?:\w+:)?row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?row>)/g)) {
      const rn = Number(attr(m[0], "r")) || rAuto + 1; rAuto = rn;
      const riga = []; let cAuto = -1;
      for (const c of (m[2] || "").matchAll(/<(?:\w+:)?c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g)) {
        const tag = c[0].slice(0, c[0].indexOf(">") + 1), ref = attr(tag, "r"), ci = ref ? col(ref) : cAuto + 1; cAuto = ci;
        const tipo = attr(tag, "t"), corpo = c[2] || "", v = (corpo.match(/<(?:\w+:)?v\b[^>]*>([\s\S]*?)<\/(?:\w+:)?v>/) || [, ""])[1];
        let val = tipo === "s" ? condivise[Number(v)] ?? "" : tipo === "inlineStr" ? testiSi(corpo) : tipo === "b" ? (v === "1" ? "TRUE" : "FALSE")
          : tipo === "e" ? "" : tipo === "d" ? ent(v).slice(0, 10) : ent(v);
        if (!tipo && /e/i.test(val) && isFinite(Number(val)) && Math.abs(Number(val)) >= 1e6) val = String(Math.round(Number(val))); // ISBN scritto come 9.788…E+12
        while (riga.length < ci) riga.push("");
        riga[ci] = val;
      }
      while (righe.length < rn - 1) righe.push([]);
      righe[rn - 1] = riga;
    }
    return { righe, data1904 };
  }
  // </regole>
  // «Carica da un file» (v92, nome dalla v101): un file scelto dalla persona → libri. Modello Excel (.xlsx), CSV (modello o Goodreads), backup JSON o acquisti.
  async function leggiFileLibri(file) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (/\.xlsx$/i.test(file.name) || (bytes[0] === 0x50 && bytes[1] === 0x4B)) {
      if (typeof DecompressionStream === "undefined") throw { code: "browser" };
      const { righe, data1904 } = righeXlsx(await leggiZip(bytes));
      return { ...libriDaTabella(righe, { data1904, seriali: true }), acquisti: false, tipo: "xlsx" };
    }
    const txt = decodificaTesto(bytes), t = txt.trim();
    if (/\.json$/i.test(file.name) || t.startsWith("{") || t.startsWith("[")) {
      const j = JSON.parse(t);
      return { libri: Array.isArray(j) ? j : (j.books || []), acquisti: !!(j && j.acquisti), avvisi: [], colonne: true, tipo: "json" };
    }
    return { ...libriDaTabella(parseCSV(txt)), acquisti: false, tipo: "csv" };
  }
  const importHTML = () => `
        <div class="field"><input id="i-file" type="file" accept=".xlsx,.csv,.json,text/csv,application/json,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" aria-label="File da caricare: Excel, CSV o JSON"></div>
        <label class="check"><input type="checkbox" id="i-upd"> Aggiorna i libri già presenti con i dati del file (per ripristinare un backup)</label>
        <p class="warn" id="i-avvisi" hidden></p>
        <div class="actions"><button class="btn primary" id="i-go" disabled>Importa</button></div>`;
  // Flusso unico di import (scheda «Carica da un file», dalla libreria vuota e da Altro): lettura del file, conteggi, avvisi, copia di sicurezza, import.
  function collegaImport(sheet, { dopo = () => {} } = {}) {
    let pending = [], counts = { fresh: 0, dup: 0 }, purchases = false, tipo = "";
    const st = $("#i-status", sheet), go = $("#i-go", sheet), upd = $("#i-upd", sheet), av = $("#i-avvisi", sheet);
    const showCounts = () => {
      if (purchases) { // file di acquisti: nuovi in Da leggere, desideri spostati, il resto invariato
        const valid = pending.filter(b => b && b.title), found = b => state.books.find(x => samePurchase(x, b));
        const fresh = valid.filter(b => !found(b)).length, wish = valid.filter(b => found(b) && found(b).status === "desiderato").length;
        st.textContent = !valid.length ? "" : `Acquisti: ${fresh} nuovi in Da leggere, ${wish} spostati dalla lista dei desideri, ${valid.length - fresh - wish} già presenti (invariati).`;
        go.disabled = !(fresh || wish);
        return;
      }
      const { fresh, dup } = counts, u = upd.checked;
      st.textContent = !pending.length ? "Nessun libro in questo file." : (fresh || (u && dup))
        ? `Pronti: ${fresh} libri nuovi` + (dup ? (u ? `, ${dup} da aggiornare` : ` (${dup} già presenti, saltati)`) : "") + "."
        : "Nessun libro nuovo in questo file.";
      go.disabled = !(fresh || (u && dup));
    };
    upd.onchange = showCounts;
    $("#i-file", sheet).onchange = async e => {
      const f = e.target.files[0]; if (!f) return;
      pending = []; purchases = false; go.disabled = true; av.hidden = true; st.textContent = "Leggo il file…";
      try {
        const r = await leggiFileLibri(f);
        if (!r.colonne) { st.textContent = "Non trovo le colonne Titolo e Autore: usa il modello."; return; }
        pending = r.libri; purchases = r.acquisti; tipo = r.tipo;
        if (r.avvisi.length) { // valori scartati: il libro si importa senza quel dato
          const n = r.avvisi.length;
          av.textContent = `${n} ${n === 1 ? "valore non valido lasciato vuoto" : "valori non validi lasciati vuoti"}: `
            + r.avvisi.slice(0, 5).map(a => `riga ${a.riga}, ${a.colonna}: «${a.valore}»`).join(" · ") + (n > 5 ? " …" : "");
          av.hidden = false;
        }
        if (purchases) { showCounts(); return; }
        const known = new Set(state.books.map(keyOf)), valid = pending.filter(b => b && b.title);
        counts = { fresh: valid.filter(b => !known.has(keyOf(b))).length, dup: valid.filter(b => known.has(keyOf(b))).length };
        showCounts();
      } catch (err) {
        pending = []; go.disabled = true;
        st.textContent = err && err.code === "browser" ? "Questo browser non legge i file Excel: salva il foglio come CSV e caricalo."
          : err && (err.code === "zip" || err.code === "xlsx") ? "File Excel non leggibile."
          : "File non leggibile. Usa il modello Excel, un CSV o un backup JSON.";
      }
    };
    let busy = false;
    go.onclick = async () => {
      if (busy) return; busy = go.disabled = true;
      await snapshot(purchases ? "Prima dell'import degli acquisti" : tipo === "xlsx" ? "Prima dell'import del foglio Excel" : tipo === "csv" ? "Prima dell'import del CSV" : "Prima dell'import del backup");
      busy = false; // da qui in poi è tutto sincrono
      if (purchases) {
        const r = addPurchases(pending); pending = []; purchases = false; go.disabled = true;
        closeSheet();
        toast(`Acquisti importati: ${r.added} nuovi, ${r.moved} spostati in Da leggere.`);
        if (r.newIds.length && navigator.onLine) enrichBooks(r.newIds);
        else if (r.newIds.length) toast("Connettiti per completare autori e copertine: lo trovi in Altro → Copertine e serie.");
        return;
      }
      const { added, updated } = addMany(pending, { update: upd.checked }); pending = []; go.disabled = true; av.hidden = true;
      st.textContent = `Importati ${added} libri` + (updated ? `, aggiornati ${updated}` : "") + ".";
      dopo({ added, updated });
    };
  }
  function openCarica(o) {
    const sheet = openSheet(`${indietroSe(o)}<h2>Carica da un file</h2>
      <p class="hint">Scegli un file: il modello Excel compilato, il CSV esportato da Goodreads o un backup di MyLibrary.</p>
      <p class="hint">Non hai ancora il modello? Scaricalo, scrivi un libro per riga (bastano titolo e autore) e poi caricalo qui.</p>
      <div class="actions"><a class="btn" href="modello-libri.xlsx" download="modello-libri.xlsx" target="_blank" rel="noopener">Scarica il modello Excel</a></div>
      ${importHTML()}
      <div class="status-line" id="i-status" aria-live="polite"></div>
      <div class="actions"><button class="btn ghost" id="i-close">Chiudi</button></div>`);
    collegaIndietro(sheet);
    $("#i-close", sheet).onclick = closeSheet;
    collegaImport(sheet, { dopo: ({ added, updated }) => {
      closeSheet();
      toast(`Caricati ${added} libri` + (updated ? `, aggiornati ${updated}` : "") + ".", added && navigator.onLine ? { label: "Cerca copertine", run: () => runCoverJob() } : null);
    } });
  }
  // Condivide il file (iPhone) o lo scarica (computer); "" = annullato.
  async function consegnaFile(file, title) {
    try {
      if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title }); return "condiviso"; }
    } catch (e) { if (e && e.name === "AbortError") return ""; }
    const a = document.createElement("a"); a.href = URL.createObjectURL(file); a.download = file.name;
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    return "scaricato";
  }
  async function exportBackup(status) {
    const data = JSON.stringify({ app: "libreria-diego", version: 1, exported: new Date().toISOString(), books: state.books.map(clean) }, null, 2);
    const come = await consegnaFile(new File([data], `libreria-diego-${today()}.json`, { type: "application/json" }), "Backup MyLibrary");
    if (!come) return;
    setSet({ lastBackup: Date.now() }); render();
    status.textContent = `Backup ${come}.`;
  }
  async function esportaElenco(status) { // v120: non è un backup, quindi lastBackup non cambia
    const come = await consegnaFile(new File([creaXlsx(righeElenco(state.books))], `mylibrary-${today()}.xlsx`, { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), "Elenco MyLibrary");
    if (come) status.textContent = `Elenco ${come}.`;
  }

  // La versione del service worker che sta servendo l'app (per capire se l'aggiornamento è arrivato).
  function appVersion() {
    const sw = navigator.serviceWorker && navigator.serviceWorker.controller;
    if (!sw) return Promise.resolve("");
    return new Promise(res => { const ch = new MessageChannel(); ch.port1.onmessage = e => res(String(e.data || "")); sw.postMessage("version", [ch.port2]); setTimeout(() => res(""), 1500); });
  }
  // v102: «Come funziona», una pagina breve con quello che non si scopre da soli.
  function openAiuto() {
    const sheet = openSheet(`${indietro}<h2>Come funziona</h2>
      <section class="aiuto">
        <h3>Sugli scaffali</h3>
        <p>Tocca un libro per aprirne la scheda. <b>Tieni premuto</b> su un libro per cambiarne lo stato al volo (Da leggere, In lettura, Letto) o per eliminarlo: dopo «Elimina» puoi sempre toccare «Annulla».</p>
        <p>Il pallino rosso su un dorso vuol dire che mancano le date di lettura o il voto: lo trovi spiegato nella scheda.</p>
        <h3>Mentre leggi</h3>
        <p>In alto trovi il libro in lettura: sposta la barra o tocca <b>+10</b> per aggiornare la pagina. Quando non stai leggendo nulla, «Cosa leggo adesso?» ti propone il prossimo libro; scorri con il dito tra le proposte.</p>
        <p>Rileggi un libro? Tienilo premuto e tocca <b>Rileggilo</b>: l'app ricorda anche la lettura di prima, e ognuna conta nel suo anno.</p>
        <p>Un libro non ti prende? Dal menu o dalla scheda tocca <b>Lascialo a metà</b>: va tra gli Interrotti, ricorda la pagina e non conta tra i letti.</p>
        <h3>Aggiungere libri</h3>
        <p>Tocca <b>+</b> e cerca per titolo, autore o ISBN, oppure inquadra il codice a barre con «Codice»: se il libro ce l'hai già, te lo dice subito, comodo in libreria. Se non lo trovi, «Inserisci a mano». Una lista intera la carichi da Altro → Carica da un file (Excel, CSV di Goodreads o backup).</p>
        <h3>Sincronizzazione</h3>
        <p>Da collegato, ogni modifica va nel cloud e arriva sugli altri dispositivi. Il simbolo della nuvola in alto ti dice se è tutto salvato, se ci sono modifiche in attesa o se sei senza rete: toccandolo apri l'Account.</p>
        ${guidaHomeHTML("aiuto")}
        <h3>Se qualcosa va storto</h3>
        <p>Prima di caricare o completare molti libri l'app salva una copia: la ritrovi in Altro → Annulla una modifica. Ogni tanto fai anche un backup da Altro → Backup.</p>
        <h3>Scorciatoie dal computer</h3>
        <p><kbd>/</kbd> cerca, <kbd>N</kbd> nuovo libro, <kbd>1</kbd> e <kbd>2</kbd> passano tra le sezioni.</p>
      </section>
      <p class="hint"><a href="privacy.html" target="_blank" rel="noopener">Privacy: cosa salva l'app e dove</a></p>
      <div class="actions"><button class="btn ghost" id="i-close">Chiudi</button></div>`);
    collegaIndietro(sheet);
    $("#i-close", sheet).onclick = closeSheet;
  }
  function openBackup() {
    const sheet = openSheet(`${indietro}<h2>Backup</h2>
      <p class="${backupDue() ? "warn" : "hint"}">${backupInfo()}.</p>
      <p class="hint">I dati stanno su questo dispositivo${cloud.email ? " e nel cloud" : ""}: il backup è un file con tutti i tuoi libri, da tenere al sicuro (per esempio in File o su Drive). Si ricarica da «Carica da un file».</p>
      <div class="actions"><button class="btn primary" id="i-export">Esporta backup</button></div>
      <h3 class="h-sez">Elenco in Excel</h3>
      <p class="hint">Un foglio con tutti i tuoi libri, uno per riga, da aprire con Excel, Numbers o Google Fogli. Non sostituisce il backup: trame, copertine e letture passate non ci sono.</p>
      <div class="actions"><button class="btn" id="i-excel">Esporta in Excel</button></div>
      <div class="status-line" id="i-status" aria-live="polite"></div>
      <div class="actions"><button class="btn ghost" id="i-close">Chiudi</button></div>`);
    collegaIndietro(sheet);
    const st = $("#i-status", sheet);
    $("#i-close", sheet).onclick = closeSheet;
    $("#i-export", sheet).onclick = () => state.books.length ? exportBackup(st) : (st.textContent = "La libreria è vuota: niente da esportare.");
    $("#i-excel", sheet).onclick = () => state.books.length ? esportaElenco(st) : (st.textContent = "La libreria è vuota: niente da esportare.");
  }
  function openAnnulla() {
    const sheet = openSheet(`${indietro}<h2>Annulla una modifica</h2>
      <p class="hint">Prima delle operazioni su molti libri (import, copertine, autori) salvo una copia: da qui puoi tornare indietro.</p>
      <div class="ulist" id="u-list"></div>
      <div class="actions"><button class="btn ghost" id="i-close">Chiudi</button></div>`);
    collegaIndietro(sheet);
    $("#i-close", sheet).onclick = closeSheet;
    const ul = $("#u-list", sheet); let snaps = [];
    const fillCopies = () => listSnapshots().then(l => {
      snaps = l;
      ul.innerHTML = l.length ? l.map(c => `<div class="urow"><span>${esc(c.label)}<small>${when(c.at)} · ${plural(c.count, "libro", "libri")}</small></span><button class="btn" type="button" data-restore="${c.id}">Ripristina</button></div>`).join("")
        + `<p class="hint" id="u-sync">Il ripristino vale anche sugli altri dispositivi collegati.</p>` : `<p class="hint">Nessuna copia per ora.</p>`;
    }, () => { if (ul.isConnected) ul.outerHTML = `<p class="hint" id="u-none">L'annullamento non è disponibile su questo dispositivo</p>`; });
    fillCopies();
    ul.onclick = e => { // conferma in due tocchi; il secondo dice quanti libri spariranno
      const b = e.target.closest("[data-restore]"); if (!b) return;
      if (b.classList.contains("danger")) {
        closeSheet();
        restoreSnapshot(Number(b.dataset.restore)).then(done => { if (!done) toast("Copia non trovata: ripristino non riuscito"); });
        return;
      }
      ul.querySelectorAll(".danger").forEach(x => { x.classList.remove("danger"); x.textContent = "Ripristina"; });
      const c = snaps.find(x => x.id === Number(b.dataset.restore)), keep = new Set(c ? c.ids : []);
      const n = c ? state.books.filter(x => !keep.has(x.id)).length : 0;
      b.classList.add("danger"); b.textContent = n ? `Conferma: toglie ${plural(n, "libro", "libri")}` : "Conferma ripristino";
    };
  }
  function openCopertine() {
    const missing = state.books.filter(b => !b.cover && !b.noCover).length;
    const noAuthor = state.books.filter(b => !b.author || (!b.cover && !b.noCover)).length;
    const sheet = openSheet(`${indietro}<h2>Copertine e serie</h2>
      <div class="strumenti">
        ${missing ? `<div><button class="btn" id="i-covers">Cerca le copertine mancanti</button><p class="hint">${plural(missing, "libro", "libri")} senza copertina.</p></div>` : ""}
        <div><button class="btn" id="i-redo">Rifai le copertine</button><p class="hint">Le cerca di nuovo per tutti i libri, preferendo le edizioni italiane.</p></div>
        ${noAuthor ? `<div><button class="btn" id="i-authors">Completa autori e copertine</button><p class="hint">${plural(noAuthor, "libro", "libri")} senza autore o copertina: li cerco per ISBN, titolo e autore.</p></div>` : ""}
        <div><button class="btn" id="i-series" type="button">Cerca le serie</button><p class="hint">Trova saghe e numeri dei volumi, e il volume successivo.</p></div>
      </div>
      <p class="hint">Le copertine che hai scelto a mano e i dorsi fotografati non vengono toccati. Serve la connessione.</p>
      <div class="status-line" id="i-status" aria-live="polite"></div>
      <div class="glabel">Se qualcosa non va</div>
      <div><button class="btn" id="i-verify" type="button">Verifica le ricerche</button><p class="hint">Controlla che Google Books, Open Library, Apple Books e Wikidata rispondano.</p></div>
      <div class="status-line" id="v-status" aria-live="polite"></div>
      <div class="actions"><button class="btn ghost" id="i-close">Chiudi</button></div>`);
    collegaIndietro(sheet);
    const st = $("#i-status", sheet);
    $("#i-close", sheet).onclick = closeSheet;
    const ic = $("#i-covers", sheet); if (ic) ic.onclick = () => { closeSheet(); toast("Cerco le copertine…"); runCoverJob(); };
    $("#i-redo", sheet).onclick = () => { closeSheet(); toast("Rifaccio la ricerca delle copertine…"); runCoverJob(null, { redo: true }); };
    const iv = $("#i-verify", sheet), vs = $("#v-status", sheet);
    if (iv) iv.onclick = async () => {
      vs.textContent = "Verifico le ricerche…";
      state.googleDown = null; fonti.riprova("wikidata"); // la verifica prova sempre tutte le fonti, anche se prima erano in pausa
      // Le quattro fonti insieme; ogni riga compare appena la sua fonte risponde, sempre nello stesso ordine.
      const ISBN = "9788804731481", rows = ["Google Books", "Open Library", "Apple Books", "Wikidata"].map(n => n + ": …");
      const show = () => { vs.textContent = rows.join(" · "); };
      const liste = [];
      const one = (i, run) => run().then(list => { liste[i] = list; rows[i] = rows[i].replace(": …", `: OK (${list.length} risultati)`); },
        e => { rows[i] = e && e.code === "google-giorno" ? limiteTesto() : rows[i].replace(": …", `: ${(e && e.code) || "errore"}${e && e.msg ? " — " + e.msg : ""}`); }).then(show);
      show();
      await Promise.all([
        one(0, () => googleSearch("isbn:" + ISBN, { italian: false, max: 1 })),
        one(1, () => openLibrarySearch("isbn:" + ISBN, "", 1)),
        one(2, () => appleSearch(ISBN, 1)),
        one(3, () => wikidataSearch(ISBN)),
      ]);
      // Voti dei lettori (per le novità, v84): da quali fonti arrivano, per la prova dal vivo sull'iPhone
      const ha = i => liste[i] && liste[i].some(x => x.voti && x.voti.length) ? "sì" : "no";
      rows.push(`Voti: Google ${ha(0)} · Apple ${ha(2)} · Open Library ${ha(1)}`); show();
    };
    const ia = $("#i-authors", sheet);
    if (ia) ia.onclick = () => {
      if (!navigator.onLine) { st.textContent = "Connettiti per completare autori e copertine."; return; }
      const ids = state.books.filter(b => !b.author || (!b.cover && !b.noCover)).map(b => b.id);
      closeSheet(); snapshot("Prima di «Completa autori e copertine»").then(() => enrichBooks(ids)); // in sottofondo: la scheda si chiude e l'app resta usabile
    };
    $("#i-series", sheet).onclick = () => {
      if (!navigator.onLine) { st.textContent = "Connettiti per cercare le serie."; return; }
      closeSheet(); seriesJob(); // in sottofondo: la scheda si chiude
    };
  }

  /* ---------- avvio ---------- */
  function swapIn() { const main = $("#main"); main.classList.remove("swap"); void main.offsetWidth; main.classList.add("swap"); }
  function setView(v) { state.view = v; resetLimits(); document.body.classList.remove("bars-off"); swapIn(); render(); window.scrollTo({ top: 0 }); }
  function searchFor(s) {
    $("#q").value = s; state.q = s; state.filter = "tutti"; resetLimits();
    if (state.view !== "libreria") setView("libreria"); else { render(); window.scrollTo({ top: 0 }); }
  }
  // v100: sul telefono ricerca e «Ordina» stanno dietro la lente; restano aperti se c'è un testo cercato o un ordinamento scelto.
  function cercaInUso() { return !!(state.q || $("#q").value) || state.sort !== "recenti"; }
  function apriCerca(aperta) {
    const on = aperta || cercaInUso();
    document.body.classList.toggle("cerca-aperta", on);
    $("#cerca-apri").setAttribute("aria-expanded", String(on));
  }
  $("#cerca-apri").onclick = () => {
    const ora = document.body.classList.contains("cerca-aperta");
    if (ora && !cercaInUso()) { apriCerca(false); return; }
    apriCerca(true); $("#q").focus({ preventScroll: true });
  };
  function goSearch() {
    apriCerca(true);
    if (state.view !== "libreria") setView("libreria");
    document.body.classList.remove("bars-off");
    $("#q").focus({ preventScroll: true }); window.scrollTo({ top: 0 });
  }
  $("#dock").addEventListener("click", e => {
    const t = e.target.closest(".tab"); if (!t) return;
    if (t.dataset.lp === "1") { t.dataset.lp = ""; return; }
    const a = t.dataset.act;
    if (a === "add") openAdd(); else if (a === "more") openMore(); else if (a === "search") goSearch();
    else if (t.dataset.view) setView(t.dataset.view);
  });
  document.addEventListener("click", e => {
    const f = e.target.closest && e.target.closest("[data-filter]");
    if (f) { state.filter = f.dataset.filter; resetLimits(); if (state.view !== "libreria") setView("libreria"); else { swapIn(); render(); } return; }
    const m = e.target.closest && e.target.closest(".viewsw [data-mode]");
    if (m && m.dataset.mode !== state.mode) { state.mode = m.dataset.mode; resetLimits(); setSet({ mode: state.mode }); swapIn(); render(); }
  });
  // Pressione prolungata su Aggiungi: apre subito la fotocamera per l'ISBN.
  (() => {
    const add = $("#dock .add"); let t = null;
    const cancel = () => { clearTimeout(t); t = null; };
    add.addEventListener("pointerdown", () => { cancel(); t = setTimeout(() => { add.dataset.lp = "1"; openAdd({ scan: true }); }, 480); });
    ["pointerup", "pointerleave", "pointercancel"].forEach(ev => add.addEventListener(ev, cancel));
    add.addEventListener("contextmenu", e => e.preventDefault());
  })();
  // Sul telefono le barre si nascondono scorrendo verso il basso e tornano scorrendo verso l'alto.
  let lastY = scrollY;
  addEventListener("scroll", () => {
    const y = scrollY, d = y - lastY; if (Math.abs(d) < 8) return;
    const busy = !$("#sort-menu").hidden || document.activeElement === $("#q");
    document.body.classList.toggle("bars-off", d > 0 && y > 160 && !busy);
    lastY = y;
  }, { passive: true });
  let qt; $("#q").oninput = e => { clearTimeout(qt); qt = setTimeout(() => { state.q = e.target.value; resetLimits(); render(); }, 220); };
  // Menu "Ordina" personalizzato
  (() => {
    const dd = $("#sort-dd"), btn = $("#sort-btn"), menu = $("#sort-menu");
    const items = [...menu.querySelectorAll("[role=option]")];
    const open = v => {
      menu.hidden = !v; btn.setAttribute("aria-expanded", String(v)); dd.classList.toggle("open", v);
      if (v) (items.find(i => i.getAttribute("aria-selected") === "true") || items[0]).focus();
    };
    const show = it => { state.sort = it.dataset.v; $("#sort-label").textContent = it.dataset.short || it.textContent.trim(); items.forEach(i => i.setAttribute("aria-selected", String(i === it))); };
    const pick = it => { show(it); setSet({ sort: state.sort }); open(false); btn.focus(); resetLimits(); render(); };
    const saved = items.find(i => i.dataset.v === getSet().sort); if (saved) show(saved); // ordine ricordato sul dispositivo
    btn.onclick = () => open(menu.hidden);
    items.forEach((it, i) => {
      it.onclick = () => pick(it);
      it.onkeydown = e => {
        if (e.key === "ArrowDown") { e.preventDefault(); items[(i + 1) % items.length].focus(); }
        if (e.key === "ArrowUp") { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
        if (e.key === "Escape") { open(false); btn.focus(); }
      };
    });
    document.addEventListener("pointerdown", e => { if (!menu.hidden && !dd.contains(e.target)) open(false); });
  })();

  // Scorciatoie da tastiera (su computer): / cerca, N nuovo libro, 1 e 2 per le sezioni
  document.addEventListener("keydown", e => {
    if ($("#scrim") || $("#story") || e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) return;
    if (e.key === "/") { e.preventDefault(); goSearch(); }
    else if (e.key === "n" || e.key === "N") { e.preventDefault(); openAdd(); }
    else if (e.key === "1") setView("libreria");
    else if (e.key === "2") setView("stats");
  });

  // Anteprima al passaggio del mouse sui dorsi (solo dove c'è un mouse)
  const canHover = matchMedia("(hover: hover) and (pointer: fine)").matches;
  const peek = document.createElement("div"); peek.className = "peek"; peek.setAttribute("aria-hidden", "true"); document.body.append(peek);
  let peekT = null;
  function showPeek(el) {
    const b = state.books.find(x => x.id === el.dataset.id); if (!b) return;
    const { pct, tot } = progressOf(b);
    peek.innerHTML = `${coverHTML(b, 160)}<div class="pk-body"><b>${esc(b.title)}</b><span>${esc(b.author || "Autore sconosciuto")}</span>
      <span class="pk-meta">${[b.year, b.pages ? b.pages + " pp." : "", b.genre].filter(Boolean).map(esc).join(" · ")}</span>
      ${b.rating ? `<span class="stars">${starStr(b.rating)}</span>` : ""}
      <span class="pk-st">${(b.status === "in-lettura" || b.status === "interrotto") && tot ? `${STATUS_ONE[b.status]} · ${pct}%` : STATUS_ONE[b.status]}${b.finished && b.status === "letto" ? " · " + esc(fmtDate(b.finished)) : ""}</span></div>`;
    const r = el.getBoundingClientRect(), W = 280, H = peek.offsetHeight || 150, m = 10;
    let x = r.left + r.width / 2 - W / 2; x = Math.max(m, Math.min(innerWidth - W - m, x));
    let y = r.top - H - 12; const below = y < m; if (below) y = r.bottom + 12;
    peek.style.left = x + "px"; peek.style.top = y + "px"; peek.classList.toggle("below", below); peek.classList.add("on");
  }
  function hidePeek() { clearTimeout(peekT); peek.classList.remove("on"); }
  if (canHover) {
    document.addEventListener("mouseover", e => {
      const el = e.target.closest && e.target.closest("#main .spine[data-id]");
      if (!el) return;
      clearTimeout(peekT); peekT = setTimeout(() => showPeek(el), peek.classList.contains("on") ? 40 : 260);
    });
    document.addEventListener("mouseout", e => { const el = e.target.closest && e.target.closest("#main .spine[data-id]"); if (el && !el.contains(e.relatedTarget)) hidePeek(); });
    addEventListener("scroll", hidePeek, { passive: true });
    document.addEventListener("pointerdown", hidePeek);
  }

  // v113: il service worker tiene in copia anche una copertina arrivata con un errore (non può accorgersene): se
  // l'immagine non si vede la tolgo dalla copia, così la prossima volta si riscarica.
  document.addEventListener("error", e => {
    const src = e.target && e.target.tagName === "IMG" && e.target.src;
    if (src && /^https:/.test(src) && "caches" in window) setTimeout(() => caches.open("libreria-asset-v1").then(c => c.delete(src, { ignoreVary: true })).catch(() => {}), 1000);
  }, true);

  const dock = $("#dock");
  const fitDock = () => document.documentElement.style.setProperty("--dock-h", dock.offsetHeight + "px");
  fitDock(); if ("ResizeObserver" in window) new ResizeObserver(fitDock).observe(dock);

  state.books = load();
  if (getSet().mode === "copertine") state.mode = "copertine";
  try {
    if (localStorage.getItem("libreria-schema") !== "2") {
      state.books.forEach(b => { if (!b.cover) delete b.noCover; });
      persist(); localStorage.setItem("libreria-schema", "2");
    }
  } catch {}
  // Regole della lettura (v76) sui libri già salvati: un Da leggere con la vecchia fine, un Letto a metà pagine…
  // Li sistemo senza cambiare `updated` (niente invii al cloud). La prima volta prima salvo una copia dei dati com'erano.
  {
    const RK = ["finished", "finishedYear", "finishedAuto", "page"];
    const fixed = state.books.map(b => { const nb = lettura.sistema(b); return RK.some(k => nb[k] !== b[k]) ? nb : null; });
    if (fixed.some(Boolean)) {
      let first = true; try { first = localStorage.getItem("libreria-regole") !== "1"; } catch {}
      const copy = first ? snapshot("Prima delle regole di lettura") : Promise.resolve(); // legge i libri adesso, prima delle correzioni
      state.books = state.books.map((b, i) => fixed[i] || b);
      copy.catch(() => {}).finally(() => { persist(); try { localStorage.setItem("libreria-regole", "1"); } catch {} });
    }
  }
  render();
  // Porta d'ingresso (v94): senza accesso, o se l'ultimo controllo ha detto «non invitato», si vede solo la porta.
  // Chi era già collegato (anche senza «ammesso» salvato, come prima della v94) entra subito, anche offline.
  if (PORTA && !cloudInfo().uid) mostraPorta("accesso");
  else if (PORTA && cloudInfo().ammesso === false) mostraPorta("invito");
  mostraPopupNovita(); // uscite dei tuoi autori trovate nell'ultimo giro (v84)
  setTimeout(() => giroNovita().catch(() => {}), 1200); // novità della settimana, in sottofondo (v84)
  // Carico il servizio in sottofondo solo se eri già connesso o se un link di accesso è appena tornato qui.
  try { if (cloudInfo().uid || /oobCode=/.test(location.search) || sessionStorage.getItem("libreria-auth-pending")) loadCloud().catch(() => {}); } catch {}
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("sw.js").then(reg => {
        // v93: l'app si apre dalla copia sul telefono; tornando nell'app dal sottofondo (sull'iPhone non si ricarica)
        // chiedo al browser se c'è una versione nuova, al massimo ogni 5 minuti. Se c'è, compare l'avviso qui sotto.
        let ultimoControllo = Date.now();
        document.addEventListener("visibilitychange", () => {
          if (document.visibilityState !== "visible" || Date.now() - ultimoControllo < 5 * 60e3) return;
          ultimoControllo = Date.now(); reg.update().catch(() => {});
        });
        // Avviso fisso in alto: resta finché non si aggiorna o si sceglie "Più tardi", così nessun altro messaggio lo copre.
        const offer = w => {
          if ($("#upd-bar")) return;
          const b = document.createElement("div"); b.id = "upd-bar"; b.className = "update-bar"; b.setAttribute("role", "alert");
          b.innerHTML = `<span>Nuova versione disponibile.</span><button type="button" data-u="go">Aggiorna</button><button type="button" data-u="later">Più tardi</button>`;
          b.onclick = e => {
            const u = e.target.dataset && e.target.dataset.u;
            if (u === "go") {
              navigator.serviceWorker.addEventListener("controllerchange", () => location.reload(), { once: true });
              w.postMessage("skip-waiting");
            } else if (u === "later") b.remove();
          };
          document.body.append(b);
        };
        if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
        reg.addEventListener("updatefound", () => {
          const w = reg.installing;
          w && w.addEventListener("statechange", () => { if (w.state === "installed" && navigator.serviceWorker.controller) offer(w); });
        });
      }).catch(() => {});
      // Ricarico solo quando una versione nuova sostituisce quella vecchia, non alla primissima installazione.
      let reloaded = false; const hadController = !!navigator.serviceWorker.controller;
      navigator.serviceWorker.addEventListener("controllerchange", () => { if (hadController && !reloaded) { reloaded = true; location.reload(); } });
    });
  }
  window.libreriaSeries = Object.freeze({ sameTitle, seriesKey, findSeries, next: nextInSeries });
  window.libreriaSearch = Object.freeze({ search: searchBooks }); // per diagnosi-serie.html (prova ISBN)
})();
