// Apertura dopo l'accesso (v118): mentre i libri arrivano dal cloud l'app dice che li sta caricando, mai «La tua libreria è vuota».
import { APP, API, ok, wait, newPage, localBooks, resetCloud, putDoc } from './lib.mjs';

const FOTO = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==';
const attesa = ms => new Promise(r => setTimeout(r, ms));
function libri(n, conFoto = 0) {
  resetCloud();
  for (let i = 0; i < n; i++) {
    putDoc('users/u1/books/b' + i, { title: 'Libro ' + i, author: 'Autore ' + i, status: i % 3 ? 'letto' : 'da-leggere', rating: i % 3 ? 4 : 0, finishedYear: i % 3 ? 2024 : undefined, added: i + 1, updated: 1000 + i, hasSpine: i < conFoto, spineAt: i < conFoto ? 5 : undefined, deleted: false });
    if (i < conFoto) putDoc('users/u1/spines/b' + i, { data: FOTO, at: 5 });
  }
}
// Porta d'ingresso vera, con il cloud rallentato
async function entra(browser, { lista = 0, foto = 0, guasto = false, offline = false, ...opt } = {}) {
  const p = await newPage(browser, { ...opt, init: { fn: offline => { window.fintoOffline = offline; window.libreriaPorta = true; window.libreriaSito = 'firebase'; localStorage.setItem('fake-name', 'Prova'); }, arg: offline } });
  p.cloud = { guasto };
  await p.route(u => u.href.startsWith(API) && /users%2Fu1%2Fbooks$/.test(u.href), async r => { if (p.cloud.guasto) return r.abort(); await attesa(lista); await r.continue().catch(() => {}); });
  await p.route(u => u.href.startsWith(API) && /users%2Fu1%2Fspines%2F/.test(u.href), async r => { await attesa(foto); await r.continue().catch(() => {}); });
  // Tutto quello che l'app dice dal momento dell'accesso, anche per un istante
  await p.addInitScript(() => { window.visto = []; addEventListener('DOMContentLoaded', () => new MutationObserver(() => { if (!document.querySelector('#porta')) window.visto.push(document.querySelector('#notice').innerText + ' ' + document.querySelector('#main').innerText); }).observe(document.body, { childList: true, subtree: true })); });
  await p.goto(APP + '/'); await p.waitForFunction(() => document.querySelector('#sy-google') && !document.querySelector('#sy-google').disabled, null, { timeout: 10000 });
  await p.click('#porta #sy-google'); await p.waitForFunction(() => !document.querySelector('#porta'), null, { timeout: 10000 });
  return p;
}
const testo = p => p.locator('#main').innerText();
const detto = p => p.evaluate(() => window.visto.join('\n'));

async function conStorico(browser) {
  libri(12);
  await Promise.all([[390, 844, false], [320, 568, true], [1366, 860, false]].map(async ([width, height, dark]) => {
    const p = await entra(browser, { lista: 1500, width, height, dark }), tag = `${width}x${height}`;
    ok(`${tag}: appena entrati «Sto aprendo la tua libreria»`, /Sto aprendo la tua libreria/.test(await testo(p)) && await p.locator('#main [role=status]').count() === 1, await testo(p));
    ok(`${tag}: durante l'attesa niente conteggi a zero né obiettivo`, await p.locator('#notice').isHidden() && await p.locator('#hero').isHidden() && !await p.locator('#tally').isVisible() && !/\b0\b/.test(await p.locator('#side-shelves').innerText().catch(() => '')));
    ok(`${tag}: niente scorrimento orizzontale`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await p.waitForSelector('#main [data-id]', { timeout: 8000 });
    ok(`${tag}: poi arrivano i libri`, await p.locator('#main [data-id]').count() === 12 && !/Sto aprendo/.test(await testo(p)) && (width < 1024 || await p.locator('#tally').isVisible()));
    ok(`${tag}: mai «La tua libreria è vuota» né «Scaffale vuoto» a libri in arrivo`, !/libreria è vuota/.test(await detto(p)) && !p.errs.length, p.errs.join());
    await p.close2();
  }));
}

async function foto(browser) {
  libri(20, 20);
  const p = await entra(browser, { foto: 300 }), t0 = Date.now();
  await p.waitForSelector('#main .spine.photo', { timeout: 15000 }); const ms = Date.now() - t0;
  ok('20 foto dei dorsi da 0,3 secondi l\'una: arrivano insieme, non in fila (6 secondi)', ms < 2500, ms + ' ms');
  const l = await localBooks(p);
  await wait(async () => (await localBooks(p)).length === 20).catch(() => {});
  ok('foto: ci sono tutte, ognuna sul suo libro', await p.evaluate(() => Array.from({ length: 20 }, (_, i) => localStorage.getItem('libreria-spine-b' + i)).every(x => /^data:image/.test(x || ''))), String(l.length));
  ok('foto: nessun errore in console', !p.errs.length, p.errs.join());
  await p.close2();
}

async function nuovo(browser) {
  libri(0);
  const p = await entra(browser, { lista: 800 });
  ok('account nuovo: prima controlla', /Sto aprendo la tua libreria/.test(await testo(p)));
  await p.waitForSelector('#notice #vuota-add', { timeout: 8000 });
  ok('account nuovo: poi dice che la libreria è vuota e come cominciare', /libreria è vuota/.test(await p.locator('#notice').innerText()) && !/Sto aprendo/.test(await testo(p)) && !/arrivano da soli/.test(await p.locator('#notice').innerText()), await p.locator('#notice').innerText());
  await p.close2();
}

async function senzaRete(browser) {
  libri(6);
  const p = await entra(browser, { guasto: true });
  await p.waitForFunction(() => !/Sto aprendo/.test(document.querySelector('#main').innerText), null, { timeout: 8000 }).catch(() => {});
  const n = await p.locator('#notice').innerText();
  ok('cloud che non risponde: lo dice, non dice che è vuota, e si può riprovare', /Non riesco a caricare i tuoi libri/.test(n) && !/è vuota/.test(n) && !/vuoto|0 volumi/.test(await testo(p)) && !/ci sono ancora/.test(n) && await p.locator('#notice #apri-riprova').count() === 1, n);
  p.cloud.guasto = false; if (await p.locator('#apri-riprova').count()) await p.click('#apri-riprova');
  await p.waitForSelector('#main [data-id]', { timeout: 8000 }).catch(() => {});
  ok('«Riprova»: i libri arrivano', await p.locator('#main [data-id]').count() === 6 && await p.locator('#notice').isHidden());
  await p.close2();
  // Il primo tentativo va male, poi un libro arriva da solo
  const q = await entra(browser, { guasto: true, width: 1366, height: 860 }); await q.waitForSelector('#apri-riprova', { timeout: 8000 });
  q.cloud.guasto = false;
  await q.waitForSelector('#main [data-id]', { timeout: 8000 }).catch(() => {});
  ok('dopo un errore, i libri arrivati da soli tolgono l\'avviso e riportano obiettivo e conteggi', await q.locator('#main [data-id]').count() === 6 && await q.locator('#notice').isHidden() && await q.locator('#tally').isVisible());
  await q.close2();
}

// Firestore senza rete: elenco vuoto dalla memoria del telefono, nessun errore
async function memoriaVuota(browser) {
  for (const n of [4, 0]) {
    libri(n);
    const p = await entra(browser, { offline: true });
    await p.waitForFunction(() => !/Sto aprendo/.test(document.querySelector('#main').innerText), null, { timeout: 8000 }).catch(() => {});
    await p.waitForTimeout(700);
    const t = await p.locator('#notice').innerText();
    ok(`senza rete, elenco vuoto dalla memoria (${n} libri nel cloud): non dice che la libreria è vuota`, /Non riesco a caricare i tuoi libri/.test(t) && !/libreria è vuota/.test(await detto(p)), t);
    await p.evaluate(() => { window.fintoOffline = false; });
    await p.waitForSelector(n ? '#main [data-id]' : '#notice #vuota-add', { timeout: 5000 }).catch(() => {});
    ok(n ? 'torna la rete: i libri arrivano da soli' : 'torna la rete, account senza libri: ora dice che è vuota', n ? await p.locator('#main [data-id]').count() === n && await p.locator('#notice').isHidden() : /libreria è vuota/.test(await p.locator('#notice').innerText()), await p.locator('#notice').innerText());
    await p.close2();
  }
}

async function giaDentro(browser) {
  libri(5);
  const p = await entra(browser);
  await p.waitForSelector('#main [data-id]'); await wait(async () => (await localBooks(p)).length === 5);
  await p.reload(); await p.waitForTimeout(150);
  ok('riaprendo l\'app con i libri già sul telefono si vedono subito', await p.locator('#main [data-id]').count() === 5 && !/Sto aprendo/.test(await detto(p)));
  await p.close2();
}

export default async function run({ browser }) { for (const f of [conStorico, foto, nuovo, senzaRete, memoriaVuota, giaDentro]) await f(browser); } // in fila: il finto cloud è uno solo
