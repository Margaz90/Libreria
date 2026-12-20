# Novità sempre piene — piano

> **Per chi esegue:** superpowers:executing-plans (Diego ha scelto di procedere; esecuzione nella sessione, revisione finale sul ramo). Passi con caselle `- [ ]`.

**Obiettivo:** la sezione Novità non resta vuota: riserva che sostituisce le proposte prese, gruppo «Dalla tua libreria», riga quando Google Books non ha risposto.

**Architettura:** tutto in `app.js`. Due funzioni pure nei tratti `// <regole>` (riserva dentro `novitaDa`, nuova `dallaLibreria`), il resto nel giro (`giroNovita`), nella memoria (`leggiNovita`/`scriviNovita`) e nel disegno (`novitaVisibili`/`renderNovita`).

**Tecnologie:** JavaScript senza build, test con Playwright (`test/novita.mjs`) e Node (`test/regole.mjs`).

**Spec:** `docs/superpowers/specs/2026-12-20-novita-sempre-piene-design.md`

## Vincoli globali
- Nessuna richiesta di rete in più; niente peso aggiunto oltre poche righe.
- Mai proporre libri già in libreria o nella lista dei desideri (`stessoLibro`/`sameTitle`).
- Proposte visibili al massimo 12; riserva al massimo 24, max 3 per autore contando anche le proposte.
- Testo della riga: «Questa settimana Google Books non ha risposto: le proposte sono meno del solito.»
- Gruppo: titolo «Dalla tua libreria», max 4 seguiti, max 3 dalla pila (solo se la sezione sarebbe vuota).
- `NOV_MOTORE` = 109; `VERSION` = v109; prima nell'anteprima (`anteprima`), poi `main`.

## Punti da sorvegliare
1. Memoria vecchia senza `riserva` (v86–v108): la sezione funziona come prima.
2. Memoria piena: versione leggera con 12 proposte e riserva vuota.
3. Seguito già nella lista dei desideri o in libreria: non compare (test in Task 2).
4. Dettaglio e «Lista dei desideri» di una proposta presa dalla riserva: trovano il libro (test in Task 3).
5. Giro con solo Google giù: la riga compare; con Google che risponde, no (test in Task 4).

---

### Task 0: test `proposte` stabile
**File:** `test/proposte.mjs` (~riga 22).
- [ ] Prima di misurare l'altezza di `#hero`, aspettare che nel riquadro non ci siano animazioni in corso: `p.waitForFunction(() => !document.querySelector('#hero').getAnimations({ subtree: true }).some(a => a.playState === 'running'))`.
- [ ] `node test/run.mjs proposte` → PASS. Commit.

### Task 1: riserva in `novitaDa`
**File:** `app.js` (`novitaDa`), `test/regole.mjs`.
**Produce:** `novitaDa(...)` → `{ uscite, originali, proposte, riserva }`; `riserva`: voci come le proposte (con `gruppo`), non tra le proposte, nell'ordine dei candidati (voto), max 24, max 3 per autore contando le proposte.
- [ ] Test in `regole`: con 40 candidati di 10 autori, `riserva.length <= 24`, nessun id in comune con `proposte`, per ogni autore proposte+riserva ≤ 3, ogni voce ha `gruppo`, voti in ordine non crescente dentro la riserva. Con pochi candidati (tutti presi) `riserva` è `[]`.
- [ ] Eseguire `node test/run.mjs regole` → FAIL. Implementare. → PASS. Commit.

### Task 2: `dallaLibreria(books)` pura
**File:** `app.js` (tratto `// <regole>` dopo `nextBooks`), `test/regole.mjs` (in `EXPORTS`).
**Produce:** `dallaLibreria(books)` → `{ seguiti: [{ id: "s:" + idLetto, title, author, series?, seriesNo?, perche }], pila: [{ book, perche }] }`.
- seguiti: Letti con `seriesNext`, nessun libro (di qualsiasi stato) con `sameTitle` uguale, senza doppioni, dal finito più di recente, max 4; `perche` = `Il seguito di «<titolo letto>»`; `seriesNo` = numero + 1 se intero.
- pila: `nextBooks(books, [], () => 0)` (fino a 3), `perche` = la sua `reason`.
- [ ] Test: seguito mostrato; seguito già desiderato o in libreria escluso; due Letti con lo stesso seguito → uno; max 4; pila ≤ 3 e solo Da leggere.
- [ ] FAIL → implementare → PASS. Commit.

### Task 3: memoria, sezione e riempimento
**File:** `app.js` (`NOV_MOTORE`, `leggiNovita`, `scriviNovita`, `giroNovita`, `novitaVisibili`, `renderNovita`, `apriDettaglioNovita`, `aggiungiDesiderio`, clic `[data-libro]`), `style.css` se serve, `test/novita.mjs` (MEM con `motore: 109`).
- `giroNovita` salva `riserva: out.riserva`; `leggiNovita` legge `riserva` (array, default `[]`); leggera: `proposte.slice(0, 12)` senza trama, `riserva: []`; minima `riserva: []`.
- `novitaVisibili`: proposte visibili + dalla riserva (non in libreria, non già tra le visibili) fino a 12.
- Ricerca per id (dettaglio, desideri) anche in `riserva`; `aggiungiDesiderio` anche per gli id `s:` (dai seguiti, con serie).
- `renderNovita`: dopo le proposte (prima degli originali) `<h3>Dalla tua libreria</h3>` con le schede dei seguiti (con «Lista dei desideri») e, se non ci sono uscite/proposte/originali, le schede della pila (tocco su copertina o titolo → `openBook`). Il gruppo compare anche nei messaggi «Dai qualche voto…» e «Le novità arrivano…». «Niente di nuovo» solo se anche il gruppo è vuoto.
- [ ] Test `novita`: (a) proposta presa → al suo posto compare la prima della riserva, nello stesso gruppo; il dettaglio della sostituta si apre; (b) Letto con `seriesNext` → «Dalla tua libreria» con il seguito e «Lista dei desideri» che lo salva desiderato; (c) memoria senza proposte né uscite → pila con «In pila» e niente «niente di nuovo»; tocco → scheda del libro; (d) memoria piena → leggera con riserva vuota (adattare `piena`).
- [ ] FAIL → implementare → PASS. Commit.

### Task 4: riga su Google Books
**File:** `app.js` (`giroNovita`, `renderNovita`), `test/novita.mjs`.
- `prova(run, extra, fonte)`; il giro salva `googleGiu: true` se tutte le richieste a Google sono fallite (e almeno una fatta), altrimenti `false`.
- `renderNovita`: se `n.googleGiu`, `<p class="hint nov-fonte">…</p>` sotto il titolo.
- [ ] Test: `cfg.googleFail` (solo Google 503) → memoria `googleGiu === true` e riga visibile; giro normale → niente riga.
- [ ] FAIL → implementare → PASS. Commit.

### Task 5: chiusura
- [ ] `VERSION` v109 in `sw.js`; `docs/funzioni.md` (voce Novità), `docs/storia.md`, CLAUDE.md (v109).
- [ ] `node test/run.mjs` completo, screenshot della sezione (390 e 1366, chiaro e scuro).
- [ ] Revisione finale; push su `anteprima`; Diego prova; poi `main`.
