# Guida «Aggiungi alla Home» (v116)

**Perché.** Su iPhone Safari e l'app sulla Home hanno memorie separate: chi entra in Safari e poi aggiunge l'app deve entrare due volte. Nessuna schermata spiega come metterla sulla Home, né cosa succede togliendola.

**Approcci** (scelto da Diego il 29 dicembre 2026: A)
- A. Riquadro sulla porta d'ingresso, prima dell'accesso: arriva in tempo, costa un riquadro in più.
- B. Avviso dopo l'accesso: su iPhone arriva tardi.
- C. Solo in «Come funziona»: si trova solo cercandola, e solo dopo l'accesso.

**Cosa si vede**
- Porta «accesso»: riquadro «Prima mettila sulla Home», chiuso, con «Mostrami come» che apre i passi (`details`, nessun obbligo).
- iPhone e iPad: quattro passi. Android: pulsante «Installa MyLibrary» se il browser lo permette (`beforeinstallprompt`), altrimenti i passi dal menu.
- «Come funziona»: sezione «MyLibrary sulla Home» con gli stessi passi e, su iPhone e iPad anche ad app installata, l'avviso su cosa succede togliendola. L'avviso è calmo: i libri tornano rientrando con lo stesso account.

**Dove non si vede.** Computer, app già sulla Home (resta solo l'avviso su iPhone), vecchio indirizzo (non va installato da lì) e **dentro un'app vera**: richiesta di Diego. `guidaHome` si accende solo in un browser riconosciuto; le pagine mostrate dentro un'app (WKWebView, WebView di Android con «; wv») non hanno i segni di un browser, quindi la guida non compare senza dover cambiare niente. Un'app riscritta in SwiftUI non userebbe comunque questo codice. Lo stesso vale per i browser interni di altre app, da cui non si potrebbe comunque installare.

**Come.** Un solo blocco in `app.js` tra `// <solo-pwa>` e `// </solo-pwa>` più una riga nella porta e una in «Come funziona»: per toglierla basta cancellare quelli (e `.guida-home` in `style.css`). Nessuna immagine, nessuna libreria.

**Limiti.** I nomi dei pulsanti in italiano su iPhone vengono dalla guida Apple in inglese: li conferma Diego nell'anteprima.

## Seconda parte: la porta un passo alla volta (30 dicembre 2026)

**Perché.** Provata la v116.1, Diego ha trovato la pagina d'ingresso un po' caotica: guida, Google, email e campo per incollare il link (utile solo dopo aver ricevuto l'email) tutti insieme.

**Approcci** (scelto da Diego: A)
- A. Un passo alla volta: due pulsanti, il resto compare quando serve. Un tocco in più per chi usa l'email.
- B. Prima la guida, poi l'accesso: una schermata in più per tutti.
- C. Una schermata sola riordinata: resta la più piena.

**Come.** `portaPassiHTML` scrive le sezioni `data-passo`: `scelta`, `home` (nel blocco solo-pwa), `email`, `posta`; `collegaPorta` ne mostra una alla volta. L'accesso è lo stesso di prima (`collegaAccesso`, stessi id): la scheda «Accedi e sincronizza» non cambia.

**Ritorno dalla posta.** Copiando il link si lascia l'app e l'iPhone può ricaricarla: `libreria-link` (`{email, at}`) la fa riaprire su «Guarda la posta» entro un'ora. Si toglie entrando, tornando indietro o se l'account non è tra gli invitati.

Il riquadro richiudibile descritto sopra è diventato una riga che apre il passo `home`; le chiamate a `guidaHomeHTML` sono tre (`riga`, `passo`, `aiuto`).
