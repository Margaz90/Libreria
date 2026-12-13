# Gruppo G: accessibilità (focus group avanzato, 13 dicembre 2026, v107)

Esperti simulati (ipotesi sintetica, da confermare con persone vere): **Marta**, cieca, VoiceOver su iPhone; **Gianni**, ipovedente (Testo più grande, Zoom, Contrasto aumentato); **Sara**, revisora WCAG 2.2.

Metodo: `node .claude/hooks/contrasto.mjs style.css` (esce con 0), contrasti ricalcolati anche su coppie che l'hook non guarda, misure con Playwright a 390x844 e 1366x860 sulla libreria di prova, lettura di `index.html`, `style.css`, `app.js`. Le schermate 03, 04 e 22 sono doppioni di 01 e 20: la scheda Letto è stata misurata dal vivo.

## 1. In breve
- Colori quasi tutti a posto: i token superano 4,5:1 in chiaro e scuro. Eccezioni: dorso ocra `#A06A1F` (4,26:1), numeri nelle pillole su computer (3,25:1), bordi dei campi (1,3–1,4:1).
- Difetto più serio: le schede generiche hanno `role="dialog"` e `aria-modal`, ma all'apertura il focus resta sul dorso dietro, con Tab si esce (56 Tab su 80 fuori) e non hanno un nome accessibile. Il racconto dell'anno (`#story`) fa tutto bene: il modello giusto è già nel codice.
- Esc chiude e il focus torna al dorso di partenza.
- Etichette VoiceOver molto curate: nessun pulsante senza nome, nessuna immagine senza `alt`, i dorsi dicono anche «voto da aggiungere».
- I pallini rossi di «Novità» e «Altro» non dicono nulla a VoiceOver.
- Bersagli sotto 44 px: stelle 24x32, pillole alte 33, Dorsi/Copertine 34x28, puntini delle proposte 24, link «Privacy» 44x15.
- Testo più grande di iOS non ha effetto (px fissi, `body` 15 px); lo zoom con due dita è permesso. Etichette della barra in basso 10,5 px.
- Movimento ridotto rispettato quasi ovunque.

## 2. Cosa funziona già bene
| Cosa | Prova | Esperti |
|---|---|---|
| Contrasto dei token principali in chiaro e scuro | `style.css` r. 2–40 | 3/3 |
| `:focus-visible` globale con `--accent` (5,1:1) | `style.css` r. 54 | 3/3 |
| Etichette ricche su dorsi e copertine | `badgeHTML` (app.js r. 1423) | 3/3 |
| Pallini dei dorsi `aria-hidden` con significato nel testo | app.js r. 1423, 2200 | 3/3 |
| Pulsanti di sole icone con `aria-label` | index.html r. 35–75; app.js r. 1563, 1579 | 2/3 |
| Messaggi di stato: toast `role=status`, errori date `role=alert`, barra «modifiche non salvate» | app.js r. 46, 2160–2197 | 3/3 |
| Esc chiude e il focus torna al punto di partenza | `closeSheet` r. 2178 | 3/3 |
| Racconto dell'anno: focus intrappolato, Esc, `aria-label`, regione live | app.js r. 1880–1930 | 3/3 |
| Menu «Ordina» con frecce e `aria-expanded` | app.js r. 3700–3720 | 2/3 |
| La pressione prolungata ha sempre un'alternativa nella scheda | `openQuick` r. 2116 | 3/3 |
| Zoom non bloccato; input a 16 px | index.html r. 5; style.css r. 51 | 2/3 |
| `prefers-reduced-motion` su schede, scaffali, menu, racconto | style.css r. 310, 427, 636–640… | 3/3 |
| Avvisi «Annulla» di 10 s con focus sensato | `toast` r. 58–66 | 2/3 |

## 3. Problemi e opportunità
| Priorità | Cosa | Prova | Esperti | Peso | Proposta |
|---|---|---|---|---|---|
| Alta | Schede: focus che non entra, Tab che esce, sfondo non `inert` | Playwright; `openSheet` r. 2135–2141 | 3/3 | leggero (~10 righe) | `inert` su `.wrap` e `#dock` in `openSheet`, focus sul titolo (`tabindex=-1`), togliere in `closeSheet` |
| Alta | Schede senza nome accessibile | `role="dialog"` senza `aria-labelledby` | 2/3 | leggero | `aria-labelledby` sull'`h2` della scheda |
| Alta | Pallini di Novità e Altro solo visivi | `#nov-dot`, `#archive-dot`; r. 689, 1394 | 3/3 | leggero | Testo `.sr` («ci sono uscite nuove», «backup da fare») aggiornato insieme a `hidden` |
| Media | Stelle 24x32 senza stato per VoiceOver | `rateHTML` r. 2183 | 3/3 | leggero | 36x44 e `aria-pressed` o `radiogroup` |
| Media | Testo più grande ignorato; testi da 8,5–10,5 px | style.css r. 222, `.mlab` | 2/3 | medio | `html { font: -apple-system-body }`, passaggio graduale a `rem`; minimo barra in basso a 11 px |
| Media | Pillole alte 33 px | `.pill` r. 203 | 2/3 | leggero | `min-height: 44px` con bordo trasparente |
| Media | Dorsi/Copertine 34x28 | `.viewsw-m` | 2/3 | leggero | area di tocco 44x44 con `::after` |
| Media | Puntini delle proposte larghi 24 | style.css r. 594 | 2/3 | leggero | 32 px, oppure lasciare (minimo AA 24 px) |
| Media | Bordi dei campi 1,31–1,44:1 (WCAG 1.4.11 chiede 3:1) | `--rule #CDD2C9` | 2/3 | leggero | token `--field` `#87937E` chiaro, `#5A7070` scuro, solo su input/select/textarea |
| Media | Dorso ocra 4,26:1 | `BINDINGS` r. 9 | 2/3 | leggero | `#99651E` (4,60:1) |
| Media | Numeri nelle pillole con `opacity .75` | r. 204 | 1/3 | leggero | togliere l'opacità |
| Media | Focus corallo di «Il tuo anno» 2,59:1 in chiaro | `.story-btn:focus-visible` | 1/3 | leggero | `outline-color: var(--accent)` |
| Media | Link «Privacy» 44x15 | Playwright | 2/3 | leggero | `min-height: 44px` |
| Bassa | `--badge` in scuro 3,27:1 | calcolo | 1/3 | — | passa 3:1; spiegare «pallino rosso» nell'aiuto |
| Bassa | Segnaposto della ricerca 4,40:1 | r. 598 | 1/3 | leggero | togliere `opacity .9` |
| Bassa | Pillole `role=radio` con una fermata di Tab ciascuna | tabulazione misurata | 1/3 | leggero | tabindex mobile o `aria-pressed` |
| Bassa | Transizioni minori fuori da reduced-motion | r. 467, 734, 581 | 1/3 | leggero | aggiungerle al blocco r. 636–640 |
| Bassa | «Cosa leggo adesso?» è un `h3` senza `h2` sopra | misura | 1/3 | leggero | `h2` nell'hero |

## 4. Temi specifici
### 4.1 Contrasto (chiaro / scuro)
| Coppia | Chiaro | Scuro | Esito |
|---|---|---|---|
| `--ink` su `--bg` / `--surface` | 12,68 / 13,93 | 14,36 / 12,77 | OK |
| `--muted` su `--bg` / `--surface` | 4,96 / 5,45 | 6,76 / 6,01 | OK |
| `--title` su `--bg` / `--surface` | 7,10 / 7,80 | 14,91 / 13,25 | OK |
| `--accent` su `--bg` / `--surface` / `--paper` | 5,14 / 5,64 / 5,79 | 5,86 / 5,21 / 4,77 | OK |
| `--accent-ink` su `--accent` | 5,71 | 6,22 | OK |
| `--coral` su `--bg` | 2,59 | 5,86 | solo dettagli (salvo il focus di `.story-btn`) |
| Bianco su `--badge` | 4,83 | 4,83 | OK |
| `--rule` (bordi dei campi) | 1,31–1,44 | 1,33–1,49 | sotto 3:1 |
| Crema sul dorso ocra | 4,26 | — | sotto 4,5 |
| `.pill b` con opacità | 3,25 | 4,02 | sotto 4,5 |

L'hook `contrasto.mjs` controlla solo i token: non vede opacità, colori in `app.js` (`BINDINGS`) né bordi dei campi. Si potrebbe estendere (pro: rete automatica; contro: più regole da mantenere).

### 4.2 VoiceOver (Marta)
Dorsi comodi grazie alle etichette; 108 in fila sono tanti, il paginatore aiuta. La scheda si apre ma VoiceOver resta sul dorso: primo problema da risolvere. La pressione prolungata con VoiceOver è poco nota, ma la scheda fa le stesse cose. I pallini di Novità e Altro non vengono letti.

### 4.3 Testo grande e zoom (Gianni)
Testo in px fissi: Testo più grande di iOS non ha effetto. Con testo al 200 % a 390 px nessuno scorrimento orizzontale (buon segno). Manca `@media (prefers-contrast: more)` (facoltativo).

### 4.4 Gesti, tempi, stati a colori (Sara)
Pressione prolungata: gesto a un punto, alternativa presente. Pallini percepibili anche senza distinguere il rosso (1.4.1 ok). Avvisi «Annulla» di 10 s con correzione possibile da Backup (2.2.1 ok).

### 4.5 Bersagli sotto 44 px (390x844)
Stelle 24x32; pillole 46–85x33; Dorsi/Copertine 34x28; puntini 24x44; «Privacy» 44x15; «Chiudi»/«Annulla» 43 px (trascurabile); dorsi stretti 20–44 di larghezza ma alti 88–183 (accettabile).

## 5. Le 3 cose che farei per prime
1. Schede accessibili: `inert` su sfondo e barra, focus sul titolo, `aria-labelledby` (circa 10 righe, vale per tutte le schede).
2. Stelle 36x44 con `aria-pressed` e testo per i pallini di Novità e Altro.
3. Quattro correzioni di colore: ocra `#99651E`, `--field` sui campi, `.pill b` senza opacità, focus di `.story-btn` in `--accent`; con pillole e Dorsi/Copertine a 44 px.
