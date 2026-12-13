# Gruppo B: completezza e usabilità delle funzioni (13 dicembre 2026, v107)

Tutto quello che segue è **ipotesi sintetica**: quattro esperti simulati, da confermare con lettori veri. **Visto** = c'è una prova (schermata, file e riga, funzione). **Supposto** = deduzione o conoscenza generale delle altre app, senza prova qui.

**Il pannello**
- **Marta**, lettrice forte: 60 libri l'anno, 2 o 3 in parallelo, carta ed ebook. Arriva da StoryGraph e Goodreads.
- **Paolo**, lettore occasionale: 6 libri l'anno. Vuole un'app che non lo faccia sentire in ritardo.
- **Ilaria**, collezionista di serie e fantasy: 400 libri su Goodreads da importare e scaffali fotografati.
- **Tomás**, progettista di app di lettura. Legge in italiano e in inglese, spesso su Kindle.

**Limiti della cattura** (visto in `screenshots/schermate.md`):
- Le schermate 03 e 04 («scheda Letto») mostrano in realtà la Libreria: la scheda di un Letto l'abbiamo valutata solo dal codice e da `docs/funzioni.md`.
- Le copertine non si vedono.
- I numeri «110 libri senza copertina» e «56 senza anno» dipendono dai libri di prova.

## 1. In breve

1. **Rileggere un libro cancella la lettura di prima.** Le date vecchie spariscono e il libro esce dalle statistiche di quell'anno. Aggiungerlo una seconda volta è bloccato. È il vuoto più serio per chi legge molto. (4/4, visto)
2. **L'import da Goodreads perde dati che il file contiene**: serie e numero (tolti dal titolo), ISBN, data di aggiunta, scaffali personalizzati e libri abbandonati (finiscono tra i Da leggere). (3/4, visto)
3. **Segnare come letto un libro in lettura è facile solo all'ultima pagina.** «Finito!» compare solo con pagina = totale. Tenere premuta la copertina in alto funziona, ma non lo dice nessuno. (3/4, visto)
4. **Mancano due casi comuni**: il libro abbandonato e la lettura senza pagine (ebook a percentuale, audiolibri). (3/4 e 2/4, visto)
5. **Con due libri in lettura la prima schermata del telefono non mostra nemmeno un dorso.** (3/4, visto nella schermata 01)
6. **Statistiche ricche ma rivolte al passato.** Il racconto c'è solo per gli anni chiusi: a dicembre il 2026 non ce l'ha. Il grafico «Mesi» esiste solo per tutti gli anni insieme. (3/4, visto)
7. **Abitudine e motivazione**: tutti e 4 sono contrari ai «giorni di fila» e alle notifiche insistenti. 3 su 4 vorrebbero un segnale leggero di continuità, che oggi l'app non può calcolare perché non tiene traccia dei giorni di lettura. (visto)
8. **Un piccolo difetto**: «Come funziona» dice di toccare «ISBN», ma dalla v106 il pulsante si chiama «Codice». (visto)

## 2. Cosa funziona già bene (da non toccare)

- **La pagina dall'alto** (+10, +N, cursore, «Annulla») è più veloce di Goodreads e StoryGraph, dove serve una schermata di aggiornamento (4/4). Il ritmo nella scheda («circa 14 pagine al giorno: lo finisci verso il 30 dicembre», schermata 05) motiva senza giudicare (4/4).
- **Le date sono tolleranti**: «solo l'anno», fine stimata, «Senza voto». Marta e Paolo, che ricordano poco le date, non si sentono bloccati (3/4).
- **Il menu rapido** è chiaro, con «Elimina» staccato e «Annulla» dopo l'eliminazione (schermata 06) (3/4).
- **Le serie**: bollino sul dorso, ordine Autore per serie, «Prossimo della serie» e il seguito come proposta «affine». Ilaria dice che nessuna app generica le gestisce così (1/4, ma convinta; gli altri sono neutrali).
- **«Cosa leggo adesso?»** con il motivo scritto («Dopo X, ancora Fontana», schermata 16) e **Novità** con il perché e i voti con la fonte (schermata 08) (3/4).
- **L'obiettivo sullo scaffale «Letti»**: discreto, e su telefono senza il ritmo mensile (3/4; Paolo lo apprezza proprio perché si vede poco).
- **Le copie prima degli import** e «Annulla una modifica» rassicurano chi importa 400 libri (2/4).

## 3. Problemi e opportunità

| Priorità | Cosa | Prova | Esperti | Peso | Proposta |
|---|---|---|---|---|---|
| Alta | Una rilettura cancella la lettura precedente: date, anno e posto nelle statistiche dell'anno vecchio | `lettura.passa` (app.js 207-208: a In lettura da Letto l'inizio riparte da oggi) e `sistema` (213-221: via `finished`/`finishedYear`); doppione bloccato da `keyOf` (app.js 31, 2885) | 4 (Marta, Ilaria, Tomás, Paolo) | medio | Quando si rimette In lettura un Letto, salvare la lettura vecchia in un campo `letture: [{started, finished, rating}]`. `computeStats` conta ogni lettura nel suo anno. Nel menu rapido la voce diventa «Rileggi». |
| Alta | L'import Goodreads scarta la serie «(Nome, #3)» invece di salvarla; ignora ISBN/ISBN13, «Date Added», «Bookshelves»; uno scaffale esclusivo sconosciuto (es. `dnf`) diventa Da leggere | `libriDaTabella`, app.js 3317-3328 (regex che toglie la parentesi; nessuna colonna isbn né date added) | 3 (Ilaria, Marta, Tomás) | leggero | Leggere la parentesi come `series`/`seriesNo` (con `seriesManual`), l'ISBN senza `="..."`, «Date Added» come `added` (così «Il più vecchio in pila» ha un senso: funzioni.md riga 37). Per uno scaffale sconosciuto, un avviso tra quelli già mostrati (`avvisi`). |
| Alta | Segnare Letto prima dell'ultima pagina (note, appendici, pagine stimate) richiede la scheda; la pressione prolungata sulla copertina in alto esiste ma non è detta | app.js 1583 (`Finito!` solo con `pg >= tot`); gli In lettura non stanno sugli scaffali (1588-1590); la pressione prolungata vale per ogni `[data-id]` (2001), quindi anche `.rcover` | 3 (Marta, Paolo, Tomás) | leggero | Mostrare «Finito!» anche oltre il 90% (o sempre, come voce secondaria). Una riga in «Come funziona»: «Tieni premuta la copertina in alto per gli altri stati». |
| Media | Libro abbandonato: nessuno stato né segno; il libro resta In lettura o torna Da leggere e confonde «Cosa leggo adesso?» | `STATUS_ONE`, app.js 12 | 3 (Marta, Tomás, Ilaria) | medio | Vedi la tabella in §4.3: meglio un segno «lasciato» sui Da leggere che un quinto scaffale. |
| Media | Senza pagine totali niente cursore né %, e niente modo «percentuale» per Kindle o audiolibri | app.js 1578-1581 («pagine totali non note») | 2 (Tomás, Marta) | medio | Se `pages` manca, il campo accetta «%» e l'hero mostra la percentuale. Niente nuovo campo «formato». |
| Media | Con 2–3 libri in lettura l'hero riempie la prima schermata | schermata 01: due schede di circa 240 px, nessun dorso visibile a 390x844 | 3 (Marta, Ilaria, Paolo) | leggero | Da 2 letture in su, schede compatte (copertina 44 px, una riga con pagina e +10), come già fatto per «Cosa leggo adesso?» nella v101. |
| Media | Il racconto dell'anno c'è solo per gli anni passati: a dicembre il 2026 non ce l'ha | app.js 1708 (`racconti: [thisYear - 1, thisYear - 2]`); schermata 09 (2026 senza pulsante, 2025 con) | 3 (Marta, Ilaria, Paolo) | leggero | Aprire anche l'anno in corso dal 1° dicembre. È il momento in cui tutte le altre app fanno il riepilogo (supposto). |
| Media | Il ritmo dell'obiettivo a fine anno è strano: «Ne mancano 9 · circa 19 al mese» a dicembre | schermata 20 (computer); `goalPace`, app.js 1349-1355 | 2 (Tomás, Paolo) | leggero | Sotto le 5 settimane: «9 nelle ultime 2 settimane» oppure niente ritmo. |
| Media | Il pulsante «Codice» si chiama «ISBN» in «Come funziona» | app.js 3540; schermata 07 («Codice») | 2 (Tomás, Paolo) | leggero | Allineare il testo. |
| Media | «Aggiungi» si chiude dopo ogni libro: scansionare uno scaffale intero vuol dire riaprire e toccare «Codice» ogni volta | app.js 2886 (`closeSheet()` dopo il salvataggio) | 2 (Ilaria, Marta) | leggero | Dopo un libro aggiunto con il codice, un pulsante «Scansiona il prossimo» nell'avviso. |
| Bassa | «Mesi» solo per tutti gli anni insieme; niente pagine per mese; nessuno storico degli obiettivi passati | schermata 09 («Mesi · 27 libri con la data di fine» sotto «Sempre»); obiettivo letto solo per l'anno in corso (app.js 1337, 1595) | 2 (Marta, Tomás) | leggero | Una striscia dei mesi dentro ogni mensola dell'anno; «Obiettivo 30, letti 21» nella riga dell'anno. |
| Bassa | La copertina «nella lingua del telefono» può sostituire l'edizione inglese che si possiede | funzioni.md riga 27 (`primaNellaLingua`: l'ISBN inglese non vince più sull'edizione italiana) | 2 (Tomás, Marta) | leggero | Se l'ISBN del libro dà una copertina, tenere quella. La lingua del telefono solo per i libri senza ISBN. |
| Bassa | La ricerca non guarda note e citazione; nessun filtro per genere o serie | `visible()`, app.js 1310-1313; filtri solo per stato | 2 (Marta, Ilaria) | leggero | Aggiungere `notes` e `quote` al testo cercato (una riga). |
| Bassa | Il backup esce solo in JSON: niente Excel o CSV di ritorno | `exportBackup`, app.js 3511 | 2 (Tomás, Ilaria) | leggero | «Esporta in Excel» con lo stesso modello di «Carica» (il lettore `.xlsx` c'è già; lo scrittore costerebbe qualche KB). |
| Bassa | Una sola citazione per libro | `FIELDS`, app.js 13 (`quote` unico) | 2 (Marta, Tomás) | leggero | Per ora lasciare così: le note bastano. Da rivedere se lo chiedono persone vere. |

Visti una volta sola, non riportati come risultato: mezze stelle (Marta), etichette o scaffali personalizzati (Ilaria), prezzo e negozio nella lista dei desideri (Paolo), timer delle sessioni di lettura (Tomás).

## 4. Temi del gruppo

### 4.1 Sezione per sezione: cosa manca davvero, cosa c'è ma non si trova

| Sezione | Manca davvero | C'è ma non si trova |
|---|---|---|
| Libreria | filtri per genere e serie; ricerca nelle note | «Ordina» dietro la lente; il menu rapido (suggerimento mostrato una volta sola); il tocco sull'obiettivo sullo scaffale |
| In lettura | modo percentuale; «Finito!» prima dell'ultima pagina | pressione prolungata sulla copertina in alto; «+N» che compare solo dopo aver scritto un salto a mano (app.js 1563); il campo «pag.» scrivibile (già notato il 19 novembre) |
| Letti | riletture; libro abbandonato; mezze stelle (1 esperto) | «oppure solo l'anno»; «Dai le stelle» dopo «Senza voto» |
| Da leggere / Cosa leggo | ordine reale di arrivo per chi importa da Goodreads (tutti con lo stesso `added`) | «Scegli per me» sullo scaffale Da leggere quando c'è già una lettura in corso |
| Lista dei desideri | — (basta così per 3/4) | «Ho acquistato» solo nella scheda o nel menu rapido |
| Novità | — | il dettaglio si apre toccando copertina o titolo (v87) |
| Statistiche | racconto dell'anno in corso; mesi per anno; obiettivi passati | gli anni vecchi dietro «Mostra gli anni precedenti»; i dorsi delle mensole sono toccabili |
| Aggiungi | aggiunta a raffica con lo scanner | «Inserisci a mano» dopo una ricerca senza risultati |
| Frontespizio | — | «Modifica i dati del libro» chiuso in fondo; «Fotografa il dorso» |
| Altro | esportazione leggibile (Excel) | «Cerca le serie» sotto «Strumenti → Copertine e serie»: Ilaria non l'avrebbe cercata lì |

### 4.2 Ex utente Goodreads e lettore bilingue

- **Ilaria e Marta**: «un import che perde la serie mi costringe a "Cerca le serie", che dipende da Wikidata e non è provata dal vivo» (CLAUDE.md, «Le query SPARQL non sono provate dal vivo»). Riparare l'import è il guadagno più grande al costo più basso.
- **Tomás**: per chi legge in due lingue l'app va già bene in Novità («In lingua originale», v85-v86). È più debole sulle copertine, che vengono scelte in base alla lingua del telefono e non a quella del libro. Non serve un campo «lingua» per ogni libro: basta rispettare l'ISBN.

### 4.3 Libro abbandonato: le strade possibili

| Strada | Pro | Contro |
|---|---|---|
| Quinto stato «Lasciato» con il suo scaffale | chiaro; come StoryGraph («Did not finish», supposto) | tocca regole della lettura, filtri, cloud, import e statistiche; un'altra pillola sul telefono |
| Segno «lasciato a pagina N» su un libro rimesso tra i Da leggere | nessuno stato nuovo; «Cosa leggo adesso?» può saltarlo; se lo riprendi, riparti da quella pagina | meno visibile; da spiegare in una riga |
| Niente (si elimina o si lascia Da leggere) | zero peso | il libro torna tra le proposte e falsa il «più vecchio in pila» |

Il pannello sceglie la seconda strada (3/4). Marta preferisce la prima.

### 4.4 Abitudine e motivazione

Cosa c'è oggi (visto): l'obiettivo con l'anello, il ritmo nella scheda, «Cosa leggo adesso?», le Novità settimanali con il pallino e un pop-up all'avvio. Non c'è nessun promemoria e nessun registro dei giorni: `pageQuick` salva solo la pagina, non la data (app.js 264-278).

| Strada | Pro | Contro | Esperti a favore |
|---|---|---|---|
| Lasciare così | massima calma; zero peso | chi legge poco non torna (P10 del 19 novembre: «se non mi ricorda niente non ci torno») | Paolo, in parte |
| Giorni di fila (streak) | funziona nelle app di abitudini (Bookly, supposto) | crea ansia, punisce la pausa: contro la calma di MyLibrary | nessuno |
| «Hai letto 9 giorni su 13 a dicembre»: puntini del mese, senza punizione | continuità visibile senza «hai perso la serie»; nasce da gesti che già si fanno (+10) | serve un piccolo registro delle date in cui cambia la pagina (decine di byte per libro, nel cloud) | Marta, Tomás, Ilaria |
| Notifica o promemoria serale | riporta chi dimentica | sull'iPhone le notifiche web chiedono permesso e un servizio di invio (pesante: Firebase Messaging); rischio di fastidio | Tomás, solo opzionale e spento all'inizio |
| Avviso nell'app quando il ritmo dell'obiettivo scende | nessun permesso | tono da «sei in ritardo»; Paolo è contrario | nessuno convinto |

Sintesi del pannello:
- **Spingere solo con ciò che è già vero e positivo**: ritmo, giorni letti nel mese, racconto dell'anno.
- **Mai contare ciò che manca.**
- **La notifica** solo se le persone vere la chiedono, ed eventualmente una sola, settimanale, legata alle Novità (che hanno già il giro settimanale).
- **L'obiettivo** va bene com'è, a parte il testo di fine anno (§3).

## 5. Le 3 cose che farei per prime

1. **Riparare l'import da Goodreads** (serie dalla parentesi, ISBN, data di aggiunta, avviso sugli scaffali sconosciuti). Peso leggero, tutto dentro `libriDaTabella`, che si prova da Node nel gruppo `regole`. È il primo contatto degli invitati che hanno già una lista.
2. **Conservare le riletture** (campo `letture` e «Rileggi» nel menu rapido). Peso medio, ma è l'unico punto in cui oggi l'app perde dati senza dirlo.
3. **Tre ritocchi leggeri da fare insieme**:
   - «Finito!» anche prima dell'ultima pagina;
   - schede compatte nell'hero da 2 letture in su;
   - racconto dell'anno in corso da dicembre, con il testo dell'obiettivo di fine anno e «ISBN» → «Codice» in «Come funziona».
