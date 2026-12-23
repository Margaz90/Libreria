// Robustezza (v113): scheda aperta mentre il libro cambia altrove, memoria piena, errori di rete ricordati, «Esci» durante i lavori in sottofondo,
// dettagli delle Novità con il limite per apertura.
import { APP, ok, newPage, localBooks, toastText, putDoc, resetCloud, API, wait } from './lib.mjs';
import { apri, riapri, MEM, LIB } from './novita.mjs';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const FOTO = 'data:image/jpeg;base64,' + 'A'.repeat(40000);
const X = { id: 'x1', title: 'Prova', author: 'Tizio Caio', status: 'in-lettura', started: '2026-01-02', pages: 300, page: 50, rating: 0, added: 1, updated: 1 };
const conLibri = async (browser, libri) => { const p = await newPage(browser); await p.goto(APP + '/'); await p.evaluate(b => localStorage.setItem('libreria-diego-v1', JSON.stringify(b)), libri); await p.reload(); await p.waitForSelector('#hero .rcover, #main [data-id]'); return p; };
const daAltrove = (p, b) => p.evaluate(b => { window.libreriaHost.setLocal('x1', b); window.libreriaHost.refreshChanged([b ? { id: 'x1', from: 'in-lettura', to: b.status } : { id: 'x1', from: 'in-lettura', removed: true }]); }, b);

async function scheda(browser) {
  let p = await conLibri(browser, [X]);
  await p.locator('#hero .rcover').click(); await p.locator('#f-notes').fill('una nota');
  await daAltrove(p, { ...X, page: 180, cover: 'https://is1.mzstatic.com/a/100x100bb.jpg', updated: 5 });
  await p.locator('#s-save').click(); await p.waitForTimeout(900);
  let b = (await localBooks(p))[0];
  ok('scheda aperta: la pagina cambiata altrove resta, la nota scritta qui si salva', b.page === 180 && b.notes === 'una nota' && /mzstatic/.test(b.cover || ''), JSON.stringify(b));
  await p.locator('#hero .rcover').click(); await p.locator('#f-page').fill('200');
  await daAltrove(p, { ...b, page: 190, quote: 'da altrove', updated: 6 });
  await p.locator('#s-save').click(); await p.waitForTimeout(900);
  b = (await localBooks(p))[0];
  ok('scheda aperta: stesso campo cambiato in due posti, vince quello che salvi ora', b.page === 200 && b.quote === 'da altrove', JSON.stringify(b));
  // eliminato altrove
  await p.locator('#hero .rcover').click(); await p.locator('#f-notes').fill('nota da non perdere');
  await daAltrove(p, null); await p.locator('#s-save').click(); await p.waitForTimeout(900);
  ok('scheda aperta: un libro eliminato altrove non ricompare da solo, e lo si dice', (await localBooks(p)).length === 0 && /eliminato/.test(await toastText(p)), await toastText(p));
  await p.locator('.toast button').click(); await p.waitForTimeout(900);
  b = (await localBooks(p))[0];
  ok('scheda aperta: «Rimettilo» lo riporta con quello che avevi scritto', b && b.id === 'x1' && b.notes === 'nota da non perdere', JSON.stringify(b));
  ok('scheda aperta: nessun errore in console', !p.errs.length, p.errs.join(' / '));
  await p.close2();
}

async function piena(browser) {
  const p = await conLibri(browser, [X]);
  await p.evaluate(() => { localStorage.setItem('libreria-novita-info', '{"q":{"t":1}}'); let n = 4 << 20, k = 0; while (n > 2000) { try { localStorage.setItem('zz' + k++, 'x'.repeat(n)); } catch { n >>= 1; } } });
  await p.evaluate(f => window.libreriaSalva.salva({ ...window.libreriaHost.books()[0], spine: f, spineRatio: 0.2 }), FOTO); await p.waitForTimeout(900);
  const avviso = await toastText(p);
  await p.evaluate(() => window.libreriaSalva.salva({ ...window.libreriaHost.books()[0], page: 99 })); await p.waitForTimeout(900);
  ok('memoria piena: la foto non ci sta ma le altre modifiche si salvano', (await localBooks(p))[0].page === 99, JSON.stringify((await localBooks(p))[0]));
  ok('memoria piena: si dice che manca posto per la foto', /foto/i.test(avviso), avviso);
  await p.close2();
  // la lista ha la precedenza sulla memoria delle Novità
  const q = await conLibri(browser, [X]);
  await q.evaluate(() => { localStorage.setItem('libreria-novita-info', JSON.stringify({ q: { t: 1, synopsis: 'y'.repeat(9000) } })); let n = 4 << 20, k = 0; while (n) { try { localStorage.setItem('zz' + k++, 'x'.repeat(n)); } catch { n >>= 1; } } });
  await q.evaluate(() => window.libreriaSalva.salva({ ...window.libreriaHost.books()[0], page: 77, notes: 'n'.repeat(3000) })); await q.waitForTimeout(900);
  ok('memoria piena: per salvare i libri si libera la memoria delle Novità', (await localBooks(q))[0].page === 77, String((await localBooks(q))[0].page));
  await q.close2();
}

// Una foto che non è rimasta sul dispositivo non si cancella dal cloud, e da lì torna.
async function fotoPersa(browser) {
  resetCloud();
  const doc = { ...X, id: undefined, spineAt: 1, spineRatio: 0.2, hasSpine: true, deleted: false };
  putDoc('users/u1/books/x1', doc); putDoc('users/u1/spines/x1', { data: FOTO, at: 1 });
  const p = await newPage(browser); await p.goto(APP + '/');
  await p.evaluate(b => {
    localStorage.setItem('libreria-diego-v1', JSON.stringify([b])); localStorage.setItem('fake-auth', JSON.stringify({ uid: 'u1', email: 'diego@test.it' }));
    localStorage.setItem('libreria-cloud', JSON.stringify({ uid: 'u1', email: 'diego@test.it', ammesso: true, spineAt: { x1: 1 } }));
  }, { ...X, page: 60, spine: 1, spineAt: 1, spineRatio: 0.2, updated: 9 });
  await p.reload();
  const cloud = path => fetch(`${API}/doc?path=${encodeURIComponent(path)}`).then(r => r.json());
  await wait(async () => (await cloud('users/u1/books/x1')).data.page === 60).catch(() => {});
  await p.waitForTimeout(1200);
  const s = await cloud('users/u1/spines/x1'), b = await cloud('users/u1/books/x1');
  ok('foto persa sul dispositivo: nel cloud resta', s.exists && b.data.hasSpine === true && b.data.page === 60, JSON.stringify({ foto: s.exists, hasSpine: b.data.hasSpine, page: b.data.page }));
  ok('foto persa sul dispositivo: torna dal cloud', await p.evaluate(() => (localStorage.getItem('libreria-spine-x1') || '').length > 1000));
  await p.close2(); resetCloud();
}

async function rete(browser) {
  const ctx = await browser.newContext({ serviceWorkers: 'allow' }); let giu = true;
  const cors = { 'access-control-allow-origin': '*' };
  await ctx.route(/cdn\.jsdelivr\.net/, r => giu ? r.fulfill({ status: 503, headers: cors, body: '' }) : r.fulfill({ contentType: 'application/javascript', headers: cors, body: 'window.__sdk=1' }));
  await ctx.route(/mzstatic\.com/, r => giu ? r.fulfill({ status: 503, body: '' }) : r.fulfill({ contentType: 'image/png', body: PNG }));
  await ctx.route(/fonts\.|googleapis|openlibrary|itunes|wikidata/, r => r.abort());
  const p = await ctx.newPage(); await p.goto(APP + '/'); await p.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 10000 });
  const prova = () => p.evaluate(async () => {
    const sdk = await new Promise(si => { window.__sdk = 0; const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/firebase@10.14.1/firebase-app-compat.js'; s.onload = () => si(!!window.__sdk); s.onerror = () => si(false); document.head.append(s); });
    const img = await new Promise(si => { const i = new Image(); i.onload = () => si(true); i.onerror = () => si(false); i.src = 'https://is1.mzstatic.com/x/120x180bb.jpg'; document.body.append(i); });
    return { sdk, img };
  });
  const a = await prova(); await p.waitForTimeout(1500); giu = false; await p.reload(); const b = await prova();
  ok('rete: con il server guasto file di Firebase e copertina mancano', !a.sdk && !a.img, JSON.stringify(a));
  ok('rete: tornato il server, i file di Firebase si caricano', b.sdk, JSON.stringify(b));
  ok('rete: tornato il server, la copertina si vede', b.img, JSON.stringify(b));
  await p.waitForTimeout(300); giu = true; await p.reload(); const c = await prova();
  ok('rete: una volta arrivati restano in copia', c.sdk && c.img, JSON.stringify(c));
  await ctx.close();
}

async function esci(browser) {
  let p = await apri(browser, { libri: LIB, memoria: MEM({ giaMostrate: true }), cfg: { slowGoogle: true } }); await riapri(p); await p.waitForTimeout(300);
  const avvia = async () => { await p.locator('#dock [data-act="more"]').click(); await p.locator('[data-m=copertine]').click(); await p.locator('#i-authors').click(); };
  await avvia(); await p.waitForTimeout(700);
  await p.evaluate(() => window.libreriaHost.pulisci());
  ok('Esci durante «Completa autori»: la riga di avanzamento sparisce', await p.evaluate(() => document.querySelector('#enrich').hidden));
  await p.evaluate(b => { b.forEach(x => window.libreriaHost.setLocal(x.id, x)); window.libreriaHost.refresh(); }, LIB); await p.waitForTimeout(200);
  await avvia(); await p.waitForTimeout(500);
  ok('Esci durante «Completa autori»: poi si può rilanciare', !/già in corso/.test(await toastText(p)), await toastText(p));
  await p.close2();
  p = await apri(browser, { memoria: MEM({ giaMostrate: true }), cfg: { slowGoogle: true } }); await riapri(p); await p.locator('#dock [data-view="novita"]').click(); await p.waitForTimeout(800);
  await p.evaluate(() => window.libreriaHost.pulisci()); await p.waitForTimeout(5500);
  const r = await p.evaluate(() => localStorage.getItem('libreria-novita-info'));
  ok('Esci durante le Novità: niente dettagli scritti dopo l\'uscita', r === null, String(r).slice(0, 120));
  await p.close2();
}

async function dettagli(browser) {
  const info = p => p.evaluate(() => JSON.parse(localStorage.getItem('libreria-novita-info') || '{}'));
  const m = MEM({ giaMostrate: true }), tanti = (k, n, x) => Array.from({ length: n }, (_, i) => ({ id: k + i, title: 'Titolo ' + k + i, author: 'Autore ' + k + i, ...x }));
  m.proposte = tanti('p', 12, { gruppo: 'generi' }); m.uscite = tanti('u', 16, { uscita: '2099-01-01' }); m.originali = [];
  let p = await apri(browser, { memoria: m }); await riapri(p); await p.locator('#dock [data-view="novita"]').click();
  await p.waitForFunction(() => Object.keys(JSON.parse(localStorage.getItem('libreria-novita-info') || '{}')).length >= 12, null, { timeout: 15000 }).catch(() => {});
  await p.waitForTimeout(2500);
  const n1 = Object.keys(await info(p)).length;
  ok('dettagli: al massimo 12 libri per apertura', n1 === 12, String(n1));
  await riapri(p); await p.locator('#dock [data-view="novita"]').click(); await p.waitForTimeout(5000);
  const n2 = Object.keys(await info(p)).length;
  ok('dettagli: all\'apertura dopo si prosegue con gli altri', n2 === 24, String(n2));
  await p.close2();
  // fonti giù: non è «non trovato»
  p = await apri(browser, { memoria: MEM({ giaMostrate: true }), cfg: { fail: true } });
  await p.evaluate(() => localStorage.setItem('libreria-novita-info', '{"p1":{"t":5}}')); // segno vuoto lasciato dalla v111
  await riapri(p); await p.locator('#dock [data-view="novita"]').click(); await p.waitForTimeout(6000);
  const g = await info(p);
  ok('dettagli: con le fonti giù nessun libro segnato «non trovato»', !Object.values(g).some(v => v.ok), JSON.stringify(g));
  p.cfg.fail = false; const prima = p.n.apple; await riapri(p); await p.locator('#dock [data-view="novita"]').click(); await p.waitForTimeout(3500);
  ok('dettagli: tornate le fonti si ricerca, anche i segni vuoti di prima', p.n.apple > prima && (await info(p)).p1?.ok === 1, JSON.stringify(await info(p)));
  await p.close2();
}

export default async function run({ browser }) {
  await scheda(browser);
  await piena(browser);
  await fotoPersa(browser);
  await rete(browser);
  await esci(browser);
  await dettagli(browser);
}
