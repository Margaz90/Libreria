// «Ce l'ho già?» (v120): in «Nuovo libro» l'app dice subito se il libro è già in libreria, anche senza rete.
import { APP, ok, newPage, localBooks } from './lib.mjs';
import { caricaRegole } from './regole.mjs';

const j = JSON.stringify;
function pure() {
  const { R } = caricaRegole(), G = R.ceLHoGia, D = R.doveSta;
  const B = [
    { id: 'u', title: 'Underworld', author: 'Don DeLillo', isbn: '9788806219215', status: 'letto', finished: '2025-04-03', rating: 4 },
    { id: 'd', title: 'Oltre le dune', author: 'Hugh Howey', status: 'da-leggere' },
    { id: 'w', title: 'Il barone rampante', author: 'Italo Calvino', isbn: '8804668237', status: 'desiderato' },
    { id: 'x', title: 'Senza autore', author: '', status: 'da-leggere' },
  ];
  const g = c => { const r = G(B, c); return r && [r.libro.id, r.certo]; };
  ok('gia: stesso ISBN, anche con i trattini', j(g({ isbn: '978-88-06-21921-5' })) === '["u",true]', j(g({ isbn: '978-88-06-21921-5' })));
  ok('gia: ISBN a 10 e a 13 cifre valgono uguale', j(g({ isbn: R.isbn10From13('9788806219215') })) === '["u",true]' && j(g({ isbn: R.isbn13From10('8804668237') })) === '["w",true]');
  ok('gia: stesso titolo e autore, altro ISBN: certo', j(g({ title: 'underworld', author: 'Don DeLillo', isbn: '9780000000002' })) === '["u",true]');
  ok('gia: altra edizione: forse', j(g({ title: 'Across the sand. Oltre le dune', author: 'Hugh Howey' })) === '["d",false]');
  ok('gia: il certo vince sul forse', (() => { const r = G([{ id: '1', title: 'Underworld. Romanzo', author: 'DeLillo' }, B[0]], { title: 'Underworld', author: 'DeLillo', isbn: B[0].isbn }); return r.libro.id === 'u' && r.certo; })());
  ok('gia: il libro posseduto vince sul desiderato', G([{ ...B[0], id: '1', status: 'desiderato' }, B[0]], { isbn: B[0].isbn }).libro.id === 'u');
  ok('gia: stesso titolo, altro autore: no', g({ title: 'Underworld', author: 'Mario Rossi' }) === null);
  ok('gia: niente dati o ISBN sconosciuto: no', g({}) === null && g({ title: '', author: '' }) === null && g({ isbn: '9780000000002' }) === null && G([], { isbn: '9788806219215' }) === null);
  const t = q => { const r = R.giaPerTesto(B, q); return r && r.id; };
  ok('gia, testo: titolo, titolo e autore, autore e titolo', t('underworld') === 'u' && t('Underworld DeLillo') === 'u' && t('calvino il barone rampante') === 'w', j([t('underworld'), t('Underworld DeLillo'), t('calvino il barone rampante')]));
  ok('gia, testo: solo autore, altre parole o titolo in parte: no', t('DeLillo') === null && t('Underworld guida') === null && t('barone') === null && t('') === null);
  ok('dove sta: letto', D(B[0]) === 'Letto ad aprile 2025' && D({ status: 'letto', finished: '2025-03-01' }) === 'Letto a marzo 2025' && D({ status: 'letto', finishedYear: 2024 }) === 'Letto nel 2024' && D({ status: 'letto' }) === 'Letto', D(B[0]));
  ok('dove sta: riletto', D({ status: 'letto', finished: '2025-10-01', letture: [{ finishedYear: 2020 }] }) === 'Letto 2 volte, l\'ultima a ottobre 2025');
  ok('dove sta: gli altri stati', D({ status: 'in-lettura', page: 50, pages: 740 }) === 'In lettura, a pag. 50 di 740' && D({ status: 'in-lettura' }) === 'In lettura' && D(B[1]) === 'Tra i Da leggere' && D({ status: 'interrotto', page: 9, stopped: '2026-05-08' }) === 'Interrotto l\'8 maggio 2026 a pag. 9');
}

const Y = new Date().getFullYear();
const LIBRI = [
  { id: 'u', title: 'Underworld', author: 'Don DeLillo', isbn: '9788806219215', status: 'letto', finished: `${Y - 1}-03-20`, rating: 4, pages: 882, added: 1, updated: 1 },
  { id: 'd', title: 'Oltre le dune', author: 'Hugh Howey', status: 'da-leggere', added: 2, updated: 1 },
  { id: 'w', title: 'Il <b>barone</b> rampante', author: 'Italo Calvino', isbn: '8804668237', status: 'desiderato', added: 3, updated: 1 },
];
const vol = (title, author, isbn) => ({ volumeInfo: { title, authors: [author], publishedDate: '2019', pageCount: 300, language: 'it', industryIdentifiers: [{ type: 'ISBN_13', identifier: isbn }] } });
async function apri(browser, google, opts = {}) {
  const p = await newPage(browser, { external: 'allow', ...opts });
  await p.route(/query\.wikidata\.org/, r => r.fulfill({ status: 200, contentType: 'application/sparql-results+json', body: j({ results: { bindings: [] } }) }));
  await p.route(/www\.googleapis\.com\/books/, async r => { await new Promise(s => setTimeout(s, 250)); r.fulfill({ status: 200, contentType: 'application/json', body: j(google(decodeURIComponent(r.request().url()))) }).catch(() => {}); });
  await p.route(/www\.wikidata\.org/, r => r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: '{"search":[]}' }));
  await p.route(/openlibrary\.org/, r => r.fulfill({ status: 200, contentType: 'application/json', body: j({ docs: [] }) }));
  await p.route(/itunes\.apple\.com/, r => { const cb = new URL(r.request().url()).searchParams.get('callback'); r.fulfill({ status: 200, contentType: 'application/javascript', body: `${cb}({"results":[]})` }); });
  await p.goto(APP + '/'); await p.evaluate(b => localStorage.setItem('libreria-diego-v1', JSON.stringify(b)), LIBRI); await p.reload(); await p.waitForSelector('#main [data-id]');
  return p;
}
const nuovo = async p => { await p.locator('.dock .add').first().click(); await p.waitForSelector('#s-q'); await p.waitForTimeout(150); };
const scrivi = async (p, q) => { await p.fill('#s-q', q); await p.locator('#s-q').press('Enter'); };
const finito = async p => { await p.waitForFunction(() => !/^Cerco/.test(document.querySelector('#s-status').textContent), null, { timeout: 25000 }); await p.waitForTimeout(100); };
const avviso = p => p.locator('#s-gia').innerText().then(t => t.replace(/\s+/g, ' ').trim());

async function inRete(browser) {
  const p = await apri(browser, u => /9788806219215/.test(u) ? { items: [vol('Underworld', 'Don DeLillo', '9788806219215')] }
    : /9788833310000/.test(u) ? { items: [vol('Across the sand. Oltre le dune', 'Hugh Howey', '9788833310000')] }
    : /isbn/.test(u) ? { totalItems: 0 } : { items: [vol('Libro nuovo', 'Anna Verdi', '9788811111115'), vol('Underworld', 'Don DeLillo', '9788806219215')] });
  await nuovo(p); ok('all\'apertura: nessun avviso', await avviso(p) === '');
  await scrivi(p, '9788806219215'); await p.waitForTimeout(80);
  const subito = await p.evaluate(() => [document.querySelector('#s-gia').textContent, document.querySelector('#s-status').textContent]);
  ok('codice già in libreria: avviso subito, prima delle fonti', /Ce l'hai già/.test(subito[0]) && /^Cerco/.test(subito[1]), j(subito));
  await finito(p); const a = await avviso(p);
  ok('avviso: titolo, quando l\'hai letto, stelle', /^Ce l'hai già «Underworld»/.test(a) && a.includes(`Letto a marzo ${Y - 1}`) && /★★★★/.test(a) && /Apri la scheda$/.test(a), a);
  ok('avviso: stelle lette come parole', await p.locator('#s-gia [role=img]').getAttribute('aria-label') === '4 stelle' && await p.locator('#s-gia').getAttribute('role') === 'status');
  ok('risultato: etichetta «Ce l\'hai già»', /Ce l'hai già/.test(await p.locator('#s-results .result').first().innerText()));
  const h = await p.locator('#s-gia button').boundingBox(); ok('«Apri la scheda» alto almeno 44 px', h.height >= 44, j(h));
  if (process.env.SHOT) await p.screenshot({ path: `${process.env.SHOT}/gia-390.png` });
  await p.locator('#s-gia button').click(); await p.waitForSelector('#f-period');
  ok('«Apri la scheda»: si apre quel libro', await p.locator('#d-title').inputValue() === 'Underworld');
  await p.keyboard.press('Escape'); await p.waitForTimeout(350);

  await nuovo(p); await scrivi(p, '9788833310000'); await finito(p); const f = await avviso(p);
  ok('altra edizione: «Forse ce l\'hai già» con il titolo che hai', /^Forse ce l'hai già «Oltre le dune»/.test(f) && /Tra i Da leggere/.test(f), f);
  if (process.env.SHOT) await p.screenshot({ path: `${process.env.SHOT}/forse-390.png` });
  await p.locator('#s-results .result').first().click(); await p.waitForTimeout(150);
  ok('scelto il risultato: l\'avviso resta', /Oltre le dune/.test(await avviso(p)));
  await p.locator('#a-save').click(); await p.waitForTimeout(700);
  ok('si può aggiungere lo stesso', (await localBooks(p)).some(b => b.isbn === '9788833310000' && b.title.startsWith('Across')));

  await nuovo(p); await scrivi(p, 'qualcosa di verdi'); await finito(p);
  const r = await p.locator('#s-results .result').allInnerTexts();
  ok('ricerca per titolo: etichetta solo sul libro che hai, nessun avviso', r.length === 2 && r.filter(x => /hai già/.test(x)).length === 1 && /Underworld/.test(r.find(x => /hai già/.test(x))) && await avviso(p) === '', j(r));
  await p.locator('#s-results .result', { hasText: 'Underworld' }).click(); await p.waitForTimeout(150);
  ok('scelto un libro che hai: avviso', /^Ce l'hai già/.test(await avviso(p)));
  await scrivi(p, 'altro'); await p.waitForTimeout(60);
  ok('nuova ricerca: l\'avviso vecchio sparisce', await avviso(p) === '');
  await finito(p); await p.locator('#s-results .result', { hasText: 'Libro nuovo' }).click(); await p.waitForTimeout(150);
  ok('libro nuovo: nessun avviso', await avviso(p) === '');
  await p.locator('#a-save').click(); await p.waitForTimeout(700);

  await p.locator('#main [data-id=u]').first().click(); await p.waitForSelector('#f-period');
  ok('dentro la scheda di un libro: nessun controllo', await p.locator('#s-gia').count() === 0);
  ok('nessun errore in console', !p.errs.length, j(p.errs));
  await p.close2();
}

async function senzaRete(browser) {
  const p = await apri(browser, () => ({ totalItems: 0 }));
  await nuovo(p); await p.context().setOffline(true);
  await scrivi(p, '978 88 06 219215'); await p.waitForTimeout(150);
  ok('senza rete: il codice che hai viene riconosciuto', /^Ce l'hai già «Underworld»/.test(await avviso(p)), await avviso(p));
  await scrivi(p, '9788804668237'); await p.waitForTimeout(150);
  ok('senza rete: desiderato, con il titolo scritto come testo', /^È nella lista dei desideri «Il <b>barone<\/b> rampante»/.test(await avviso(p)), await avviso(p));
  await scrivi(p, 'underworld'); await p.waitForTimeout(150);
  ok('senza rete: titolo scritto a mano, forse', /^Forse ce l'hai già/.test(await avviso(p)));
  await scrivi(p, '9788811111115'); await p.waitForTimeout(150); const s = await p.locator('#s-status').innerText();
  ok('senza rete, codice sconosciuto: nessuna certezza falsa', await avviso(p) === '' && /offline/i.test(s) && /non trovo questo codice/i.test(s) && /edizione/.test(s), s);
  await p.context().setOffline(false); await p.close2();
}

async function misure(browser) {
  for (const o of [{ width: 320, height: 568 }, { width: 360, height: 780, dark: true }, { width: 1366, height: 860 }]) {
    const p = await apri(browser, () => ({ items: [vol('Underworld', 'Don DeLillo', '9788806219215')] }), o);
    await p.keyboard.press('Escape'); await p.evaluate(() => [...document.querySelectorAll('.dock .add, [data-act=add], .side .add')].find(x => x.offsetParent)?.click()); 
    if (!await p.locator('#s-q').count()) await p.keyboard.press('n');
    await p.waitForSelector('#s-q'); await scrivi(p, '9788806219215'); await finito(p);
    const largo = await p.evaluate(() => { const s = document.querySelector('.sheet'), g = document.querySelector('#s-gia').getBoundingClientRect(), r = s.getBoundingClientRect(); return [document.documentElement.scrollWidth <= innerWidth, s.scrollWidth <= s.clientWidth, g.height > 0 && g.right <= r.right + 0.5]; });
    ok(`${o.width} px: l'avviso ci sta`, largo.every(Boolean), j(largo));
    if (process.env.SHOT) await p.screenshot({ path: `${process.env.SHOT}/gia-${o.width}.png` });
    await p.close2();
  }
}

export default async function ({ browser }) {
  pure();
  for (const f of [inRete, senzaRete, misure]) try { await f(browser); } catch (e) { ok(`celho: ${f.name}`, false, e.message.split('\n')[0]); }
}
