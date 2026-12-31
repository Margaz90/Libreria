# Riletture (v117) e libri interrotti

**Perché.** Rimettere In lettura un libro Letto cancellava la data di fine di prima: l'anno passato perdeva un libro nelle Statistiche e la pagina restava al 100%. E un libro lasciato a metà non aveva un posto.

## Riletture

**Approcci** (scelto da Diego il 30 dicembre 2026: A; una rilettura conta di nuovo nell'obiettivo)
- A. Un libro solo che ricorda ogni lettura: un dorso solo sullo scaffale, ogni lettura nel suo anno.
- B. Una seconda copia del libro per ogni lettura: semplice, ma scaffali, serie e autori contano doppio.

**Dati.** `letture`: letture passate, dalla più vecchia, `{ started?, finished? | finishedYear? }`; `{}` = letta, non si sa quando. La lettura attuale resta nei campi di sempre, così il resto dell'app non cambia. Al massimo 50. Chi usa ancora una versione vecchia dell'app perde il campo quando modifica quel libro: tutti i dispositivi vanno aggiornati.

**Regole** (modulo `lettura`)
- Letto → In lettura: la lettura finita va in `letture`, si riparte da oggi e senza pagina. Eccezione: un Letto segnato dall'app proprio oggi (`finishedAuto`) è un ripensamento, non una rilettura.
- Letto → Da leggere: come prima; le letture più vecchie restano.
- «Annulla la rilettura»: l'ultima lettura torna attuale, il libro torna Letto.
- Obiettivo e Statistiche: ogni lettura nel suo anno. Totale, voti, autori e generi: il libro una volta. Pagine, mesi e giorni: per ogni lettura.

**Cosa si vede.** Menu rapido di un Letto: «Rileggilo»; durante la rilettura «Annulla la rilettura». Scheda: «Letto 2 volte» con tutte le letture e «Togli» su ognuna (vale con Salva; dopo la prova di Diego anche sull'ultima, che era l'errore più facile da fare). «2×» in cima al dorso e accanto alle stelle in Copertine. Il voto resta uno, si può cambiare.

**Fuori.** Voto diverso per ogni lettura; aggiungere a mano una lettura passata; date delle letture passate modificabili.

## Libri interrotti (v119)

**Approcci** (scelto da Diego il 30 dicembre 2026: A)
- A. Uno scaffale «Interrotti», che compare solo se ha almeno un libro.
- B. Tornano tra i Da leggere con un segno: nessuno scaffale nuovo, ma si mescolano con i libri mai aperti e l'app può riproporli.

**Dati.** Un nuovo stato, `interrotto`, e un campo, `stopped` (AAAA-MM-GG, quando la lettura è stata interrotta; chiesto da Diego dopo la prova del 31 dicembre 2026): lo mette l'app con la data di oggi, si corregge nella scheda, vale solo finché il libro è interrotto. Pagina, inizio e letture passate restano. Una versione vecchia dell'app non conosce lo stato e rimette il libro tra i Da leggere: tutti i dispositivi vanno aggiornati prima.

**Regole**
- In lettura → Interrotto: restano inizio, pagina e letture. Interrotto → In lettura («Riprendi la lettura»): si riparte dalla stessa pagina, con lo stesso inizio.
- Non conta tra i letti, nell'obiettivo e nelle Statistiche; non è proposto in «Cosa leggo adesso?» e non dà punti all'autore nelle Novità. Se si interrompe una rilettura, le letture finite prima contano sempre.

**Cosa si vede.** Libro in lettura: «Lascialo a metà» nel menu rapido (con «Annulla») e nella scheda, sotto la pagina. Libro interrotto: «Interrotto a pag. 120 di 740», «Iniziato il … e interrotto il …» (date da toccare; quella di interruzione né futura né prima dell'inizio) e «Riprendi la lettura», nel menu e nella scheda. I due pulsanti della scheda salvano subito, con le altre modifiche fatte lì. Scaffale, filtro e voce laterale «Interrotti» solo se servono; svuotandosi, il filtro torna su «Tutti».

**Scelte mie.** Lo stato non è una quarta voce del selettore della scheda: sui telefoni stretti non ci sta, e si interrompe solo un libro in lettura.

**Fuori.** Motivo dell'interruzione; stato nel modello Excel (il file `.csv` o `.xlsx` che contiene già «Interrotto» viene però letto); scaffali personalizzati di Goodreads.
