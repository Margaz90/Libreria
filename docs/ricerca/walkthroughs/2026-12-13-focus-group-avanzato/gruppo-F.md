# Gruppo F — I primi 5 minuti di un invitato (v107)

[SYNTHETIC] Tutto ciò che segue è un'ipotesi: persone sintetiche, nessuna intervista reale. Da provare con i primi invitati veri.

Metodo: skill `om-synthetic-users` in modo `validate`, su carta (schermate v107 e codice), **4 persone × 2 giri** (nel secondo giro la stessa persona in una situazione diversa: sera tranquilla / di fretta). Si riporta come risultato solo ciò che compare in entrambi i giri; il resto è in «Visto una volta». Limiti: un solo agente simula tutte le persone (non quattro contesti separati, quindi c'è il rischio che si somiglino); la porta d'ingresso non è nelle schermate e l'ho letta nel codice (`mostraPorta`, `accessoHTML` in `app.js` 3044–3141); la schermata 17 mostra un utente **non** collegato, mentre un invitato vero dopo la porta è collegato e vede il testo di `renderNotice` (`app.js` 1401–1403), con «Aggiungi il primo libro» come pulsante principale.

| Id | Persona (ruolo, senza biografia) | Base | Telefono |
|---|---|---|---|
| F1 | Amica di Diego, poco pratica di tecnologia, legge 10–15 libri l'anno di carta | S3 `[DOCUMENT]`, abitudini `[ASSUMPTION]` | iPhone, Safari |
| F2 | Collega che usa Goodreads da anni, circa 400 libri con voti | S2 `[DOCUMENT]`, Goodreads `[BENCHMARK]` | iPhone |
| F3 | Ragazzo con telefono Android, legge ebook e manga | S4 `[DOCUMENT]` | Android, Chrome, 360 px |
| F4 | Pensionato che legge molto (biblioteca), usa poco le app, caratteri grandi | S5 «poco legato alle app» `[ASSUMPTION]` | iPhone vecchio, 320 px |

## 1. In breve

- **Nessuna guida all'installazione sulla Home**, né per iPhone né per Android: l'app non contiene la parola «Home» rivolta all'utente (visto: nessun testo in `app.js`/`index.html`; l'unica istruzione è il messaggio che Diego scrive a mano, `docs/invitati-passi.md` passo 5). 4 persone su 4, entrambi i giri.
- **L'ordine «prima installa, poi entra» non è detto da nessuna parte**, ma su iPhone conta: l'app sulla Home ha una memoria separata da Safari (CLAUDE.md, «Dati»), quindi chi entra in Safari e poi installa deve rifare l'accesso. Con il link via email nell'app installata il rito «tieni premuto, Copia, incolla» si fa due volte. F1, F2, F4 (gli utenti iPhone), entrambi i giri.
- **La porta non dice cos'è l'app**: «Questa libreria è su invito: entra con il tuo account» (`app.js` 3127). «Libreria» suona come la libreria di Diego; non si capisce che si avrà una libreria propria e privata. 4 su 4.
- **La schermata vuota da collegato promette poco**: tre scaffali vuoti, «0 di 30 nel 2026» (obiettivo che l'invitato non ha scelto), nessun esempio di cosa si otterrà. Il primo valore arriva solo dopo il primo libro con copertina. 3 su 4 (F1, F3, F4).
- **Goodreads: l'app accetta il CSV ma non dice dove prenderlo**, e l'esportazione di Goodreads si fa dal sito, non dall'app per telefono `[BENCHMARK, da verificare]`. Dopo l'import: niente ISBN letto dal CSV (`libriDaTabella`, `app.js` 3317–3327), copertine solo con «Cerca copertine» nell'avviso, pallini sui letti senza «Date read». F2 in entrambi i giri, con 400 libri.
- **Risolto nelle v106–v107** e non più barriera: stelle facoltative con «Senza voto», nome dell'invitato nella scheda, link via email spiegato a passi, «Codice» al posto di «ISBN» sul pulsante.
- **Restano due residui di «ISBN»**: segnaposto «Titolo, autore o ISBN» (`app.js` 2478) e «Come funziona» che parla del pulsante «ISBN», che ora si chiama «Codice» (`app.js` 3540). Difetto verificato.

## 2. Cosa funziona già bene (da non toccare)

- Porta con Google in un tocco (sul sito Firebase anche nell'app installata su iPhone, `accessoModo`): F2 e F3 entrano senza pensarci.
- Messaggio di libreria vuota da collegato: tre strade chiare (primo libro, file, «se avevi già libri arrivano da soli»). Ordine giusto: «Aggiungi il primo libro» principale.
- Nuovo libro che parte dalla ricerca, con «Codice» e «Inserisci a mano» (schermata 07): F1 e F4 trovano il libro sul comodino con il codice a barre.
- «Come ti chiami?» al primo ingresso con email: il nome in alto («Libreria di …») fa sentire la libreria propria (F1, F4).
- Import con conteggi prima di importare («Pronti: 412 libri nuovi») e copia di sicurezza prima (`collegaImport`): F2 si fida.
- Errore chiaro per chi non è invitato («Chiedi a Diego di aggiungerti», `app.js` 3122).

## 3. Problemi e opportunità

| Priorità | Cosa | Prova | Esperti | Peso | Proposta |
|---|---|---|---|---|---|
| Alta | Nessuna guida all'installazione sulla Home | Visto: nessun testo nell'app; solo il messaggio di Diego | 4/4 | Leggero | Riga nella porta, diversa per iPhone e Android, solo se l'app non è già installata (`navigator.standalone`, `display-mode: standalone`) |
| Alta | Ordine installa→entra non spiegato; su iPhone doppio accesso | Visto: memoria separata (CLAUDE.md); `accessoHTML` | 3/4 (iPhone) | Leggero | Sulla porta in Safari su iPhone: «Prima aggiungila alla Home, poi entra da lì» |
| Alta | La porta non dice cos'è l'app né che la libreria è propria e privata | Visto: `app.js` 3127 | 4/4 | Leggero | Una frase: «La tua libreria personale: i libri letti, in lettura e da leggere. La vedi solo tu.» |
| Media | Goodreads: non si dice dove si scarica il CSV | Visto: `openCarica` 3498; dove si esporta: `[BENCHMARK]` | 2/4 (F2, F3 che ha un'amica su Goodreads) | Leggero | Due righe nella scheda «Carica da un file»: «Da computer: Goodreads → My Books → Import and export → Export Library» |
| Media | Dopo l'import di Goodreads: niente copertine se non si tocca l'avviso; ISBN del CSV ignorato | Visto: `openCarica` 3508 (toast «Cerca copertine»), `libriDaTabella` 3320–3327 | 1/4 ma in entrambi i giri | Leggero | Leggere la colonna ISBN13 di Goodreads; cercare le copertine da sé dopo un import grande (con la rete) |
| Media | Primo valore tardivo: schermata vuota con obiettivo «0 di 30» non scelto | Visto: schermata 17 | 3/4 | Leggero | Nascondere l'anello finché non c'è un letto o un obiettivo scelto; nella libreria vuota una riga su cosa si ottiene |
| Media | Residui di «ISBN» dopo la v106 | Visto: `app.js` 2478, 3540 | 2/4 (F1, F4) | Leggero | «Titolo o autore»; in «Come funziona» «con «Codice»» |
| Bassa | Il link via email resta faticoso per chi non usa Google | Visto: `accessoHTML` (testo migliorato v106) | 2/4 (F1, F4) | Medio | Lasciare così ma dirlo nel messaggio di invito; misurare con i primi invitati |
| Bassa | Nessun richiamo dopo il primo giorno | Supposto | 2/4 (F3, F4) | Medio | Niente notifiche (app leggera): basta che la prima schermata con un libro «in lettura» sia utile; da verificare |

## 4. Temi del gruppo

### Il percorso, passo per passo (cosa pensano, dove si fermano)

| Passo | F1 amica, iPhone | F2 Goodreads | F3 Android | F4 pensionato |
|---|---|---|---|---|
| Invito (messaggio di Diego) | Apre il link per fiducia | «Un'altra app? Che cosa fa meglio di Goodreads?» | Apre in Chrome | Chiede alla figlia cosa vuol dire «aggiungila alla Home» |
| Porta | Entra con Google (la più facile). Pensa di entrare nella libreria di Diego | Google, subito | Google, subito. Non vede istruzioni per Android, ma Chrome a volte propone «Installa» `[supposto]` | Non ha Google sul telefono: link via email, si perde tra Mail e app. **Rischio abbandono** |
| Home | Non la aggiunge: resta in Safari. Dopo due giorni non ritrova la scheda. **Abbandono silenzioso** | La aggiunge dopo essere entrato in Safari: dentro l'app installata deve rientrare. Fastidio, non abbandono | La installa dal menu ⋮ solo se ci pensa | Non sa farlo; rimane un link nei messaggi |
| Libreria vuota | «Aggiungi il primo libro», trova il libro con il codice | «Carica da un file»: dove trovo il CSV? Va al computer | Cerca un manga per titolo | Scritte piccole a 320 px, ma il pulsante principale è chiaro |
| Primo libro o file | Copertina che compare: primo momento di piacere | 412 libri dentro, dorsi disegnati senza copertina, pallini sui letti senza data | Ebook: nessun codice, cerca per titolo; «Senza voto» lo salva dal dover votare | Inserisce un libro della biblioteca e lo segna «In lettura» |
| Prima settimana | Torna se l'icona è sulla Home | Torna per le Statistiche e le Novità degli autori: è il pubblico che ne trae più valore | Usa +10 se l'ha installata, altrimenti la dimentica | Torna solo se qualcuno gli rimette il link davanti |

Il punto di rottura comune è l'**installazione**, non l'accesso: chi non mette l'icona sulla Home la perde di vista entro pochi giorni (F1, F3, F4, entrambi i giri; supposto, da confermare).

### Guida all'installazione (iPhone e Android)

| Soluzione | Pro | Contro |
|---|---|---|
| A. Solo il messaggio di invito di Diego (oggi) | Zero codice | Dipende da come Diego lo scrive; non vale per Android; si perde |
| B. Una riga sulla porta, diversa per sistema, nascosta se già installata | Pochi byte; arriva al momento giusto (prima dell'accesso); risolve anche l'ordine su iPhone | Va scritta bene per Safari (Condividi → Aggiungi alla schermata Home) e per Chrome (⋮ → Installa app); da provare su veri telefoni |
| C. Pulsante «Installa» con l'evento del browser su Android | Un tocco su Android | Solo Chrome/Android; più codice; su iPhone non esiste |
| D. Pagina «Come installarla» con immagini | La più chiara per F4 | Pesa (immagini) e va tenuta aggiornata a ogni iOS |

Gli esperti convergono su **B** (4/4); C solo come aggiunta futura (1/4, F3).

### Spiegazione «su invito»

La parola «invito» oggi fa due lavori: dice «non è pubblica» ma anche «è di qualcun altro». Proposta convergente (4/4): sulla porta, sotto il titolo, «La tua libreria personale: libri letti, in lettura e da leggere. Ci entri su invito di Diego; i tuoi libri li vedi solo tu.» Il link alla privacy c'è già. Peso trascurabile.

### Esportazione da Goodreads

- Dove si fa: dal sito di Goodreads (anche dal browser del telefono in versione computer), «My Books» → «Import and export» → «Export Library»; il file arriva per email o da scaricare `[BENCHMARK, da verificare: Goodreads cambia spesso i menu]`.
- Cosa arriva oggi in MyLibrary (visto, `libriDaTabella`): titolo, autore, voto, pagine, anno, data di lettura, scaffale (read / currently-reading / to-read), recensione nelle note. Non arrivano: ISBN (le colonne ISBN/ISBN13 di Goodreads, scritte come `="978…"`, sono ignorate), data di inizio, scaffali personalizzati (il libro diventa «Da leggere» per `clean`, supposto).
- Effetto su F2: copertine solo dopo «Cerca copertine» (avviso temporaneo), ricerca per titolo meno precisa senza ISBN, molti pallini «periodo da aggiornare» sui vecchi letti senza data. In entrambi i giri F2 dice «sembra che debba sistemare 400 libri».

### Primo valore percepito

- Visto: il primo libro con copertina è il primo momento piacevole (scaffale in legno che si riempie). Prima di quello, tutto è vuoto.
- Per F2 il valore arriva subito (Statistiche per anno dei suoi 400 libri); per F1 e F4 dopo il primo libro «In lettura» con la barra delle pagine; per F3 forse mai, se non installa.
- L'obiettivo «0 di 30» su una libreria vuota è letto come un compito già in ritardo (F1, F4, entrambi i giri).

### Confronto con il focus group del 19 novembre

| Tema del 19 novembre | Oggi (v107) |
|---|---|
| Stelle obbligatorie (9/10) | **Risolto** (v107, «Senza voto», Salva non si blocca) |
| «nella libreria di Diego» nella scheda | **Risolto** (v106) |
| Link via email incomprensibile (7) | **Migliorato** (testo a passi, v106); resta faticoso per chi non usa Google |
| «ISBN» ed «edizione giusta» (6) | **Quasi risolto**: «Codice», «Tocca il tuo libro»; restano segnaposto e «Come funziona» |
| Avvisi che sembrano compiti (6) | **Migliorato** (v106); l'obiettivo «0 di 30» a libreria vuota resta |
| Dove si prende il CSV di Goodreads (4) | **Aperto** |
| Android e installazione sulla Home (visto una volta, P04) | **Aperto**, ed è qui il primo punto di abbandono |
| Promemoria per chi legge poco (P10) | Aperto; ancora visto da poche persone |

### Visto una volta (non è un risultato)

- F3: vorrebbe una categoria «manga/fumetti».
- F4: chiede di poter ingrandire le scritte senza lo zoom del telefono.
- F2: vorrebbe esportare di nuovo verso Goodreads (già sentito il 19 novembre da P02/P07).

### Da confermare con persone vere

| # | Ipotesi | Chi | Come |
|---|---|---|---|
| 1 | Senza guida, chi non installa abbandona entro una settimana | i primi 3–5 invitati | Dopo 7 giorni: «Dove hai l'app? Quante volte l'hai aperta?» |
| 2 | Su iPhone si entra in Safari e poi si deve rientrare dall'icona | 2 invitati iPhone | Osservare il primo ingresso, contare gli accessi |
| 3 | La porta fa pensare alla libreria di Diego | 3 invitati | Mostrare la porta: «Di chi è questa libreria?» |
| 4 | Chi ha Goodreads non trova l'esportazione da solo | 1–2 utenti Goodreads | Compito: «porta i tuoi libri», senza aiuto |
| 5 | L'obiettivo «0 di 30» pesa a libreria vuota | invitati che partono da zero | Domanda dopo il primo giorno: «Cosa ti è sembrato di dover fare?» |

## 5. Le 3 cose che farei per prime

1. **Una riga sulla porta per installare sulla Home**, diversa per iPhone (Safari: Condividi → Aggiungi alla schermata Home; «fallo prima di entrare») e Android (Chrome: ⋮ → Installa app), nascosta se l'app è già installata. Peso: poche righe di testo, nessuna immagine.
2. **Una frase che dica cos'è l'app e che la libreria è propria**, sulla stessa porta, al posto di «Questa libreria è su invito: entra con il tuo account».
3. **Goodreads in due righe** nella scheda «Carica da un file» (dove si esporta), più la lettura della colonna ISBN13 del CSV; insieme, togliere i due residui di «ISBN».

Personas: docs/ricerca/walkthroughs/2026-12-13-focus-group-avanzato/gruppo-F.md
Walkthrough: docs/ricerca/walkthroughs/2026-12-13-focus-group-avanzato/gruppo-F.md
Runs: 2 runs × 4 personas; 7 findings survived every run; saturation not reached
Parity: no real interviews to compare
Hypotheses: 5 to confirm with real users
Next: none
