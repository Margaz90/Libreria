# Gruppo C — Stato attuale ed evoluzioni future (13 dicembre 2026)

Focus group simulato: **ipotesi sintetiche**, da confermare con persone vere. App v107. Solo lettura: nessun file dell'app toccato.

**Esperti simulati (4)**
- **Marta Ricci**, product manager di app consumer (abbonamenti, retention). Spinge per crescere e misurare.
- **Paolo Ferri**, ingegnere software senior. Guarda la manutenibilità e il "fattore autobus".
- **Chiara Lodi**, esperta di abitudini e behavioral design. Diffida delle meccaniche da gioco.
- **Sara Gentile**, invitata realistica: 38 anni, Android (Pixel), legge 10–12 libri l'anno, usa anche il computer al lavoro.

Legenda: **[visto]** = con prova nel repository; **[supposto]** = ragionamento senza prova. Tra parentesi quanti esperti sostengono il punto (su 4).

## 1. In breve

1. **Il prodotto è maturo e coerente per un uso personale**: 107 versioni in circa sei settimane di lavoro intenso, stile riconoscibile, regole pure provate da Node. (4/4)
2. **Il rischio principale non è una funzione che manca: è il peso da mantenere.** `app.js` pesa 298 KB in un solo file e la suite dura 14 minuti. La documentazione va letta prima di ogni modifica e in parte non è più aggiornata. (3/4: Paolo, Marta, Chiara)
3. **Le fonti esterne sono il punto più fragile**: 7 versioni (v66–v72) per un solo problema di Google con gli ISBN, più Wikidata con pause e query mai provate dal vivo. (3/4)
4. **Abitudine**: l'obiettivo annuale e il racconto dell'anno bastano. Niente giorni di fila né notifiche quotidiane. Al massimo una spinta leggera, opzionale, legata al libro in lettura. (3/4; Marta vorrebbe di più)
5. **Prima di aggiungere, togliere**: alcune parti sono pensate per un solo utente (acquisti da Gmail, pagine di diagnosi, cinque nomi per gli stessi documenti). (3/4)
6. **Android e computer contano già per gli invitati**: oggi i test li coprono come dimensioni dello schermo, ma niente spiega come installare l'app su Android. (3/4: Sara, Marta, Chiara)
7. **Se Diego si ferma per mesi** l'app continua a girare (è statica e offline), ma tre cose possono rompersi da sole: le quote di Google Books, le API di Wikidata e Open Library, e l'SDK e le regole di Firebase. (4/4)

## 2. Cosa funziona già bene (da non toccare)

- **Regole pure isolate e provate senza browser** [visto: 13 tratti `// <regole>` in `app.js`, gruppo `regole` in meno di un secondo]. È il miglior investimento fatto per la manutenzione. (4/4)
- **Un solo punto di salvataggio** `salvaLibro` e un solo modulo `lettura` [visto: storia v76–v77]. Hanno tolto nove modi diversi di salvare. (Paolo, Marta)
- **Nessun build e nessuna dipendenza a runtime**, a parte ZXing e Firebase caricato solo al bisogno [visto: `sw.js` riga 10, `cloud.js` 22 KB]. Si apre in 0,2 s [visto: storia v93]. (4/4)
- **Il ciclo anteprima → prova sul telefono → pubblicazione** e i test prima del push [visto: `.claude/hooks/test-prima-del-push.mjs`, `docs/anteprima-passi.md`]. (Paolo, Marta)
- **La calma**: niente social, niente classifiche (non-goal N01 nel product brief). Gli scaffali degli anni nelle Statistiche sono un rinforzo "di identità", non di prestazione [visto: schermata 09]. (Chiara, Sara)
- **L'obiettivo sullo scaffale «Letti»** («21 di 30 nel 2026») si vede senza essere invadente [visto: schermata 01]. (3/4)

## 3. Problemi e opportunità

| Priorità | Cosa | Prova | Esperti | Peso | Proposta |
|---|---|---|---|---|---|
| Alta | Documentazione non allineata: CLAUDE.md dice «circa 8 minuti, 640 controlli», mentre `docs/strumenti.md` e l'hook dicono 14 minuti; le chiamate `ok(` nei test sono circa 1259 | [visto] `CLAUDE.md` sezione Strumenti; `docs/strumenti.md`; `grep -c 'ok(' test/*.mjs` | 3 (Paolo, Marta, Chiara) | leggero | Una sola fonte per i numeri (in `docs/strumenti.md`); in CLAUDE.md solo un rinvio |
| Alta | CLAUDE.md da 21 KB, letto in ogni sessione, con molto dettaglio storico (versioni, date di installazione delle skill) | [visto] `ls -la CLAUDE.md` = 21 641 byte; `docs/funzioni.md` 55 KB | 3 (Paolo, Marta, Chiara) | leggero | Tenere in CLAUDE.md solo regole e mappa (circa 6–8 KB); storia e dettaglio nei file collegati |
| Alta | Suite di 14 minuti a ogni push su `main`, vicina al limite di 18 | [visto] hook, avviso all'80% aggiunto il 12 dicembre | 3 (Paolo, Marta, Sara*) | medio | Due livelli: un gruppo rapido (regole, salvataggio, lettura, sicurezza: 1–2 minuti) a ogni push; la suite completa ogni notte o prima delle versioni grafiche. *Sara: "a me basta che non si rompa" |
| Alta | Fonti esterne fragili: Google Books con chiave pubblica e quota condivisa da tutti gli invitati | [visto] `app.js` riga 8 `GBOOKS_KEY`; storia v66–v72; CLAUDE.md «attenzione alla quota» | 3 (Paolo, Marta, Sara) | medio | Decidere un ordine fisso (Apple → Open Library → Google) e smettere di inseguire Google; misurare quante ricerche fanno gli invitati |
| Media | `app.js` monolitico: 3833 righe ma 298 KB (righe fino a 666 caratteri), tutto dentro una sola funzione | [visto] `head app.js`, `awk length` | 2 (Paolo, Marta) | pesante | Non spezzarlo adesso (rischio primo avvio, vedi v79). Spostare fuori, caricati al bisogno come `cloud.js`, solo i blocchi grandi e rari: Novità, Serie e Wikidata, import Excel |
| Media | Nessuna guida all'installazione per Android e per il computer | [visto] nessun `beforeinstallprompt` in `app.js`; focus group del 19/11, P04 | 3 (Sara, Marta, Chiara) | leggero | Una riga in «Come funziona» con i passi per Chrome su Android e su computer |
| Media | Funzioni per un solo utente dentro il prodotto: acquisti da Gmail, `diagnosi-serie.html`, `completa-isbn.html`, «Verifica le ricerche» | [visto] radice del repository; Altro → Copertine e serie (schermata 14) | 3 (Paolo, Chiara, Sara) | leggero | Nasconderle agli invitati (come «Invitati») o spostarle in una cartella `strumenti/` fuori dall'app |
| Media | Query SPARQL della serie mai provate dal vivo | [visto] CLAUDE.md, «Altre idee in sospeso» | 2 (Paolo, Marta) | leggero | Provarle una volta sull'iPhone; se non trovano quasi nulla, lasciare la serie solo a mano |
| Bassa | Cinque nomi per la stessa documentazione (CLAUDE.md, LEGGIMI.md, README.md, CONTEXT.md, docs/) | [visto] radice del repository | 2 (Paolo, Chiara) | leggero | README unico per le persone, CLAUDE.md per Claude, il resto in docs/ |
| Bassa | Nessuna misura dell'uso reale degli invitati | [supposto] nessuna analytics, per scelta | 2 (Marta, Chiara) | leggero | Niente tracciamento: chiedere a voce dopo 2 settimane e dopo 2 mesi, con 3 domande fisse |

## 4. Temi specifici

### 4.1 Stato attuale: ritmo e problemi ripetuti

**Ritmo [visto, `git log`]**: 177 commit dal 29 ottobre; picchi di 37 commit il 17 novembre e di 24 il 19; poi una pausa dal 20 novembre al 12 dicembre. La pausa di tre settimane è passata senza guasti (supposto: nessuna versione di emergenza in storia).

**Problemi che tornano [visto, `docs/storia.md`]**:
- **Fonti esterne**: v53–v55, v59–v61, v66–v72 e v78. È il tema che ha consumato più versioni.
- **Layout sul telefono**: v97 e v98 (schede tagliate), v101, v103, v104 (prima schermata). È normale per un'app molto curata, ma ogni giro richiede un'anteprima.
- **Aggiornamento sul telefono**: v39, v93 e la lezione della v103.2 («ogni anteprima vuole un `VERSION` diverso»).
- **Revisioni a ondate** (v99–v107 in quattro giorni), quasi tutte di testi e calma, quasi nessuna di nuove funzioni. Paolo e Chiara lo leggono come un buon segno: il prodotto si sta assestando.

**Debiti**: documentazione lunga e in parte non aggiornata (3/4); suite lenta (3/4); `app.js` in un solo file (2/4); chiave Google condivisa (3/4).

### 4.2 Roadmap

| Orizzonte | Cosa | Pro | Contro | Peso | Esperti |
|---|---|---|---|---|---|
| 3 mesi | Pulizia della documentazione (CLAUDE.md corto, numeri in un solo posto) | Sessioni più economiche, meno errori di Claude | Un pomeriggio senza novità visibili | leggero | 4/4 |
| 3 mesi | Test in due livelli (rapido a ogni push, completo di notte o a mano) | Push in 2 minuti, nessun rischio di limite | Un errore grafico può arrivare in `main` per qualche ora | medio | 3/4 |
| 3 mesi | Passi di installazione per Android e computer in «Come funziona» | Gli invitati non iPhone restano | Quasi nessuno | leggero | 3/4 |
| 3 mesi | Ascolto dei primi 3–5 invitati veri (stelle, import, link via email) | Sostituisce le ipotesi sintetiche | Serve tempo di Diego | leggero | 4/4 |
| 6 mesi | Novità, Serie e import caricati al bisogno, fuori da `app.js` | File principale più piccolo, avvio più leggero | Rischio del primo avvio offline (già visto nella v79) | medio | 2/4 (Paolo, Marta) |
| 6 mesi | Fonti ridotte: Apple e Open Library per le copertine, Google solo come riserva | Meno quota, meno versioni di emergenza | Qualche copertina italiana in meno | medio | 3/4 |
| 6 mesi | Spinta leggera e facoltativa (vedi 4.3) | Aiuta chi legge poco (P10 del 19/11) | Rischia di rompere la calma | leggero | 3/4 |
| 6 mesi | Vecchio indirizzo GitHub Pages con rimando al nuovo | Un solo sito da curare | Chi ha l'app installata sul vecchio deve reinstallarla | leggero | 2/4 |
| 12 mesi | App iOS nativa (SwiftUI) | Notifiche, widget, fotocamera migliore | Seconda base di codice; Android escluso; 99 $ all'anno; revisione Apple | pesante | 1/4 (Marta); contrari Paolo e Sara |
| 12 mesi | Widget o scorciatoia «pagina di oggi» senza app nativa (scorciatoia di Comandi iOS verso un indirizzo dell'app) | Gesto quotidiano più rapido | Solo iPhone; da verificare | leggero | 2/4 |
| 12 mesi | «Serie da continuare» nelle Statistiche | Motivo concreto per tornare | Dipende da Wikidata, oggi fragile | medio | 2/4 |

**Convergenza**: tutti e quattro mettono **prima la manutenzione e l'ascolto degli invitati veri**, poi le nuove funzioni. L'app nativa divide: 3 su 4 la rimandano finché la PWA basta e gli invitati non sono più di una decina.

### 4.3 Abitudine e motivazione

**Cosa c'è [visto]**: obiettivo annuale con anello (scaffale «Letti», Altro, Statistiche); racconto dell'anno (`openStory`, pulsante «Il racconto» sugli anni passati, schermata 09); pop-up delle uscite degli autori letti; pallino «da aggiornare». **Non ci sono** promemoria, notifiche né giorni di fila [visto: nessun `Notification` o "streak" in `app.js`].

| Leva | Pro | Contro | Peso | Esperti a favore |
|---|---|---|---|---|
| Giorni di fila (streak) | Forte sul breve periodo | Ansia, senso di colpa alla prima pausa; contrario alla calma; la lettura non è quotidiana per tutti | medio | 1 (Marta) |
| Notifiche push quotidiane | Riportano chi dimentica | Su iPhone solo con app installata e permesso; invadenti; manutenzione | medio | 0 |
| Promemoria morbido nell'app: «Sei a pag. 142 di *X* da 12 giorni. Ancora lì?» con «Sì» e «L'ho finito» | Aggiorna i dati, nessun obbligo, si vede solo aprendo l'app | Va tarato (non prima di 10–14 giorni) | leggero | 3 (Chiara, Sara, Paolo) |
| Racconto dell'anno anche a fine dicembre per l'anno in corso | Momento atteso, molto in stile | Una volta l'anno | leggero | 4 |
| Obiettivo «gentile»: a metà anno «sei in linea» o nessun messaggio, mai «sei indietro» | Motiva senza colpa | Quasi nessuno | leggero | 3 |
| Email mensile riassuntiva | Utile a chi legge poco | Servizio esterno, privacy, costi | pesante | 0 |

**Posizione del gruppo**: Chiara: "La motivazione giusta qui è l'identità (*sono una persona che legge*), non la prestazione. Lo scaffale dell'anno già lo fa." Marta resta in minoranza sulla streak, ma accetta il promemoria morbido come prova. Sara: "Se mi arriva una notifica ogni sera la disinstallo; se aprendo l'app mi chiede se ho finito un libro, va bene."

### 4.4 Manutenzione: Diego da solo con Claude Code

**Cosa semplificare** (3–4 esperti):
- **CLAUDE.md**: da 21 KB a circa 7 KB. Togliere le date di installazione delle skill, la storia e i dettagli di colori e icona (sono già in `docs/` e in `CONTEXT.md`).
- **Test**: un gruppo «rapido» e la suite completa separata. Accorpare gruppi nati per una sola versione (`calma`, `chiaro`, `design`, `schermata`, `proposte`, `benvenuto`) in un gruppo «prima schermata» con meno avvii del browser [supposto: il tempo dipende soprattutto da quante pagine si aprono].
- **Fonti**: oggi quattro (Google, Apple, Open Library, Wikidata) più Firebase. Due bastano per copertine e trama [supposto]; Wikidata solo per la serie, su richiesta.

**Cosa togliere o nascondere** (3/4): acquisti da Gmail per gli invitati (già solo per Diego), le due pagine di diagnosi (spostarle fuori dalla radice), «Verifica le ricerche» visibile solo a Diego.

**Rischi se Diego si ferma per mesi**:

| Rischio | Probabilità | Effetto | Prevenzione |
|---|---|---|---|
| Google Books cambia quote o la chiave viene abusata | media | Ricerca peggiore, non bloccante (Apple e Open Library restano) | Google come riserva, non come prima fonte |
| SDK Firebase o azione GitHub (`action-hosting-deploy@v0`, `firebase-tools@15.36.0`) da aggiornare | media | Pubblicazione ferma; l'app online resta | Una nota «cosa fare se la pubblicazione fallisce» in `docs/` |
| Wikidata cambia | alta nel lungo periodo | Serie automatiche non trovate | Già con pausa e serie a mano: accettabile |
| Firebase cambia il piano gratuito o i costi | bassa | Sincronizzazione a rischio | Backup JSON ricordato agli invitati una volta all'anno |
| Diego torna e Claude non ritrova il filo | media | Sessioni lente, errori | CLAUDE.md corto con «da dove ripartire» in 10 righe |

Paolo: "Un'app statica senza build è la cosa più resistente all'abbandono che si possa fare. Il pericolo non è che si rompa: è che, dopo sei mesi, riprenderla costi troppo."

### 4.5 Android e computer

- **Oggi** [visto]: test a 360x780 e 320x568 «anche Android», icona maskable, layout a colonna per il computer (schermate 20–23). Diego usa iPhone, iPad e computer.
- **Per gli invitati** [supposto]: in Italia circa due persone su tre usano Android. Sara: "Su Chrome l'app funziona, ma nessuno mi dice di aggiungerla alla schermata Home; e il tasto indietro?" Il tasto indietro di Android non è mai stato provato [visto: report del 19/11, «Non percorsi»].
- **Domani**: un'app iOS nativa escluderebbe proprio questi invitati. 3 esperti su 4 dicono: la PWA resta la base; il nativo eventualmente solo come aggiunta.

| Scelta | Pro | Contro | Peso |
|---|---|---|---|
| Restare PWA e curare Android (passi di installazione, tasto indietro che chiude le schede) | Un solo codice, tutti dentro | Niente widget né notifiche affidabili su iPhone | leggero |
| App iOS nativa al posto della PWA | Esperienza iPhone migliore | Android e computer esclusi, doppio lavoro | pesante |
| PWA + guscio nativo (Capacitor) per l'App Store | App Store senza riscrivere | Revisione Apple, aggiornamenti più lenti, un'altra cosa da mantenere | medio |

## 5. Le 3 cose che farei per prime

1. **Accorciare CLAUDE.md e allineare i numeri** (test, tempi, versioni) in un solo posto, con un paragrafo «se riprendi dopo mesi». Peso: leggero. (4/4)
2. **Test in due livelli**: un gruppo rapido a ogni push su `main`, la suite completa a mano o di notte. In più, accorpare i gruppi nati per una singola versione. Peso: medio. (3/4)
3. **Ascoltare 3–5 invitati veri, di cui almeno uno con Android**, con passi di installazione in «Come funziona». Su questa base decidere il promemoria morbido sul libro fermo. Peso: leggero. (4/4)
