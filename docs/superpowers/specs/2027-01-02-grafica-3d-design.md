# Grafica con profondità (v122) — progetto

Diego vuole schermate più moderne e accattivanti, con piccoli tocchi 3D, senza cambiare l'uso dell'app.

## Proposte
Tavole in `design/proposte/img/grafica-2027-*.jpg`, stili in `design/proposte/grafica-2027/`.

| | Idea | Esito |
|---|---|---|
| A. Il mobile | scaffali come nicchia petrolio, dorsi con volume | dentro la D |
| B. Il libro in mano | libro in lettura e scheda in 3D, segnalibro al punto di lettura | dentro la D |
| C. Sala lettura | tutta l'app scura | scartata: poco leggibile di giorno |
| **D. A + B** | le due insieme | **scelta da Diego il 2 gennaio 2027** |

## Passi (ognuno provato nell'anteprima)
1. **Scaffali e dorsi** (v122.1, rivisto nelle v122.2 e v122.3).
2. Libro in lettura e scheda in 3D (v122.4, fatto).
3. Statistiche e Novità nello stesso stile, poi i piccoli movimenti (spenti con `prefers-reduced-motion`).

## Passo 1: regole
- Solo CSS: nessuna immagine o libreria in più. Misure di dorsi e file invariate (204 px, passo 230 px).
- Parete salvia in chiaro, petrolio in scuro (v122.2, scelta di Diego: il petrolio in chiaro era «un pugno in un occhio»; scartate crema e legno chiaro).
- Dorso con i colori sfumati della copertina (v122.1). Provata la tinta unita, come la stoffa (v122.2): vista sulle copertine vere, Diego ha preferito tornare alle sfumature (v122.3). Il titolo ha contrasto ≥ 4,5 anche su copertine bianche.
- Le foto dei dorsi restano nitide, con più volume.
- Scorrimento misurato con 240 dorsi e processore 4 volte più lento: 16,7 ms a fotogramma, come prima.
