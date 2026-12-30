// Porta d'ingresso un passo alla volta (v116): scelta, «Mettila sulla Home», «Accedi via email», «Guarda la posta».
import { APP, ok, newPage } from './lib.mjs';
import { UA } from './guida-home.mjs';

const LINK = 'https://mylibrary-2ea05.firebaseapp.com/__/auth/action?mode=signIn&oobCode=abc';
async function apri(browser, { ua = UA.iphone, sito = 'firebase', link = null, ...opt } = {}) {
  const p = await newPage(browser, { ...opt, init: { fn: ([ua, sito, link]) => {
    window.libreriaPorta = true; window.libreriaSito = sito;
    Object.defineProperty(navigator, 'userAgent', { get: () => ua }); Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 5 });
    if (link && !localStorage.getItem('fake-init')) { localStorage.setItem('fake-init', '1'); localStorage.setItem('libreria-link', JSON.stringify({ email: 'diego@test.it', at: Date.now() - link * 60e3 })); localStorage.setItem('libreria-cloud', JSON.stringify({ lastEmail: 'diego@test.it' })); }
  }, arg: [ua, sito, link] } });
  await p.goto(APP + '/'); await pronta(p); return p;
}
const pronta = p => p.waitForFunction(() => document.querySelector('#sy-link') && !document.querySelector('#sy-link').disabled, null, { timeout: 10000 });
const passi = p => p.evaluate(() => [...document.querySelectorAll('#porta [data-passo]')].filter(s => s.getClientRects().length).map(s => s.dataset.passo).join());
const vai = (p, passo) => p.locator(`#porta [data-vai=${passo}]:visible`).first().click();
const stato = p => p.locator('#porta #sy-status').innerText();

async function giro(browser) {
  const p = await apri(browser);
  const t = await p.locator('#porta').innerText();
  ok('porta: all\'apertura si vede solo la scelta', await passi(p) === 'scelta' && !await p.locator('#sy-email').isVisible() && !await p.locator('#sy-paste').isVisible(), await passi(p));
  ok('porta: dice cos\'è l\'app e che si entra su invito', /I libri che hai letto, che stai leggendo e che leggerai/.test(t) && /Si entra su invito/.test(t) && !/Diego/.test(t), t);
  await vai(p, 'home');
  ok('porta: la riga apre i passi per la Home', await passi(p) === 'home' && await p.locator('[data-passo=home] li').count() === 4);
  ok('porta: il titolo del passo ha il fuoco (VoiceOver)', await p.evaluate(() => document.activeElement.textContent) === 'Mettila sulla Home');
  await vai(p, 'scelta'); ok('porta: «‹ Indietro» torna alla scelta', await passi(p) === 'scelta');

  await vai(p, 'email');
  ok('porta: «Accedi con un link via email» mostra solo l\'email', await passi(p) === 'email' && await p.locator('#sy-email').isVisible());
  await p.click('#porta #sy-gia');
  ok('porta: «Ho già ricevuto il link» senza email la chiede', await passi(p) === 'email' && /email/.test(await stato(p)), await stato(p));
  await p.click('#porta #sy-link');
  ok('porta: senza un\'email valida resta lì e lo dice', await passi(p) === 'email' && /indirizzo email valido/.test(await stato(p)), await stato(p));
  await p.fill('#porta #sy-email', 'diego@test.it'); await p.click('#porta #sy-link'); await p.waitForTimeout(200);
  ok('porta: dopo l\'invio «Guarda la posta», con l\'indirizzo', await passi(p) === 'posta' && /diego@test\.it/.test(await p.locator('[data-passo=posta]').innerText()), await passi(p));
  await p.click('#porta #sy-di-nuovo'); await p.waitForTimeout(200);
  ok('porta: «Invia di nuovo» rimanda e lo dice', await passi(p) === 'posta' && /diego@test\.it/.test(await stato(p)) && /spam/.test(await stato(p)), await stato(p));

  // Si va alla posta e l'iPhone ricarica l'app
  await p.reload(); await pronta(p);
  ok('porta: se l\'iPhone ricarica l\'app, si riapre su «Guarda la posta»', await passi(p) === 'posta' && /diego@test\.it/.test(await p.locator('[data-passo=posta]').innerText()), await passi(p));
  await p.fill('#porta #sy-paste', LINK); await p.click('#porta #sy-paste-go');
  await p.waitForFunction(() => !document.querySelector('#porta'), null, { timeout: 8000 }).catch(() => {});
  ok('porta: dopo la ricarica il link incollato fa entrare con quell\'email', await p.locator('#porta').count() === 0 && await p.evaluate(() => JSON.parse(localStorage.getItem('libreria-cloud') || '{}').email) === 'diego@test.it', await p.evaluate(() => (document.querySelector('#porta')?.innerText || 'porta chiusa') + ' ' + localStorage.getItem('libreria-cloud')));
  ok('porta: dopo l\'accesso non resta il segno del link', await p.evaluate(() => localStorage.getItem('libreria-link')) === null && !p.errs.length, p.errs.join());
  await p.close2();
}

async function ripresa(browser) {
  let p = await apri(browser, { link: 5 });
  await vai(p, 'email');
  ok('porta: da «Guarda la posta» si torna all\'email, già scritta', await passi(p) === 'email' && await p.inputValue('#sy-email') === 'diego@test.it');
  await p.reload(); await pronta(p);
  ok('porta: chi è tornato indietro non ritrova «Guarda la posta»', await passi(p) === 'scelta', await passi(p));
  await vai(p, 'email'); await p.click('#porta #sy-gia');
  ok('porta: «Ho già ricevuto il link» apre dove incollarlo', await passi(p) === 'posta', await passi(p));
  await p.close2();
  p = await apri(browser, { link: 90 });
  ok('porta: un link chiesto più di un\'ora fa non cambia l\'apertura', await passi(p) === 'scelta', await passi(p));
  await p.close2();
}

async function casi(browser) {
  let p = await apri(browser, { standalone: true, sito: 'vecchio' });
  ok('porta, app sul vecchio indirizzo: niente Google, con il motivo', await p.locator('#sy-google').count() === 0 && /iOS non lascia/.test(await p.locator('#porta').innerText()) && await passi(p) === 'scelta');
  await vai(p, 'email'); ok('porta, app sul vecchio indirizzo: si entra con l\'email', await passi(p) === 'email'); await p.close2();

  for (const [w, h, dark, ua] of [[320, 568, false, UA.iphone], [320, 568, true, UA.iphone], [360, 780, false, UA.android], [390, 844, true, UA.iphone], [1366, 860, false, UA.windows]]) {
    p = await apri(browser, { ua, width: w, height: h, dark });
    const male = [];
    const guarda = async dove => { const r = await p.evaluate(() => ({ largo: document.documentElement.scrollWidth > innerWidth, bassi: [...document.querySelectorAll('#porta button, #porta input')].filter(b => b.getClientRects().length && b.getBoundingClientRect().height < 43.9).map(b => b.textContent || b.id) })); if (r.largo || r.bassi.length) male.push(dove + ' ' + JSON.stringify(r)); };
    await guarda('scelta');
    if (w >= 1024) ok('porta: sul computer è al centro', Math.abs(await p.evaluate(() => { const r = document.querySelector('.porta-box').getBoundingClientRect(); return r.left + r.width / 2 - innerWidth / 2; })) < 2);
    if (ua !== UA.windows) { await vai(p, 'home'); await guarda('home'); await vai(p, 'scelta'); }
    await vai(p, 'email'); await guarda('email');
    await p.fill('#porta #sy-email', 'un.indirizzo.molto.lungo.davvero@posta-elettronica-esempio.it'); await p.click('#porta #sy-link'); await p.waitForTimeout(150); await guarda('posta');
    ok(`porta ${w}x${h} ${dark ? 'scuro' : 'chiaro'}: quattro passi senza scorrimento orizzontale, pulsanti da 44 px`, !male.length && !p.errs.length, male.join(' | ') + p.errs.join());
    await p.close2();
  }
}
export default async function run({ browser }) { await giro(browser); await ripresa(browser); await casi(browser); }
