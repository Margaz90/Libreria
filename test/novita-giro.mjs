// Il giro delle Novità quando è lento, quando le fonti non rispondono e quando si esce a metà (v114).
import { ok } from './lib.mjs';
import { apri, riapri, memoria, finito, vai, MEM, LIB } from './novita.mjs';

const json = (r, body, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

// Giro lento o con Google giù (v114): avanzamento a schermo, nuovo tentativo il giorno dopo, «Esci» che riparte pulito
async function attesa(browser) {
  const lento = ms => async r => { await new Promise(x => setTimeout(x, ms)); return r.fallback(); };
  let p = await apri(browser, {}); await p.route(/itunes|googleapis\.com\/books|openlibrary/, lento(500));
  await riapri(p); await vai(p); await p.waitForTimeout(700);
  const t1 = await p.locator('.nov').innerText(), tot = Number((t1.match(/\d+ di (\d+)/) || [])[1]);
  ok('ricerca in corso: lo dice subito, con l\'avanzamento', /Sto cercando le novità per te… \d+ di \d+/.test(t1) && !/quando sei online/.test(t1) && tot > 0, t1);
  ok('ricerca in corso: «Le novità sono finite» non si dice', !/sono finite/.test(t1) && /Libri che hai già tra i Da leggere/.test(t1), t1);
  await p.waitForTimeout(1200); const t2 = await p.locator('.nov').innerText();
  ok('ricerca in corso: il numero sale', Number(t2.match(/(\d+) di/)?.[1]) > Number(t1.match(/(\d+) di/)?.[1]), t2);
  ok('ricerca in corso: il numero non è letto di continuo da VoiceOver', await p.locator('.nov [role="status"] [aria-hidden="true"]').count() === 1);
  await finito(p); await p.waitForTimeout(300);
  ok('ricerca finita: tante ricerche quante annunciate, scritta tolta', p.n.apple + p.n.google + p.n.ol === tot && !/Sto cercando/.test(await p.locator('.nov').innerText()), `${tot} / ${JSON.stringify(p.n)}`);
  await p.close2();
  // tutte le fonti giù: lo si dice
  p = await apri(browser, { cfg: { fail: true } }); await riapri(p); await vai(p); await p.waitForTimeout(3500);
  ok('nessuna fonte risponde: messaggio chiaro, senza riprovare all\'infinito', /non hanno risposto/.test(await p.locator('.nov').innerText()), await p.locator('.nov').innerText());
  const f = p.n.apple; await p.waitForTimeout(1500); ok('nessuna fonte risponde: niente giri a ripetizione', p.n.apple === f, `${f} → ${p.n.apple}`);
  await p.close2();
  // Google giù: si riprova dopo un giorno, non dopo sette
  for (const [ore, giu, atteso] of [[25, true, true], [20, true, false], [25, false, false]]) {
    const m = MEM({ giaMostrate: true }); m.googleGiu = giu; m.ultimoGiro = Date.now() - ore * 36e5;
    p = await apri(browser, { memoria: m }); await riapri(p); await p.waitForTimeout(2500);
    ok(`Google ${giu ? 'giù' : 'a posto'} ${ore} ore fa: ${atteso ? 'si riprova' : 'si aspetta'}`, (p.n.apple > 0) === atteso, JSON.stringify(p.n));
    if (ore === 20) { await vai(p); const t = await p.locator('.nov').innerText(); ok('Google giù: si dice che si riprova domani', /meno del solito\. Riprovo domani\./.test(t) && /le prossime tra 1 giorno/.test(t), t.slice(-200)); }
    await p.close2();
  }
  // chiave rifiutata, poi a posto: «Esci» e rientro senza ricaricare la pagina
  p = await apri(browser, {}); let rifiuta = true;
  await p.route(/googleapis\.com\/books/, r => rifiuta ? json(r, {}, 403) : r.fallback());
  await riapri(p); await vai(p); await finito(p); await p.waitForTimeout(300);
  ok('chiave rifiutata: Google segnato come giù', (await memoria(p))?.googleGiu === true);
  rifiuta = false; p.n.google = 0;
  await p.evaluate(() => window.libreriaHost.pulisci());
  await p.evaluate(b => { b.forEach(x => window.libreriaHost.setLocal(x.id, x)); window.libreriaHost.refresh(); }, LIB); await p.waitForTimeout(3000);
  ok('Esci e rientro: Google si prova di nuovo', p.n.google > 0 && (await memoria(p))?.googleGiu === false, JSON.stringify({ n: p.n, giu: (await memoria(p))?.googleGiu }));
  await p.close2();
  // «Esci» a metà giro: il giro vecchio, finendo, non segna come finito quello nuovo
  p = await apri(browser, {}); await p.route(/itunes|googleapis\.com\/books|openlibrary/, lento(900));
  await riapri(p); await vai(p); await p.waitForTimeout(500);
  await p.evaluate(() => window.libreriaHost.pulisci());
  await p.evaluate(b => { b.forEach(x => window.libreriaHost.setLocal(x.id, x)); window.libreriaHost.refresh(); }, LIB); await p.waitForTimeout(1400);
  const t3 = await p.locator('.nov').innerText();
  ok('Esci a metà giro: quello nuovo resta in corso a schermo', /Sto cercando/.test(t3), t3);
  await finito(p); await p.waitForTimeout(1200);
  ok('Esci a metà giro: un solo giro nuovo, nessun errore', p.n.apple <= 4 + 4 && !p.errs.length, JSON.stringify(p.n) + p.errs.join());
  await p.close2();
}

export default async function run({ browser }) {
  await attesa(browser);
}
