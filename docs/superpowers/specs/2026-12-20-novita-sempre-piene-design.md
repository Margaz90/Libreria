# Novità sempre piene — progetto breve (20 dicembre 2026)

## Perché
Diego ha messo nella lista dei desideri le due «Proposte per te» e la sezione è rimasta vuota fino al giro della settimana dopo. Vuole aprire Novità e trovarci sempre qualcosa da leggere dopo, senza aspettare.

Cause viste nel codice: le proposte sono al massimo 12, scelte una volta a settimana (`giroNovita`, `novitaDa`); quando una entra nella lista dei desideri sparisce (`giaInLibreria`) e nessuna la sostituisce. I generi arrivano solo da Google Books (e da Open Library, quasi sempre in inglese, quindi scartata): se Google non risponde le proposte sono pochissime.

## Obiettivi
- La sezione non resta vuota se c'è qualcosa di sensato da proporre.
- Una proposta aggiunta alla lista dei desideri viene sostituita subito, senza nuove ricerche.
- Quando una fonte non ha risposto, la sezione lo dice in una riga.

## Non obiettivi
- Nuove fonti o ricerche in più (niente generi da Apple, niente giro extra quando la sezione si svuota: rimandati per la quota di Google).
- Cambiare l'aspetto delle schede delle proposte o l'ordine delle sezioni esistenti.

## Anti-obiettivi
- Un'app più pesante o più lenta all'apertura.
- Proposte di libri che Diego ha già (in libreria o nella lista dei desideri).

## Approcci considerati
| Approccio | Scelta |
|---|---|
| 1. Riserva di candidati salvata dal giro, che riempie i posti liberi | **sì** |
| 2. Nuovo giro automatico quando la sezione si svuota (max 1 al giorno) | no, per ora: più richieste a Google e inutile se Google è giù |
| 3. Base dalla libreria (seguiti delle serie, poi la pila dei Da leggere) | **sì** |
| 4. Generi anche da Apple Books | no, per ora: ricerche meno precise, più richieste |
| 5. Riga che dice quale fonte non ha risposto | **sì** |
Diego ha scelto 1 + 3 + 5 (20 dicembre 2026) e va bene proporre anche libri dalla sua libreria.

## Come
1. **Riserva** (`novitaDa`, pura): oltre alle 12 proposte scelte come oggi restituisce `riserva`, fino a 24 candidati in più (stesse regole: lingua del telefono, già usciti, con un gruppo; massimo 3 per autore), in ordine di voto. Il giro la salva nella memoria `libreria-novita`. Nella sezione, le proposte visibili sono quelle salvate non ancora in libreria; i posti liberi fino a 12 si riempiono dalla riserva, nel suo ordine, ognuna nel suo gruppo («Dai tuoi autori», «Dai tuoi generi», «Da scoprire»). La versione leggera della memoria (memoria piena) tiene 12 proposte e niente riserva. `NOV_MOTORE` sale, così aprendo la sezione il giro si rifà una volta e la riserva arriva subito.
2. **Dalla tua libreria** (funzione pura nuova nel tratto `// <regole>`): un gruppo in fondo alle proposte, «Dalla tua libreria», sempre calcolato al momento, senza rete:
   - i seguiti confermati delle serie (`seriesNext`) dei Letti, che non sono già in libreria («Il seguito di «X»»), con «Lista dei desideri»;
   - se la sezione sarebbe altrimenti vuota (nessuna uscita né proposta), fino a 3 libri della pila dei Da leggere scelti come in «Cosa leggo adesso?» (affini ai tuoi gusti), con la motivazione e il tocco che apre la scheda del libro.
3. **Riga onesta**: il giro ricorda quali fonti hanno risposto; se Google Books non ha risposto a nessuna richiesta, sotto il titolo: «Questa settimana Google Books non ha risposto: le proposte sono meno del solito.»
4. Il messaggio «Per questa settimana niente di nuovo…» resta solo se anche il gruppo «Dalla tua libreria» è vuoto.

## Lasciato a chi costruisce
- Testi precisi delle motivazioni del gruppo «Dalla tua libreria», nello stile di `perche`.
- Massimo di seguiti mostrati (proposta: 4).
- Test: gruppo `novita` (riserva che sostituisce, gruppo dalla libreria, riga di Google) e `regole` per le funzioni pure.
- Versione: v109, prima nell'anteprima privata (cambia la sezione).
