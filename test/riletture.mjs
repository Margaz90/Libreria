// Riletture (v117): un libro solo che ricorda ogni lettura; ognuna conta nel suo anno, nell'obiettivo e nelle Statistiche.
import { APP, API, ok, wait, newPage, localBooks, resetCloud, putDoc, toastText } from './lib.mjs';
import { caricaRegole } from './regole.mjs';
import { importa } from './funzioni.mjs';

const j = JSON.stringify;
const iso = (add = 0) => { const d = new Date(); d.setDate(d.getDate() + add); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const Y = new Date().getFullYear();

function pure() {
  const { R } = caricaRegole(), { lettura: L, clean, tidy, computeStats } = R, O = '2026-10-31';
  const letto = { id: 'a', title: 'T', author: 'A', genre: 'G', status: 'letto', started: '2025-03-01', finished: '2025-03-20', rating: 5, pages: 503, page: 503 };
  const r = L.passa(letto, 'in-lettura', O);
  ok('rilettura: la lettura di prima resta, si riparte da oggi e senza pagina', j(r.letture) === j([{ started: '2025-03-01', finished: '2025-03-20' }]) && r.started === O && !r.finished && r.page === undefined && r.rating === 5, j(r));
  const f = L.passa(r, 'letto', '2026-11-20');
  ok('rilettura finita: due letture con le loro date', f.finished === '2026-11-20' && f.started === O && f.letture.length === 1, j(f));
  ok('terza lettura: la storia è in ordine', j(L.passa(f, 'in-lettura', '2027-01-02').letture.map(x => x.finished)) === j(['2025-03-20', '2026-11-20']));
  ok('rilettura di un libro con solo l\'anno, e di uno senza date', j(L.passa({ status: 'letto', finishedYear: 2019 }, 'in-lettura', O).letture) === j([{ finishedYear: 2019 }]) && j(L.passa({ status: 'letto' }, 'in-lettura', O).letture) === j([{}]));
  ok('passa non cambia il libro di partenza', letto.letture === undefined && f !== r);
  const rip = L.passa({ ...letto, started: '2026-10-01', finished: O, finishedAuto: true }, 'in-lettura', O);
  ok('ripensamento: un Letto messo oggi per sbaglio non diventa una rilettura', !rip.letture && rip.started === '2026-10-01', j(rip));
  ok('Letto → Da leggere: le letture più vecchie restano', L.passa(f, 'da-leggere', O).letture.length === 1);
  const an = L.annullaRilettura(r);
  ok('annullaRilettura: torna com\'era', an.status === 'letto' && an.started === '2025-03-01' && an.finished === '2025-03-20' && an.page === 503 && !an.letture, j(an));
  ok('annullaRilettura: senza letture passate non fa nulla', j(L.annullaRilettura({ status: 'in-lettura', page: 3 })) === j({ status: 'in-lettura', page: 3 }));

  const c = clean({ title: 'T', status: 'letto', letture: [{ started: '2020-01-01', finished: '2020-02-01', finishedYear: 2020, x: 1 }, { finished: '<b>', finishedYear: 1700 }, null, 'ciao', { started: '2021-05-05', finished: '2021-01-01' }] });
  ok('clean: letture solo con date valide, niente campi estranei', j(c.letture) === j([{ started: '2020-01-01', finished: '2020-02-01' }, {}, { finished: '2021-01-01' }]), j(c.letture));
  ok('clean: letture vuote o storte spariscono', [[], 'x', {}, null, 5].every(l => clean({ title: 'T', letture: l }).letture === undefined));
  ok('clean: al massimo 50 letture', clean({ title: 'T', letture: Array(500).fill({ finishedYear: 2000 }) }).letture.length === 50);
  ok('tidy: applicato due volte non cambia nulla', j(tidy(tidy(f)).letture) === j(tidy(f).letture));

  // Statistiche
  const ora = new Date('2026-12-31T12:00'), altro = { id: 'b', title: 'B', author: 'A', status: 'letto', finished: '2025-06-01', rating: 3, pages: 100 };
  const anno = (S, y) => S.anni.find(a => a.year === y);
  let S = computeStats([r, altro], ora);
  ok('Statistiche durante una rilettura: il 2025 non perde il libro', anno(S, 2025).count === 2 && S.sempre.read === 2 && !anno(S, 2026), j(S.anni.map(a => [a.year, a.count])));
  S = computeStats([f, altro], ora);
  ok('Statistiche: ogni lettura nel suo anno, il libro una volta sola nel totale', anno(S, 2025).count === 2 && anno(S, 2026).count === 1 && S.sempre.read === 2 && S.sempre.riletture === 1);
  ok('Statistiche: pagine per ogni lettura, voti e titoli una volta sola', S.sempre.pages === 503 * 2 + 100 && S.sempre.ratings[5] === 1 && S.sempre.authors[0].count === 2 && S.sempre.genres[0].count === 1, j(S.sempre.pages));
  ok('Statistiche: mesi e giorni per ogni lettura', S.sempre.monthsCount === 3 && S.sempre.days.count === 2 && S.sempre.days.fastest.days === 20 && S.sempre.days.slowest.days === 21, j(S.sempre.days));
  const vecchio = anno(S, 2025).books.find(b => b.id === 'a');
  ok('Statistiche: nella mensola del 2025 il libro ha le date del 2025', vecchio.finished === '2025-03-20' && !vecchio.letture, j(vecchio));
  ok('racconto dell\'anno: solo le letture di quell\'anno', computeStats(anno(S, 2025).books, ora).sempre.monthsCount === 2 && computeStats(anno(S, 2025).books, ora).sempre.read === 2);
  ok('Statistiche: due letture nello stesso anno contano due', anno(computeStats([{ ...f, letture: [{ finished: '2026-01-10' }] }], ora), 2026).count === 2);
  S = computeStats([{ ...f, letture: [{}] }], ora);
  ok('Statistiche: una vecchia lettura senza date non chiede l\'anno', S.noYear === 0 && S.sempre.riletture === 1);
  ok('lettiNel: come le Statistiche', L.lettiNel([r, altro], 2025, '2026-12-31') === 2 && L.lettiNel([f, altro], 2026, '2026-12-31') === 1 && L.lettiNel([{ ...f, letture: [{ finished: '2026-01-10' }] }], 2026, '2026-12-31') === 2);

  // Due dispositivi, serie, gusti
  const base = { ...letto }, mio = { ...r }, un = R.unisciLibro({ ...letto, notes: 'da un altro' }, base, mio);
  ok('unisciLibro: rilettura qui e note altrove, restano tutte e due', un.notes === 'da un altro' && un.letture.length === 1 && un.status === 'in-lettura', j(un));
  ok('unisciLibro: si vede anche una lettura diversa con lo stesso numero di letture', R.unisciLibro({ ...f }, { ...f }, { ...f, letture: [{ finishedYear: 2001 }] }).letture[0].finishedYear === 2001);
  // Dallo stress test indipendente
  const u3 = R.unisciLibro({ ...r, page: 12 }, { ...letto }, { ...letto, finished: '2025-04-10', rating: 4 });
  ok('unisciLibro: rilettura iniziata altrove e data corretta qui, restano tutte e due', u3.status === 'in-lettura' && u3.page === 12 && u3.rating === 4 && j(u3.letture) === j([{ started: '2025-03-01', finished: '2025-04-10' }]), j(u3));
  const u4 = R.unisciLibro({ ...f, letture: undefined }, { ...f }, { ...f, finished: '2026-11-21' });
  ok('unisciLibro: una lettura tolta altrove non ricompare', !u4.letture, j(u4));
  // Secondo giro
  const v10 = { finishedYear: 2010 }, v15 = { finishedYear: 2015 }, L3 = { ...letto, letture: [v10, v15] }, mar = { started: '2025-03-01', finished: '2025-03-20' };
  const n2 = R.unisciLibro({ ...L3, letture: [v15] }, L3, L.passa(L3, 'in-lettura', O));
  ok('unisciLibro: tolta una lettura altrove e rilettura qui, non se ne perde nessuna', n2.status === 'in-lettura' && j(n2.letture) === j([v15, mar]), j(n2));
  const inR = L.passa(L3, 'in-lettura', O), n3 = R.unisciLibro(L.passa(inR, 'letto', O), inR, { ...inR, letture: [v15, mar] });
  ok('unisciLibro: finita altrove e tolta una lettura qui, resta finita', n3.status === 'letto' && n3.finished === O && j(n3.letture) === j([v15, mar]), j(n3));
  const n0 = R.unisciLibro(inR, L3, inR);
  ok('unisciLibro: la stessa rilettura su due dispositivi non raddoppia', j(n0) === j(inR), j(n0));
  const rx = { ...L3, finished: '2025-03-25' }, m25 = { started: '2025-03-01', finished: '2025-03-25' }, rxR = L.passa(rx, 'in-lettura', O);
  const casi = [R.unisciLibro(inR, L3, rxR), R.unisciLibro(rxR, L3, inR)];
  ok('unisciLibro: stessa rilettura con la data corretta da una parte, una lettura sola e quella corretta', casi.every(x => j(x.letture) === j([v10, v15, m25]) && x.status === 'in-lettura'), j(casi.map(x => x.letture)));
  const n5 = R.unisciLibro({ ...rx, letture: [v15] }, L3, inR);
  ok('unisciLibro: altrove data corretta e una lettura tolta, qui rilettura: nessun doppione', n5.status === 'letto' && n5.finished === '2025-03-25' && j(n5.letture) === j([v15]), j(n5));
  // 5000 terne: ogni lettura tolta da uno dei due sparisce, ogni altra resta una volta sola
  let guai = 0, seme = 7; const caso = n => ((seme = (Math.imul(seme, 1103515245) + 12345) & 0x7fffffff) >>> 12) % n;
  const mossa = b => { const k = caso(5); if (k === 0) return b.status === 'letto' ? L.passa(b, 'in-lettura', O) : L.passa(b, 'letto', O); if (k === 1 && b.letture) { const l = b.letture.filter((_, i) => i !== 0), n = { ...b, letture: l }; if (!l.length) delete n.letture; return n; } if (k === 2) return { ...b, notes: 'n' + caso(9) }; return b; };
  for (let i = 0; i < 5000; i++) {
    const b0 = { ...letto, letture: [v10, v15].slice(0, 1 + caso(2)) }, b1 = caso(2) ? b0 : L.passa(b0, 'in-lettura', O), x = mossa(b1), y = mossa(b1), u = R.unisciLibro(x, b1, y);
    const ha = (b, l) => (b.letture || []).filter(z => j(z) === j(l)).length;
    for (const l of [v10, v15, mar]) { const attesa = ha(b1, l) ? (ha(x, l) && ha(y, l) ? 1 : 0) : ha(x, l) || ha(y, l) ? 1 : 0; if (ha(u, l) !== attesa) guai++; }
    if (Object.values(u).includes(undefined) || (u.letture && !u.letture.length)) guai++;
  }
  ok('unisciLibro: 5000 unioni a caso, nessuna lettura persa o doppia', guai === 0, String(guai));
  const sp = L.annullaRilettura({ ...L.passa({ status: 'letto', finished: '2025-01-01', page: 320 }, 'in-lettura', O), page: 12 });
  ok('annullaRilettura senza pagine totali: non resta la pagina della rilettura', sp.page === undefined && sp.finished === '2025-01-01', j(sp));
  const F = L.giaRicordata;
  ok('giaRicordata: la lettura del file è già tra quelle passate', F(r, { status: 'letto', finished: '2025-03-20' }) && F(r, { status: 'letto', finishedYear: 2025 }) && F(r, { status: 'letto' }) && !F(r, { status: 'letto', finished: '2026-12-01' }) && !F(r, { status: 'da-leggere' }) && !F(letto, { status: 'letto', finished: '2025-03-20' }));
  ok('giaRicordata: file vecchio con un\'altra data di fine, e file nuovo con tutte le letture', F(r, { status: 'letto', finished: '2025-03-18' }) && !F(r, { status: 'letto', finishedYear: 2025, letture: [mar] }) && !F(r, { status: 'letto', letture: [mar] }));
  const seg = R.dallaLibreria([{ ...r, title: 'Primo volume', series: 'S', seriesNo: '1', seriesNext: 'Il giardino della notte' }]).seguiti;
  ok('Dalla tua libreria: il seguito resta anche mentre rileggi', seg.length === 1, j(seg));
  const vol = (n, x) => ({ id: 'v' + n, title: 'Volume ' + n, author: 'A', series: 'S', seriesNo: String(n), ...x });
  const nx = R.nextInSeries(vol(1, { status: 'letto' }), [vol(1, { status: 'letto' }), vol(2, { status: 'in-lettura', letture: [{ finishedYear: 2020 }] }), vol(3, { status: 'da-leggere' })]);
  ok('serie: un volume che stai rileggendo non è «il prossimo»', nx && nx.book && nx.book.id === 'v3', j(nx));
  const g = x => j(R.gustiDi([x, altro]));
  ok('gusti: durante una rilettura l\'autore conta come prima', g(r).replace(/"ultimo":"[^"]*"/g, '') === g(letto).replace(/"ultimo":"[^"]*"/g, ''), g(r));
  const T = R.quandoLetto;
  ok('quandoLetto: testi delle letture passate', j([{ started: '2019-03-01', finished: '2019-03-20' }, { started: '2026-10-02', finished: '2026-11-15' }, { started: '2018-12-20', finished: '2019-01-05' }, { finished: '2020-05-01' }, { finishedYear: 2017 }, {}].map(T))
    === j(['marzo 2019', 'ottobre – novembre 2026', 'dicembre 2018 – gennaio 2019', 'maggio 2020', '2017', 'senza data']), j([{ started: '2026-10-02', finished: '2026-11-15' }].map(T)));
}

const LIBRI = [
  { id: 'r1', title: 'Il nome della rosa', author: 'Umberto Eco', status: 'letto', started: `${Y - 1}-03-01`, finished: `${Y - 1}-03-20`, rating: 5, pages: 503, page: 503, added: 1, updated: 1 },
  { id: 'r2', title: 'Altro letto', author: 'B', status: 'letto', finished: `${Y - 1}-05-20`, rating: 3, pages: 200, added: 2, updated: 1 },
  { id: 'r3', title: 'Riletto', author: 'C', status: 'letto', started: `${Y - 1}-12-31`, finished: `${Y}-01-01`, rating: 4, pages: 300, added: 3, updated: 1, letture: [{ finishedYear: 2001 }, { started: '2010-04-01', finished: '2010-04-10' }] },
];
const metti = async (p, b, extra = {}) => { await p.goto(APP + '/'); await p.evaluate(([b, x]) => { localStorage.setItem('libreria-diego-v1', JSON.stringify(b)); for (const [k, v] of Object.entries(x)) localStorage.setItem(k, v); }, [b, extra]); await p.reload(); await p.waitForSelector('#main [data-id]'); await p.waitForTimeout(250); };
const libro = async (p, id) => (await localBooks(p)).find(x => x.id === id);
const finche = (p, id, src) => p.waitForFunction(([id, src]) => { const b = JSON.parse(localStorage.getItem('libreria-diego-v1') || '[]').find(x => x.id === id); return b && new Function('b', 'return ' + src)(b); }, [id, src], { timeout: 4000 }).catch(() => {});
const menu = async (p, id) => { await p.evaluate(() => scrollTo(0, 0)); await p.locator(`#main [data-id="${id}"]`).first().dispatchEvent('pointerdown', { clientX: 5, clientY: 5 }); await p.waitForSelector('.quick'); await p.waitForTimeout(150); };
const scheda = async (p, id) => { await p.locator(`#main [data-id="${id}"], #hero [data-id="${id}"]`).first().click(); await p.waitForSelector('#f-period'); await p.waitForTimeout(250); };
const salva = async p => { await p.locator('#s-save').click(); await p.waitForTimeout(700); };
const volte = p => p.locator('#f-volte').innerText().catch(() => '');
const anello = async p => (await p.locator('#tally .goal-txt').textContent()).replace(/\s+/g, ' ');

async function gesti(browser) {
  const p = await newPage(browser);
  await metti(p, LIBRI, { 'libreria-settings': j({ goals: { [Y]: 10 } }) });
  ok('scaffale: «3×» sul libro letto tre volte, niente sugli altri', await p.locator('#main [data-id=r3] .volte').innerText() === '3×' && await p.locator('#main .volte').count() === 1);
  ok('scaffale: VoiceOver dice quante volte', /letto 3 volte/.test(await p.locator('#main [data-id=r3]').getAttribute('aria-label')));
  ok('obiettivo prima: 1', /\b1 di 10\b/.test(await anello(p)), await anello(p));
  await menu(p, 'r1');
  ok('menu di un Letto: «Rileggilo»', await p.locator('.quick [data-st=in-lettura]').innerText() === 'Rileggilo' && await p.locator('.quick [data-annulla-ril]').count() === 0);
  await p.locator('.quick [data-st=in-lettura]').click(); await finche(p, 'r1', "b.status === 'in-lettura'");
  let b = await libro(p, 'r1');
  ok('«Rileggilo»: parte da oggi e da zero, con la lettura di prima', b.started === iso() && !b.page && b.letture[0].finished === `${Y - 1}-03-20`, j(b));
  await p.locator('.toast button', { hasText: 'Annulla' }).click(); await finche(p, 'r1', "b.status === 'letto'"); b = await libro(p, 'r1');
  ok('«Rileggilo» e «Annulla»: tutto com\'era', b.finished === `${Y - 1}-03-20` && b.started === `${Y - 1}-03-01` && !b.letture && b.page === 503, j(b));

  await menu(p, 'r1'); await p.locator('.quick [data-st=in-lettura]').click(); await finche(p, 'r1', "b.status === 'in-lettura'"); await p.waitForTimeout(400);
  const st = await p.evaluate(y => window.libreriaStats.compute(JSON.parse(localStorage.getItem('libreria-diego-v1')), new Date()).anni.find(a => a.year === y).count, Y - 1);
  ok('durante la rilettura l\'anno scorso ha ancora 2 libri', st === 2, String(st));
  await menu(p, 'r1').catch(() => {});
  if (!await p.locator('.quick').count()) { await p.locator('#hero [data-id=r1]').first().dispatchEvent('pointerdown', { clientX: 5, clientY: 5 }); await p.waitForSelector('.quick'); }
  ok('menu durante la rilettura: «Annulla la rilettura»', await p.locator('.quick [data-annulla-ril]').isVisible() && (await p.locator('.quick [data-annulla-ril]').boundingBox()).height >= 44);
  await p.locator('.quick [data-annulla-ril]').click(); await finche(p, 'r1', "b.status === 'letto'"); b = await libro(p, 'r1');
  ok('«Annulla la rilettura»: di nuovo tra i Letti con le date di prima', b.finished === `${Y - 1}-03-20` && !b.letture, j(b));
  await p.locator('.toast button', { hasText: 'Annulla' }).click(); await finche(p, 'r1', "b.status === 'in-lettura'"); b = await libro(p, 'r1');
  ok('…e anche questo si annulla', b.status === 'in-lettura' && b.letture.length === 1, j(b));

  await scheda(p, 'r1');
  ok('scheda durante la rilettura: «Già letto una volta»', /Già letto una volta/.test(await volte(p)) && new RegExp(`marzo ${Y - 1}`).test(await volte(p)), await volte(p));
  await p.locator('.seg [data-v=letto]').click();
  ok('scheda: toccando Letto diventa «Letto 2 volte»', /Letto 2 volte/.test(await volte(p)), await volte(p));
  await salva(p); await finche(p, 'r1', "b.status === 'letto'"); b = await libro(p, 'r1');
  ok('rilettura finita dalla scheda: due letture', b.finished === iso() && b.letture.length === 1, j(b));
  ok('obiettivo: la rilettura conta', /\b2 di 10\b/.test(await anello(p)), await anello(p));
  ok('scaffale: compare «2×»', await p.locator('#main [data-id=r1] .volte').innerText() === '2×');
  ok('riletture: nessun errore in console', !p.errs.length, p.errs.join(' / '));
  await p.close2();
}

async function dallaScheda(browser) {
  const p = await newPage(browser);
  await metti(p, LIBRI);
  await scheda(p, 'r2');
  ok('scheda di un libro letto una volta: niente elenco', !await p.locator('#f-volte').isVisible());
  await p.locator('.seg [data-v=in-lettura]').click();
  ok('scheda: passando a In lettura si vede subito la lettura di prima, e pagina vuota', /Già letto una volta/.test(await volte(p)) && await p.inputValue('#f-page') === '', await volte(p));
  await p.locator('.seg [data-v=letto]').click();
  ok('scheda: tornando a Letto tutto com\'era', !await p.locator('#f-volte').isVisible() && await p.inputValue('#f-finished') === `${Y - 1}-05-20`);
  await p.locator('#s-close').click(); await p.waitForTimeout(500);
  ok('scheda: avanti e indietro senza cambiare nulla, chiude senza domande', !await p.locator('.sheet').count() && !await p.locator('.unsaved').count());
  await scheda(p, 'r2'); await p.locator('.seg [data-v=in-lettura]').click(); await p.fill('#f-page', '12'); await salva(p); await finche(p, 'r2', "b.status === 'in-lettura'");
  let b = await libro(p, 'r2');
  ok('scheda: rilettura salvata come dal menu, con la pagina scritta', b.letture.length === 1 && b.letture[0].finished === `${Y - 1}-05-20` && b.page === 12 && b.started === iso(), j(b));

  await scheda(p, 'r3');
  const t = await volte(p);
  ok('scheda: tre letture, dalla più recente', /Letto 3 volte/.test(t) && t.indexOf('aprile 2010') < t.indexOf('2001') && t.indexOf('aprile 2010') > 0 && /10 giorni/.test(t), t);
  const x = p.locator('#f-volte button').last(), box = await x.boundingBox();
  ok('scheda: «Togli» da 44 px, con il nome della lettura', box.height >= 43.9 && box.width >= 43.9 && /Togli la lettura: 2001/.test(await x.getAttribute('aria-label')), j(box));
  await x.click();
  ok('scheda: tolta una lettura, restano due', /Letto 2 volte/.test(await volte(p)) && !/2001/.test(await volte(p)), await volte(p));
  await p.locator('#s-close').click(); await p.waitForTimeout(250);
  ok('chiudendo senza salvare chiede prima', await p.locator('.unsaved').count() === 1);
  await p.locator('.unsaved [data-u=drop]').click(); await p.waitForTimeout(250);
  ok('scarta: le tre letture ci sono ancora', (await libro(p, 'r3')).letture.length === 2);
  await scheda(p, 'r3'); await p.locator('#f-volte button').last().click(); await salva(p); await finche(p, 'r3', 'b.letture.length === 1');
  ok('salva: la lettura tolta non c\'è più e il numero scende', (await libro(p, 'r3')).letture.length === 1 && await p.locator('#main [data-id=r3] .volte').innerText() === '2×');
  ok('scheda: nessun errore in console', !p.errs.length, p.errs.join(' / '));
  await p.close2();
}

// Difetti trovati dallo stress test indipendente
async function stress(browser) {
  const p = await newPage(browser);
  await metti(p, [...LIBRI.map(b => b.id === 'r3' ? { ...b, started: iso(-20), finished: iso(-9) } : b), { id: 'r4', title: 'Senza date', author: 'D', status: 'letto', rating: 3, added: 4, updated: 1 },
    { id: 'r5', title: 'Quinto', author: 'E', status: 'letto', started: `${Y - 2}-03-01`, finished: `${Y - 2}-03-20`, rating: 3, pages: 90, page: 90, added: 5, updated: 1 }, { id: 'r6', title: 'Sesto', author: 'F', status: 'letto', rating: 3, pages: 90, page: 90, added: 6, updated: 1 }, { id: 'r7', title: 'Settimo', author: 'G', status: 'letto', finishedYear: 2019, rating: 3, added: 7, updated: 1 }]);
  await menu(p, 'r4'); await p.locator('.quick [data-st=in-lettura]').click(); await finche(p, 'r4', "b.status === 'in-lettura'");
  ok('«Rileggilo» su un libro senza date: c\'è «Annulla»', await p.locator('.toast button', { hasText: 'Annulla' }).count() === 1);

  await scheda(p, 'r1'); const data = (id, v) => p.locator(id).evaluate((el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }, v);
  await data('#f-started', `${Y - 1}-03-05`); await data('#f-finished', `${Y - 1}-04-10`);
  await p.locator('.seg [data-v=in-lettura]').click();
  ok('scheda: date corrette e poi In lettura, la nuova parte da oggi', await p.inputValue('#f-started') === iso(), await p.inputValue('#f-started'));
  await p.locator('.seg [data-v=letto]').click();
  ok('scheda: tornando a Letto ci sono le date corrette', await p.inputValue('#f-started') === `${Y - 1}-03-05` && await p.inputValue('#f-finished') === `${Y - 1}-04-10`);
  await p.locator('.seg [data-v=in-lettura]').click(); await salva(p); await finche(p, 'r1', "b.status === 'in-lettura'");
  let b = await libro(p, 'r1');
  ok('scheda: in archivio vanno le date corrette', j(b.letture) === j([{ started: `${Y - 1}-03-05`, finished: `${Y - 1}-04-10` }]) && b.started === iso(), j(b));

  await scheda(p, 'r2'); await p.locator('.seg [data-v=in-lettura]').click(); await data('#f-started', `${Y}-01-01`); await p.locator('.seg [data-v=letto]').click(); await salva(p); b = await libro(p, 'r2');
  ok('scheda: avanti, inizio a mano e indietro, la data di fine non si perde', b.finished === `${Y - 1}-05-20` && b.status === 'letto' && !b.letture, j(b));
  // Inizio nuovo scritto prima di toccare «In lettura»: la fine che l'app sposta da sola non è una correzione
  for (const [id, quando, inizio, attese] of [['r3', 'cinque giorni fa', iso(-5), 3], ['r5', 'un mese fa', iso(-30), 1], ['r6', 'libro senza date', iso(-5), 1]]) {
    const prima = await libro(p, id); await scheda(p, id); await data('#f-started', inizio); await p.locator('.seg [data-v=in-lettura]').click(); await salva(p); await finche(p, id, "b.status === 'in-lettura'"); b = await libro(p, id);
    const u = (b.letture || []).slice(-1)[0] || {};
    ok(`scheda: nuovo inizio e poi In lettura (${quando}), la lettura di prima resta`, b.started === inizio && b.letture?.length === attese && u.finished === prima.finished && !b.page, j(b));
  }
  await scheda(p, 'r7'); await p.fill('#f-year', '18'); await p.locator('.seg [data-v=in-lettura]').click(); await salva(p); b = await libro(p, 'r7');
  ok('scheda: un anno scritto a metà non rovina quello di prima', j(b.letture) === j([{ finishedYear: 2019 }]), j(b));
  ok('stress: nessun errore in console', !p.errs.length, p.errs.join(' / '));
  await p.close2();

  // «Aggiorna i libri già presenti» con un file fatto prima della rilettura
  const q = await newPage(browser), rr = { ...LIBRI[0], status: 'in-lettura', started: iso(), page: 40, letture: [{ started: LIBRI[0].started, finished: LIBRI[0].finished }] }; delete rr.finished;
  await metti(q, [rr, LIBRI[1]]); await importa(q, [{ ...LIBRI[0], rating: 2 }], true); b = await libro(q, 'r1');
  ok('import «aggiorna» con un backup di prima: niente lettura doppia, la rilettura resta', b.status === 'in-lettura' && b.letture.length === 1 && b.page === 40 && b.rating === 2, j(b));
  await q.close2();

  // Dorso stretto con la foto
  const w = await newPage(browser), foto = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
  await metti(w, [{ ...LIBRI[2], spine: 1, spineRatio: 0.05, letture: Array(11).fill({ finishedYear: 2001 }) }], { 'libreria-spine-r3': foto });
  const m = await w.evaluate(() => { const s = document.querySelector('#main .spine.photo'), v = s.querySelector('.volte'), a = s.getBoundingClientRect(), r = document.createRange(); r.selectNodeContents(v); const t = r.getBoundingClientRect(); return [a.width, t.left - a.left, a.right - t.right]; });
  ok('dorso con foto da 16 px: «12×» si legge intero', m[1] >= -0.5 && m[2] >= -0.5, j(m));
  await w.close2();
}

// v117.2: anche l'ultima lettura si può togliere (chiesto da Diego dopo la prova)
async function togliere(browser) {
  const p = await newPage(browser), data = (id, v) => p.locator(id).evaluate((el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }, v);
  const due = { ...LIBRI[0], started: iso(-9), finished: iso(-2), letture: [{ started: `${Y - 1}-03-01`, finished: `${Y - 1}-03-20` }] };
  await metti(p, [due, { ...due, id: 't2', title: 'Senza data prima', letture: [{}] }, { ...due, id: 't3', title: 'Solo anno prima', letture: [{ finishedYear: 2019 }] }, { ...due, id: 't4', title: 'Quarto', status: 'in-lettura', finished: undefined, page: 30 }, LIBRI[1]]);
  const righe = () => p.locator('#f-volte li').allInnerTexts(), togli = i => p.locator('#f-volte button').nth(i);
  await scheda(p, 'r1');
  ok('togliere: l\'elenco ha tutte le letture, l\'ultima in cima, ognuna con «Togli»', (await righe()).length === 2 && /^La 2ª/.test((await righe())[0]) && /^La prima/.test((await righe())[1]) && (await p.locator('#f-volte button').allInnerTexts()).every(t => t === 'Togli') && await p.locator('#f-volte button').count() === 2, j(await righe()));
  ok('togliere: pulsanti da 44 px', (await p.locator('#f-volte button').evaluateAll(l => l.map(b => { const r = b.getBoundingClientRect(); return Math.min(r.width, r.height); }))).every(x => x >= 43.9));
  await data('#f-finished', iso(-1));
  ok('togliere: l\'elenco segue la data corretta sopra', /9 giorni/.test((await righe())[0]), j(await righe()));
  await togli(0).click();
  ok('togliere l\'ultima: torna attuale quella di prima, con le sue date', await p.inputValue('#f-started') === `${Y - 1}-03-01` && await p.inputValue('#f-finished') === `${Y - 1}-03-20` && !(await righe()).length && await p.inputValue('#f-status') === 'letto');
  ok('togliere: dice che si conferma con Salva', /Salva/.test(await volte(p)) && await p.locator('#f-volte [role=status]').count() === 1, await volte(p));
  await p.locator('#s-close').click(); await p.waitForTimeout(250); await p.locator('.unsaved [data-u=drop]').click(); await p.waitForTimeout(250);
  ok('togliere e scartare: non cambia nulla', (await libro(p, 'r1')).letture.length === 1 && (await libro(p, 'r1')).finished === iso(-2));
  await scheda(p, 'r1'); await togli(0).click(); await salva(p); await finche(p, 'r1', '!b.letture'); let b = await libro(p, 'r1');
  ok('togliere e salvare: una lettura sola, quella giusta, e niente «2×»', !b.letture && b.status === 'letto' && b.finished === `${Y - 1}-03-20` && b.started === `${Y - 1}-03-01` && b.page === 503 && await p.locator('#main [data-id=r1] .volte').count() === 0, j(b));
  await scheda(p, 't2'); await togli(0).click(); await salva(p); await finche(p, 't2', '!b.letture'); b = await libro(p, 't2');
  ok('togliere l\'ultima, quella prima senza date: resta Letto senza date inventate', b.status === 'letto' && !b.finished && !b.started && !b.finishedYear && !b.finishedAuto, j(b));
  await scheda(p, 't3'); await togli(0).click(); await salva(p); await finche(p, 't3', '!b.letture'); b = await libro(p, 't3');
  ok('togliere l\'ultima, quella prima con solo l\'anno: resta l\'anno', b.finishedYear === 2019 && !b.finished && !b.started, j(b));
  await scheda(p, 't4');
  ok('togliere durante una rilettura: solo le letture finite', (await righe()).length === 1 && await p.locator('#f-volte button').count() === 1);
  await p.locator('.seg [data-v=letto]').click(); await togli(0).click(); await p.locator('.seg [data-v=in-lettura]').click();
  ok('togliere, poi In lettura: la lettura rimasta non si perde', /Già letto una volta/.test(await volte(p)), await volte(p));
  await salva(p); b = await libro(p, 't4');
  ok('…e resta anche salvata', b.status === 'in-lettura' && b.letture?.length === 1 && b.letture[0].finished === `${Y - 1}-03-20` && b.started === iso(), j(b));
  ok('togliere: nessun errore in console', !p.errs.length, p.errs.join(' / '));
  await p.close2();
}

async function statistiche(browser) {
  const p = await newPage(browser);
  await metti(p, LIBRI);
  await p.locator('#dock [data-view=stats]').click(); await p.waitForSelector('.stats-lede');
  const t = await p.locator('.stats-lede').innerText();
  ok('Statistiche: la frase dice libri e riletture', /3 libri/.test(t) && /2 riletture/.test(t), t);
  await p.locator('#ys-more').click(); await p.waitForTimeout(200);
  ok('Statistiche: il libro è sulla mensola di ogni anno in cui l\'hai letto', await p.locator('.ys[data-year="2001"] [data-id=r3]').count() === 1 && await p.locator('.ys[data-year="2010"] [data-id=r3]').count() === 1 && await p.locator(`.ys[data-year="${Y}"] [data-id=r3]`).count() === 1);
  await p.locator('.ys[data-year="2010"] [data-id=r3]').click(); await p.waitForSelector('#f-period');
  ok('Statistiche: da una vecchia mensola si apre la scheda vera', /Letto 3 volte/.test(await volte(p)));
  await p.fill('#f-notes', 'x'); await salva(p);
  ok('Statistiche: dopo Salva il fuoco torna sul dorso dell\'anno toccato', await p.evaluate(() => document.activeElement.closest('section.ys')?.dataset.year) === '2010');
  ok('Statistiche: nessun errore in console', !p.errs.length, p.errs.join(' / '));
  await p.close2();
}

async function misure(browser) {
  await Promise.all([[320, 568, false], [360, 780, true], [390, 844, false], [1366, 860, false]].map(async ([w, h, dark]) => {
    const p = await newPage(browser, { width: w, height: h, dark });
    await metti(p, LIBRI);
    const so = await p.evaluate(() => { const s = document.querySelector('#main [data-id=r3]'), v = s.querySelector('.volte').getBoundingClientRect(), t = s.querySelector('.t').getBoundingClientRect(), r = s.getBoundingClientRect(); return { copre: v.bottom > t.top + 0.5, fuori: v.left < r.left - 0.5 || v.right > r.right + 0.5 }; });
    ok(`${w}x${h} ${dark ? 'scuro' : 'chiaro'}: «3×» non copre il titolo e sta nel dorso`, !so.copre && !so.fuori, j(so));
    ok(`${w}x${h}: il cognome sul dorso ha il colore del titolo`, await p.evaluate(() => { const c = q => getComputedStyle(document.querySelector('#main [data-id=r1] ' + q)).color; return c('.au') === c('.t'); }));
    await p.locator('.viewsw:visible [data-mode=copertine]').first().click(); await p.waitForSelector('#main .card[data-id=r3]');
    const cop = await p.evaluate(() => { const c = document.querySelector('#main .card[data-id=r3]'), v = c.querySelector('.volte').getBoundingClientRect(), k = c.querySelector('.cover').getBoundingClientRect(), s = c.querySelector('.stars').getBoundingClientRect(), r = c.getBoundingClientRect(); return { sotto: v.top >= k.bottom, accanto: v.left >= s.right && v.right <= r.right }; });
    ok(`${w}x${h}: in Copertine «3×» sta accanto alle stelle`, cop.sotto && cop.accanto, j(cop));
    await scheda(p, 'r3');
    ok(`${w}x${h}: scheda senza scorrimento orizzontale`, await p.evaluate(() => { const s = document.querySelector('.sheet'); return s.scrollWidth <= s.clientWidth && document.documentElement.scrollWidth <= innerWidth; }) && !p.errs.length, p.errs.join());
    await p.close2();
  }));
}

async function cloudEBackup(browser) {
  resetCloud(); const now = Date.now();
  LIBRI.forEach(b => { const { id, ...d } = b; putDoc('users/u1/books/' + id, { ...d, updated: now, hasSpine: false, deleted: false }); });
  const dev = async () => { const p = await newPage(browser, { init: { fn: () => localStorage.setItem('fake-name', 'Prova') } }); await p.goto(APP + '/'); await p.waitForTimeout(300);
    await p.locator('.dock .more').click(); await p.locator('[data-m=sync]').click(); await p.waitForFunction(() => !document.querySelector('#sy-google').disabled, null, { timeout: 15000 }); await p.locator('#sy-google').click(); await wait(async () => (await localBooks(p)).length === 3, 15000).catch(() => {}); await p.waitForTimeout(300); return p; };
  const A = await dev(), B = await dev();
  ok('cloud: le letture arrivano sul dispositivo', j((await libro(B, 'r3')).letture) === j(LIBRI[2].letture), j(await libro(B, 'r3')));
  await menu(A, 'r1'); await A.locator('.quick [data-st=in-lettura]').click();
  await wait(async () => (await libro(B, 'r1'))?.status === 'in-lettura', 8000).catch(() => {});
  const b = await libro(B, 'r1');
  ok('cloud: la rilettura arriva sull\'altro dispositivo con la lettura di prima', b.status === 'in-lettura' && b.letture?.[0]?.finished === `${Y - 1}-03-20`, j(b));
  const doc = (await (await fetch(API + '/doc?path=' + encodeURIComponent('users/u1/books/r1'))).json()).data;
  ok('cloud: nel documento ci sono le letture', doc.letture?.length === 1, j(doc));
  await scheda(A, 'r3'); await A.locator('#f-volte button').last().click(); await salva(A);
  await wait(async () => (await libro(B, 'r3'))?.letture?.length === 1, 8000).catch(() => {});
  ok('cloud: tolta una lettura, l\'altro dispositivo aggiorna libro e numero', (await libro(B, 'r3')).letture.length === 1 && await B.locator('#main [data-id=r3] .volte').innerText() === '2×');
  // Un dispositivo che ha ricevuto il libro con la versione di prima, senza `letture`, e poi si aggiorna
  const nudo = await localBooks(B); nudo.forEach(x => delete x.letture);
  await B.evaluate(b => localStorage.setItem('libreria-diego-v1', JSON.stringify(b)), nudo); await B.reload();
  await wait(async () => (await libro(B, 'r3'))?.letture?.length === 1, 8000).catch(() => {});
  ok('cloud: chi aveva la versione vecchia ritrova le letture dopo l\'aggiornamento', (await libro(B, 'r3')).letture?.length === 1 && (await libro(B, 'r1')).letture?.length === 1, j(await libro(B, 'r3')));
  ok('cloud: nessun errore in console', !A.errs.length && !B.errs.length, [...A.errs, ...B.errs].join(' / '));
  await A.close2(); await B.close2();

  const p = await newPage(browser); await metti(p, [LIBRI[1]]);
  await importa(p, LIBRI); const r3 = (await localBooks(p)).find(x => x.title === 'Riletto');
  ok('backup: le letture tornano', j(r3.letture) === j(LIBRI[2].letture), j(r3));
  await importa(p, [{ title: 'Riletto', author: 'C', isbn: '9788804668237' }], true);
  ok('import «aggiorna»: un file senza letture non le toglie', (await localBooks(p)).find(x => x.title === 'Riletto').letture?.length === 2);
  await p.close2();
}

export default async function run({ browser }) {
  try { pure(); } catch (e) { ok('riletture: funzioni pure', false, e.message); }
  await Promise.all([gesti, dallaScheda, togliere, stress, statistiche, misure, cloudEBackup].map(f => f(browser))); // ognuno con le sue pagine; solo l'ultimo usa il cloud
}
