# Focus group avanzato — sintesi (13 dicembre 2026, v107)

Otto gruppi simulati, ognuno con 3–4 esperti dai punti di vista diversi, su schermate v107 di una libreria di prova (libri inventati) e sul codice. Resoconti completi in `gruppo-A.md` … `gruppo-H.md`, traccia in `traccia.md`.

| Gruppo | Tema |
|---|---|
| A | Grafica e UX a confronto con Goodreads, StoryGraph, Bookly, Literal, Fable, Basmo, Apple Libri |
| B | Funzioni sezione per sezione, abitudine e motivazione |
| C | Stato attuale, evoluzioni a 3/6/12 mesi, manutenzione, Android |
| D | Porting su App Store |
| E | Dati, fiducia, privacy, costi, sicurezza |
| F | Primi 5 minuti di un invitato |
| G | Accessibilità |
| H | Leggerezza e velocità (misurate) |

**Tutto è ipotesi sintetica**, da confermare con 3–5 invitati veri. Pesa di più ciò che ritorna in più gruppi.

## Limiti
- Le schermate 03, 04, 15 e 22 sono uscite uguali a 01 e 20 (la scheda Letto, la vista Copertine e la scheda a lato su computer non si sono aperte nella cattura): i gruppi le hanno valutate dal codice e, il gruppo G, dal vivo.
- Nelle schermate mancano Fraunces e le copertine vere (rete esterna chiusa).
- Un giro per gruppo; le persone di ciascun gruppo le ha simulate un solo agente.
- Alcune cifre esterne (quote di Google Books, limiti di Firebase) non sono verificate alla fonte: vanno lette nella console.

## Cosa funziona già bene (da non toccare)
- Identità visiva rara: scaffali in legno, segnalibro, petrolio e corallo; tema scuro maturo (A 4/4).
- Calma: niente giorni di fila né notifiche insistenti (B 4/4, C 3/4).
- Velocità: con 500 libri prima schermata in 139 ms su CPU 4x più lenta, scorrimento fluido, memoria sotto 8 MB (H, misurato).
- Basi solide: funzioni pure provate da Node, `salvaLibro` unico, regole di Firestore per utente e invito, «Esci» prudente, «Elimina il mio account» (C, E, D).
- Etichette per VoiceOver molto curate (G).
- Pagina rapida con ritmo, date tolleranti, «Senza voto», menu rapido con «Annulla», serie, motivi nelle proposte (B).

## Temi che ritornano in più gruppi

| # | Tema | Gruppi | Prova |
|---|---|---|---|
| 1 | Con due libri in lettura la prima schermata del telefono è tutta hero: nessun dorso visibile (su 320x568 nemmeno uno scaffale) | A, B | schermate 01, 18 |
| 2 | Testi rimasti «ISBN» dopo il passaggio a «Codice»: segnaposto della ricerca e «Come funziona» | A, B, F | app.js 2478 e 3540 (verificato) |
| 3 | Nessuna guida per mettere l'app sulla Home (iPhone e Android) e la porta non spiega cos'è l'app («sembra la libreria di Diego») | F, C, E | `mostraPorta`, app.js 3127 |
| 4 | Import da Goodreads incompleto: non dice dove esportare, ignora ISBN13 e «Date Added», toglie la serie dal titolo invece di salvarla, gli abbandonati finiscono tra i Da leggere | B, F | `libriDaTabella`, app.js 3317–3328 |
| 5 | Ogni apertura rilegge tutta la libreria dal cloud due volte (`books().get()` e primo `onSnapshot`); quota gratuita di Firestore unica per tutti: se un utente la esaurisce si ferma la sincronizzazione di tutti | E, H | cloud.js 167, 248 |
| 6 | Fonti esterne fragili e condivise: chiave di Google Books nel client, quota comune a tutti gli invitati, nessun tetto; 7 versioni spese su Google e ISBN | C, E, D | storia v66–v72 |
| 7 | Il rosso fa troppi mestieri (azioni, etichette, link, date, promemoria del backup che sembra un errore); pallini rossi poco spiegati e muti per VoiceOver | A, G | style.css `--accent`, `#nov-dot`, `#archive-dot` |
| 8 | Dati e fiducia: l'app non dice che toglierla dalla Home cancella i libri del dispositivo; nei conflitti vince il libro intero più recente, una nota scritta offline altrove può sparire | E, F | `reconcile` in cloud.js |
| 9 | privacy.html onesta ma da completare per invitati non amici: contatto, base giuridica, conservazione, diritti, trasferimento fuori UE, Google Fonts | E, D | privacy.html |
| 10 | Abitudine: no ai giorni di fila; sì a un promemoria morbido nell'app sul libro fermo da 10–14 giorni, racconto dell'anno in corso a dicembre, obiettivo che non dice mai «sei indietro» | B, C | app.js 1708 (racconto solo per anni passati) |
| 11 | App Store: restare PWA; un'app nativa ha senso solo se l'obiettivo è il widget per Diego, via TestFlight | D 3/4, C 3/4 | vedi sotto |
| 12 | Manutenzione: CLAUDE.md lungo e con numeri vecchi («circa 8 minuti, 640 controlli»: oggi 14 minuti e ~1250), suite lenta a ogni push | C | CLAUDE.md (verificato) |

## Singoli gruppi, ma con prova forte
- **Schede non accessibili (G, 3/3)**: all'apertura il focus resta dietro, con Tab si esce, nessun nome. Correzione di ~10 righe in `openSheet` (`inert` sullo sfondo, focus sul titolo, `aria-labelledby`); il racconto dell'anno lo fa già bene.
- **Font e Firebase nella cache delle copertine (H)**: `sw.js` li mette nella stessa cache che tiene 400 voci e cancella le più vecchie: con molte copertine spariscono per primi e senza rete la sincronizzazione non parte. Correzione leggera: spostarli nella cache delle librerie (verificato in sw.js 31–37 e 82–86).
- **Riletture (B, 4/4)**: rileggere un libro cancella la lettura precedente dalle statistiche; aggiungerlo due volte è bloccato. Manca lo stato «abbandonato» (3/4) e la lettura a percentuale per ebook e audiolibri (2/4).
- **«Finito!» solo all'ultima pagina (B, 3/4)**; per segnare Letto prima bisogna conoscere la pressione prolungata.
- **Foto dei dorsi in localStorage (H)**: ~5 MB su Safari, 80 foto ≈ 1,2 MB; meglio IndexedDB, intanto mostrare lo spazio usato.
- **Computer (A, 3/4)**: asse mezza vuota con 15 dorsi su ~1060 px; più dorsi per pagina sopra 1024 px.
- **Pulsante nero «Mostra altri 15» (A, 3/4)**: è l'elemento più pesante dello scaffale; meglio il pulsante neutro.
- **Testo più grande di iOS ignorato (G, 2/3)**: tutto in px; barra in basso 10,5 px.
- **Libreria vuota rumorosa (A, F)**: tre «Scaffale vuoto.», filtri e un obiettivo «0 di 30» mai scelto dall'invitato.

## App Store (gruppo D, regole verificate su developer.apple.com)
| Strada | Tempo | Costo | Rischio di rifiuto | Riuso del codice | Quando conviene |
|---|---|---|---|---|---|
| A) Restare PWA | 0 | 0 € | — | 100% | Oggi: app per Diego e amici; le linee guida stesse dicono che l'App Store non serve per app da familiari e amici |
| B) Capacitor (PWA in un contenitore) | 3–6 settimane | 99 $/anno + Mac | Medio (4.2 «sito impacchettato», Firebase da CDN contro 2.5.2) | 80–90% | Se si vuole essere sull'App Store senza riscrivere |
| C) App nativa SwiftUI | 3–6 mesi | 99 $/anno + Mac | Basso su 4.2 | Solo modello dati e Firestore | Se diventa un prodotto pubblico |
| D) Piccola app nativa con widget + PWA | 2–4 settimane | 99 $/anno + Mac | Alto in pubblico («troppo poco»), nullo su TestFlight | PWA intatta | Se l'obiettivo è il widget per Diego |

Blocchi già noti per qualunque versione pubblica: **4.8** (con l'accesso Google serve anche un accesso che nasconda l'email, di fatto «Accedi con Apple», ma allora l'invito per email non funziona più); **2.1 / porta su invito** (serve un account demo per il revisore). Già conforme: cancellazione dell'account (5.1.1(v)). TestFlight: build valide 90 giorni.

## Priorità proposte

| Quando | Cosa | Gruppi | Peso | Tocca l'usabilità? |
|---|---|---|---|---|
| **Subito (correzioni)** | Testi «ISBN» → «Codice» | A, B, F | leggerissimo | no |
| Subito | Font e Firebase fuori dalla cache delle copertine (`sw.js`) | H | leggero | no |
| Subito | Una sola lettura completa del cloud all'apertura | E, H | leggero | no |
| Subito | Schede accessibili (`inert`, focus, nome) e pallini letti da VoiceOver | G | leggero | no (solo VoiceOver e tastiera) |
| Subito (Diego, nella console) | Tetto giornaliero alla chiave di Google Books, avviso di budget su Firebase, controllo del limite delle email di accesso | E, C | nessuno sull'app | no |
| Subito | CLAUDE.md: numeri aggiornati e più corto | C | nessuno sull'app | no |
| **Prossimo giro** | Letture compatte dalla seconda in poi (prima schermata) | A, B | medio | sì, da anteprima |
| Prossimo giro | Porta che spiega l'app + guida alla Home per iPhone e Android + avviso «togliere l'app dalla Home cancella i libri» | F, C, E | leggero | sì, da anteprima |
| Prossimo giro | Import Goodreads: dove esportare, ISBN13, data di aggiunta, serie dal titolo, abbandonati | B, F | leggero | poco |
| Prossimo giro | Ruoli del rosso (etichette e link in petrolio, promemoria backup non rosso) e pulsante neutro per «Mostra altri 15» | A, G | leggero (solo CSS) | sì, da anteprima |
| Prossimo giro | privacy.html completata | E, D | leggero | no |
| Prossimo giro | Conflitti uniti per campo (note, citazione, voto, date) | E | medio | no |
| **Più avanti** | Riletture conservate, stato «abbandonato», lettura a percentuale | B | medio | sì |
| Più avanti | Racconto dell'anno in corso a dicembre, promemoria morbido «Ancora lì?» | B, C | leggero | sì |
| Più avanti | «Finito!» prima dell'ultima pagina | B | leggero | sì |
| Più avanti | Foto dei dorsi in IndexedDB | H | medio | no |
| Più avanti | Testo più grande di iOS (passaggio a `rem`), bersagli a 44 px | G | medio | poco |
| Più avanti | Test in due livelli (rapido a ogni push, completo a mano o di notte) | C | medio | no |
| Più avanti | Più dorsi per pagina sul computer | A | leggero | sì |
| **Da decidere** | App Store: perché (widget per Diego o app pubblica)? Se widget, prova con TestFlight | D, C | pesante | — |

## Da confermare con persone vere
- Chi non mette l'app sulla Home abbandona entro una settimana?
- Su iPhone si entra due volte (Safari e poi Home)?
- La porta fa pensare alla libreria di Diego?
- Le riletture e lo stato «abbandonato» servono davvero agli invitati?
