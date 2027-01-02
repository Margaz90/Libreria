// Scaffali e dorsi con profondità (v122): parete petrolio dietro ai libri, dorsi col colore della copertina, titoli leggibili.
import { APP, ok, newPage, libri108 } from './lib.mjs';

const PNG = c => `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="300"><rect width="200" height="300" fill="${c}"/></svg>`;
const RIGHE = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="300"><rect width="200" height="300" fill="#fff"/>${[0, 1, 2, 3, 4].map(i => `<rect y="${i * 60}" width="200" height="30" fill="#0A3060"/>`).join('')}</svg>`;
const COVER = { righe: '', bianca: '#FFFFFF', gialla: '#FFD21F', nera: '#101010' };
const libro = (id, x = {}) => ({ id, title: 'Titolo di prova ' + id, author: 'Anna Rossi', pages: 400, status: 'letto', rating: 4, started: '2025-03-01', finished: '2025-03-20', added: 1e12, updated: 1e12, isbn: '', ...x });
const carica = async (p, l) => { await p.goto(APP + '/'); await p.evaluate(l => localStorage.setItem('libreria-diego-v1', JSON.stringify(l)), l); await p.reload(); await p.waitForSelector('#main .row'); await p.waitForTimeout(500); };
const LUM = `(c => { const f = v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); })`;
// Colore medio visto davvero sullo schermo in un riquadro (foto della pagina riletta in un canvas)
async function colore(p, box) {
  const b64 = (await p.screenshot({ clip: box })).toString('base64');
  return p.evaluate(async b => { const i = new Image(); i.src = 'data:image/png;base64,' + b; await i.decode(); const c = document.createElement('canvas'); c.width = c.height = 1; const x = c.getContext('2d'); x.drawImage(i, 0, 0, 1, 1); return [...x.getImageData(0, 0, 1, 1).data].slice(0, 3); }, b64);
}
const contrasto = (p, a, b) => p.evaluate(`((a, b) => { const L = ${LUM}; const [x, y] = [L(a), L(b)].sort((m, n) => n - m); return (x + .05) / (y + .05); })(${JSON.stringify(a)}, ${JSON.stringify(b)})`);

async function prova(browser, dark, width, height) {
  const tag = `${width} ${dark ? 'scuro' : 'chiaro'}`, p = await newPage(browser, { dark, width, height });
  await p.route(/covers\.openlibrary\.org\/b\/id\//, r => { const k = /id\/(\w+)/.exec(r.request().url())[1]; return k in COVER ? r.fulfill({ contentType: 'image/svg+xml', body: k === 'righe' ? RIGHE : PNG(COVER[k]) }) : r.abort(); });
  const cop = k => `https://covers.openlibrary.org/b/id/${k}-L.jpg`;
  await carica(p, [libro('bianca', { cover: cop('bianca') }), libro('gialla', { cover: cop('gialla') }), libro('nera', { cover: cop('nera') }), libro('rotta', { cover: cop('rotta') }), libro('righe', { cover: cop('righe') }), libro('disegnato'), libro('vecchio', { cover: cop('bianca'), rating: 0, started: '', finished: '' }), libro('pila', { status: 'da-leggere', rating: 0, started: '', finished: '' })]);

  const muro = await p.evaluate(() => { const r = document.querySelector('#main [data-shelf="letto"] .row'), s = getComputedStyle(r); return { c: s.backgroundColor, img: s.backgroundImage, bg: getComputedStyle(document.body).backgroundColor }; });
  ok(`${tag}: dietro ai libri c'è la parete, non lo sfondo della pagina`, !/rgba\(0, 0, 0, 0\)/.test(muro.c) && muro.c !== muro.bg, muro.c);
  ok(`${tag}: l'asse di legno resta`, /svg\+xml/.test(muro.img));

  for (const k of ['bianca', 'gialla', 'nera']) {
    const d = await p.evaluate(k => { const e = document.querySelector(`#main [data-id="${k}"]`), r = e.getBoundingClientRect(); e.querySelector('.t').style.visibility = e.querySelector('.au').style.visibility = 'hidden'; return { x: r.x + r.width * .38, y: r.y + 20, width: r.width * .24, height: r.height - 40 }; }, k);
    const c = await contrasto(p, await colore(p, d), [251, 246, 236]);
    ok(`${tag}: titolo leggibile sul dorso con copertina ${k} (≥ 4,5)`, c >= 4.5, c.toFixed(2));
  }
  const parete = muro.c.match(/[\d.]+/g).slice(0, 3).map(Number), chiara = await contrasto(p, parete, [0, 0, 0]);
  ok(`${tag}: parete ${dark ? 'petrolio' : 'salvia chiara'}`, dark ? chiara < 4 : chiara > 12, chiara.toFixed(1));
  const punti = [];
  const e = await p.evaluate(() => { const e = document.querySelector('#main [data-id="righe"]'), r = e.getBoundingClientRect(); e.querySelector('.t').style.visibility = e.querySelector('.au').style.visibility = 'hidden'; return { x: r.x + r.width * .4, y: r.y, w: r.width * .2, h: r.height }; });
  for (let i = 1; i < 12; i++) punti.push((await colore(p, { x: e.x, y: e.y + e.h * i / 12.5, width: e.w, height: 4 })).reduce((a, b) => a + b) / 3);
  const salto = Math.max(...punti) - Math.min(...punti);
  ok(`${tag}: il dorso tiene le macchie di colore della copertina, sfumate`, salto > 12, salto.toFixed(1));
  // Il dorso col pallino lascia uscire il pallino, non la copertina sfumata
  const esce = await p.evaluate(() => { const e = document.querySelector('#main [data-id="vecchio"]'), i = e.querySelector('img'); let n = i.parentElement, chiuso = false; while (n && n !== e) { if (getComputedStyle(n).overflow === 'hidden') chiuso = true; n = n.parentElement; } return { chiuso, badge: !!e.querySelector('.badge'), visibile: getComputedStyle(e).overflow }; });
  ok(`${tag}: dorso col pallino: la copertina resta dentro, il pallino sporge`, esce.chiuso && esce.badge && esce.visibile === 'visible', JSON.stringify(esce));
  const rotta = await p.evaluate(() => { const e = document.querySelector('#main [data-id="rotta"]'); return { c: e.className, img: !!e.querySelector('img') }; });
  ok(`${tag}: copertina che non si carica: dorso disegnato, senza immagine`, !/fromcover/.test(rotta.c) && !rotta.img, JSON.stringify(rotta));
  ok(`${tag}: i nomi degli scaffali senza riga corallo`, await p.evaluate(() => getComputedStyle(document.querySelector('.shelf-head')).borderBottomWidth === '0px'));
  const aria = await p.evaluate(() => { const r = document.querySelector('#main [data-shelf="da-leggere"] .row'), h = r.closest('.shelf-block').querySelector('.shelf-head'), prima = [...document.querySelectorAll('#main .row')].map(x => x.getBoundingClientRect().bottom).filter(y => y <= h.getBoundingClientRect().top + 1).pop(); return Math.round(h.getBoundingClientRect().top - prima); });
  ok(`${tag}: tra uno scaffale e il nome del successivo c'è aria (≥ 20 px)`, aria >= 20, String(aria));
  ok(`${tag}: la misura dei dorsi non cambia`, await p.evaluate(() => { const r = document.querySelector('#main [data-id="disegnato"]').getBoundingClientRect(); return Math.round(r.height) === 164 && Math.round(r.width) === 37; }));

  await p.evaluate(() => { const l = JSON.parse(localStorage.getItem('libreria-diego-v1')).filter(b => b.status === 'letto'); localStorage.setItem('libreria-diego-v1', JSON.stringify(l)); });
  await p.reload(); await p.waitForSelector('#main .row'); await p.evaluate(() => document.querySelector('[data-filter="da-leggere"]')?.click()); await p.waitForTimeout(300);
  const vuoto = await p.evaluate(() => { const e = document.querySelector('.empty-shelf'); if (!e) return null; const n = s => s.match(/[\d.]+/g).slice(0, 3).map(Number); return { t: n(getComputedStyle(e).color), m: n(getComputedStyle(e.closest('.row')).backgroundColor) }; });
  ok(`${tag}: il testo dello scaffale vuoto si legge sulla parete`, !!vuoto && await contrasto(p, vuoto.t, vuoto.m) >= 4.5, JSON.stringify(vuoto));
  ok(`${tag}: nessun errore in console`, !p.errs.length, p.errs.join(' / '));
  await p.close2();
}

async function stretto(browser) {
  const p = await newPage(browser, { width: 320, height: 568 }); await carica(p, libri108());
  ok('320: niente scorrimento orizzontale', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  const passo = await p.evaluate(() => { const t = [...document.querySelectorAll('#main [data-shelf="letto"] .spine')].map(e => Math.round(e.getBoundingClientRect().bottom)); return [...new Set(t)]; });
  ok('320: le file restano appoggiate sulle assi (passo 230 px)', passo.length > 1 && passo.every((y, i) => !i || y - passo[i - 1] === 230), passo.join(','));
  await p.close2();
}

export default async function ({ browser }) {
  await Promise.all([prova(browser, false, 390, 844), prova(browser, true, 390, 844), prova(browser, false, 1366, 860), stretto(browser)]);
}
