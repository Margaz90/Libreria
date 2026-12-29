// Guida «Aggiungi alla Home» (v116): sulla porta d'ingresso e in «Come funziona», solo dove serve; mai dentro un'app vera.
import { APP, ok, newPage, libri108 } from './lib.mjs';

const S = 'AppleWebKit/605.1.15 (KHTML, like Gecko)';
export const UA = {
  iphone: `Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) ${S} Version/26.0 Mobile/15E148 Safari/604.1`,
  chromeIos: `Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) ${S} CriOS/140.0.0.0 Mobile/15E148 Safari/604.1`,
  iphoneApp: `Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) ${S} Mobile/15E148`,
  mac: `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ${S} Version/26.0 Safari/605.1.15`,
  macApp: `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ${S}`,
  android: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36',
  androidApp: 'Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/X; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/140.0.0.0 Mobile Safari/537.36',
  windows: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
};
async function apri(browser, ua, { sito = 'firebase', porta = true, touch = 5, ...opt } = {}) {
  const p = await newPage(browser, { ...opt, init: { fn: ([ua, sito, porta, touch]) => {
    window.libreriaSito = sito; window.libreriaPorta = porta;
    Object.defineProperty(navigator, 'userAgent', { get: () => ua }); Object.defineProperty(navigator, 'maxTouchPoints', { get: () => touch });
  }, arg: [ua, sito, porta, touch] } });
  await p.goto(APP + '/'); await p.waitForSelector(porta ? '#porta' : '#main'); await p.waitForTimeout(250);
  return p;
}
const quante = p => p.locator('#porta .guida-home').count();

async function porta(browser) {
  let p = await apri(browser, UA.iphone);
  const g = p.locator('#porta .guida-home');
  ok('iPhone, porta: riquadro prima di «Accedi con Google»', await quante(p) === 1 && await p.evaluate(() => !!(document.querySelector('.guida-home').compareDocumentPosition(document.querySelector('#sy-google')) & 4)));
  ok('iPhone, porta: chiuso, con il motivo in vista', /Prima mettila sulla Home/.test(await g.innerText()) && /entri una volta sola/.test(await g.innerText()) && !await p.locator('.guida-home ol').isVisible());
  const b = await p.locator('.guida-home summary').boundingBox();
  ok('iPhone, porta: «Mostrami come» alto almeno 44 px', b.height >= 44, String(b.height));
  await p.locator('.guida-home summary').click();
  const passi = await p.locator('.guida-home ol').innerText();
  ok('iPhone, porta: i passi', /Condividi/.test(passi) && /Aggiungi alla schermata Home/.test(passi) && /Apri come app web/.test(passi) && /entra lì/.test(passi) && await p.locator('.guida-home li').count() === 4, passi);
  ok('iPhone, porta: si può entrare lo stesso', await p.locator('#sy-google').isVisible() && !p.errs.length, p.errs.join());
  await p.close2();

  for (const [nome, ua, opt, atteso] of [
    ['Chrome su iPhone', UA.chromeIos, {}, 1], ['iPad', UA.mac, { width: 820, height: 1180 }, 1],
    ['Mac', UA.mac, { width: 1366, height: 860, touch: 0 }, 0], ['Windows con schermo a tocco', UA.windows, { width: 1366, height: 860, touch: 10 }, 0],
    ['iPhone, app già sulla Home', UA.iphone, { standalone: true }, 0], ['vecchio indirizzo', UA.iphone, { sito: 'vecchio' }, 0],
    ['app vera su iPhone', UA.iphoneApp, {}, 0], ['app vera su iPad', UA.macApp, {}, 0], ['app vera su Android', UA.androidApp, {}, 0]]) {
    p = await apri(browser, ua, opt);
    ok(`${nome}: guida sulla porta ${atteso ? 'sì' : 'no'}`, await quante(p) === atteso && await p.locator('#sy-email').count() === 1 && !p.errs.length, p.errs.join());
    await p.close2();
  }

  // telefoni stretti, chiaro e scuro: niente scorrimento orizzontale con i passi aperti
  for (const [w, h, dark, ua] of [[320, 568, false, UA.iphone], [320, 568, true, UA.iphone], [360, 780, false, UA.android], [390, 844, true, UA.iphone]]) {
    p = await apri(browser, ua, { width: w, height: h, dark }); await p.locator('.guida-home summary').click();
    ok(`${w}x${h} ${dark ? 'scuro' : 'chiaro'}: passi aperti senza scorrimento orizzontale`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await p.close2();
  }
}

async function android(browser) {
  const p = await apri(browser, UA.android);
  await p.locator('.guida-home summary').click();
  ok('Android: passi dal menu, senza parole da iPhone', /menu del browser/.test(await p.locator('.guida-home').innerText()) && !/iPhone|Condividi|app web/.test(await p.locator('.guida-home').innerText()));
  ok('Android: niente pulsante se il browser non lo permette', !await p.locator('.guida-home .installa').isVisible());
  // il browser dà il permesso anche dopo che la porta è a schermo
  await p.evaluate(() => { const e = new Event('beforeinstallprompt', { cancelable: true }); window.chiesto = 0; e.prompt = () => { window.chiesto++; return Promise.resolve(); }; e.userChoice = Promise.resolve({ outcome: 'accepted' }); dispatchEvent(e); });
  ok('Android: compare «Installa MyLibrary»', await p.locator('.guida-home .installa').isVisible() && (await p.locator('.guida-home .installa').boundingBox()).height >= 44);
  await p.locator('.guida-home .installa').click(); await p.waitForTimeout(100);
  ok('Android: il pulsante apre la richiesta del browser, una volta', await p.evaluate(() => window.chiesto) === 1 && !await p.locator('.guida-home .installa').isVisible());
  await p.evaluate(() => dispatchEvent(new Event('appinstalled')));
  ok('Android: a installazione fatta lo dice', /Fatto: apri MyLibrary dalla Home/.test(await p.locator('.guida-home').innerText()) && !p.errs.length, p.errs.join());
  await p.close2();
}

async function comeFunziona(browser) {
  const testo = async (ua, opt = {}) => {
    const p = await apri(browser, ua, { porta: false, ...opt });
    await p.evaluate(b => localStorage.setItem('libreria-diego-v1', JSON.stringify(b)), libri108()); await p.reload(); await p.waitForSelector('#main [data-id]'); await p.waitForTimeout(300);
    await p.locator('.more:visible').first().click(); await p.locator('.sheet [data-m=aiuto]').click(); await p.waitForTimeout(300);
    const t = await p.locator('.sheet .aiuto').innerText(); await p.close2(); return t;
  };
  const AVV = /Se togli MyLibrary dalla Home, i libri spariscono da questo telefono\. Tornano quando rientri con lo stesso account/;
  let t = await testo(UA.iphone);
  ok('«Come funziona» su iPhone: passi e avviso', /MyLibrary sulla Home/.test(t) && /Aggiungi alla schermata Home/.test(t) && AVV.test(t) && /nuvola/.test(t), t.slice(-900));
  t = await testo(UA.iphone, { standalone: true });
  ok('«Come funziona» nell\'app sulla Home: solo l\'avviso', AVV.test(t) && !/Aggiungi alla schermata Home/.test(t));
  t = await testo(UA.android);
  ok('«Come funziona» su Android: passi, senza l\'avviso di iPhone', /menu del browser/.test(t) && !AVV.test(t));
  for (const [nome, ua, opt] of [['app vera su iPhone', UA.iphoneApp, {}], ['app vera su Android', UA.androidApp, {}], ['computer', UA.windows, { width: 1366, height: 860, touch: 0 }]]) {
    t = await testo(ua, opt); ok(`«Come funziona», ${nome}: niente Home`, !/sulla Home|dalla Home/.test(t) && /Sugli scaffali/.test(t));
  }
}

export default async function run({ browser }) { await porta(browser); await android(browser); await comeFunziona(browser); }
