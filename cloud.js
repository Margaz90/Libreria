/* Sincronizzazione con Firebase. La carica app.js solo quando serve: all'accesso o se eri già connesso.
   users/{uid}/books/{id}  = il libro senza foto; deleted: true = eliminato (resta come segnaposto)
   users/{uid}/spines/{id} = la foto del dorso
   Se lo stesso libro è cambiato in due posti, vince la modifica più recente (campo updated). */
(() => {
  "use strict";
  const H = window.libreriaHost;
  const CONFIG = {
    apiKey: "AIzaSyA5x9Jd6qw-IVgrefBjeQwkvNdrxPZqDXM",
    // Sul sito Firebase (v90) la pagina di accesso è dello stesso sito: così Google funziona anche nell'app installata su iPhone.
    authDomain: H.sito === "firebase" ? location.hostname : "mylibrary-2ea05.firebaseapp.com",
    projectId: "mylibrary-2ea05",
    storageBucket: "mylibrary-2ea05.firebasestorage.app",
    messagingSenderId: "411901102706",
    appId: "1:411901102706:web:eb9c7d22f2a65fab54d0eb"
  };
  const CK = "libreria-cloud";
  const readCk = () => { try { return JSON.parse(localStorage.getItem(CK) || "{}") || {}; } catch { return {}; } };
  const ck = { spineAt: {}, ...readCk() }; // spineAt: id -> versione della foto già presente nel cloud
  const saveCk = () => { try { localStorage.setItem(CK, JSON.stringify({ ...readCk(), ...ck })); } catch {} };

  firebase.initializeApp(CONFIG);
  const auth = firebase.auth(), db = firebase.firestore();
  db.enablePersistence({ synchronizeTabs: true }).catch(() => {}); // cache offline: le scritture in attesa restano salvate

  let user = null, unsub = null, timer = null, gen = 0, sincronizzo = false; // gen (v94): cambia a ogni account; un lavoro di un account precedente si ferma
  let fermo = false; // v95: durante «Elimina il mio account» nessuna scrittura parte verso il cloud
  const pending = new Set(), gone = new Set();
  const plain = o => JSON.parse(JSON.stringify(o));
  const books = () => db.collection(`users/${user.uid}/books`);
  const spines = () => db.collection(`users/${user.uid}/spines`);
  const goalsDoc = () => db.doc(`users/${user.uid}/meta/goals`);
  const scartatiDoc = () => db.doc(`users/${user.uid}/meta/scartati`); // libri scartati dalle Novità (v114)
  const fromDoc = ({ hasSpine, deleted, ...rest }) => rest;
  const toDoc = ({ id, spine, ...rest }) => plain({ ...rest, hasSpine: !!spine, deleted: false });
  const why = e => (e && (e.code || e.message)) || "errore";
  // v100: frase per chi legge, il codice solo se sconosciuto; v101: senza «riprova tra poco», qui il messaggio dice già quando riprovo
  const perche = e => (H.spiega ? H.spiega(e) : why(e)).replace(/^riprova tra poco \(/, "errore imprevisto (");

  /* ---- dal dispositivo al cloud ---- */
  const later = (ms = 600) => { clearTimeout(timer); timer = setTimeout(flush, ms); };
  const changed = id => { if (!user || fermo) return; gone.delete(id); pending.add(id); later(); if (H.stato) H.stato("attesa"); };
  const removed = id => { if (!user || fermo) return; pending.delete(id); gone.add(id); later(); if (H.stato) H.stato("attesa"); };
  // iOS può sospendere l'app subito dopo una modifica: in quel caso invio ora, senza aspettare il ritardo.
  const sendNow = () => { if (timer && (pending.size || gone.size)) flush(); };
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") sendNow(); });
  addEventListener("pagehide", sendNow);

  async function flush() {
    timer = null;
    if (!user || fermo || !(pending.size || gone.size)) return;
    const g = gen;
    const up = [...pending], down = new Set(gone), tombs = H.tombs();
    pending.clear(); gone.clear();
    const ops = [], spineDone = new Map(), perse = new Set(H.fotoPerse ? H.fotoPerse() : []);
    for (const id of up) {
      const b = H.books().find(x => x.id === id);
      if (!b) { down.add(id); continue; }
      const persa = !b.spine && perse.has(id) && id in ck.spineAt; // v113: la foto manca solo qui (memoria piena): nel cloud resta
      ops.push({ ref: books().doc(id), data: persa ? { ...toDoc(b), hasSpine: true } : toDoc(b) });
      if (b.spine && ck.spineAt[id] !== b.spineAt) {
        ops.push({ ref: spines().doc(id), data: { data: b.spine, at: b.spineAt } });
        spineDone.set(id, b.spineAt);
      } else if (!b.spine && !persa && id in ck.spineAt) {
        ops.push({ ref: spines().doc(id), del: true });
        spineDone.set(id, null);
      }
    }
    for (const id of down) {
      ops.push({ ref: books().doc(id), data: { deleted: true, hasSpine: false, updated: tombs[id] || Date.now() } });
      ops.push({ ref: spines().doc(id), del: true });
    }
    try {
      for (let i = 0; i < ops.length; i += 400) {
        const batch = db.batch();
        for (const o of ops.slice(i, i + 400)) { if (o.del) batch.delete(o.ref); else batch.set(o.ref, o.data); }
        if (g !== gen || fermo) return; // uscita o eliminazione in corso: niente più scritture di questo account
        await batch.commit();
      }
      for (const [id, at] of spineDone) { if (at === null) delete ck.spineAt[id]; else ck.spineAt[id] = at; }
      for (const id of down) { delete ck.spineAt[id]; H.clearTomb(id); }
      saveCk();
    } catch (e) {
      // Riprovo più tardi: le modifiche restano in coda.
      up.forEach(id => pending.add(id)); down.forEach(id => gone.add(id));
      later(15000);
      H.error("Sincronizzazione non riuscita: " + perche(e) + ". Riprovo tra poco.");
    }
  }

  /* ---- dal cloud al dispositivo ---- */
  async function adopt(id, r, g = gen, foto = null) { // foto: richiesta della foto già partita
    const local = H.books().find(x => x.id === id);
    let spine = null;
    if (r.hasSpine) {
      if (local && local.spine && local.spineAt === r.spineAt) spine = local.spine;
      else { const s = await (foto || spines().doc(id).get()); if (g !== gen) return; if (s.exists) spine = s.data().data; }
      if (spine) ck.spineAt[id] = r.spineAt;
    } else delete ck.spineAt[id];
    saveCk();
    H.setLocal(id, { ...fromDoc(r), id, spine: spine || undefined });
  }

  // Obiettivo di lettura: vince la versione con la data più recente.
  async function syncGoals() {
    const g = gen;
    const snap = await goalsDoc().get();
    if (g !== gen || fermo) return;
    const r = snap.exists ? snap.data() : null, l = H.goals();
    const lu = l.updated || (Object.keys(l.goals).length ? 1 : 0);
    if (r && r.updated > lu) H.setGoals(r.goals || {}, r.updated);
    else if (lu && (!r || lu > r.updated)) await goalsDoc().set({ goals: l.goals, updated: lu });
  }

  // Libri scartati dalle Novità (v114): si scrivono solo le voci cambiate (merge), così un dispositivo rimasto indietro non cancella
  // quelle degli altri. La scrittura non si aspetta: senza rete resta in coda e fermerebbe la sincronizzazione dei libri.
  const mandaScartati = libri => { if (Object.keys(libri).length) scartatiDoc().set({ libri }, { merge: true }).catch(() => {}); };
  const leggiScartati = d => (d.exists && d.data().libri) || {};
  async function syncScartati() {
    const g = gen, snap = await scartatiDoc().get();
    if (g === gen && !fermo) mandaScartati(H.unisciScartati(leggiScartati(snap)));
  }

  // Versioni prima della v117 buttavano via `letture` tenendo lo stesso `updated`: a pari data vince chi le ha ancora.
  const lettureMancanti = (lb, r) => !!lb && !!r && !r.deleted && (lb.updated || 0) === (r.updated || 0) && (r.letture || []).length > 0 && !lb.letture;

  // Confronta tutto il cloud con il dispositivo e applica la scelta: "merge" (vince il più recente), "cloud" o "device".
  async function reconcile(choice = "merge", snap = null) {
    const g = gen;
    snap = snap || await books().get();
    if (g !== gen) return;
    const remote = new Map();
    snap.forEach(d => remote.set(d.id, d.data()));
    // Stesso libro (titolo e autore) con un id diverso: uso quello del cloud, così non si duplica.
    const liveId = new Map();
    for (const [id, r] of remote) if (!r.deleted) liveId.set(H.keyOf(r), id);
    for (const b of [...H.books()]) {
      const rid = liveId.get(H.keyOf(b));
      if (rid && rid !== b.id && !remote.has(b.id)) H.renameLocal(b.id, rid);
    }
    const tombs = H.tombs();
    const ids = new Set([...H.books().map(b => b.id), ...remote.keys(), ...Object.keys(tombs)]);
    // Foto dei dorsi che mancano qui: si chiedono tutte insieme, non una dopo l'altra (v118: il primo accesso durava secondi).
    const foto = new Map();
    if (choice !== "device") for (const [id, r] of remote) {
      if (!r.hasSpine || r.deleted) continue;
      const lb = H.books().find(x => x.id === id);
      if ((lb && lb.spine && lb.spineAt === r.spineAt) || (choice !== "cloud" && Math.max(lb ? lb.updated || 0 : -1, tombs[id] || -1) >= (r.updated || 0))) continue;
      const q = spines().doc(id).get(); q.catch(() => {}); foto.set(id, q); // l'errore lo vede chi l'aspetta
    }
    for (const id of ids) {
      const lb = H.books().find(x => x.id === id), r = remote.get(id);
      const L = lb ? { t: lb.updated || 0, book: lb } : tombs[id] ? { t: tombs[id], book: null } : null;
      const R = r ? { t: r.updated || 0, book: r.deleted ? null : fromDoc(r) } : null;
      const win = choice === "cloud" ? R
        : choice === "device" ? (L && L.book ? L : null)
        : !L ? R : !R ? L : L.t > R.t ? L : R;
      if (win && win.book && win === L) {
        if (!R || !R.book || R.t < L.t || choice === "device") pending.add(id);
      } else if (win && win.book) {
        if (choice === "cloud" || !lb || (lb.updated || 0) < win.t || lettureMancanti(lb, r)) { await adopt(id, r, g, foto.get(id)); if (g !== gen) return; }
      } else {
        if (lb) H.setLocal(id, null);
        if (R && R.book) gone.add(id);
      }
    }
    // v113: le foto che non erano rimaste su questo dispositivo tornano dal cloud
    for (const id of H.fotoPerse ? H.fotoPerse() : []) {
      const r = remote.get(id); if (!r || r.deleted || !r.hasSpine) { H.rimettiFoto(id); continue; }
      const s = await spines().doc(id).get().catch(() => null); if (g !== gen) return;
      if (s && s.exists) { ck.spineAt[id] = r.spineAt; H.rimettiFoto(id, s.data().data, r.spineAt); }
    }
    for (const id of Object.keys(tombs)) H.clearTomb(id);
    ck.uid = user.uid; saveCk();
    H.refresh();
    await flush();
    await syncGoals();
    await syncScartati().catch(() => {}); // non ferma i libri: si riprova al prossimo avvio
  }

  // Ascolto il cloud: le modifiche fatte su altri dispositivi arrivano qui, anche a app aperta.
  // Stato mostrato nella scheda: ci sono modifiche non ancora inviate? quanti libri ci sono nel cloud?
  let info = null;
  function showInfo() {
    if (H.stato && info) H.stato(info.pending || pending.size || gone.size ? "attesa" : "salvato"); // v102: segno in alto
    if (!info) { H.info("Non ancora sincronizzato su questo dispositivo."); return; }
    const t = new Date(info.at).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });
    H.info(`Modifiche non ancora inviate: ${info.pending ? "sì" : "no"} · libri nel cloud: ${info.count} · aggiornato alle ${t}${info.fromCache ? " (copia locale: nessuna rete)" : ""}`);
  }

  const MOVES = ["status", "title", "author", "rating", "finished", "started", "added", "genre", "pages", "series", "seriesNo"];
  const nz = v => (v === undefined || v === null || v === "" ? null : v);
  function listen() {
    if (unsub) unsub();
    const g = gen;
    unsub = books().onSnapshot({ includeMetadataChanges: true }, snap => {
      if (g !== gen) return;
      info = { pending: !!snap.metadata.hasPendingWrites, fromCache: !!snap.metadata.fromCache, at: Date.now(), count: snap.docs.filter(d => !d.data().deleted).length };
      showInfo();
      const list = [], jobs = [];
      snap.docChanges().forEach(ch => {
        if (ch.type === "removed") return;
        const id = ch.doc.id, r = ch.doc.data(), lb = H.books().find(x => x.id === id);
        if (lb && (lb.updated || 0) >= (r.updated || 0) && !lettureMancanti(lb, r)) return;   // è già la versione più recente (anche le mie scritture)
        if ((H.tombs()[id] || 0) >= (r.updated || 0)) return;      // ho un'eliminazione più recente in coda
        if (r.deleted) { if (lb) { H.setLocal(id, null); list.push({ id, removed: true }); } return; }
        // Cosa è cambiato: se cambia qualcosa che sposta il libro (stato, ordine, filtro) ridisegno lo scaffale, altrimenti aggiorno solo quel libro.
        // L'elenco dei campi che spostano un libro è in app.js (libreriaHost.moved); MOVES resta per un app.js più vecchio ancora in cache.
        const moved = !lb || (H.moved ? H.moved(lb, r) : MOVES.some(k => nz(lb[k]) !== nz(r[k])));
        list.push({ id, from: lb ? lb.status : null, to: r.status, moved, added: !lb });
        jobs.push(adopt(id, r));
      });
      Promise.all(jobs).then(() => { if (list.length) H.refreshChanged(list); if (g === gen && !snap.metadata.fromCache && H.apertura) H.apertura(""); }).catch(e => H.error("Sincronizzazione non riuscita: " + perche(e) + "."));
    }, e => H.error("Sincronizzazione non riuscita: " + perche(e) + "."));
    if (goalsUnsub) goalsUnsub();
    const viaObiettivo = goalsDoc().onSnapshot(d => {
      if (!d.exists) return;
      const r = d.data(), l = H.goals();
      if (r.updated > l.updated) { H.setGoals(r.goals || {}, r.updated); H.tally(); }
    });
    const viaScartati = scartatiDoc().onSnapshot(d => { H.unisciScartati(leggiScartati(d)); }, () => {});
    goalsUnsub = () => { viaObiettivo(); viaScartati(); };
  }
  let goalsUnsub = null; // obiettivo e scartati

  // Su invito (v94): prima di toccare i libri controllo che l'account sia ammesso (amministratore o invitato).
  // Le regole di Firestore lo impongono comunque; qui serve a mostrare la schermata giusta e a non provare a sincronizzare.
  async function invitato(u) {
    if (H.isAdmin && H.isAdmin(u.uid)) return true;
    const s = await db.doc(`invitati/${String(u.email || "").toLowerCase()}`).get();
    return !!s.exists;
  }
  async function entra(u) {
    let esito = null;
    try { esito = await invitato(u); } catch { esito = null; } // senza rete: resta l'ultimo stato
    if (user !== u) return; // nel frattempo è cambiato account
    if (esito === false || (esito === null && ck.ammesso === false)) {
      Object.assign(ck, { ammesso: false, uid: u.uid, email: u.email }); saveCk();
      if (H.ammesso) H.ammesso(false, u.email);
      return;
    }
    if (esito === true) { ck.ammesso = true; saveCk(); }
    if (H.apertura) H.apertura("carica"); // v118: finché il cloud non risponde non si sa se la libreria è vuota
    if (H.ammesso) H.ammesso(true, u.email); // anche se il controllo non ha risposto: il cloud resta protetto dalle regole
    start();
    profilo(u);
  }

  // Nome nell'intestazione (v95): dal profilo nel cloud; se manca, da Google; se manca anche quello, l'app lo chiede.
  // L'amministratore senza profilo resta «Margaira Diego» (niente scritto nel cloud).
  const profiloDoc = uid => db.doc(`users/${uid}/meta/profilo`);
  async function salvaNome(n) {
    const nome = String(n || "").replace(/\s+/g, " ").trim().slice(0, 60);
    if (!user || !nome) return;
    await profiloDoc(user.uid).set({ nome, updated: Date.now() });
    if (H.nome) H.nome(nome);
  }
  async function profilo(u) {
    try {
      const d = await profiloDoc(u.uid).get();
      if (user !== u) return;
      const nome = d.exists && d.data() && d.data().nome;
      if (nome) { if (H.nome) H.nome(nome); return; }
      if (H.nome) H.nome(""); // il nome rimasto sul dispositivo era di un altro account (o di nessuno): via
      if (H.isAdmin && H.isAdmin(u.uid)) return;
      if (u.displayName && String(u.displayName).trim()) await salvaNome(u.displayName);
      else if (H.chiediNome) H.chiediNome();
    } catch {} // senza rete: resta il nome salvato sul dispositivo
  }

  async function start() {
    const altro = !!ck.uid && ck.uid !== user.uid; // un altro account su questo dispositivo: i libri rimasti non vanno nel suo cloud
    const first = ck.uid !== user.uid;
    ck.email = user.email; saveCk();
    H.connected(user.email);
    window.libreriaCloud.connected = true;
    H.status("Sincronizzo i libri…");
    const g = gen; sincronizzo = true; let guasto = false;
    try {
      const snap = await books().get();
      if (g !== gen) return;
      // Senza rete Firestore non dà errore: risponde con la sua memoria, qui vuota. Non vuol dire che l'account sia senza libri (v118).
      if (snap.metadata && snap.metadata.fromCache && !snap.docs.length && !H.books().length) throw { code: "rete" };
      let choice = "merge";
      const live = snap.docs.filter(d => !d.data().deleted).length;
      // Primo accesso da questo dispositivo, con libri da entrambe le parti: chiedo come unirli.
      if (altro) choice = "cloud";
      else if (first && H.books().length && live) {
        choice = await H.askMerge(live);
        if (!choice) { await auth.signOut(); return; }
      }
      if (first && H.books().length && H.snapshot) await H.snapshot("Prima dell'unione con il cloud"); // si può annullare da Altro → Annulla una modifica
      await reconcile(choice, snap);
      if (g !== gen) return; // nel frattempo si è usciti o è cambiato account
      listen();
      const n = H.books().length;
      // Account senza libri nel cloud e dispositivo vuoto: probabilmente i libri sono su un altro account.
      if (!n && !live) H.notice(`Collegato come ${user.email}, ma in questo account non ci sono libri. Se li avevi sincronizzati con un altro account (Google o link via email), esci e accedi con quello.`);
      else H.done(`Libreria sincronizzata: ${n} ${n === 1 ? "libro" : "libri"} · ${user.email}.`);
    } catch (e) {
      if (g !== gen) return;
      guasto = true; listen();
      H.error("Sincronizzazione non riuscita: " + perche(e) + ". Riprovo quando torna la connessione.");
    } finally { if (g === gen) { sincronizzo = false; if (H.apertura) H.apertura(guasto ? "errore" : ""); } }
  }

  // Ponte per app.js. Le modifiche arrivano da changed/removed; il resto è interno.
  window.libreriaCloud = {
    connected: false,
    changed, removed,
    // Popup anche nell'app installata: da iOS 16.1 il redirect torna indietro senza accesso, perché Safari blocca
    // i dati tra siti diversi (firebaseapp.com e github.io). Il redirect resta solo se il popup è bloccato.
    signInGoogle() {
      const p = new firebase.auth.GoogleAuthProvider();
      p.setCustomParameters({ prompt: "select_account" }); // fa scegliere l'account: evita di entrare con quello sbagliato
      return auth.signInWithPopup(p).catch(e => {
        const c = e && e.code;
        if (c !== "auth/popup-blocked" && c !== "auth/operation-not-supported-in-this-environment") throw e;
        sessionStorage.setItem("libreria-auth-pending", "1");
        return auth.signInWithRedirect(p);
      });
    },
    // App installata sul sito Firebase (v90): accesso a pagina intera. Il segnale va scritto prima, perché al ritorno è quello
    // che fa caricare cloud.js su un'installazione nuova (app.js) e mostra l'avviso se l'accesso non si è completato.
    signInGoogleRedirect() {
      const p = new firebase.auth.GoogleAuthProvider();
      p.setCustomParameters({ prompt: "select_account" });
      try { sessionStorage.setItem("libreria-auth-pending", "1"); } catch {}
      return auth.signInWithRedirect(p).catch(e => { try { sessionStorage.removeItem("libreria-auth-pending"); } catch {} throw e; });
    },
    sendLink(email) {
      return auth.sendSignInLinkToEmail(email, { url: location.origin + location.pathname, handleCodeInApp: true });
    },
    finishLink(email, link) {
      return auth.signInWithEmailLink(email, link).then(() => history.replaceState(null, "", location.pathname));
    },
    signOut() { return auth.signOut(); },
    salvaNome,
    // «Elimina il mio account» (v95): libri, foto, obiettivo, nome e invito dal cloud, poi l'account, poi il dispositivo.
    // Prima di cancellare: online, accesso recente (3 minuti, Firebase ne chiede 5), invii al cloud fermati.
    async eliminaAccount() {
      const u = user;
      if (!u) throw { code: "rete" };
      if (H.isAdmin && H.isAdmin(u.uid)) throw { code: "admin" };
      if (!navigator.onLine) throw { code: "rete" };
      // Accesso recente misurato con gli orari del server (emissione del token − momento dell'accesso), non con l'orologio del telefono
      const recente = async () => {
        try { const t = await u.getIdTokenResult(true); return Date.parse(t.issuedAtTime) - Date.parse(t.authTime) < 3 * 60e3; }
        catch { return Date.now() - Date.parse(u.metadata && u.metadata.lastSignInTime) < 3 * 60e3; }
      };
      if (!(await recente())) throw { code: "rientra" };
      const fine = async () => { // l'account e il dispositivo
        try { await u.delete(); }
        catch (e) { fermo = false; if (/requires-recent-login/.test(why(e))) throw { code: "parziale" }; throw e; }
        fermo = false;
        for (const k of Object.keys(ck)) delete ck[k];
        ck.spineAt = {};
        if (H.pulisci) H.pulisci();
      };
      // Dalla schermata «non invitato» (anche dopo un'eliminazione a metà): il cloud non risponde più, resta solo l'account
      if (ck.ammesso === false) { gen++; fermo = true; return fine(); }
      const riprendi = () => { fermo = false; gen++; start(); }; // se ci si ferma prima di cancellare, la sincronizzazione riparte
      fermo = true; gen++; sincronizzo = false; clearTimeout(timer); timer = null; pending.clear(); gone.clear();
      if (unsub) unsub(); unsub = null; if (goalsUnsub) goalsUnsub(); goalsUnsub = null;
      let snap;
      try { snap = await books().get({ source: "server" }); } catch { riprendi(); throw { code: "rete" }; }
      if (!(await recente())) { riprendi(); throw { code: "rientra" }; }
      const refs = [];
      snap.docs.forEach(d => refs.push(books().doc(d.id), spines().doc(d.id))); // le foto per id: niente download
      refs.push(goalsDoc(), scartatiDoc(), profiloDoc(u.uid));
      for (let i = 0; i < refs.length; i += 400) { const b = db.batch(); refs.slice(i, i + 400).forEach(r => b.delete(r)); await b.commit(); }
      try { await db.doc(`invitati/${String(u.email || "").toLowerCase()}`).delete(); } catch {}
      ck.ammesso = false; saveCk(); // da qui il cloud non risponde più: se l'account non si elimina, si finisce dalla schermata «non invitato»
      return fine();
    },
    // Modifiche non ancora arrivate al cloud (v94: «Esci» le aspetta)
    inSospeso() { return !!(sincronizzo || timer || pending.size || gone.size || (info && info.pending)); },
    // «Esci» (v94): fuori dall'account e via i libri da questo dispositivo (restano nel cloud)
    // soloAccount: dalla schermata «non invitato» si esce soltanto, i libri del dispositivo (mai sincronizzati con questo account) restano
    async esci({ soloAccount = false } = {}) {
      if (!soloAccount && this.inSospeso()) throw { code: "sospeso" };
      gen++;
      await auth.signOut();
      for (const k of Object.keys(ck)) delete ck[k];
      ck.spineAt = {};
      if (H.pulisci) H.pulisci({ soloAccount });
    },
    // Elenco degli invitati (solo l'amministratore: le regole lo vietano agli altri)
    invitati() { return db.collection("invitati").get().then(s => s.docs.map(d => d.id).sort()); },
    invita(email) { return db.doc(`invitati/${String(email).trim().toLowerCase()}`).set({ aggiunto: Date.now(), da: user ? user.uid : "" }); },
    togliInvito(email) { return db.doc(`invitati/${String(email).trim().toLowerCase()}`).delete(); },
    scartati(k) { const s = H.scartati()[k]; if (user && !fermo && s) mandaScartati({ [k]: s }); },
    goals() { if (user && !fermo) goalsDoc().set(H.goals()).catch(e => H.error("Obiettivo non inviato: " + perche(e) + "."));
    },
    reconnect() {
      if (fermo) return Promise.resolve();
      H.info("Riconnessione in corso…");
      return db.disableNetwork().then(() => db.enableNetwork()).then(() => { if (user) return reconcile("merge"); })
        .then(() => showInfo(), e => H.info("Riconnessione non riuscita: " + perche(e) + "."));
    },
    refreshInfo() { showInfo(); },
    riprova() { if (!user || fermo || sincronizzo) return; H.apertura("carica"); start(); }, // v118: libri non caricati all'apertura
    syncNow() {
      if (!user || fermo) return Promise.resolve();
      H.status("Sincronizzo i libri…");
      return reconcile("merge").then(() => H.done("Libreria sincronizzata."), e => H.error("Sincronizzazione non riuscita: " + perche(e) + "."));
    }
  };

  auth.onAuthStateChanged(u => {
    if ((u && u.uid) !== (user && user.uid)) { gen++; sincronizzo = false; }
    user = u || null;
    if (user) { entra(user); return; }
    window.libreriaCloud.connected = false;
    clearTimeout(timer); pending.clear(); gone.clear();
    if (unsub) unsub();
    unsub = null;
    if (goalsUnsub) goalsUnsub();
    goalsUnsub = null;
    ck.email = ""; saveCk();
    if (H.nome) H.nome(""); // uscita senza pulizia (unione annullata, account tolto altrove): il nome non resta per il prossimo
    H.connected("");
  });
  // Ritorno da un accesso con redirect: se non ha funzionato lo dico, invece di lasciare l'app scollegata e vuota.
  const fromRedirect = (() => { try { return !!sessionStorage.getItem("libreria-auth-pending"); } catch { return false; } })();
  auth.getRedirectResult()
    .then(r => { if (fromRedirect && !(r && r.user) && !auth.currentUser) H.notice("L'accesso con Google non si è completato. Riprova da Altro → Account (il riquadro in alto), oppure usa il link via email."); })
    .catch(e => { if (fromRedirect) H.notice(/account-exists-with-different-credential/.test(why(e)) && H.accountLink ? H.accountLink() : "Accesso con Google non riuscito: " + perche(e) + ". Riprova, oppure usa il link via email."); })
    .finally(() => { try { sessionStorage.removeItem("libreria-auth-pending"); } catch {} });
})();
