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
