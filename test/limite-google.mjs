// Limite di Google Books (v115): quello del giorno si riconosce e si dice, con l'ora in cui riparte; quello al minuto è solo una pausa.
import { APP, ok, newPage, toastText } from './lib.mjs';
import { apri as apriNovita, riapri, memoria, finito, vai } from './novita.mjs';

const VUOTO = { totalItems: 0 };
const UBIK = { items: [{ volumeInfo: { title: 'Ubik', authors: ['Philip K. Dick'], language: 'it' } }] };
const quota = quando => ({ status: 429, body: { error: { code: 429, status: 'RESOURCE_EXHAUSTED', message: `Quota exceeded for quota metric 'Queries' and limit 'Queries per ${quando}' of service 'books.googleapis.com' for consumer 'project_number:1'.` } } });
const GIORNO = quota('day'), MINUTO = quota('minute per user');
const ORA = '2026-12-29T15:00:00Z'; // le 16:00 in Italia
const FRASE = /Google Books ha raggiunto il limite giornaliero di ricerche e riparte domani alle 9:00/;
const json = (r, x) => r.fulfill({ status: x.status || 200, contentType: 'application/json', body: JSON.stringify(x.body) });

async function apri(browser, google, { libri = [], apple = [], ora = ORA } = {}) {
  const p = await newPage(browser, { external: 'allow', fuso: 'Europe/Rome' });
  p.g = 0; p.google = google;
  await p.route(/www\.googleapis\.com\/books/, r => { p.g++; return json(r, p.google(r.request().url())); });
  await p.route(/openlibrary\.org/, r => json(r, { body: { docs: [] } }));
  await p.route(/itunes\.apple\.com/, r => { const cb = new URL(r.request().url()).searchParams.get('callback'); r.fulfill({ status: 200, contentType: 'application/javascript', body: `${cb}(${JSON.stringify({ results: apple })})` }); });
  await p.route(/wikidata\.org/, r => json(r, { body: { search: [], results: { bindings: [] } } }));
  await p.route(/mzstatic\.com/, r => r.abort());
  await p.clock.install({ time: new Date(ora) });
  await p.goto(APP + '/');
  if (libri.length) { await p.evaluate(b => localStorage.setItem('libreria-diego-v1', JSON.stringify(b)), libri); await p.reload(); }
  await p.waitForSelector('#main'); await p.waitForTimeout(300);
  return p;
}
const cerca = async (p, q) => {
  if (!await p.locator('#s-q').count()) await p.locator('.dock .add').first().click();
  await p.waitForSelector('#s-q'); await p.fill('#s-q', q); await p.keyboard.press('Enter');
  await p.waitForFunction(() => !/^Cerco/.test(document.querySelector('#s-status').textContent), null, { timeout: 25000 }).catch(() => {});
  return p.locator('#s-status').innerText();
};
const copertine = async p => { await p.evaluate(() => window.scrollTo(0, 0)); await p.locator('.dock .more').click(); await p.locator('[data-m=copertine]').click(); await p.waitForSelector('#i-verify'); };
const LIBRO = { id: 'x1', title: 'Introvabile', author: 'Anna Prova', status: 'da-leggere', rating: 0, added: 1 };

async function giorno(browser) {
  let p = await apri(browser, () => GIORNO, { libri: [LIBRO] });
  let t = await cerca(p, 'Ubik');
  ok('limite del giorno: Nuovo libro lo dice, con l\'ora in cui riparte', FRASE.test(t) && !/non risponde|google-/.test(t), t);
  let n = p.g; t = await cerca(p, 'Dune');
  ok('limite del giorno: altre ricerche non chiamano Google e lo dicono ancora', p.g === n && FRASE.test(t), `${p.g - n} · ${t}`);
  await p.clock.fastForward('09:00:00'); // l'1:00 italiana: il giorno è cambiato, Google no
  n = p.g; t = await cerca(p, 'Solaris');
  ok('limite del giorno, di notte: «riparte oggi alle 9:00»', p.g === n && /riparte oggi alle 9:00/.test(t), t);
  p.google = () => ({ body: UBIK }); await p.clock.fastForward('08:01:00'); // le 9:01
  n = p.g; t = await cerca(p, 'Ubik');
  ok('limite del giorno: dopo le 9:00 Google riparte da solo', p.g > n && /Tocca il tuo libro/.test(t) && !/limite/.test(t), t);
  ok('limite del giorno: nessun errore in console', !p.errs.length, p.errs.join());
  await p.close2();

  // per codice: subito, senza cinque giri di tentativi
  p = await apri(browser, () => GIORNO);
  t = await cerca(p, '9788806219215');
  ok('limite del giorno con un codice: un giro solo e la frase', p.g === 3 && FRASE.test(t), `${p.g} · ${t}`);
  await p.close2();

  // limite e tutte le altre fonti giù insieme
  p = await apri(browser, () => GIORNO);
  await p.route(/openlibrary\.org|itunes\.apple\.com|wikidata\.org/, r => r.abort());
  t = await cerca(p, '9788806219215');
  ok('limite del giorno e altre fonti giù: tutti i nomi, nessun codice', FRASE.test(t) && /Apple Books/.test(t) && !/google-|apple-|codice:/.test(t), t);
  await p.close2();

  // un'altra fonte trova il libro: i risultati restano, il limite si dice lo stesso
  p = await apri(browser, () => GIORNO, { apple: [{ trackName: 'Ubik', artistName: 'Philip K. Dick' }] });
  t = await cerca(p, 'Ubik');
  ok('limite del giorno con risultati di Apple: risultati e avviso', /Tocca il tuo libro/.test(t) && FRASE.test(t) && await p.locator('.result').count() === 1, t);
  await p.close2();

  // «Aggiorna informazioni», «Verifica le ricerche», copertine
  p = await apri(browser, () => GIORNO, { libri: [LIBRO] });
  await p.locator('#main [data-id="x1"]').first().click(); await p.waitForSelector('.sheet'); await p.click('#s-refresh');
  await p.waitForFunction(() => !/Cerco/.test(document.querySelector('#s-ref-status').textContent), null, { timeout: 25000 }).catch(() => {});
  t = await p.locator('#s-ref-status').innerText();
  ok('limite del giorno: «Aggiorna informazioni» lo dice, senza codici', FRASE.test(t) && !/google-/.test(t), t);
  await p.keyboard.press('Escape'); await p.waitForTimeout(400);
  await copertine(p); await p.locator('#i-verify').click();
  await p.waitForFunction(() => /Voti:/.test(document.querySelector('#v-status').textContent), null, { timeout: 25000 }).catch(() => {});
  t = await p.locator('#v-status').innerText();
  ok('limite del giorno: «Verifica le ricerche» lo dice in italiano', FRASE.test(t) && !/google-|Quota exceeded/.test(t), t);
  await p.locator('#i-covers').click();
  await p.waitForFunction(() => /Copertine trovate/.test([...document.querySelectorAll('.toast')].map(x => x.textContent).join()), null, { timeout: 25000 }).catch(() => {});
  t = await toastText(p);
  ok('limite del giorno: «Cerca le copertine» lo dice, senza codici', FRASE.test(t) && !/google-/.test(t), t);
  await p.close2();
}

async function minuto(browser) {
  let p = await apri(browser, () => MINUTO);
  let t = await cerca(p, 'Ubik');
  ok('limite al minuto: non è quello del giorno', /Google Books non risponde/.test(t) && !/limite/.test(t), t);
  let n = p.g; await cerca(p, 'Dune');
  ok('limite al minuto: pausa, niente richieste subito dopo', p.g === n, String(p.g - n));
  p.google = () => ({ body: UBIK }); await p.clock.fastForward('01:05'); n = p.g; t = await cerca(p, 'Ubik');
  ok('limite al minuto: dopo un minuto Google riparte (prima restava spento un giorno)', p.g > n && /Tocca il tuo libro/.test(t), t);
  await p.close2();

  // 503 e poi il rifiuto della richiesta senza chiave: quella quota è di tutti, non è il nostro limite
  p = await apri(browser, u => /[?&]key=/.test(u) ? { status: 503, body: {} } : GIORNO);
  t = await cerca(p, 'Ubik');
  ok('Google guasto e quota comune finita: si dice «non risponde», non «limite»', /Google Books non risponde/.test(t) && !/limite/.test(t), t);
  await p.close2();
}

async function novita(browser) {
  // Il limite arriva a metà giro: qualche ricerca è riuscita, ma le proposte sono meno e si riprova domani
  const p = await apriNovita(browser, {}); let n = 0;
  await p.route(/www\.googleapis\.com\/books/, r => n++ < 1 ? r.fallback() : json(r, GIORNO));
  await riapri(p); await vai(p); await finito(p); await p.waitForTimeout(300);
  const t = await p.locator('.nov').innerText(), m = await memoria(p);
  ok('Novità, limite raggiunto a metà giro: lo si dice', /Google Books ha raggiunto il limite giornaliero di ricerche: le proposte sono meno del solito\. Riprovo domani\./.test(t) && !/non ha risposto/.test(t), t.slice(0, 300));
  ok('Novità, limite raggiunto a metà giro: si riprova dopo un giorno', m && m.googleGiu === true && /le prossime tra 1 giorno/.test(t), JSON.stringify(m && m.googleGiu));
  ok('Novità, limite raggiunto: una sola richiesta rifiutata, poi basta', n === 2, String(n));
  await p.close2();
}

export default async function run({ browser }) {
  await giorno(browser); await minuto(browser); await novita(browser);
}
