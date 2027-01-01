// Libri interrotti (v119): uno scaffale che compare solo se serve; ricordano la pagina, non contano tra i letti e non vengono proposti.
import { APP, ok, wait, newPage, localBooks, resetCloud, putDoc, toastText } from './lib.mjs';
import { caricaRegole } from './regole.mjs';
import { importa } from './funzioni.mjs';

const j = JSON.stringify;
const iso = (add = 0) => { const d = new Date(); d.setDate(d.getDate() + add); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const Y = new Date().getFullYear();

function pure() {
  const { R } = caricaRegole(), { lettura: L, clean, tidy } = R, O = '2026-10-31';
  const inL = { id: 'a', title: 'T', author: 'A B', genre: 'G', status: 'in-lettura', started: '2026-03-01', page: 120, pages: 740, rating: 0 };
  ok('interrotti: lo stato si conserva', clean({ title: 'x', status: 'interrotto' }).status === 'interrotto');
  const x = L.passa(inL, 'interrotto', O);
  ok('lasciato a metà: restano inizio e pagina, nessuna fine', x.status === 'interrotto' && x.started === '2026-03-01' && x.page === 120 && !x.finished && !x.finishedYear, j(x));
  ok('ripreso: stessa pagina e stesso inizio', j(L.passa(x, 'in-lettura', O)) === j(inL), j(L.passa(x, 'in-lettura', O)));
  ok('ripreso senza inizio: parte da oggi', L.passa({ status: 'interrotto', page: 9 }, 'in-lettura', O).started === O);
  ok('data di interruzione: è quella di oggi', x.stopped === O, j(x));
  ok('data di interruzione: sparisce riprendendo, finendo o rimettendo in pila', ['in-lettura', 'letto', 'da-leggere'].every(s => !('stopped' in L.passa(x, s, O))) && !('stopped' in tidy({ ...inL, stopped: O })));
  ok('data di interruzione: solo una data vera', tidy({ ...x, stopped: '<b>' }).stopped === undefined && tidy(x).stopped === O);
  const f = L.passa(x, 'letto', O);
  ok('da interrotto a letto: fine di oggi e tutte le pagine', f.finished === O && f.page === 740 && f.started === '2026-03-01', j(f));
  ok('interrotto: una fine sporca sparisce', !tidy({ ...x, finished: '2026-05-01', finishedYear: 2020 }).finished);
  const ril = { ...inL, letture: [{ started: '2025-01-01', finished: '2025-02-01' }] }, xr = L.passa(ril, 'interrotto', O);
  ok('rilettura interrotta: la lettura di prima resta e si può annullare', xr.letture.length === 1 && L.annullaRilettura(xr).status === 'letto' && L.annullaRilettura(xr).finished === '2025-02-01', j(xr));
  ok('obiettivo: un interrotto non conta, la sua lettura finita sì', L.lettiNel([x, xr], 2026, O) === 0 && L.lettiNel([x, xr], 2025, O) === 1);
  const st = R.computeStats([x], new Date(O + 'T12:00')), sr = R.computeStats([xr], new Date(O + 'T12:00'));
  ok('statistiche: un interrotto non conta, la sua lettura finita sì', st.sempre.read === 0 && st.sempre.pages === 0 && sr.sempre.read === 1, j([st.sempre.read, sr.sempre.read]));
  ok('«Cosa leggo adesso?»: mai un interrotto', R.nextBooks([x, { id: 'b', title: 'B', status: 'da-leggere' }]).every(n => n.book.id === 'b'));
  ok('Novità: un interrotto non dà punti all\'autore', !R.gustiDi([x]).autori.length && R.gustiDi([inL]).autori.length === 1);
  const base = { ...inL }, u = R.unisciLibro({ ...inL, status: 'interrotto' }, base, { ...inL, notes: 'n' });
  ok('unisciLibro: interrotto altrove, nota scritta qui', u.status === 'interrotto' && u.notes === 'n' && u.page === 120, j(u));
  const P = q => R.periodText({ status: 'interrotto', started: '2026-03-01', ...q });
  ok('frase: pagina e totale', P({ page: 120, pages: 740 }).lead === 'Interrotto a pag. 120 di 740.' && P({ page: 120, pages: 740 }).showStart && !P({}).showEnd, j(P({ page: 120, pages: 740 })));
  ok('frase: senza totale, senza pagina, pagina oltre il totale', P({ page: 120 }).lead === 'Interrotto a pag. 120.' && P({ pages: 740 }).lead === 'Interrotto.' && P({ page: 900, pages: 740 }).lead === 'Interrotto a pag. 740 di 740.');
  ok('frase per VoiceOver con l\'inizio', P({ page: 120, pages: 740 }).sr === 'Interrotto a pag. 120 di 740. Iniziato il 1 marzo 2026.', P({ page: 120, pages: 740 }).sr);
  const S = P({ page: 120, pages: 740, stopped: '2026-05-08' });
  ok('frase con la data di interruzione', S.showStop && S.stopWord === ' e interrotto l\'' && S.stopText === '8 maggio 2026' && S.sr === 'Interrotto a pag. 120 di 740. Iniziato il 1 marzo 2026, interrotto l\'8 maggio 2026.', j(S));
  ok('frase senza data di interruzione: da scegliere', P({}).showStop && P({}).stopText === 'scegli la data' && !R.periodText({ status: 'letto' }).showStop);
  const t = R.libriDaTabella([['Titolo', 'Autore', 'Stato'], ['T', 'A', 'Interrotto']]);
  ok('file con «Interrotto»: letto senza avvisi', t.libri[0].status === 'interrotto' && !t.avvisi.length, j(t));
}

const LIBRI = [
  { id: 'i1', title: 'Guerra e pace', author: 'Lev Tolstoj', status: 'in-lettura', started: `${Y - 1}-11-02`, page: 120, pages: 740, rating: 0, added: 1, updated: 1 },
  { id: 'i2', title: 'Un letto', author: 'B', status: 'letto', finished: `${Y - 1}-05-20`, rating: 3, pages: 200, added: 2, updated: 1 },
  { id: 'i3', title: 'In pila', author: 'C', status: 'da-leggere', pages: 300, added: 3, updated: 1 },
];
const FERMO = { ...LIBRI[0], status: 'interrotto' };
const metti = async (p, b) => { await p.goto(APP + '/'); await p.evaluate(b => localStorage.setItem('libreria-diego-v1', JSON.stringify(b)), b); await p.reload(); await p.waitForSelector('#main [data-id]'); await p.waitForTimeout(300); };
const libro = async (p, id) => (await localBooks(p)).find(x => x.id === id);
const finche = (p, id, st) => p.waitForFunction(([id, st]) => { const b = JSON.parse(localStorage.getItem('libreria-diego-v1') || '[]').find(x => x.id === id); return b && b.status === st; }, [id, st], { timeout: 4000 }).catch(() => {});
const menu = async (p, id) => { await p.locator(`#hero [data-id="${id}"], #main [data-id="${id}"]`).first().dispatchEvent('pointerdown', { clientX: 5, clientY: 5 }); await p.waitForSelector('.quick'); await p.waitForTimeout(150); };
const scheda = async (p, id) => { await p.locator(`#hero [data-id="${id}"], #main [data-id="${id}"]`).first().click(); await p.waitForSelector('#f-period'); await p.waitForTimeout(250); };
const scaffale = p => p.locator('#main [data-shelf=interrotto]');

async function dalMenu(browser) {
  const p = await newPage(browser); await metti(p, LIBRI);
  ok('senza interrotti: niente scaffale né filtro', await scaffale(p).count() === 0 && await p.locator('[data-filter=interrotto]').count() === 0);
  await menu(p, 'i3'); ok('menu di un Da leggere: niente «Lascialo a metà»', await p.locator('.quick [data-st=interrotto]').count() === 0);
  await p.locator('#q-close').click(); await p.waitForTimeout(300);
  await menu(p, 'i1');
  const lascia = p.locator('.quick [data-st=interrotto]');
  ok('menu di un libro in lettura: «Lascialo a metà»', await lascia.innerText() === 'Lascialo a metà' && (await lascia.boundingBox()).height >= 44);
  await lascia.click(); await finche(p, 'i1', 'interrotto'); let b = await libro(p, 'i1');
  ok('lasciato a metà: pagina e inizio restano', b.status === 'interrotto' && b.page === 120 && b.started === `${Y - 1}-11-02` && b.stopped === iso(), j(b));
  ok('avviso «Spostato in Interrotti»', /Spostato in Interrotti/.test(await toastText(p)), await toastText(p));
  ok('compare lo scaffale «Interrotti», dopo Da leggere', await scaffale(p).locator('[data-id=i1]').count() === 1 && j(await p.locator('#main [data-shelf]').evaluateAll(l => l.map(x => x.dataset.shelf))) === j(['letto', 'da-leggere', 'interrotto', 'desiderato']));
  ok('compare il filtro', await p.locator('#pills [data-filter=interrotto]').count() === 1);
  ok('non è tra le proposte', await p.locator('#hero [data-id=i1]').count() === 0);
  await p.locator('.toast button', { hasText: 'Annulla' }).click(); await finche(p, 'i1', 'in-lettura'); b = await libro(p, 'i1');
  ok('«Annulla»: di nuovo in lettura, scaffale sparito', b.status === 'in-lettura' && b.page === 120 && await scaffale(p).count() === 0, j(b));
  await menu(p, 'i1'); await p.locator('.quick [data-st=interrotto]').click(); await finche(p, 'i1', 'interrotto'); await p.waitForTimeout(300);
  await p.locator('#pills [data-filter=interrotto]').click(); await p.waitForTimeout(200);
  ok('filtro «Interrotti»: solo quello scaffale', j(await p.locator('#main [data-shelf]').evaluateAll(l => l.map(x => x.dataset.shelf))) === j(['interrotto']));
  await menu(p, 'i1');
  ok('menu di un interrotto: pagina e «Riprendi la lettura»', /Interrotto l?'?(il )?\d+ .+ a pag\. 120 di 740/.test(await p.locator('.quick').innerText()) && await p.locator('.quick [data-st=in-lettura]').innerText() === 'Riprendi la lettura' && await p.locator('.quick [data-st=interrotto]').count() === 0);
  await p.locator('.quick [data-st=in-lettura]').click(); await finche(p, 'i1', 'in-lettura'); await p.waitForTimeout(300); b = await libro(p, 'i1');
  ok('ripreso da pagina 120', !b.stopped && b.page === 120 && b.started === `${Y - 1}-11-02`, j(b));
  ok('ultimo interrotto ripreso: il filtro torna su «Tutti» e il libro si vede', await p.locator('#pills [data-filter=tutti]').getAttribute('aria-checked') === 'true' && await p.locator('#hero [data-id=i1]').count() > 0);
  ok('interrotti dal menu: nessun errore in console', !p.errs.length, p.errs.join(' / '));
  await p.close2();
}

async function dallaScheda(browser) {
  const p = await newPage(browser); await metti(p, LIBRI); await scheda(p, 'i1');
  const lascia = p.locator('#f-lascia');
  ok('scheda di un libro in lettura: «Lascialo a metà», 44 px', await lascia.innerText() === 'Lascialo a metà' && (await lascia.boundingBox()).height >= 44);
  await p.locator('#f-page').fill('150'); await p.locator('#f-notes').fill('Troppi nomi'); await lascia.click(); await finche(p, 'i1', 'interrotto');
  let b = await libro(p, 'i1');
  ok('scheda: un tocco, con pagina e note scritte prima', b.status === 'interrotto' && b.page === 150 && b.notes === 'Troppi nomi' && b.stopped === iso(), j(b));
  await p.waitForTimeout(400); await scheda(p, 'i1');
  const t = await p.locator('#f-period').innerText();
  ok('scheda di un interrotto: «Interrotto a pag. 150 di 740» e l\'inizio', /Interrotto a pag\. 150 di 740/.test(t) && /Iniziato/.test(t) && !/finito/.test(t), t);
  ok('scheda di un interrotto: niente voto, cursore e nessuno stato scelto', !await p.locator('#f-pblk').isVisible() && !await p.locator('.sheet .rate-f').isVisible() && await p.locator('.seg [aria-checked=true]').count() === 0);
  ok('colophon: «Lasciato a metà»', /Lasciato a metà/.test(await p.locator('#s-colo-fin').innerText()));
  const data = async (id, v) => { await p.locator(id).evaluate((el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }, v); await p.waitForTimeout(80); };
  ok('scheda: data di interruzione di oggi, da toccare', await p.locator('#f-pc-stop').isVisible() && await p.locator('#f-stopped').inputValue() === iso());
  await data('#f-stopped', iso(3)); ok('data di interruzione nel futuro: rifiutata', await p.locator('#f-stopped').inputValue() === iso() && /futuro/.test(await p.locator('#f-date-err').innerText()));
  await data('#f-stopped', `${Y - 1}-10-01`); ok('data di interruzione prima dell\'inizio: rifiutata', await p.locator('#f-stopped').inputValue() === iso() && /precedere/.test(await p.locator('#f-date-err').innerText()));
  await data('#f-stopped', `${Y - 1}-12-08`); await data('#f-started', iso()); ok('inizio dopo l\'interruzione: rifiutato', await p.locator('#f-started').inputValue() === `${Y - 1}-11-02`);
  ok('data corretta: frase aggiornata', /8 dicembre/.test(await p.locator('#f-pc-stop .dv').innerText()) && await p.locator('#f-date-err').isHidden() === false);
  await data('#f-stopped', `${Y - 1}-12-08`); await p.locator('#s-save').click(); await p.waitForTimeout(900); b = await libro(p, 'i1');
  ok('data di interruzione corretta e salvata', b.status === 'interrotto' && b.stopped === `${Y - 1}-12-08`, j(b));
  await scheda(p, 'i1');
  const altro = p.locator('#f-riprendi'); ok('«Riprendi la lettura» si vede, 44 px', await altro.isVisible() && (await altro.boundingBox()).height >= 44);
  await p.locator('#s-close').click(); await p.waitForTimeout(300);
  ok('aperta e chiusa senza modifiche: nessuna domanda', await p.locator('.sheet').count() === 0);
  await scheda(p, 'i1'); await p.locator('#s-save').click(); await p.waitForTimeout(900); b = await libro(p, 'i1');
  ok('Salva senza cambiare nulla: resta interrotto alla stessa pagina e data', b.stopped === `${Y - 1}-12-08` && b.status === 'interrotto' && b.page === 150, j(b));
  await scheda(p, 'i1'); await p.locator('#f-riprendi').click(); await finche(p, 'i1', 'in-lettura'); b = await libro(p, 'i1');
  ok('«Riprendi la lettura»: un tocco, stessa pagina e stesso inizio', !b.stopped && b.status === 'in-lettura' && b.page === 150 && b.started === `${Y - 1}-11-02`, j(b));
  await p.close2();
  const q = await newPage(browser); await metti(q, [FERMO, LIBRI[1]]); await scheda(q, 'i1');
  await q.locator('.seg [data-v=letto]').click();
  ok('interrotto → Letto nella scheda: spariscono frase e pulsante', !await q.locator('#f-riprendi').isVisible() && !/Interrotto/.test(await q.locator('#f-period').innerText()));
  await q.locator('#s-save').click(); await finche(q, 'i1', 'letto'); b = await libro(q, 'i1');
  ok('…e salvato è finito oggi', b.finished === iso() && b.page === 740, j(b));
  await q.close2();
}

// Difetti trovati dalla prova indipendente della v119.1
async function sequenze(browser) {
  const p = await newPage(browser), vecchia = { started: `${Y - 1}-01-01`, finished: `${Y - 1}-02-01` };
  await metti(p, [{ ...LIBRI[0], letture: [vecchia] }, LIBRI[1]]); await scheda(p, 'i1');
  await p.locator('.seg [data-v=letto]').click(); await p.locator('#f-volte [data-togli="1"]').click(); await p.locator('.seg [data-v=in-lettura]').click(); await p.locator('#f-lascia').click();
  await finche(p, 'i1', 'interrotto'); let b = await libro(p, 'i1');
  ok('Letto, «Togli», In lettura, «Lascialo a metà»: la lettura finita prima resta', b.status === 'interrotto' && b.letture?.length === 1 && b.letture[0].finished === vecchia.finished, j(b));
  await metti(p, [{ ...LIBRI[0], started: iso(5) }, LIBRI[1]]); await scheda(p, 'i1'); await p.locator('#f-lascia').click();
  ok('data non valida: la scheda resta «In lettura»', await p.locator('#f-date-err').isVisible() && await p.locator('#f-status').inputValue() === 'in-lettura');
  await metti(p, [{ ...FERMO, stopped: '2026-02-03' }, LIBRI[1]]); await menu(p, 'i1'); await p.locator('.quick [data-st=letto]').click(); await p.locator('#q-rate-skip').click(); await finche(p, 'i1', 'letto');
  await p.locator('.toast button', { hasText: 'Annulla' }).click({ timeout: 3000 }).catch(() => {}); await finche(p, 'i1', 'interrotto'); b = await libro(p, 'i1');
  ok('da interrotto a Letto per sbaglio: «Annulla» ridà pagina e data', b.stopped === '2026-02-03' && b.status === 'interrotto' && b.page === 120 && !b.finished, j(b));
  await p.close2();
}

async function altroUso(browser) {
  const p = await newPage(browser, { width: 1366, height: 860 }); await metti(p, [FERMO, ...LIBRI.slice(1)]);
  ok('computer: voce «Interrotti» nella colonna', /Interrotti\s*1/.test(await p.locator('#side-shelves').innerText()));
  await p.locator('.viewsw:visible [data-mode=copertine]').first().click(); await p.waitForTimeout(200);
  await p.locator('#side-shelves [data-filter=interrotto]').click(); await p.waitForTimeout(200);
  ok('copertine filtrate', await p.locator('#main .card').count() === 1);
  await p.locator('#main [data-id=i1]').first().dispatchEvent('pointerdown', { clientX: 5, clientY: 5 }); await p.waitForSelector('.quick');
  await p.locator('#q-del').click(); await p.locator('#q-del').click(); await p.waitForTimeout(400);
  ok('eliminato l\'ultimo interrotto: si torna a «Tutti»', await p.locator('#side-shelves [data-filter=tutti]').getAttribute('aria-pressed') === 'true' && await p.locator('#main .card').count() === 2);
  await importa(p, [{ title: 'Dal backup', author: 'Z', status: 'interrotto', stopped: '2026-01-05', page: 33, pages: 90 }]);
  const b = (await localBooks(p)).find(x => x.title === 'Dal backup');
  ok('backup: un interrotto torna interrotto', b.status === 'interrotto' && b.stopped === '2026-01-05' && b.page === 33, j(b));
  await p.close2();
}

async function misure(browser) {
  for (const [w, h, dark] of [[320, 568, false], [360, 780, true], [390, 844, false], [1366, 860, true]]) {
    const p = await newPage(browser, { width: w, height: h, dark }); await metti(p, [{ ...FERMO, stopped: iso() }, ...LIBRI.slice(1), { ...LIBRI[0], id: 'i9', title: 'Altro in lettura' }]);
    const largo = () => p.evaluate(() => { const s = document.querySelector('.sheet'); return document.documentElement.scrollWidth <= innerWidth && (!s || s.scrollWidth <= s.clientWidth); });
    const libera = await largo(); await scheda(p, 'i1'); const s1 = await largo();
    if (process.env.SHOT) await p.screenshot({ path: `${process.env.SHOT}/fermo-${w}.png` });
    await p.locator('#s-close').click(); await p.waitForTimeout(300); await scheda(p, 'i9'); const s2 = await largo();
    if (process.env.SHOT) { await p.screenshot({ path: `${process.env.SHOT}/lettura-${w}.png` }); await p.locator('#s-close').click(); await p.waitForTimeout(300); await scaffale(p).scrollIntoViewIfNeeded(); await p.screenshot({ path: `${process.env.SHOT}/scaffale-${w}.png` }); await menu(p, 'i1'); await p.screenshot({ path: `${process.env.SHOT}/menu-${w}.png` }); }
    ok(`interrotti ${w}x${h}: niente scorrimento orizzontale, nessun errore`, libera && s1 && s2 && !p.errs.length, j([libera, s1, s2, p.errs]));
    await p.close2();
  }
}

async function cloud(browser) {
  resetCloud(); const now = Date.now();
  [{ ...LIBRI[0], letture: [{ started: `${Y - 1}-01-01`, finished: `${Y - 1}-02-01` }] }, ...LIBRI.slice(1)].forEach(b => { const { id, ...d } = b; putDoc('users/u1/books/' + id, { ...d, updated: now, hasSpine: false, deleted: false }); });
  const dev = async () => { const p = await newPage(browser, { init: { fn: () => localStorage.setItem('fake-name', 'Prova') } }); await p.goto(APP + '/'); await p.waitForTimeout(300);
    await p.locator('.dock .more').click(); await p.locator('[data-m=sync]').click(); await p.waitForFunction(() => !document.querySelector('#sy-google').disabled, null, { timeout: 15000 }); await p.locator('#sy-google').click(); await wait(async () => (await localBooks(p)).length === 3, 15000).catch(() => {}); await p.waitForTimeout(300); return p; };
  const A = await dev(), B = await dev();
  await menu(A, 'i1'); await A.locator('.quick [data-st=interrotto]').click();
  await wait(async () => (await libro(B, 'i1'))?.status === 'interrotto', 8000).catch(() => {}); await B.waitForTimeout(300);
  ok('cloud: interrotto qui, sull\'altro dispositivo compare lo scaffale', (await libro(B, 'i1')).status === 'interrotto' && (await libro(B, 'i1')).stopped === iso() && await scaffale(B).locator('[data-id=i1]').count() === 1 && await B.locator('#pills [data-filter=interrotto]').count() === 1 && await B.locator('#hero [data-id=i1]').count() === 0, j(await libro(B, 'i1')));
  await B.locator('#pills [data-filter=interrotto]').click();
  await menu(A, 'i1'); await A.locator('.quick [data-st=in-lettura]').click();
  await wait(async () => (await libro(B, 'i1'))?.status === 'in-lettura', 8000).catch(() => {}); await B.waitForTimeout(300);
  ok('cloud: ripreso qui, di là lo scaffale sparisce e il filtro torna su «Tutti»', await scaffale(B).count() === 0 && await B.locator('#pills [data-filter=tutti]').getAttribute('aria-checked') === 'true' && await B.locator('#hero [data-id=i1]').count() > 0);
  await scheda(A, 'i1'); await menu(B, 'i1'); await B.locator('.quick [data-annulla-ril]').click();
  await wait(async () => (await libro(A, 'i1'))?.status === 'letto', 8000).catch(() => {}); await A.locator('#f-lascia').click(); await A.waitForTimeout(500);
  ok('cloud: rilettura annullata altrove a scheda aperta, l\'avviso dice cosa è stato salvato', (await libro(A, 'i1')).status === 'letto' && !/Interrotti/.test(await toastText(A)), (await libro(A, 'i1')).status + ' ' + await toastText(A));
  ok('cloud: nessun errore in console', !A.errs.length && !B.errs.length, [...A.errs, ...B.errs].join(' / '));
  await A.close2(); await B.close2();
}

export default async function run({ browser }) {
  try { pure(); } catch (e) { ok('interrotti: funzioni pure', false, e.message); }
  await Promise.all([dalMenu, dallaScheda, sequenze, altroUso, misure, cloud].map(f => f(browser).catch(e => ok('interrotti: ' + f.name, false, e.message.split('\n')[0]))));
}
