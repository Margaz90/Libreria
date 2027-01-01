# «Ce l'ho già?» ed «Elenco in Excel» (v120)

Dal confronto con l'app Hylle; Diego ha scelto la soluzione A per tutti e due (1 gennaio 2027).

## «Ce l'ho già?»
- **Scopo**: in libreria, con il libro in mano, sapere subito se c'è già. Prima l'app lo diceva solo al salvataggio, e solo con titolo e autore identici.
- **Dove**: dentro «Nuovo libro», nessun pulsante nuovo. Scartato un pulsante a parte: più evidente, ma un comando in più con lo stesso scanner.
- **Certo** (`ceLHoGia`, pura): stesso ISBN (10 e 13 cifre valgono uguale) o stesso titolo e autore → «Ce l'hai già». **Forse**: `stessoLibro` (altra edizione) o titolo scritto a mano → «Forse ce l'hai già». Per i desiderati «È nella lista dei desideri».
- Con un ISBN si guarda prima nella libreria, quindi risponde anche senza rete; poi, arrivati i risultati, si riprova con titolo e autore. Nei risultati ogni libro che c'è già ha la sua etichetta.
- «Apri la scheda» porta al libro. Aggiungerlo resta possibile; due libri con titolo e autore identici no, come prima.

## Elenco in Excel
- **Dove**: Altro → Backup, sotto il backup. File `.xlsx` vero, scritto dall'app senza librerie (`creaXlsx`: ZIP senza compressione). Scartato il CSV: accenti e date si rovinano aprendolo con Excel.
- Colonne del modello, nello stesso ordine, più «Data di interruzione» in fondo. Si ricarica da «Carica da un file».
- Date e numeri veri (le date fuori da 1910–2091 come testo), ISBN come testo, riga dei titoli ferma, filtri.
- **Non è un backup**: trame, copertine e letture passate non ci sono; la data dell'ultimo backup non cambia.
