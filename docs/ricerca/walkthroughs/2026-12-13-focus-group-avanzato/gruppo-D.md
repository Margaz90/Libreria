# Gruppo D — MyLibrary sull'App Store? (13 dicembre 2026)

Analisi per un eventuale porting su App Store, partendo dalla v107. Applicata la skill `apple-appstore-reviewer` (registro dei rischi P0–P3). MyLibrary oggi è una PWA e non ha un progetto Xcode: ogni controllo che richiede `Info.plist`, entitlements o `PrivacyInfo.xcprivacy` è segnato **da verificare**. Tutto è **ipotesi sintetica** da confermare con persone vere e, per la revisione, con Apple.

**Esperti simulati**
- **Marco Ferri**, sviluppatore iOS nativo (SwiftUI, WidgetKit). Per lui un'app vera è nativa.
- **Elena Russo**, sviluppatrice ibrida (Capacitor). Vuole riusare il codice che già funziona.
- **Paolo Gentile**, ex revisore e oggi consulente App Store. Guarda solo cosa fa rifiutare un'app.
- **Sara Conti**, consulente di costi e tempi per sviluppatori che lavorano da soli. Vede il conto e il calendario.

## 1. In breve

1. **Per Diego e i suoi invitati l'App Store non serve** (4 su 4). L'introduzione delle linee guida lo dice da sola: per un'app da mostrare «a familiari e amici» l'App Store «isn't the best way» ([Guidelines, Introduzione](https://developer.apple.com/app-store/review/guidelines/)).
2. **Il ritmo di lavoro non regge la revisione** (3 su 4). Visto: 113 commit nell'ultimo mese e da v1 a v107 in circa sei settimane (`git log`). Su App Store ogni versione passa da App Review: oggi invece si pubblica con un push su `main`.
3. **Il rischio più grosso è la 4.8** (4 su 4). L'accesso con Google (`cloud.js:279-296`) obbliga ad avere anche un accesso «equivalente» che tenga nascosta l'email. In pratica è Sign in with Apple, e con l'email nascosta si rompe l'invito per email (`firestore.rules`, `invitati/{email}`).
4. **Anche l'accesso su invito è un rischio** (3 su 4). Le regole 2.1 e 5.1.1(v) chiedono un account demo per il revisore e l'uso senza accesso quando l'account non è essenziale. MyLibrary funziona già senza cloud (`localStorage`), ma sui due siti la porta (`PORTA`, `app.js:3113`) la blocca.
5. **La cancellazione dell'account c'è già ed è fatta bene** (4 su 4). Si trova dentro l'app (`eliminaAccount`, `cloud.js:307-340`; `app.js:3220`). Con Sign in with Apple andrebbe aggiunta la revoca dei token.
6. **Il valore nativo vero sta in 4 cose** (3 su 4): widget «In lettura / obiettivo», scanner ISBN nativo, link email che si apre da solo (oggi va copiato e incollato, `app.js:3058`) e Live Activity della lettura. Il resto la PWA lo fa già.
7. **Raccomandazione** (3 su 4, Marco in parte contrario): restare PWA. Se Diego vuole il widget, la strada è un'app piccola via TestFlight, solo per sé e per gli invitati, senza passare dall'App Store pubblico.

## 2. Cosa funziona già bene (da non toccare)

- **Privacy chiara e onesta**: `privacy.html` dice cosa salva, dove (Firestore eur3) e a chi manda i dati (Google Books, Apple, Open Library, Wikidata), e che non c'è tracciamento. È il 70% di quello che servirà per le etichette della privacy (4 su 4).
- **Cancellazione completa nell'app**: libri, foto, obiettivo, nome, invito e account. Chiede un accesso recente, riprende un'eliminazione rimasta a metà dalla schermata «non invitato» (`app.js:3122-3140`) e non è un semplice «disattiva», come chiede Apple ([Offering account deletion](https://developer.apple.com/support/offering-account-deletion-in-your-app/)) (4 su 4).
- **Funziona offline e prima del cloud** (`localStorage`, `sw.js`, `navigator.storage.persist`, `app.js:3794`). Il revisore spesso mette il telefono in modalità aereo: un contenitore della PWA passerebbe questa prova (Elena, Paolo).
- **Fotocamera solo a richiesta**: lo scanner parte solo dopo un tocco (`app.js:2526-2537`) e la foto del dorso passa dal selettore file (`app.js:2680`). Nessun permesso chiesto all'avvio (Paolo, Marco).
- **Nessuna pubblicità, nessun acquisto, nessun contenuto pubblico tra utenti**: le regole su acquisti in-app (3.1) e contenuti degli utenti (1.2) non si applicano (4 su 4).
- **Modello dati semplice e già separato per utente** (`users/{uid}/books|spines|meta`): un'app nativa lo leggerebbe così com'è (Marco, Sara).

## 3. Problemi e opportunità

| Priorità | Cosa | Prova (visto / supposto) | Esperti | Peso sull'app | Proposta |
|---|---|---|---|---|---|
| Alta | Google senza un accesso «equivalente» (4.8) | Visto: `cloud.js:279-296` (Google, link email); nessun Apple | 4 | medio | Solo se si va su App Store: Sign in with Apple tramite Firebase (provider Apple) e invito che riconosca anche l'email nascosta |
| Alta | Accesso su invito senza strada per il revisore (2.1, 5.1.1(v)) | Visto: `PORTA`, `mostraPorta` (`app.js:3113-3130`), `invitati/{email}` | 3 | leggero | Invitare l'account demo; oppure modalità «solo su questo telefono» senza accesso, che il codice già regge |
| Alta | Ritmo dei rilasci incompatibile con App Review | Visto: 113 commit in un mese, v107 | 3 | — | Contenitore che carica i file dal sito (limiti 2.5.2) oppure restare PWA |
| Media | Firebase scaricato da jsdelivr (2.5.2, codice esterno) | Visto: `app.js:2990-2992` | 2 | leggero | In un contenitore: Firebase dentro il pacchetto, non dalla rete |
| Media | La chiave di Google Books è legata al referer | Visto: `GBOOKS_KEY` (`app.js:8`); CLAUDE.md «403 = chiave o referer». Supposto: da `capacitor://localhost` risponde 403 | 2 | leggero | Seconda chiave limitata all'app iOS, oppure all'origine del contenitore |
| Media | Accesso con Google dentro WKWebView | Supposto: Google blocca l'OAuth nelle webview integrate | 2 | medio | Plugin nativo di autenticazione (Firebase nativo) |
| Media | Contatto nella privacy: solo «contatta direttamente Diego» | Visto: `privacy.html`, Contatti | 2 | leggero | Email o pagina di supporto (serve anche l'URL di supporto in App Store Connect) |
| Bassa | Link email da copiare e incollare | Visto: `app.js:3058` | 3 | — | In un'app nativa i Universal Links lo aprono da soli |
| Bassa | Nome «MyLibrary» forse già preso sullo Store | Supposto | 1 | — | Verificare in App Store Connect prima di tutto |

## 4. Temi del gruppo

### 4.1 Le regole Apple verificate oggi (developer.apple.com, 13 dicembre 2026)

- **2.1 Completezza**: bisogna fornire un account demo se c'è un accesso, e il backend deve essere acceso. In alternativa una modalità demo, ma solo con l'approvazione di Apple. [Guidelines](https://developer.apple.com/app-store/review/guidelines/)
- **2.5.2**: un'app non può scaricare ed eseguire codice che «introduces or changes features». È la regola che pesa su un contenitore che carica la PWA dal sito.
- **4.2 Funzionalità minima**: l'app deve andare «beyond a repackaged website». Nei forum Apple i rifiuti dei contenitori Capacitor sono frequenti, anche con qualche funzione nativa ([thread 829592](https://developer.apple.com/forums/thread/829592), [thread 812889](https://developer.apple.com/forums/thread/812889); casi aneddotici).
- **4.8 Servizi di accesso**: chi usa Google Sign-In deve offrire anche un altro accesso che raccolga solo nome ed email, permetta di tenere l'email privata e non tracci per la pubblicità. Il link via email di Firebase non nasconde l'email, quindi da solo probabilmente non basta. Le eccezioni (account aziendali o scolastici, client di un servizio di terzi) non riguardano MyLibrary.
- **5.1.1(i)**: link alla privacy sia nei metadati sia dentro l'app. Deve dire quali dati, a chi, per quanto tempo e come cancellarli.
- **5.1.1(v)**: «If your app doesn't include significant account-based features, let people use it without a login». Chi permette di creare un account deve permettere di cancellarlo nell'app. Con Sign in with Apple bisogna revocare i token con la REST API ([Offering account deletion](https://developer.apple.com/support/offering-account-deletion-in-your-app/)).
- **Privacy manifest**: Capacitor, FirebaseAuth, FirebaseCore, FirebaseFirestore e GoogleSignIn sono nell'elenco degli SDK che richiedono manifest e firma ([Third-party SDK requirements](https://developer.apple.com/support/third-party-SDK-requirements/)). Le versioni recenti li includono, ma è **da verificare** nel progetto. Anche `UserDefaults` va dichiarato con un motivo.
- **Permessi**: servono `NSCameraUsageDescription` per scanner e foto del dorso, ed eventualmente `NSPhotoLibraryUsageDescription`. Con PHPicker la libreria foto non chiede permesso. Tutto **da verificare** (non c'è `Info.plist`).
- **Distribuzione**: TestFlight arriva a 100 tester interni e 10.000 esterni; per gli esterni serve una prima revisione della build; ogni build dura 90 giorni ([TestFlight](https://developer.apple.com/testflight/), [panoramica](https://developer.apple.com/help/app-store-connect/test-a-beta-version/testflight-overview)). La distribuzione «unlisted» passa comunque da App Review e Apple consiglia un meccanismo contro l'uso non autorizzato ([Unlisted](https://developer.apple.com/support/unlisted-app-distribution/)), che l'invito già fornisce. Senza abbonamento a pagamento (Personal Team) i profili scadono dopo 7 giorni, con al massimo 3 dispositivi ([Compare memberships](https://developer.apple.com/support/compare-memberships/)).
- **Non verificato oggi**: le notifiche web per le app sulla schermata Home (iOS 16.4+). webkit.org non era raggiungibile da questa sessione.

### 4.2 Registro dei rischi (se si pubblicasse sull'App Store pubblico)

| Priorità | Area | Rilievo | Perché Apple rifiuterebbe | Prova | Raccomandazione | Sforzo | Fiducia |
|---|---|---|---|---|---|---|---|
| P0 | Account | Google senza Sign in with Apple o un equivalente | 4.8 | `cloud.js:279-296` | Aggiungere Apple. Invito per uid o per email nascosta: Diego approva una richiesta, invece di scrivere l'email a mano | M | Alta |
| P0 | Revisione | Porta su invito: il revisore non entra | 2.1 | `app.js:3113-3130`, `firestore.rules` `invitato()` | Account demo invitato con libri di prova, credenziali nelle note | S | Alta |
| P1 | Account | Accesso obbligatorio per un'app che funziona anche in locale | 5.1.1(v) | `localStorage` + `PORTA` | Uso «solo su questo telefono» senza accesso; cloud opzionale, com'era prima della v94 | M | Media |
| P1 | Tecnico | Contenitore che carica il sito o Firebase da CDN | 2.5.2, 4.2 | `app.js:2990-2992`, `sw.js` | File nel pacchetto; aggiornamenti solo via revisione | M | Media |
| P1 | Prodotto | «Sito impacchettato» | 4.2 | — (supposto, dipende dalla strada) | Widget, scanner nativo, App Intents prima dell'invio | M–L | Media |
| P2 | Privacy | Etichette della privacy e manifest | 5.1.1, 5.1.2 | `privacy.html` | Dichiarare: email, nome, contenuti (libri, note, foto), identificativo utente; nessun tracciamento | S | Alta |
| P2 | Account | Revoca dei token Apple alla cancellazione | 5.1.1(v) | `eliminaAccount` (`cloud.js:307`) senza revoca | Revoca con Firebase o una funzione server | S–M | Alta |
| P2 | Permessi | Testi dei permessi della fotocamera | 5.1.1 | `getUserMedia` (`app.js:2537`), `#sp-file` (`app.js:2680`) | «Per leggere il codice a barre (ISBN) e fotografare il dorso dei tuoi libri» — da verificare | S | Media |
| P2 | Supporto | Nessun contatto pubblico | 5.1.1(i), metadati | `privacy.html` | Email o pagina di supporto | S | Media |
| P3 | Metadati | Marchi Apple Books o Google nelle schermate; nome forse occupato | 2.3, 5.2 | Supposto | Schermate senza marchi altrui; verificare il nome | S | Bassa |

**Esperienza del revisore (oggi, con un contenitore)**: installazione e avvio sì; capire a cosa serve al primo avvio no, perché vede subito «Questa libreria è su invito»; con l'account demo il cuore dell'app sì; permessi sì, chiesti al tocco; acquisti non presenti; privacy sì, supporto debole; modalità aereo sì.

**Bozza delle note per il revisore** (solo se si va avanti): «MyLibrary tiene traccia dei libri letti, in lettura e da leggere. Account demo: [email] / accesso con link via email o Sign in with Apple ([credenziali]). L'account ha 30 libri di prova. Fotocamera: solo toccando "Scansiona ISBN" in Aggiungi, o "Fotografa il dorso" nella scheda di un libro. Nessun acquisto. L'eliminazione dell'account è in Altro → Account → Elimina il mio account.»

### 4.3 Le quattro strade

| Strada | Pro | Contro | Costi | Tempi (da solo, con Claude Code) | Rischio di rifiuto | Codice riusato |
|---|---|---|---|---|---|---|
| **A) Restare PWA** | Zero revisione, pubblicazione immediata, leggera, già matura | Niente widget, Live Activity né Comandi; link email da incollare; Google difficile nell'app sulla Home | 0 € in più (Firebase già in uso) | 0 | Nessuno | 100% |
| **B) Capacitor** | Riusa quasi tutto; scanner, notifiche e widget tramite plugin; Universal Links | Accesso Google, chiave Google e service worker da rifare; 4.2 sempre in agguato; ogni versione va in revisione; due basi da tenere | 99 USD l'anno (prezzo in euro all'iscrizione, circa 99 €) + Mac | 3–6 settimane part-time, poi manutenzione continua | Medio (4.2, 4.8) | 80–90% (HTML, CSS, JS) |
| **C) Nativa SwiftUI, stesso Firestore** | Esperienza migliore, tutte le funzioni native, nessun dubbio sulla 4.2 | Riscrivere circa 4000 righe e 107 versioni di rifiniture; due app da tenere allineate (regole `lettura`, `computeStats`) | 99 USD l'anno + Mac | 3–6 mesi part-time | Basso per la 4.2; 4.8 comunque | Solo dati, regole Firestore, logica come specifica |
| **D) Via di mezzo: app nativa piccola + PWA** | Widget, Live Activity e Comandi dove servono; la PWA resta la casa; rischio contenuto se resta su TestFlight | Da sola sull'App Store sarebbe «troppo poco» (4.2); build da ricaricare ogni 90 giorni; serve l'accesso Firebase anche nel nativo | 99 USD l'anno + Mac | 2–4 settimane | Alto sullo Store pubblico, nullo con TestFlight interno | Dati e Firestore; la PWA non cambia |

**Costi fissi comuni a B, C e D**
- Mac con Xcode (Xcode è gratuito, serve macOS). Supposto: un Mac mini da circa 700 €, oppure un Mac in affitto nel cloud.
- iPhone di prova (Diego ce l'ha).
- Account sviluppatore: 99 USD l'anno, necessario per TestFlight, widget su dispositivi propri oltre i 7 giorni, e Store.

Sara aggiunge che il costo vero è il tempo: ogni giro di revisione richiede da qualche ora a qualche giorno, e serve una persona che risponda ai rifiuti.

**Distribuzione: privata o pubblica**

| Modo | Pro | Contro |
|---|---|---|
| Xcode senza abbonamento | Gratis | Si reinstalla ogni 7 giorni, max 3 dispositivi: solo per Diego |
| TestFlight interno | Nessuna revisione Apple | I tester devono essere nel team di App Store Connect (max 100): poco adatto agli invitati |
| TestFlight esterno | Fino a 10.000 persone, via link; una revisione «beta» più leggera | Build da ricaricare ogni 90 giorni; per Apple resta una «beta» |
| Unlisted | Solo chi ha il link; l'invito resta | Revisione completa, versione «finale» (vale tutto il registro dei rischi) |
| Store pubblico | Visibilità | Tutto il registro, supporto pubblico, quota di Google Books e costi Firebase per sconosciuti |

### 4.4 Funzioni native che danno valore vero

| Funzione | Valore per MyLibrary | Possibile in PWA? | Esperti |
|---|---|---|---|
| Widget (WidgetKit): «In lettura, pag. N di T» e anello dell'obiettivo | Alto: è l'hero (`#hero`) sulla Home | No | 4 |
| Scanner ISBN nativo (VisionKit `DataScannerViewController`) | Medio: più veloce di ZXing e senza i 300 ms a fotogramma | Sì, ma più lento | 3 |
| Link email che apre l'app (Universal Links) | Medio: toglie il «copia e incolla» | No | 3 |
| Live Activity «Sto leggendo» (tempo e pagine sulla schermata di blocco) | Medio-basso: bello, ma Diego legge carta, non a sessioni | No | 2 (Marco a favore, Sara contraria) |
| Comandi e App Intents («Segna +10 pagine», «Che pagina sono?») | Medio: si lega a `pageQuick` | No | 2 |
| Notifiche (uscite degli autori, promemoria) | Basso-medio: le Novità girano già all'apertura | Supposto sì (web push, iOS 16.4+, non verificato oggi) | 2 |

Paolo avverte: queste funzioni aiutano per la 4.2 solo se sono centrali nell'app, non aggiunte di facciata.

### 4.5 Dove gli esperti non sono d'accordo

- **Marco**: se un giorno Diego vuole un'app vera (lo dice già in «Altre idee», «Futura app iOS nativa»), Capacitor è tempo perso. Meglio andare subito su SwiftUI e tenere la logica pura (`// <regole>`) come specifica testata.
- **Elena**: Capacitor più un widget nativo in un target WidgetKit, con i dati condivisi tramite App Group, dà l'80% del valore con il 20% del lavoro.
- **Paolo e Sara**: nessuna delle due finché l'app resta per pochi invitati. Il costo maggiore non è tecnico: è perdere la libertà di pubblicare v108 stasera.

## 5. Raccomandazione e condizioni

| Conviene… | Quando |
|---|---|
| **A) PWA** (consigliata oggi, 3 su 4) | Uso personale e pochi invitati; Diego continua a rilasciare spesso; nessun bisogno forte di widget |
| **D) Nativa piccola via TestFlight** | Diego vuole proprio il widget o i Comandi per sé (e al massimo per pochi): un target WidgetKit che legge `users/{uid}` (in lettura, obiettivo), in sola lettura. Niente Store pubblico |
| **B) Capacitor** | Serve presto una presenza sull'App Store per molte persone, ma senza riscrivere; si accetta di sistemare 4.8, account demo, Firebase nel pacchetto e un rilascio più lento |
| **C) SwiftUI** | L'app diventa un prodotto pubblico e a lungo termine; le funzioni sono stabili e Diego può dedicare mesi a una base nuova |

## 6. Le 3 cose che farei per prime

1. **Decidere il perché**, prima del come: widget per Diego, oppure app pubblica? Le due risposte portano a strade opposte (D contro B o C). Costo zero.
2. **Se la risposta è «widget»**: prototipo in Xcode con abbonamento sviluppatore, solo un widget che legge «In lettura» e l'obiettivo da Firestore, installato tramite TestFlight interno. Così si misura il valore prima di qualsiasi porting.
3. **In ogni caso, migliorie utili anche alla PWA e preparatorie per lo Store**: un contatto di supporto in `privacy.html`, e la scelta su Sign in with Apple, che con Firebase funziona anche sul web, insieme a un invito che non dipenda solo dall'email scritta a mano. Sono piccole e tolgono i due P0 più duri nel caso si decida per lo Store.
