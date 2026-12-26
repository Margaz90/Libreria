# «Non mi interessa» nelle Novità — progetto breve (26 dicembre 2026)

## Perché
Un libro esce dalle Novità solo se entra in libreria o nella lista dei desideri. Quelli che a Diego non interessano possono tornare ogni settimana e occupano un posto.

## Obiettivi
- Un tocco sotto ogni libro delle Novità e non viene più proposto; la riserva riempie il posto.
- Si può tornare indietro: «Annulla» subito, elenco «Libri scartati» in fondo alla sezione dopo.
- Vale su tutti i dispositivi dell'account.

## Non obiettivi
- Escludere un autore o un genere, o cambiare i gusti in base agli scarti.
- Nuove ricerche: le uscite scartate non hanno una riserva.

## Anti-obiettivi
- Un libro scartato che ritorna con un'altra edizione o dopo il giro della settimana.
- Impedire di aggiungere a mano un libro scartato.

## Approcci considerati
| Approccio | Scelta |
|---|---|
| A. Pulsante di solo testo sotto ogni libro, e nella scheda | **sì** (Diego, 26 dicembre 2026, con «Libri scartati») |
| B. × sulla copertina | no: copre la copertina, tocchi per sbaglio |
| C. Solo nella scheda di dettaglio | no: due tocchi, poco scoperto |

## Come
1. Memoria `libreria-scartati`: `{ chiave: { title, author, isbn, at, via } }`, chiave `idNovita`. `via: 1` = rimesso (resta come segno, così il «rimetti» arriva agli altri dispositivi). Al massimo 500, i più recenti.
2. `unisciScartati(qui, la)`, pura: per ogni libro vince la voce più recente; dice cosa mandare al cloud.
3. Cloud: `users/{uid}/meta/scartati`, scritto una voce alla volta con `merge: true`, così un dispositivo rimasto indietro non cancella gli scarti degli altri. Regole di Firestore già adatte. «Elimina il mio account» lo toglie, «Esci» toglie la copia locale.
4. Gli scartati valgono come libri già presenti (`stessoLibro`) in `novitaVisibili`, nel giro e in «Dalla tua libreria». La pila dei Da leggere non ha il pulsante.
5. `privacy.html` cita gli scartati.
