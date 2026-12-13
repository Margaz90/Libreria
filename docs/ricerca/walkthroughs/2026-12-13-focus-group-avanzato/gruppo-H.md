# Gruppo H — Leggerezza e velocità (soprattutto iPhone vecchi)

Focus group simulato del 13 dicembre 2026, app v107. **Tutto è ipotesi sintetica**: le misure sono vere ma fatte in Chromium con CPU rallentata, non su un iPhone. Va confermato con un iPhone vero.

**Esperti (di fantasia)**
- **Marta Ferrante**, ingegnera di prestazioni web: guarda i millisecondi e il thread principale.
- **Luca Doria**, sviluppatore PWA: guarda service worker, cache e cosa si scarica.
- **Giorgio Sala**, utente con un iPhone SE di seconda generazione e 500 libri, molti con la foto del dorso: guarda solo «si apre subito? si blocca?».
- **Sara Neri**, architetta backend su Firebase: guarda rete, letture di Firestore e costi.

**Come ho misurato.** Script Playwright nel mio spazio temporaneo (`misura.mjs`, `scheda.mjs`, `persist.mjs`), con il server dei test (`test/lib.mjs`, porta 9700), Firebase finto, font e rete esterna bloccati. Libri: i 108 di `libri108()` arricchiti con copertina, ISBN, trama di circa 600 caratteri e 2 libri in lettura, moltiplicati fino a 500 con id diversi. CPU rallentata 4x (come chiede `CLAUDE.md`) e 8x (per avvicinarsi a un iPhone vecchio: **supposto**). Ogni avvio è la mediana di 3 aperture con i dati già salvati. Tutti i processi sono stati spenti alla fine.

## 1. In breve

1. **L'app è già veloce.** Con 500 libri e CPU 4x la prima schermata utile arriva in circa 140 ms, a 8x in circa 340 ms. Lo scorrimento resta a 60 fotogrammi al secondo. La memoria JS è sotto 8 MB. Lo regge la scelta dei 15 libri per scaffale (circa 330 elementi nella pagina, con 110 libri come con 500).
2. **Il peso vero non è l'app ma Firebase.** L'SDK «compat» pesa 515 KB (151 KB compressi): quasi il doppio di `app.js`. Si carica a ogni apertura per chiunque abbia fatto l'accesso, cioè per tutti da quando l'app è su invito.
3. **A ogni apertura il cloud rilegge tutti i libri due volte**: prima con `books().get()` e poi con il listener `onSnapshot`. Con 500 libri sono fino a 1000 letture di Firestore e due giri di dati sulla rete del telefono.
4. **Bug di cache (visto):** il service worker mette font e SDK di Firebase nella stessa cache delle copertine, che tiene al massimo 400 voci e toglie le più vecchie. Con 500 libri i primi a sparire sono proprio il font e Firebase. Fuori casa, senza rete, la sincronizzazione allora non parte.
5. **Limite di spazio con le foto dei dorsi (supposto, con calcolo):** le foto stanno in `localStorage`, che su Safari ha circa 5 MB. Ogni foto pesa da 8,5 KB in su (misurato). Con 500 libri e qualche centinaio di foto si arriva al limite e compare «Spazio esaurito».
6. Al primo avvio i file dell'app si scaricano **due volte**: una dalla pagina e una dal service worker con `cache: "reload"`. Sono circa 130 KB compressi in più, una volta sola.
7. Due punti lenti ma piccoli: «Ordina per Autore» (74 ms a 4x, 151 a 8x) e la ricerca (65 ms dopo l'attesa di 220 ms; 143 ms a 8x).

## 2. Cosa funziona già bene (da non toccare)

| Cosa | Prova | Esperti |
|---|---|---|
| 15 libri per scaffale («Mostra altri 15») | `shelfHTML`, app.js:1600; i nodi della pagina restano circa 325 con 500 libri | 4/4 |
| `content-visibility: auto` su scaffali e copertine | style.css:573-574 | 3/4 |
| App aperta dalla copia sul telefono (`copiaPrima`) | sw.js:52-55; dopo il primo avvio nessun file dell'app scende dalla rete | 4/4 |
| Lettore ISBN caricato solo al tocco e tenuto in una cache sua | `loadZXing`, app.js:2484-2488; `LIBS` in sw.js:9 e 78 | 3/4 |
| Foto dei dorsi in chiavi separate (l'elenco dei libri si salva leggero) | `persist`, app.js:152-166 | 3/4 |
| Salvataggi raggruppati (`schedulePersist`, 700 ms) e `patchBook` | app.js:169, 2088. Misurato: scrivere 500 libri (430 KB) costa circa 11 ms a 4x | 3/4 |
| Miniature delle copertine (`thumb`, 120 px per i dorsi) e `loading="lazy"` | app.js:1316, 1442 | 3/4 |
| Icone leggerissime (da 1,8 a 2,7 KB l'una) | file PNG nella radice | 2/4 |

Giorgio, l'utente, lo dice semplice: «Si apre subito e non scatta. Non cambiate il modo in cui è fatta.»

## 3. Problemi e opportunità

| Priorità | Cosa | Prova | Esperti | Peso | Proposta |
|---|---|---|---|---|---|
| Alta | Font e Firebase tolti dalla cache quando le copertine superano 400 voci | sw.js:82-86: `cacheFirst(req)` usa `ASSETS` anche per `fonts.*` e `cdn.jsdelivr.net`; `trim` cancella `keys[0…]`, cioè le voci più vecchie (sw.js:33-37). Con 500 libri e miniature di 2-3 misure si superano le 400 voci | 4/4 (visto) | leggero | Mettere font e `cdn.jsdelivr.net` in `LIBS`, la cache che non si svuota (come `zxing.min.js`). Sono 2 righe in `sw.js` |
| Alta | Due letture complete del cloud a ogni apertura | cloud.js:248 (`books().get()`), poi `listen()` (cloud.js:261 e 167) con un nuovo `onSnapshot` su tutta la collezione | 3/4 (codice visto; il conteggio delle letture è **supposto** dalle regole pubbliche di Firestore) | medio | Quando il dispositivo è già allineato (`ck.uid === user.uid`), saltare la `get()` e passare a `reconcile` la prima istantanea del listener (`reconcile` accetta già `snap`, cloud.js:114) |
| Media | SDK Firebase «compat» da 515 KB (151 KB compressi) a ogni apertura | `CLOUD_SCRIPTS`, app.js:2989-2993; caricato all'avvio se c'è un uid (app.js:3793). Analisi ed esecuzione misurate: 78 ms a 4x, 120 ms a 8x | 2/4 per cambiarlo, 2/4 contrari | pesante | Per ora non cambiarlo: senza build è difficile usare i moduli piccoli. Rivalutare se arrivano lamentele. Basta già la correzione della cache qui sopra |
| Media | Foto dei dorsi in `localStorage` (limite di circa 5 MB su Safari) | app.js:159; foto 56x640 a qualità 0,72 = circa 8,5 KB l'una (misurato, immagine sintetica: le foto vere pesano di più, **supposto**). 500 libri + 80 foto = 1,18 MB | 3/4 | medio | Spostare le foto in IndexedDB (già usato per `libreria-copie`). Intanto mostrare in Backup lo spazio usato |
| Media | Font da Google con un foglio di stile che blocca il primo disegno | index.html:16-18, `<link rel="stylesheet">` verso fonts.googleapis.com | 3/4 | leggero | Tenere il file `woff2` latino (67 KB) nel sito, dentro `SHELL_FILES`, con `@font-face` in `style.css`. Toglie anche una chiamata a Google (privacy) |
| Bassa | Doppio scaricamento al primo avvio | sw.js:15-17 (`cache: "reload"` su tutti i `SHELL_FILES` mentre la pagina li ha appena presi). Misurato: la pagina scarica `index.html`, `style.css` e `app.js` (391 KB), poi il service worker li riscarica | 2/4 | leggero | Accettabile: succede una volta sola. Se serve, alla prima installazione (senza `controller`) usare la cache normale |
| Bassa | «Ordina per Autore» lento con molti libri | `surname3` (app.js:42: `split` + regex) e `localeCompare(…, "it")` dentro il confronto (app.js:1303). 8,6 ms solo di `surname3` nel profilo con 500 libri | 2/4 | leggero | Un `Intl.Collator("it")` creato una volta sola e la chiave dell'autore calcolata una volta per libro prima del `sort` |
| Bassa | La ricerca ridisegna tutto, anche l'hero | `#q.oninput` → `render()` (app.js:3700) → `renderHero`, `renderNav` | 2/4 | leggero | Con la ricerca ridisegnare solo `#main` e il conteggio |
| Bassa | `sfumaFiltri` forza un calcolo del layout a ogni `renderNav` | app.js:1947: legge `scrollWidth` subito dopo `innerHTML`. Prima voce del profilo d'avvio (15 ms a 4x con 500 libri) | 1/4 (Marta) | leggero | Chiamarla in `requestAnimationFrame`. Guadagno piccolo: è un layout che si farebbe comunque |
| Bassa | Copertine «opache» in Cache Storage | Le copertine arrivano senza CORS (`<img>` senza `crossorigin`) e Chrome conta ogni risposta opaca come circa 7 MB di quota (**supposto**, vale soprattutto per Android) | 1/4 (Luca) | — | Da tenere d'occhio. Su iPhone conta poco |

**Dove gli esperti non sono d'accordo (Firebase compat).**

| Scelta | Pro | Contro |
|---|---|---|
| Tenere il «compat» da jsdelivr (oggi) | Nessun build; funziona; in cache dopo il primo accesso; 120 ms a 8x | 515 KB a ogni apertura; si rompe se la cache lo toglie (vedi sopra) |
| Moduli ESM da gstatic (`firebase-firestore.js`) | Nessun build; un po' più leggero | Si riscrive `cloud.js`; risparmio incerto senza tree-shaking |
| API REST di Firestore senza SDK | Leggerissimo | Niente offline, niente listener in tempo reale, accesso da rifare: troppo lavoro e troppo rischio |

Sara e Marta vorrebbero alleggerire. Luca e Giorgio dicono che i numeri misurati non lo giustificano. **Conclusione: prima la cache e le letture doppie, l'SDK dopo.**

## 4. Temi specifici del gruppo

### Peso dei file (misurato con `wc -c` e `gzip -9`)

| File | Byte | Compresso | Quando si scarica |
|---|---|---|---|
| index.html | 7,0 KB | 2,0 KB | primo avvio, poi dalla copia |
| style.css | 86,2 KB | 18,9 KB | primo avvio, poi dalla copia |
| app.js | 297,8 KB | 93,4 KB | primo avvio, poi dalla copia |
| cloud.js | 22,6 KB | 7,7 KB | con `SHELL_FILES` (installazione del service worker) |
| sw.js | 4,4 KB | 1,8 KB | controllo degli aggiornamenti (al massimo ogni 5 minuti tornando nell'app) |
| manifest + 3 icone | 7,0 KB | — | installazione |
| Fraunces latino (woff2) | 67,1 KB | già compresso | primo avvio (Google Fonts), poi cache `ASSETS` |
| Firebase compat (app + auth + firestore) | 514,9 KB | 150,8 KB | primo accesso; poi dalla cache, ma letto a **ogni** apertura |
| zxing.min.js | 336,0 KB | 99,2 KB | solo al primo tocco su «scansiona», poi `LIBS` |

- **Prima volta in tutto:** circa 1,4 MB di file, circa 460 KB compressi. Contano anche i 130 KB del doppio scaricamento.
- **Aperture successive:** 0 KB di file dell'app. Restano i dati di Firestore (vedi punto 3 della sezione 1).
- **Ogni versione nuova:** circa 130 KB compressi (tutto `SHELL_FILES`).
- Confronto con le app concorrenti: non fatto, non avevo dati affidabili sul loro peso.

### Tempi (mediana di 3 avvii; «tocco» = dal clic al fotogramma dopo)

| Misura | 110 libri, CPU 1x | 110 libri, 4x | 500 libri, 4x | 500 + 80 foto, 4x | 500 libri, 8x |
|---|---|---|---|---|---|
| Primo dorso nella pagina | 29 ms | 81 ms | 100 ms | 111 ms | 217 ms |
| Prima schermata dipinta | 42 ms | 123 ms | 139 ms | 155 ms | 342 ms |
| LCP | 48 ms | 132 ms | 148 ms | 156 ms | 320 ms |
| Compiti lunghi (oltre 50 ms) | nessuno | nessuno | nessuno | nessuno | 2 (102 e 105 ms) |
| Apertura scheda (la prima) | 30 ms | 85 ms | 98 ms | 108 ms | 215 ms |
| Apertura scheda (dalla seconda) | — | circa 35 ms | — | — | — |
| Statistiche | 18 ms | 56 ms | 83 ms | 76 ms | 157 ms |
| Novità | 6 ms | 14 ms | 19 ms | 14 ms | 36 ms |
| Ritorno a Libreria | 11 ms | 43 ms | 45 ms | 56 ms | 94 ms |
| «Mostra altri 15» | 9 ms | 36 ms | 43 ms | 34 ms | 62 ms |
| Ordina per Autore | 25 ms | 54 ms | 74 ms | 78 ms | 151 ms |
| Ricerca (oltre i 220 ms di attesa) | 18 ms | 44 ms | 65 ms | 63 ms | 143 ms |
| Scorrimento: fotogramma medio / 95° percentile | 16 / 17 ms | 16 / 18 | 16 / 18 | 16 / 18 | 16 / 19 |
| Memoria JS (avvio → dopo il giro) | 3,6 → 4,3 MB | 3,7 → 4,3 | 5,2 → 7,7 | 5,5 → 8,1 | 5,3 → 7,7 |
| Elementi nella pagina (Libreria / Statistiche) | 330 / 341 | 330 / 335 | 325 / 435 | 321 / 434 | 325 / 435 |
| `localStorage` | 110 KB | 110 KB | 499 KB | 1,18 MB | 499 KB |

**Limiti delle misure:** Chromium non è Safari (JavaScriptCore). La CPU del contenitore è da computer, e quanto un 8x somigli a un iPhone vecchio è **supposto**. Copertine, font e Firebase vero non sono entrati nelle misure (la rete era bloccata). Il tempo del cloud vero (IndexedDB di Firestore, rete) non è misurato.

### Colli di bottiglia per funzione (profilo dell'avvio, 500 libri, 4x)
- `sfumaFiltri` (app.js:1947): 15 ms, quasi tutto calcolo del layout forzato.
- Analisi di `app.js` (funzione esterna, app.js:3): 13 ms.
- `surname3` (app.js:42): 8,6 ms, con l'ordine «Autore» salvato.
- `load` (app.js:141): 3,9 ms per leggere 500 libri. `JSON.parse` + `getItem` di 430 KB: 1,4 ms.
- Apertura scheda: `sync` di `wireRating` (app.js:2253) circa 11 ms per `offsetWidth`/`offsetLeft`, poi `openSheet` (5 ms).

Marta: «Nessuna di queste da sola si sente. Si sistemano solo se si tocca già quel codice.»

### La voce di Giorgio (iPhone SE, 500 libri)
«Quando l'app si apre io vedo i miei libri subito. Il problema non è la velocità: è la paura del messaggio "Spazio esaurito" quando fotografo i dorsi, e il fatto che in metropolitana la sincronizzazione a volte non riparte.» Il secondo punto si spiega con la cache delle copertine che toglie Firebase (**supposto**: lo spiega il codice, non l'ho visto succedere).

## 5. Le 3 cose che farei per prime

1. **Font e Firebase nella cache `LIBS`** (sw.js:82-86). Sono 2 righe, il peso è nullo e si evita che l'SDK e il font spariscano con molte copertine. Va provato con un test che riempie `ASSETS` oltre 400 voci. (4/4)
2. **Una sola lettura completa del cloud a ogni apertura.** Il dispositivo già allineato usa la prima istantanea del listener per `reconcile`. Dimezza letture e traffico. Il lavoro è medio e tocca la sincronizzazione: va letto prima `.claude/rules/sincronizzazione.md` e serve il gruppo `sincronizzazione` dei test. (3/4)
3. **Lo spazio delle foto dei dorsi.** Subito: mostrare in Backup quanto spazio usano (leggero). Dopo: spostarle in IndexedDB (medio), prima che chi ha molti libri arrivi a «Spazio esaurito». (3/4)

Fuori da queste tre: il font Fraunces ospitato nel sito (leggero, aiuta anche la privacy) e `Intl.Collator` per l'ordine per autore, da fare quando si tocca quel codice.
