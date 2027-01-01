// «Elenco in Excel» (v120): un .xlsx vero, scritto dall'app, che si ricarica uguale.
import fs from 'node:fs';
import { APP, ok, newPage, localBooks, libri108 } from './lib.mjs';
import { caricaRegole } from './regole.mjs';

const j = JSON.stringify;
const LIBRI = [
  { title: 'Il nome della rosa', author: 'Umberto Eco', status: 'letto', rating: 5, started: '2025-01-06', finished: '2025-02-03', pages: 503, year: 1980, genre: 'Giallo storico', isbn: '9788845292613', notes: 'Prima riga\nseconda & <b>"terza"</b> 😀', quote: '=1+1' },
  { title: 'Così è _x0041_', author: 'Anna Verdi', status: 'letto', rating: 3, finishedYear: 2019, series: 'Saga', seriesNo: '0.5' },
  { title: 'A metà', author: 'B C', status: 'interrotto', started: '2026-01-01', stopped: '2026-02-08', pages: 740 },
  { title: 'In corso', author: 'D E', status: 'in-lettura', started: '2026-03-01' },
  { title: 'Antico', author: 'F G', status: 'letto', started: '1901-05-04', finished: '1905-06-07', year: -400 },
  { title: 'Un desiderio', author: 'H I', status: 'desiderato', isbn: '880621921X' },
  { title: 'In pila', author: '', status: 'da-leggere' },
];
const COL = ['Titolo', 'Autore', 'Stato', 'Voto', 'Data di inizio', 'Data di fine', 'Anno di lettura', 'Pagine', 'Anno di pubblicazione', 'Genere', 'ISBN', 'Serie', 'Numero nella serie', 'Note', 'Citazione', 'Data di interruzione'];
const ord = b => j(Object.entries(b).sort());

async function pure() {
  const { R } = caricaRegole();
  const u8 = R.creaXlsx(R.righeElenco(LIBRI.map(b => ({ ...b, rating: b.rating || 0, id: 'x', synopsis: 'TRAMA' })))), files = await R.leggiZip(u8), x = R.righeXlsx(files), t = R.libriDaTabella(x.righe, { ...x, seriali: true });
  ok('excel: colonne del modello più «Data di interruzione»', j(x.righe[0]) === j(COL), j(x.righe[0]));
  const per = new Map(t.libri.map(b => [b.title, b]));
  for (const b of LIBRI) ok(`excel: «${b.title}» torna uguale`, per.has(b.title) && ord(Object.fromEntries(Object.entries(per.get(b.title)).filter(([, v]) => v !== ''))) === ord(Object.fromEntries(Object.entries(b).filter(([, v]) => v !== ''))), j(per.get(b.title)));
  ok('excel: nessun avviso ricaricandolo', t.avvisi.length === 0 && t.libri.length === LIBRI.length, j(t.avvisi));
  const foglio = new TextDecoder().decode(files.get('xl/worksheets/sheet1.xml'));
  ok('excel: date, voti e pagine sono numeri, ISBN e testi no, nessuna formula', /<c r="D\d" [^>]*><v>5<\/v>/.test(foglio.replace(/<c r="D(\d)"><v>/g, '<c r="D$1" ><v>')) && /<c r="E\d+" s="2"><v>45663<\/v>/.test(foglio) && /t="inlineStr"><is><t[^>]*>9788845292613/.test(foglio) && !/<f>/.test(foglio) && !/TRAMA/.test(foglio));
  ok('excel: titoli fermi e filtri', /state="frozen"/.test(foglio) && /<autoFilter ref="A1:P8"\/>/.test(foglio), foglio.slice(0, 400));
  const str = R.creaXlsx(R.righeElenco([{ title: 'a\u0000\u0008b\uFFFF\uD800c', author: 'x', status: 'letto', notes: 'n'.repeat(40000) }])), y = R.righeXlsx(await R.leggiZip(str)).righe[1];
  ok('excel: caratteri vietati tolti e note oltre il limite di Excel accorciate', /^abc$/.test(y[0]) && y[13].length === 32767, j([y[0], y[13].length]));
  ok('excel: in ordine di autore e titolo', R.righeElenco([{ title: 'B', author: 'Zeta' }, { title: 'Z', author: 'Àlfa' }, { title: 'A', author: 'Alfa' }]).slice(1).map(r => r[0]).join('') === 'AZB');
}

async function dalBackup(browser) {
  const p = await newPage(browser), N = libri108();
  await p.goto(APP + '/'); await p.evaluate(b => localStorage.setItem('libreria-diego-v1', JSON.stringify(b)), N.map((b, i) => ({ id: 'n' + i, added: i + 1, updated: 1, ...b }))); await p.reload(); await p.waitForSelector('#main [data-id]');
  const apri = async () => { await p.locator('[data-act=more], #btn-more, .dock button').last().click(); await p.locator('[data-m=backup]').click(); await p.waitForSelector('#i-export'); await p.waitForTimeout(400); };
  await apri();
  ok('Backup: «Elenco in Excel» sotto il backup, con cosa manca', await p.locator('#i-excel').isVisible() && /non sostituisce il backup/i.test(await p.locator('.sheet').innerText()) && await p.evaluate(() => !!(document.querySelector('#i-export').compareDocumentPosition(document.querySelector('#i-excel')) & 4)));
  const l = await p.evaluate(() => { const s = document.querySelector('.sheet'); return s.scrollWidth <= s.clientWidth && document.querySelector('#i-excel').getBoundingClientRect().height >= 44; }); ok('Backup: pulsante da 44 px, niente scorrimento di lato', l);
  if (process.env.SHOT) await p.screenshot({ path: `${process.env.SHOT}/backup-390.png` });
  const [d] = await Promise.all([p.waitForEvent('download'), p.locator('#i-excel').click()]);
  const f = await d.path(), dati = fs.readFileSync(f);
  ok('file .xlsx scaricato, con la data nel nome', /^mylibrary-\d{4}-\d\d-\d\d\.xlsx$/.test(d.suggestedFilename()) && dati.subarray(0, 2).toString() === 'PK', d.suggestedFilename());
  if (process.env.SHOT) fs.writeFileSync(`${process.env.SHOT}/elenco.xlsx`, dati);
  ok('l\'elenco non vale come backup', !(await p.evaluate(() => JSON.parse(localStorage.getItem('libreria-settings') || '{}').lastBackup)) && /Elenco scaricato/.test(await p.locator('#i-status').innerText()));
  const prima = await localBooks(p);
  await p.evaluate(() => localStorage.setItem('libreria-diego-v1', '[]')); await p.reload(); await p.waitForTimeout(400);
  await p.locator('.dock button').last().click(); await p.locator('[data-m=import], [data-m=carica]').first().click(); await p.waitForSelector('#i-file', { state: 'attached' });
  await p.setInputFiles('#i-file', { name: 'e.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: dati });
  await p.waitForFunction(() => !document.querySelector('#i-go').disabled, null, { timeout: 5000 }); await p.locator('#i-go').click(); await p.waitForTimeout(1200);
  const dopo = await localBooks(p), K = ['title', 'author', 'status', 'rating', 'started', 'finished', 'finishedYear', 'pages', 'year', 'genre', 'isbn', 'series', 'seriesNo', 'notes'];
  const s = a => j(a.map(b => K.map(k => b[k] || '')).sort((x, y) => j(x) < j(y) ? -1 : 1));
  ok('108 libri esportati e ricaricati: uguali', dopo.length === prima.length && s(dopo) === s(prima), `${prima.length} ${dopo.length}`);
  await p.close2();
}

export default async function ({ browser }) {
  for (const f of [pure, dalBackup]) try { await f(browser); } catch (e) { ok(`excel: ${f.name}`, false, e.message.split('\n')[0]); }
}
