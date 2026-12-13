# Gruppo E — Dati, fiducia, privacy e costi (13 dicembre 2026)

Focus group simulato su MyLibrary v107. **Tutto è ipotesi sintetica**, da confermare con persone vere (e, per la privacy, con un professionista). Solo lettura del codice: nessun file dell'app è stato toccato.

**Esperti simulati**
- **Marta Riva**, ingegnera di affidabilità dei dati (SRE): guarda dove si perdono i dati.
- **Paolo Ferri**, consulente privacy/GDPR per piccole realtà: guarda cosa promette `privacy.html`.
- **Lorenzo Bassi**, architetto Firebase: guarda letture, scritture, regole e quote.
- **Chiara**, 41 anni, invitata da un'amica di Diego, iPhone, diffidente: «a chi do i miei dati, e se sparisce tutto?».

Il numero tra parentesi (es. 3/4) dice quanti esperti sostengono il punto.

---

## 1. In breve

1. **La base è solida** (4/4): per gli invitati il cloud è sempre attivo (porta d'ingresso), le regole di Firestore separano bene gli utenti, «Esci» non parte con modifiche non inviate, «Elimina» chiede un accesso recente.
2. **Il rischio più concreto di perdita è silenzioso**: con due dispositivi vince il libro intero più recente, non il campo. Una nota scritta offline sull'iPad si perde se intanto sul telefono si è toccata la pagina (3/4).
3. **La quota gratuita di Firebase è una sola per tutto il progetto** (3/4): un invitato con molti libri, o 100 utenti, possono fermare la sincronizzazione di tutti, Diego compreso, fino alle 9 del mattino italiane.
4. **Il link via email ha un limite molto basso sul piano gratuito**: la documentazione attuale di Firebase indica **5 email al giorno** (supposto per questo progetto, da controllare nella console). Sul vecchio indirizzo, nell'app installata su iPhone, è l'unico modo di entrare (2/4).
5. **Ogni apertura dell'app rilegge tutta la libreria dal cloud due volte** (lettura completa più ascolto), compresi i libri eliminati, che restano per sempre come segnaposto (2/4).
6. **La pagina privacy è onesta e chiara**, ma per invitati che non sono amici stretti mancano: un contatto vero, la base giuridica, quanto si conservano i dati, i diritti e il trasferimento fuori UE (2/4, Paolo e Chiara con forza).
7. **Chiave di Google Books nel codice**: protetta solo dal referer, che un programma fuori dal browser può falsificare. Serve un tetto alla quota giornaliera nella console (2/4).

---

## 2. Cosa funziona già bene (da non toccare)

- **Porta d'ingresso e regole** (4/4). Visto: `firestore.rules` righe 21-23, ognuno legge e scrive solo `users/{suo uid}` e solo se è admin o invitato con email verificata (`verificata()`, riga 10).
- **«Esci» protegge le modifiche** (3/4). Visto: `cloud.js` `esci()` lancia `{ code: "sospeso" }` se `inSospeso()`; `pulisciDispositivo` in `app.js` riga 3146 toglie libri, foto, copie di «Annulla» e obiettivo.
- **«Elimina il mio account» fatto con cura** (3/4). Visto: `eliminaAccount()` ferma gli invii (`fermo`), chiede accesso recente misurato con l'orario del server, cancella libri, foto, meta e invito, poi l'account; un'eliminazione a metà si finisce dalla porta.
- **Invio prima della sospensione** (2/4). Visto: `sendNow` su `visibilitychange` e `pagehide` (cloud.js); `persist()` anche lì (app.js righe 170-171).
- **Copie automatiche prima delle operazioni grandi** (2/4). Visto: `snapshot()` prima di import, unione con il cloud, ripristino (app.js righe 806-813, 3481; cloud.js `start()`).
- **Memoria piena gestita** (2/4): `persist()` avvisa «Spazio esaurito sul dispositivo» e le Novità si salvano in forma ridotta (`scriviNovita`, tre tentativi). `navigator.storage.persist()` chiesto all'avvio (riga 3793).
- **Privacy scritta in parole semplici** (4/4, Chiara: «la prima volta che capisco una pagina privacy»).

---

## 3. Problemi e opportunità

| Priorità | Cosa | Prova | Esperti | Peso | Proposta |
|---|---|---|---|---|---|
| Alta | Quota Firestore unica per tutti: se si esaurisce, si ferma la sincronizzazione di tutti fino a mezzanotte del Pacifico (9:00 in Italia) | Piano gratuito scelto in `docs/superpowers/specs/2026-11-15-invitati-design.md` riga 32; quota 50.000 letture/giorno per progetto (fonti in fondo) | 3/4 | leggero (console) | Attivare Blaze con **avviso di budget** (es. 1 €) e tenere d'occhio l'uso nella console; oppure tetto agli invitati (~20) finché non si riducono le letture |
| Alta | Conflitti per libro intero, non per campo: modifiche offline su due dispositivi, una si perde senza avviso | `cloud.js` `reconcile`: `L.t > R.t ? L : R`; ascolto: `lb.updated >= r.updated` scarta | 3/4 | medio | Fusione per campo sui campi scritti a mano (notes, quote, rating, date): se entrambe le versioni li hanno cambiati, tenere il più recente **per campo**, oppure salvare la perdente in una copia di «Annulla» |
| Alta | Link via email: 5 al giorno sul piano gratuito (doc. Firebase attuale) | `sendLink` in cloud.js; sul vecchio indirizzo è l'unico accesso nell'app installata (`.claude/rules/sincronizzazione.md`) | 2/4 | leggero | Verificare il limite nella console Authentication; dare agli invitati solo il sito Firebase (Google funziona anche installata); messaggio chiaro se arriva «quota» |
| Media | Ogni apertura legge tutta la libreria due volte, eliminati compresi; i segnaposto `deleted: true` non si cancellano mai | `start()`: `books().get()` poi `listen()` con `onSnapshot`; `flush()` scrive `deleted: true` senza scadenza | 2/4 | medio | Togliere i segnaposto più vecchi di 90 giorni; in `start()` usare il primo risultato dell'ascolto invece di una `get()` separata (−50% letture) |
| Media | Orologio del telefono sbagliato: vince sempre (o perde sempre) | `updated: Date.now()` lato dispositivo (`salvaLibro`) | 1/4 | leggero | Basta un controllo: se `updated` del cloud è nel futuro di oltre un giorno, avviso. Bassa frequenza, solo da sapere |
| Media | Pagina privacy incompleta per invitati non amici: niente contatto scritto, base giuridica, conservazione, diritti, Garante, trasferimento fuori UE (Auth è globale) | `privacy.html` sezione «Contatti»: «contatta direttamente Diego» | 2/4 | leggero (solo testo) | Cinque righe in più (vedi §4.2) e un'email dedicata |
| Media | Rimuovere l'app dalla Home cancella il dispositivo: l'app non lo dice da nessuna parte | Nessuna frase in app.js/index.html (`grep` di «Home»); «Come funziona» (schermata 12) non ne parla | 2/4 | leggero | Una riga in «Come funziona → Sincronizzazione»: «Se togli l'app dalla Home, i libri tornano dal cloud quando rientri» (rassicura invece di spaventare) |
| Media | Chiave Google Books pubblica con solo restrizione di referer; quota condivisa | `app.js` riga 8 `GBOOKS_KEY`; `docs/storia.md` riga 44 | 2/4 | leggero (console) | Impostare un tetto giornaliero nella pagina Quote di Google Cloud; tenere la restrizione «solo Books API» |
| Bassa | Regole senza limiti di forma o dimensione: un invitato può scrivere documenti grandi fino a 1 MiB e riempire lo spazio | `firestore.rules` riga 22 `allow read, write` senza controlli | 1/4 | leggero | Limite semplice sulle foto (`request.resource.data.data.size() < 200000`) e sul numero di campi. Rischio basso con invitati scelti |
| Bassa | Copie di «Annulla» solo sul dispositivo, ultime 3, senza foto | `snapshot()` riga 811 `slice(0, -3)`, toglie `spine` | 1/4 | — | Va bene così: il backup e il cloud coprono il resto. Dirlo nella scheda |
| Bassa | Google Fonts riceve l'IP di ogni utente (in Germania nel 2022 un tribunale lo ha considerato un problema) | `index.html` riga 19 | 2/4 | leggero (~65 KB già scaricati) | Servire Fraunces dal sito stesso: stessa grafica, una voce in meno nella privacy |
| Bassa | Nessuna Content-Security-Policy | `firebase.json` intestazioni: solo `Cache-Control` | 1/4 | medio (JSONP di Apple, CDN) | Solo da valutare: `esc()` copre già i testi (92 usi); una CSP rigida si scontra con il JSONP |

---

## 4. Temi specifici del gruppo

### 4.1 Dove si possono perdere i dati

| Caso | Cosa succede (visto nel codice) | Rischio | L'utente lo capisce? |
|---|---|---|---|
| App tolta dalla Home (iPhone) | Memoria del dispositivo cancellata. Per gli invitati i libri tornano dal cloud, perché la porta obbliga all'accesso | Basso per invitati; alto per chi non è mai entrato | No: nessun avviso in app (supposto: Chiara si spaventerebbe) |
| Due dispositivi offline sullo stesso libro | Vince la versione con `updated` più alto, per intero | **Medio**, silenzioso | No |
| Libro eliminato su A, modificato su B | Vince il più recente tra eliminazione (`libreria-tombs`) e modifica | Basso, coerente | Sì, con «Annulla» dopo Elimina (v102) |
| Memoria piena (foto dei dorsi in localStorage, circa 5 MB su Safari, supposto) | `persist()` fallisce e avvisa; i libri restano in memoria e, se collegati, vanno nel cloud (flush legge `H.books()`) | Basso se collegati; alto se scollegati e l'app si chiude | In parte: il messaggio dice cosa fare |
| Sessione: Safari normale (non Home) inattivo 7 giorni | WebKit può cancellare localStorage e IndexedDB dei siti non usati (supposto, regola nota di WebKit; le app sulla Home ne sono escluse) | Basso: i dati tornano dal cloud dopo il nuovo accesso | No |
| Quota Firestore finita | `batch.commit` fallisce, riprova ogni 15 s (`later(15000)`), messaggio «troppe richieste» | Medio: nessuna perdita, ma sincronizzazione ferma per ore | Sì, ma non sa che dipende da altri |
| «Elimina il mio account» | Definitivo; suggerito prima il backup in `privacy.html` | Voluto | Sì |
| Ripristino di una copia | Riscrive tutti i libri nel cloud (`cloudHook("changed")` per ognuno) e fa una copia prima | Basso | Sì |

Marta: «Il 90% del lavoro è fatto. Il buco vero è la fusione per libro intero». Chiara: «Non so cosa sia un conflitto. Vorrei solo sapere che, se cambio telefono, ritrovo tutto». Su questo convergono 3/4: la frase rassicurante conta quanto la correzione tecnica.

### 4.2 Privacy

**Cosa esce verso l'esterno (visto)**

| Destinazione | Cosa riceve | Dove nel codice |
|---|---|---|
| Firebase Auth (Google, globale) | email, uid, nome e foto Google | `cloud.js` accesso |
| Firestore eur3 | libri, note, citazioni, foto dei dorsi, obiettivo, nome | `cloud.js` `toDoc`, `spines()` |
| Google Books (con chiave) | titoli, autori, ISBN, generi; `quotaUser` casuale | app.js righe 866, 896 |
| Apple Books (JSONP), Open Library, Wikidata | titoli, autori, ISBN, generi | ricerche e `giroNovita` (20 richieste a settimana: 15 autori, 5 generi) |
| Google Fonts, cdn.jsdelivr.net | solo IP e richiesta del file | index.html riga 19; `CLOUD_SCRIPTS` |

La pagina privacy dice tutto questo correttamente (Paolo: «è più onesta di molte app vere»).

**Cosa manca per invitati non amici stretti** (Paolo 4 punti, Chiara 2; non è un parere legale):
- **Titolare con contatto scritto**: c'è il nome, manca un'email. «Contatta direttamente Diego» va bene tra amici, non per un'amica di un'amica.
- **Base giuridica**: una riga, per esempio «consenso / richiesta tua di usare l'app». Se l'app resta tra conoscenti, potrebbe valere l'esenzione per attività personali o domestiche (art. 2 GDPR), ma più persone sconosciute la indeboliscono.
- **Conservazione**: quanto restano i dati di un account non usato (es. «cancellati dopo 24 mesi senza accessi, con avviso»).
- **Diritti**: accesso, rettifica, portabilità (il backup JSON la copre già: basta dirlo), cancellazione (c'è), reclamo al Garante.
- **Trasferimento fuori UE**: Firebase Authentication è globale; citare che Google aderisce al Data Privacy Framework e che Diego ha accettato i termini di trattamento dati di Firebase (da verificare nella console).

### 4.3 Costi con più invitati

**Ipotesi (supposto, dal codice):** 150 documenti per utente (libri più eliminati), 3 aperture «a freddo» al giorno sull'iPhone. Ogni apertura: `books().get()` (150) + primo risultato dell'ascolto (150, perché dopo oltre 30 minuti Firestore lo conta come nuova query) + 4 letture piccole (invito, profilo, obiettivo, ascolto dell'obiettivo) ≈ **304 letture**. Scritture: circa 20 al giorno (pagine, stati; i tocchi ravvicinati sono raggruppati a 600 ms). Foto: JPEG alto 640 px a qualità 0,72 (`processSpine`), circa 15-30 KB l'una in Firestore.

| | 5 utenti | 20 utenti | 100 utenti |
|---|---|---|---|
| Letture al giorno | ~4.600 (9% di 50.000) | ~18.000 (36%) | ~91.000 (**180%**: oltre il gratuito) |
| Scritture al giorno | ~100 (0,5% di 20.000) | ~400 (2%) | ~2.000 (10%); un import da 300 libri con copertine ne vale ~600 |
| Spazio (100 foto + 150 libri) | ~12 MB (1% di 1 GiB) | ~50 MB | ~250 MB (25%) |
| Google Books al giorno (ricerche + Novità) | ~150 | ~600 | ~3.000 |
| Esito sul piano gratuito | ampio margine | regge, ma un giorno «pesante» (nuovo telefono: rilegge anche tutte le foto) si avvicina | **si blocca ogni giorno** verso sera |
| Costo su Blaze (supposto, prezzi non verificati dal vivo) | 0 € | 0 € | circa 1 € al mese per le letture in più |

Lorenzo: «Il costo vero non sono gli euro, è che sul piano gratuito il blocco colpisce tutti». Con le due correzioni della tabella (§3, una sola lettura all'apertura e segnaposto puliti) le letture scendono di circa metà: 100 utenti starebbero intorno a 45.000, al limite.

**Google Books**: la quota predefinita «1.000 richieste al giorno» è citata spesso, ma messaggi recenti di sviluppatori mostrano limiti molto più alti; non c'è una pagina ufficiale chiara. Va letta nella pagina Quote del progetto. Con 1.000 al giorno, la chiave si esaurirebbe già con ~30 utenti attivi, per tutti.

**Firebase Authentication, link via email**: 5 al giorno sul piano gratuito, 25.000 su Blaze, secondo la documentazione attuale (che segnala un cambio recente). Con 5 invitati nuovi in un giorno si esaurisce.

### 4.4 Sicurezza (sguardo d'insieme)

| Punto | Stato | Nota |
|---|---|---|
| Regole Firestore | Buone | Separazione per uid, invito con email verificata, admin per uid; provate con l'emulatore (gruppo `firestore`) |
| Chiave Firebase nel codice | Normale | È pubblica per natura; la protezione sono le regole |
| Chiave Google Books nel codice | Accettabile | Referer + solo Books API; aggiungere un tetto giornaliero |
| XSS | Buono | `esc()` su ogni testo dei libri (92 usi), `clean()` filtra le date (v51) |
| Abuso da invitato | Basso | Nessun limite di dimensione nelle regole; App Check non c'è (supposto non necessario ora) |

---

## 5. Le 3 cose che farei per prime

1. **Console, 15 minuti, nessun codice** (3/4): leggere nella console i limiti reali (link via email, quota Google Books), mettere un tetto giornaliero alla chiave di Google Books e, se gli invitati superano la decina, passare a Blaze con avviso di budget a 1 €. Toglie il rischio «si ferma per tutti».
2. **Fusione per campo dei testi scritti a mano** (3/4): note, citazioni, voto e date non devono sparire in silenzio con due dispositivi. In alternativa minima, salvare la versione perdente in una copia di «Annulla».
3. **Cinque righe in più nella privacy e una in «Come funziona»** (3/4): email di contatto, base giuridica, conservazione, diritti e trasferimento fuori UE; e la frase «se togli l'app dalla Home, i libri tornano dal cloud quando rientri». Peso nullo, fiducia alta per gli invitati come Chiara.

---

### Fonti (consultate il 13 dicembre 2026; firebase.google.com non era raggiungibile dalla sessione, cifre lette dai risultati di ricerca)
- Quote di Firestore: [firebase.google.com/docs/firestore/quotas](https://firebase.google.com/docs/firestore/quotas), [docs.cloud.google.com/firestore/quotas](https://docs.cloud.google.com/firestore/quotas?authuser=0) — 1 GiB, 50.000 letture, 20.000 scritture, 20.000 cancellazioni al giorno, 10 GiB di traffico al mese; azzeramento a mezzanotte del Pacifico.
- Ascolto e cache dopo 30 minuti: [firebase.google.com/docs/firestore/manage-data/enable-offline](https://firebase.google.com/docs/firestore/manage-data/enable-offline?hl=en) (regola citata da fonti secondarie, da verificare sulla pagina ufficiale).
- Limiti di Firebase Authentication: [firebase.google.com/docs/auth/limits](https://firebase.google.com/docs/auth/limits) — link via email 5/giorno (Spark), 25.000/giorno (Blaze).
- Quota Google Books: [discuss.google.dev, richiesta di quota (2025)](https://discuss.google.dev/t/requesting-higher-quota-for-google-books-api-bookquest-app/286093), [Capping API usage](https://support.google.com/googleapi/answer/7035610) — nessuna cifra ufficiale certa.
