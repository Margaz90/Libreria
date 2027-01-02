// Lancia i test dell'app: `node test/run.mjs` (tutti, più gruppi insieme) oppure `node test/run.mjs interfaccia ricerche` (solo alcuni, uno alla volta).
// `--in-fila` lancia tutto un gruppo alla volta, come prima della v113 (utile se un controllo sui tempi balla).
// Servono Node e Playwright con Chromium; i server dell'app e del finto Firestore partono da soli (porte 8765 e 8766, o TEST_PORT).
import os from 'node:os';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium, startServers, results } from './lib.mjs';

const ALL = ['interfaccia', 'altro', 'design', 'benvenuto', 'calma', 'chiaro', 'schermata', 'proposte', 'ricerche', 'accesso', 'sincronizzazione', 'aggiornamento', 'statistiche', 'schede', 'lettura', 'salvataggio', 'fonti', 'regole', 'trama', 'stelle', 'novita', 'novita-giro', 'sicurezza', 'isbn', 'isbn-verifica', 'limite-google', 'riletture', 'interrotti', 'celho', 'excel', 'scaffali', 'libro3d', 'apertura', 'guida-home', 'porta', 'funzioni', 'serie', 'frontespizio', 'firestore', 'robustezza'];
const args = process.argv.slice(2), inFila = args.includes('--in-fila'), nomi = args.filter(a => a !== '--in-fila');
const chosen = nomi.length ? nomi : ALL;
const unknown = chosen.filter(n => !ALL.includes(n));
if (unknown.length) { console.error('Test sconosciuti: ' + unknown.join(', ') + '. Disponibili: ' + ALL.join(', ')); process.exit(2); }

const t0 = Date.now();
const fine = (pass, fail) => {
  console.log(`\n${fail ? '✗' : '✓'} ${pass} riusciti, ${fail} falliti (${Math.round((Date.now() - t0) / 1000)} s)`);
  process.exit(fail ? 1 : 0);
};
const corsie = Math.min(4, os.availableParallelism ? os.availableParallelism() : os.cpus().length);
if (!nomi.length && !inFila && corsie > 1) await insieme(); else await unoAllaVolta();

// Ogni gruppo gira in un processo suo; ogni corsia ha le sue porte (TEST_PORT + 10 per corsia) e prende il gruppo successivo appena è libera.
async function insieme() {
  const base = Number(process.env.TEST_PORT) || 8765, tempi = []; let pass = 0, fail = 0;
  const lancia = (nome, corsia) => new Promise(res => {
    const inizio = Date.now(); let out = '';
    const c = spawn(process.execPath, [fileURLToPath(import.meta.url), nome], { env: { ...process.env, TEST_PORT: String(base + corsia * 10) } });
    c.stdout.on('data', d => { out += d; }); c.stderr.on('data', d => { out += d; });
    c.on('close', code => {
      const m = out.match(/[✓✗] (\d+) riusciti, (\d+) falliti/);
      if (m) { pass += +m[1]; fail += +m[2]; }
      if (!m || (code !== 0 && +m[2] === 0)) { fail++; out += `\n  FAIL ${nome}: il gruppo si è interrotto (codice ${code})\n`; } // mai «tutto bene» senza un totale
      tempi.push([nome, Math.round((Date.now() - inizio) / 1000)]);
      console.log(out.replace(/\n[✓✗] \d+ riusciti.*\n?$/, '')); res();
    });
  });
  await lancia('regole', 0); // misura dei tempi: da sola, a macchina scarica
  // Prima i gruppi più lunghi, così in fondo non resta una corsia sola a lavorare.
  const LUNGHI = ['serie', 'funzioni', 'isbn', 'novita', 'accesso', 'interfaccia', 'robustezza', 'novita-giro', 'statistiche', 'frontespizio', 'isbn-verifica', 'fonti', 'sincronizzazione', 'lettura'];
  const coda = [...LUNGHI, ...ALL.filter(n => !LUNGHI.includes(n) && n !== 'regole')];
  await Promise.all(Array.from({ length: corsie }, async (_, k) => { while (coda.length) await lancia(coda.shift(), k); }));
  console.log('\nTempi (s): ' + tempi.sort((a, b) => b[1] - a[1]).map(([n, s]) => `${n} ${s}`).join(', '));
  fine(pass, fail);
}

async function unoAllaVolta() {
  const stop = await startServers();
  const browser = await chromium.launch();
  try {
    for (const name of chosen) {
      console.log('\n▸ ' + name);
      const { default: run } = await import(`./${name}.mjs`);
      try { await run({ browser }); }
      catch (e) { results.fail++; console.log('  FAIL il test si è interrotto: ' + (e && e.message ? e.message.split('\n')[0] : e)); }
    }
  } finally {
    await browser.close();
    await stop();
  }
  fine(results.pass, results.fail);
}
