# Gruppo A — Aspetto grafico ed esperienza d'uso

Focus group avanzato del 13 dicembre 2026, MyLibrary v107. **Tutto è ipotesi sintetica**, da confermare con persone vere.

**Esperti simulati**
- **Chiara Benassi**, product designer di app consumer per iOS. Guarda prima di tutto la gerarchia e il pollice.
- **Tomás Riera**, esperto di design system e accessibilità visiva. Guarda i token, il contrasto e la coerenza dei componenti.
- **Ines Vardi**, critica di app di lettura (le prova tutte). Conta il «carattere» più della pulizia.
- **Marco Ferro**, specialista di mobile e PWA. Guarda peso, offline, computer e telefoni stretti.

I punti di vista in contrasto sono esplicitati. Il numero tra parentesi (es. 3/4) dice quanti esperti sostengono il punto.

**Cosa abbiamo guardato.** Le 23 PNG in `screenshots/` (390x844, 320x568, 1366x860, chiaro e scuro), `screenshots/schermate.md`, `style.css` (930 righe) e alcune righe di `app.js` e `index.html`. Abbiamo usato il metodo di `.claude/skills/audit-ai-design-slop/SKILL.md`: prova puntuale e prima la sottrazione.

**Limiti delle prove (visto).**
- `03-scheda-letto.png`, `04-scheda-letto-sotto.png` e `15-vista-copertine.png` sono identiche a `01-libreria.png` (stesso md5). Anche `22-computer-scheda.png` è identica a `20-computer.png`. Quindi la scheda di un Letto, la vista Copertine e la scheda a lato su computer **non sono state viste**.
- Fraunces arriva da Google Fonts (`index.html:19`) e la rete esterna era bloccata. Nelle schermate i titoli sono quindi nel carattere di riserva (Georgia/Times, `style.css:23`), non in Fraunces. Il giudizio sulla tipografia dei titoli vale solo in parte.

---

## 1. In breve

1. **L'identità c'è ed è rara (4/4).** Dorsi su un'asse di ciliegio, segnalibro nel titolo e petrolio con corallo. Nessuna delle app più note ha una vista a scaffale come vista principale. Va protetta.
2. **Con due libri in lettura, la prima schermata del telefono è fatta solo di libri in lettura (4/4).** Su 390x844 le due schede occupano circa 480 px (`01`). Su 320x568 si vedono solo loro e nessuno scaffale (`18`). La libreria, il cuore dell'app, si vede soltanto scorrendo.
3. **Il rosso fa troppi mestieri (3/4).** `--accent` colora le azioni principali, le etichette («IN LETTURA ADESSO»), i link («‹ Altro», «Privacy», «Cambia»), le date, il promemoria del backup e i pallini. Il promemoria in rosso («Salva una copia dei tuoi libri», `11`, `13`) sembra un errore.
4. **Ci sono tre «voci» di pulsante in competizione (3/4).** Rosso pieno («Inizia», «Salva»), nero pieno («Mostra altri 15», pillola «Tutti») e grigio. Il nero di «Mostra altri 15» è l'elemento più pesante dello scaffale (`02`), ma è un'azione secondaria.
5. **Il computer è curato ma spreca lo scaffale (3/4).** Con 15 dorsi per fila, l'asse resta vuota per metà (`20`: i dorsi finiscono a x≈865 su 1334). In più l'obiettivo sta da solo su una riga intera.
6. **Pochi segni di design «generico», e tutti piccoli (3/4).** Bordi tratteggiati usati come contenitore (4 punti in `style.css`), una sfumatura corallo diagonale dietro «Cosa leggo adesso?» (`style.css:743`) e l'etichetta «IN LETTURA ADESSO» ripetuta su ogni scheda.
7. **Il tema scuro è maturo (4/4).** I token sono tutti ridefiniti, il legno è più cupo, il corallo diventa accento e la pillola attiva si inverte (`21`, `30`).
8. **Mancano poche micro-interazioni che i migliori hanno (2/4).** Un riscontro quando un libro passa a Letto e un «continua da pagina N» più rapido. Sono da valutare col peso.

## 2. Cosa funziona già bene (da non toccare)

- **Scaffali con dorsi e asse in legno** (`02`, `09`, `20`). Sono riconoscibili al primo colpo d'occhio, in chiaro e in scuro, anche con i dorsi disegnati. Le altre app con i dorsi (Mibrary, Yuuna, Cosy Case, ShelfLife) sono piccole e di nicchia. Ines: «è l'unica ragione per cui me la ricorderei». (4/4)
- **Mensole per anno nelle Statistiche** (`09`, `10`, `23`). Mostrano i libri letti invece di una torta. È il dato reso oggetto, e StoryGraph e Fable non ce l'hanno. (4/4)
- **Menu «Altro» a gruppi in stile Impostazioni di iOS** (`11`). Ci sono icone in tessere uguali, sottotitoli utili e il profilo con l'anello in alto. È ordinato e nativo. (3/4)
- **Scheda «In lettura»** (`05`). Mostra pagina grande, cursore e «+10», poi una frase sul ritmo («circa 14 pagine al giorno… verso il 30 dicembre»). La frase è più umana dei grafici di Bookly e Basmo. (3/4)
- **Barra in basso**, con «Aggiungi» al centro in rilievo (`01`). Le etichette sono sempre visibili e la barra si nasconde scorrendo. (3/4)
- **Token e contrasto.** I colori stanno tutti su `:root` con doppia definizione per lo scuro (`style.css:2-38`). L'hook `contrasto.mjs` tiene ≥ 4,5:1. Il corallo chiaro è usato solo per i dettagli. Tomás: «un design system piccolo ma vero». (2/4 lo citano)
- **Rispetto di `prefers-reduced-motion`** su dorsi, schede, menu e racconto (`style.css:449, 566, 635, 653, 757`). (1/4 lo cita, nessuno contrario)

## 3. Problemi e opportunità

| Priorità | Cosa | Prova (visto) | Esperti | Peso | Proposta |
|---|---|---|---|---|---|
| Alta | La prima schermata del telefono è occupata solo dai libri in lettura | `01`: due `.rcard` da ~240 px l'una. `18` (320x568): zero scaffali visibili | 4/4 | leggero | Con 2 o più letture, mostrare la seconda e le successive in forma compatta: una riga con miniatura, titolo, «pag. N di T» e «+10». Il cursore compare solo toccando. Proporre una prova a Diego senza toccare la prima scheda |
| Alta | Il rosso ha troppi significati | `--accent` su `.rlabel` (`style.css:294`), sui link, sulle date di Novità (`08`) e sul promemoria del backup (`11`, `13`) | 3/4 | leggero | Tenere il rosso per azioni e avvisi veri. Etichette e link in `--title` (petrolio). Il promemoria del backup in `--muted` con il pallino, non come testo rosso |
| Media | Il pulsante nero «Mostra altri 15» pesa più dello scaffale | `02`, `09`, `20`: pulsante pieno `--ink`. Lo stesso nero c'è sulla pillola attiva | 3/4 | leggero | Usare il pulsante neutro (grigio con bordo) già usato per «Scegli per me». Il nero resta solo per la pillola attiva |
| Media | L'asse è mezza vuota sul computer | `20`, `21`: 15 dorsi su ~1060 px di asse | 3/4 | leggero | Su computer, quanti dorsi per pagina in base alla larghezza (es. 2 file piene), oppure 30 sopra 1024 px |
| Media | L'etichetta «IN LETTURA ADESSO» è ripetuta | `app.js:1573`, una per scheda (`01`, `20`) | 3/4 | leggero | Prova di rimozione: un solo titolo «In lettura» sopra le schede (come «Cosa leggo adesso?» in `16`), nessuna etichetta dentro la scheda |
| Media | Libreria vuota rumorosa | `17`: tre «Scaffale vuoto.», filtri, «0 di 30» e l'invito dentro un riquadro tratteggiato. L'asse tocca il titolo successivo | 3/4 | leggero | A libreria vuota: nascondere filtri, obiettivo e scaffali vuoti. Lasciare un solo scaffale vuoto disegnato e l'invito senza tratteggio |
| Media | Il testo d'aiuto non corrisponde all'interfaccia | `app.js:3540` dice «con «ISBN»», ma il pulsante è «Codice» (`07`) | 2/4 | leggero | Scrivere «con «Codice»» |
| Media | «Letto · ora qui» è un'etichetta oscura | `app.js:2118`, `06`: lo stato attuale è un pulsante disattivato con «· ora qui» | 2/4 | leggero | Mostrare lo stato attuale come «Ora: Letto» in testa al menu, non come terza voce spenta. Oppure «Letto ✓» |
| Bassa | I bordi tratteggiati sono usati come contenitori | `.notice`, `.stats-noyear`, `.enrich`, `.wish-box` (`style.css:82, 192, 284, 311`) | 2/4 | leggero | Il tratteggio fa pensare a «trascina qui». Meglio un fondo `--surface` pieno senza bordo |
| Bassa | Sfumatura diagonale corallo dietro la proposta | `style.css:743`, `16` | 2/4 (Ines contraria: «scalda») | leggero | Prova di rimozione: fondo `--surface` piatto. La lineetta corallo della motivazione basta |
| Bassa | Bersagli piccoli | `.pill` circa 33 px di altezza (`style.css:210`). Pallino del cursore 18 px | 2/4 | leggero | Area di tocco di 44 px con padding trasparente, senza cambiare l'aspetto |
| Bassa | Tre famiglie di caratteri (Fraunces, sistema, monospaziato) | `--mono` su `.exlibris`, conteggi, `.pager-count` (`style.css:70, 89, 317`) | 2/4 (Ines e Marco: «è la segnatura da biblioteca, tenerla») | — | **Nessun intervento.** È una scelta coerente col tema «catalogo». Al massimo, usare il mono solo per numeri e segnature, non per «LIBRERIA DI GIULIA» |
| Bassa | Fraunces dipende da Google Fonts | `index.html:19`. In `privacy.html` è dichiarato. In cache dopo la prima volta (`sw.js:82`) | 2/4 | leggero | Valutare un sottoinsieme `.woff2` servito dall'app: meno richieste a terzi e titoli giusti anche al primo avvio offline. Il peso resta simile (~65 KB) |
| Bassa | Sul computer, «Tempo di lettura» va a capo nella colonna stretta | `23` | 1/4 | leggero | Su computer, titolo più corto («Tempo») o colonna più larga |

Note di metodo (audit-ai-design-slop):
- **Nessun P0.** Non ci sono prove finte: i dati sono di prova e dichiarati.
- **P1**: le prime due righe della tabella.
- **P2**: pulsante nero, etichetta ripetuta, tratteggi e sfumatura.
- **Non sono slop** e vanno tenuti: la linea corallo da 3 px sotto i titoli, il legno e il segnalibro. Sono l'identità decisa da Diego.

## 4. Temi specifici

### Confronto con le app del settore

| App (2025–2026) | Cosa fa bene | MyLibrary rispetto a lei |
|---|---|---|
| **Goodreads** | Catalogo enorme, sfida annuale. Nel 2025 ha rifatto solo il logo, l'app resta datata ([Goodreads Blog](https://www.goodreads.com/blog/show/2984), [Fast Company](https://www.fastcompany.com/91368403/goodreads-logo)) | **Avanti** su aspetto e calma. **Indietro** su catalogo e lato sociale (fuori ambito) |
| **The StoryGraph** | Statistiche per umore e ritmo, riepiloghi grafici, rifacimento delle statistiche in corso; alcuni utenti trovano l'interfaccia poco leggibile ([changelog](https://roadmap.thestorygraph.com/changelog), [diario dello sviluppatore](https://buttondown.com/nodunayo/archive/the-one-woman-dev-team-diaries-205), [roadmap UX mobile](https://roadmap.thestorygraph.com/features/posts/-mobile-design-user-interface-and-user-experience-review)) | **Avanti** su leggibilità e mensole per anno. **Alla pari** su numeri chiave. **Indietro** su riepiloghi condivisibili (ma c'è `openStory`) |
| **Bookly** | Timer di lettura, stima della durata, obiettivi in ore o pagine, promemoria; molte funzioni a pagamento ([App Store](https://apps.apple.com/us/app/id1085047737), [Book Riot](https://bookriot.com/bookly-review/)) | **Alla pari** sulla stima del ritmo (`05`). **Indietro** su timer e promemoria (scelta: app calma) |
| **Literal** | Stile minimale, rifatta da zero con scuro che segue il tema, pagine libro ridisegnate nel 2026 ([App Store](https://apps.apple.com/us/app/literal-club/id1566119883), [changelog](https://literal.club/changelog)) | **Alla pari** sulla pulizia. **Avanti** sul carattere visivo (scaffali) |
| **Fable** | Obiettivo annuale, autori e generi più letti, riepilogo del lettore che si aggiorna a ogni libro, club ([App Store](https://apps.apple.com/us/app/fable-books-tv/id1488170618)) | **Alla pari** sulle statistiche. **Indietro** sul riepilogo «dopo ogni libro» |
| **Basmo** | Serie di giorni consecutivi, obiettivi giornalieri, citazioni con scansione del testo, funzioni AI a pagamento ([App Store](https://apps.apple.com/us/app/basmo-book-tracker-reading-log/id1542456934)) | **Avanti** su leggerezza e niente abbonamento. **Indietro** sulla citazione da foto |
| **Apple Libri** | Obiettivi giornalieri, record di serie, libri dell'anno. Nel 2026 menu in Liquid Glass ([Apple](https://www.apple.com/lae/books/), [9to5Mac](https://9to5mac.com/2026/10/06/ios-27-2-gives-apple-books-new-design-updates-as-iphone-duo-nears/)) | **Alla pari** sulla barra in basso traslucida (`style.css:220`). **Indietro** su «riprendi» in un tocco |
| **App a dorsi** (Mibrary, Yuuna, Cosy Case, ShelfLife) | Scaffale come vista principale, foto dei dorsi ([Mibrary](https://apps.apple.com/us/app/-/id6758561299), [Yuuna](https://apps.apple.com/us/app/id6759196446), [Cosy Case](https://apps.apple.com/app/id6747253733)) | **Alla pari** (anche MyLibrary fotografa i dorsi). **Avanti** su statistiche, scheda e calma |

Supposto: le funzioni delle app vengono dalle schede dell'App Store e dai changelog, non da prove dal vivo.

### Identità visiva e coerenza
L'identità è forte e coerente: legno, petrolio e corallo, il segnalibro di `h1 .rib` che ritorna nel titolo, nell'icona e nel pulsante «Il racconto» (`09`). La debolezza è semantica, non estetica: il rosso indica sia «fai» sia «guarda» sia «attenzione». Chiara e Tomás vogliono separare i tre usi. Ines teme che togliere il rosso dalle etichette «spenga» l'app. Compromesso: le etichette passano al petrolio, il corallo da 3 px resta. (3/4)

### Gerarchia della prima schermata
Con un solo libro in lettura l'equilibrio è buono (lo dice la v103). Con due crolla (`01`, `18`). Su questo i quattro concordano: è il punto più importante del gruppo. Marco aggiunge una cosa: anche il pallino su «Altro» (promemoria del backup, `index.html:75`) e quello su «Novità» accesi insieme (`01`) fanno due richiami di attenzione al primo colpo d'occhio.

### Densità
Le schede «Altro», «Backup» e «Copertine e serie» sono ariose al punto giusto. Statistiche (`10`) è lunga ma ben scandita da titoli e linee. Lo scaffale sul telefono è denso nel modo giusto. Sul computer è troppo rado.

### Tipografia
Le schermate non mostrano Fraunces (vedi i limiti). I ruoli sono comunque chiari: serif per titoli e numeri grandi (`.tm b` da 44 px, `.ys-n` da 34 px), sistema per il testo, mono per segnature e conteggi. Tomás nota `font-family: var(--text, inherit)` (`style.css:64`): `--text` non esiste, quindi è codice morto innocuo. Nota: «8067» e «34.071» nella stessa pagina sono corretti, perché la convenzione italiana non separa le migliaia a quattro cifre.

### Tema scuro
È tra i migliori visti. Il fondo è verde-nero, non nero puro. I titoli crema sono caldi, la pillola attiva è invertita e l'asse è più cupa ma leggibile (`21`, `30`). L'unico appunto riguarda «Aggiungi» su computer: è corallo chiaro con testo scuro, quindi più luminoso di tutto il resto della pagina. Va bene come azione principale, ma Chiara lo trova «un faro». (1/4)

### Computer e telefono
La colonna laterale con i conteggi, la ricerca larga e l'ordine visibile sono fatti bene (`20`). Ci sono però due difetti: l'asse mezza vuota e l'obiettivo isolato. La scheda a lato non si è potuta giudicare.

### Micro-interazioni
Ci sono già: la pressione prolungata sui dorsi, «+10» con «Annulla», il sollevamento dei dorsi al passaggio del mouse e le transizioni brevi. Possibili aggiunte leggere, da valutare:
- un breve riscontro quando un libro passa a Letto, per esempio il dorso che «scivola» sullo scaffale Letti con la sola animazione CSS esistente;
- un leggero aggancio del cursore della pagina a «+10».

Ines vuole un momento di festa. Marco no: «calma prima di tutto». Divisi 2/2.

### Cosa copiare (in piccolo) dai migliori
| Idea | Da | Pro | Contro |
|---|---|---|---|
| Riga compatta «Continua · pag. N» per le letture oltre la prima | Apple Libri | Restituisce lo scaffale alla prima schermata | Un tocco in più per il cursore |
| Riepilogo breve dopo ogni libro finito («il 22º del 2026, 14 giorni») | Fable | Riscontro emotivo, i dati ci sono già (`computeStats`) | Un avviso in più: va tenuto discreto |
| Numeri chiave in testa alle Statistiche (libri, pagine, giorni medi) | StoryGraph (rifacimento) | Lettura immediata | La frase attuale fa già metà del lavoro |
| Citazione da foto | Basmo | Comodo per `quote` | Pesante (OCR): **sconsigliato** |

## 5. Le 3 cose che farei per prime

1. **Letture compatte oltre la prima.** Con due o più libri in lettura, la seconda e le successive diventano una riga sottile (4/4, peso leggero). Lo scaffale torna nella prima schermata anche su 320x568.
2. **Ripulire i ruoli del rosso.** Etichette e link in petrolio, il promemoria del backup non più in rosso, «Mostra altri» nel pulsante neutro (3/4, solo CSS). È la singola correzione con il miglior rapporto tra resa e costo.
3. **Riempire l'asse sul computer e correggere i due testi.** Più dorsi per pagina sopra 1024 px, «Codice» al posto di «ISBN» nell'aiuto, «Letto · ora qui» più chiaro (3/4, leggero).

Prima di tutto conviene **rifare le 4 schermate mancanti** (`03`, `04`, `15`, `22`) con Fraunces caricato, per giudicare la scheda «Frontespizio» e la vista Copertine.
