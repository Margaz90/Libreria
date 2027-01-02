// Libro in 3D (v122, secondo passo): il libro in lettura col segnalibro al punto giusto, e il libro della scheda col dorso.
import { APP, ok, newPage } from './lib.mjs';

const img = c => `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="300"><rect width="200" height="300" fill="${c}"/></svg>`;
const COVER = { gialla: '#FFD21F', nera: '#101010', bianca: '#FFFFFF' };
const DORSO = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const cop = k => `https://covers.openlibrary.org/b/id/${k}-L.jpg`;
const libro = (id, x = {}) => ({ id, title: 'Libro ' + id, author: 'Anna Rossi', pages: 400, status: 'in-lettura', rating: 0, started: '2025-03-01', page: 100, added: 1e12, updated: 1e12, isbn: '', ...x });
async function apri(browser, libri, o = {}) {
  const p = await newPage(browser, o);
  await p.route(/covers\.openlibrary\.org\/b\/id\//, r => { const k = /id\/(\w+)/.exec(r.request().url())[1]; return COVER[k] ? r.fulfill({ contentType: 'image/svg+xml', body: img(COVER[k]) }) : r.abort(); });
  await p.goto(APP + '/'); await p.evaluate(l => { localStorage.setItem('libreria-diego-v1', JSON.stringify(l)); }, libri);
  await p.evaluate(d => localStorage.setItem('libreria-spine-foto', d), DORSO);
  await p.reload(); await p.waitForSelector('#main .row, #hero .rcard'); await p.waitForTimeout(500); return p;
}
const carta = id => `#hero .rcard:has([data-page="${id}"])`;
// dove cade il segnalibro nello spessore delle pagine, in percentuale
const segno = (p, id) => p.evaluate(s => { const b = document.querySelector(s + ' .b3 .pg b'); return b ? 100 * parseFloat(getComputedStyle(b).left) / parseFloat(getComputedStyle(b.parentElement).width) : null; }, carta(id));
const spessore = (p, id) => p.evaluate(s => document.querySelector(s + ' .b3 .pg')?.clientWidth || 0, carta(id));

async function hero(browser) {
  const p = await apri(browser, [libro('a', { cover: cop('gialla') })]);
  ok('in lettura: il libro è in 3D e si apre ancora toccandolo', await p.locator(carta('a') + ' .rcover .b3 .cover').count() === 1);
  ok('segnalibro al 25%', Math.abs(await segno(p, 'a') - 25) <= 2, String(await segno(p, 'a')));
  await p.locator(carta('a') + ' input[type=range]').evaluate(r => { r.value = 300; r.dispatchEvent(new Event('input', { bubbles: true })); });
  ok('trascinando il cursore il segnalibro lo segue', Math.abs(await segno(p, 'a') - 75) <= 2, String(await segno(p, 'a')));
  await p.locator(carta('a') + ' input[type=range]').evaluate(r => { r.value = 100; r.dispatchEvent(new Event('input', { bubbles: true })); });
  await p.locator(carta('a') + ' [data-add]').first().click(); await p.waitForTimeout(900); // il salvataggio sul dispositivo è rimandato di poco
  const dopo = await p.evaluate(() => JSON.parse(localStorage.getItem('libreria-diego-v1'))[0].page);
  ok('dopo «+10» il segnalibro è alla pagina nuova', dopo === 110 && Math.abs(await segno(p, 'a') - 27.5) <= 2, `${dopo} ${await segno(p, 'a')}`);
  ok('VoiceOver: sul libro solo «Apri …»', await p.locator(carta('a') + ' .rcover').getAttribute('aria-label') === 'Apri Libro a');
  await p.locator(carta('a') + ' .rcover').click(); await p.waitForSelector('.sheet.book');
  ok('toccando il libro si apre la scheda', /Libro a/.test(await p.locator('.sheet h2').innerText()));
  ok('hero: nessun errore in console', !p.errs.length, p.errs.join(' / '));
  await p.close2();
}
async function casi(browser) {
  const p = await apri(browser, [libro('sottile', { pages: 120, page: 60 }), libro('grosso', { pages: 1000, page: 1000 }), libro('inizio', { page: 0 }), libro('senza', { pages: '', page: 40 }), libro('rotta', { cover: cop('rotta') })]);
  const [s, g] = [await spessore(p, 'sottile'), await spessore(p, 'grosso')];
  ok('più pagine, libro più spesso', s >= 6 && g > s * 1.8, `${s} ${g}`);
  ok('alla prima pagina o senza totale: niente segnalibro', await segno(p, 'inizio') === null && await segno(p, 'senza') === null);
  ok('all\'ultima pagina il segnalibro resta dentro le pagine', await p.evaluate(c => { const b = document.querySelector(c + ' .b3 .pg b'); return b.offsetLeft + b.offsetWidth <= b.parentElement.clientWidth; }, carta('grosso')));
  ok('copertina che non si carica: libro disegnato, senza immagini rotte', await p.evaluate(c => { const e = document.querySelector(c); return !e.querySelector('img') && !e.querySelector('.cover.photo'); }, carta('rotta')));
  ok('senza scorrimento orizzontale', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await p.close2();
}
async function scheda(browser, dark, width, height) {
  const tag = `${width} ${dark ? 'scuro' : 'chiaro'}`;
  const L = (id, x) => libro(id, { status: 'letto', rating: 4, finished: '2025-03-20', genre: 'Romanzo', year: '1959', ...x });
  const p = await apri(browser, [L('gialla', { cover: cop('gialla') }), L('nera', { cover: cop('nera') }), L('bianca', { cover: cop('bianca') }), L('foto', { cover: cop('nera'), spine: DORSO }), L('lungo', { title: 'Precipitevolissimevolmente ovvero una storia lunghissima di viaggi', series: 'Saga', seriesNo: '2' })], { dark, width, height });
  for (const k of ['gialla', 'nera', 'bianca', 'lungo']) {
    await p.locator(`#main [data-id="${k}"]`).click(); await p.waitForSelector('.sheet.book .b3'); await p.waitForTimeout(450);
    const r = await p.evaluate(() => { const q = s => document.querySelector('.sheet.book ' + s), b = q('.b3').getBoundingClientRect(), t = q('h2').getBoundingClientRect(), v = q('.rate').getBoundingClientRect(), s = q('.sub').getBoundingClientRect(), d = document.querySelector('.sheet'); return { b: [b.x, b.y, b.width, b.height].map(Math.round), destra: t.x >= b.right, lato: getComputedStyle(q('h2')).textAlign, sotto: v.y >= b.bottom - 1, largo: d.scrollWidth <= d.clientWidth, dentro: q('h2').scrollWidth <= q('h2').clientWidth + 1, dorso: q('.sp').textContent.trim(), muto: !!q('.b3 [aria-hidden] .sp, .b3 .sp[aria-hidden]'), sub: { x: s.x, y: s.y, width: Math.min(60, s.width), height: s.height } }; });
    ok(`${tag} ${k}: libro a sinistra col dorso, titolo accanto, stelle sotto`, r.b[2] >= 104 && r.destra && /start|left/.test(r.lato) && r.sotto && r.largo && r.dentro && r.dorso.length > 0 && r.muto, JSON.stringify(r));
    const c = await p.evaluate(async ([b64]) => { const i = new Image(); i.src = 'data:image/png;base64,' + b64; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data, f = v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }, l = []; for (let k = 0; k < d.length; k += 4) l.push(.2126 * f(d[k]) + .7152 * f(d[k + 1]) + .0722 * f(d[k + 2])); return (Math.max(...l) + .05) / (Math.min(...l) + .05); }, [(await p.screenshot({ clip: r.sub })).toString('base64')]);
    ok(`${tag} ${k}: l'autore si legge sulla luce del libro (≥ 4,5)`, c >= 4.5, c.toFixed(2));
    if (k === 'gialla') { // la luce si deve vedere davvero, non restare dietro alla scheda
      const px = b64 => p.evaluate(async b => { const i = new Image(); i.src = 'data:image/png;base64,' + b; await i.decode(); const c = document.createElement('canvas'); c.width = c.height = 1; const x = c.getContext('2d'); x.drawImage(i, 0, 0, 1, 1); return [...x.getImageData(0, 0, 1, 1).data]; }, b64);
      const clip = { x: r.b[0] + 30, y: r.b[1] - 10, width: 20, height: 6 }, a = await px((await p.screenshot({ clip })).toString('base64'));
      await p.evaluate(() => { document.querySelector('.alone').style.visibility = 'hidden'; }); const s = await px((await p.screenshot({ clip })).toString('base64'));
      ok(`${tag}: dietro al libro c'è la luce del suo colore`, Math.abs(a[0] - s[0]) + Math.abs(a[1] - s[1]) + Math.abs(a[2] - s[2]) > 20, `${a} / ${s}`);
    }
    await p.keyboard.press('Escape'); await p.waitForSelector('.sheet', { state: 'detached' });
  }
  await p.locator('#main [data-id="foto"]').click(); await p.waitForSelector('.sheet.book .b3');
  ok(`${tag}: con la foto del dorso, il libro in 3D usa quella`, await p.evaluate(() => { const s = document.querySelector('.sheet.book .b3 .sp'); return /data:image/.test(s.style.backgroundImage) && !s.textContent.trim(); }));
  await p.evaluate(() => document.querySelector('#cv-none')?.click());
  ok(`${tag}: nessun errore in console`, !p.errs.length, p.errs.join(' / '));
  await p.close2();
}
export default async function ({ browser }) {
  await Promise.all([hero(browser), casi(browser), scheda(browser, false, 390, 844), scheda(browser, true, 390, 844), scheda(browser, false, 320, 568), scheda(browser, false, 1366, 860)]);
}
