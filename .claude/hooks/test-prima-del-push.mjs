// Hook PreToolUse (Bash, solo per `git push`): prima di pubblicare su main lancia `node test/run.mjs`.
// Se un test fallisce nega il push e passa a Claude l'elenco dei controlli falliti: su main finisce solo un'app che funziona.
// I push di altri branch passano senza test (servono per mostrare il lavoro prima di unirlo).
import { execFileSync, spawnSync } from 'node:child_process';

let input = '';
for await (const chunk of process.stdin) input += chunk;
let cmd = '';
try { cmd = JSON.parse(input).tool_input.command || ''; } catch {}
// Riconosce anche `git -C cartella push …` e i push dentro comandi composti.
const PUSH = /\bgit\b(?:\s+-C\s+\S+|\s+-c\s+\S+)*\s+push\b/;
if (!PUSH.test(cmd)) process.exit(0);

const dir = process.env.CLAUDE_PROJECT_DIR || process.cwd();
let branch = '';
try { branch = execFileSync('git', ['-C', dir, 'rev-parse', '--abbrev-ref', 'HEAD'], { encoding: 'utf8' }).trim(); } catch {}
// Va su main se il comando nomina main, oppure se non nomina un branch e siamo su main.
const args = cmd.slice(cmd.search(PUSH)).replace(PUSH, '').split(/[;&|]/)[0].trim().split(/\s+/).filter(a => a && !a.startsWith('-'));
const toMain = args.some(a => /(^|:)main$/.test(a)) || (args.length < 2 && branch === 'main');
if (!toMain) process.exit(0);

// Il limite va alzato insieme al timeout in .claude/settings.json (in secondi, un po' più largo).
const LIMITE = 1500000; // 25 minuti (largo apposta: la suite in parallelo dura circa 4 minuti, in fila circa 15)
const inizio = Date.now();
const run = spawnSync(process.execPath, ['test/run.mjs'], { cwd: dir, encoding: 'utf8', timeout: LIMITE });
const durata = Date.now() - inizio;
if (run.status === 0) {
  // Oltre l'80% del limite: avvisa prima che la suite superi il tempo e blocchi il push.
  if (durata > LIMITE * 0.8) {
    const min = x => Math.round(x / 60000);
    const nota = `I test sono passati, ma hanno impiegato ${min(durata)} minuti su ${min(LIMITE)} di limite. Proponi a Diego di alzare il limite in .claude/hooks/test-prima-del-push.mjs e in .claude/settings.json.`;
    process.stdout.write(JSON.stringify({ systemMessage: nota, hookSpecificOutput: { hookEventName: 'PreToolUse', additionalContext: nota } }));
  }
  process.exit(0);
}
if (run.error?.code === 'ETIMEDOUT') {
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny',
    permissionDecisionReason: `Pubblicazione su main bloccata: i test hanno superato il limite di ${Math.round(LIMITE / 60000)} minuti (non è detto che qualcosa sia rotto). Proponi a Diego di alzare il limite in .claude/hooks/test-prima-del-push.mjs e in .claude/settings.json.` } }));
  process.exit(0);
}
const out = (run.stdout || '') + (run.stderr || '');
const failed = out.split('\n').filter(l => /FAIL|EADDRINUSE|Error/.test(l)).slice(0, 15).join('\n');
process.stdout.write(JSON.stringify({
  hookSpecificOutput: {
    hookEventName: 'PreToolUse',
    permissionDecision: 'deny',
    permissionDecisionReason: `Pubblicazione su main bloccata: i test non sono passati.\n${failed || out.slice(-1500)}\nCorreggi la causa (non i test) e rilancia \`node test/run.mjs\` prima di riprovare. Se le porte da 8765 a 8797 sono occupate, ferma i vecchi server di prova.`
  }
}));
