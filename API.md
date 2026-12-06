# TrussSolver · API per script e agenti AI

Un modello JSON entra, una risposta JSON esce. La stessa API funziona in tre modi:

| Dove | Come |
| --- | --- |
| Nella pagina (Claude in Chrome, console del browser) | `TrussSolver.setModel(model)` disegna il modello nell’editor, lo risolve e restituisce i risultati |
| Node.js | `require('./src/api').solve(model)` |
| Riga di comando | `node scripts/solve.cjs modello.json` |

`TrussSolver.help()`, `TrussAPI.help()` e `node scripts/solve.cjs --help` stampano il riferimento completo dei campi, generato dalle stesse tabelle che controllano il modello.

## Esempio minimo

Mensola AB lunga 4b, incastrata in A, con un carrello in B e un carico q = −F/b:

```json
{
  "nodes": [
    {"id": "A", "x": 0, "y": 0, "supports": ["fixed"]},
    {"id": "B", "x": 4, "y": 0, "supports": ["rollerY"]}
  ],
  "members": [{"a": "A", "b": "B", "qy": -1}]
}
```

Tutti gli altri campi hanno un valore predefinito. I numeri si possono scrivere anche come sulla traccia: `"3/2"`, `"-1,5"`.

## Convenzioni

- Unità F, b, EJ: si scrive solo il coefficiente della traccia. H = −3F diventa `-3`, k = 3EJ/b diventa `3`.
- Assi globali: x verso destra, y verso l’alto, coppie positive in senso antiorario.
- L’asta CA va da C ad A: `{"a": "C", "b": "A"}`. Il lato tratteggiato è a destra percorrendo a → b (`fiberSide: "right"`).
- M positivo tende il lato tratteggiato. N positivo è di trazione.

## Vincoli esterni: anche più di uno per nodo

`supports` è un elenco. Ogni elemento è un nome (`"pin"`) oppure un oggetto con molle e cedimenti propri.

| `type` | Vincolo | Reazioni |
| --- | --- | --- |
| `pin` | cerniera a terra | H, V |
| `rollerY` | carrello, reazione verticale | V |
| `rollerX` | carrello, reazione orizzontale | H |
| `sliderY` | doppio pendolo che scorre in orizzontale | V, W |
| `sliderX` | doppio pendolo che scorre in verticale | H, W |
| `fixed` | incastro | H, V, W |
| `rotation` | blocco della sola rotazione; con `kr` è una molla rotazionale a terra | W |
| `roller` | carrello su piano inclinato, richiede `dx`, `dy` (direzione del piano) | R, normale al piano lungo (−dy, dx) |

Molle (0 = rigido): `kx`, `ky` [EJ/b³], `kr` [EJ/b], `kn` [EJ/b³] per `roller`.
Cedimenti imposti: `ux`, `uy` [Fb³/EJ], `ur` [Fb²/EJ], `un` per `roller`.
Una molla o un cedimento vale solo su una componente che il vincolo blocca.

```json
{"id": "A", "x": 0, "y": 0, "supports": ["pin", {"type": "rotation", "kr": 3}]}
{"id": "B", "x": 4, "y": 0, "supports": [{"type": "roller", "dx": 1, "dy": 1}]}
{"id": "C", "x": 6, "y": 0, "supports": ["rollerX", {"type": "rollerY", "ky": 2, "uy": -1}]}
```

Il primo è una cerniera con molla rotazionale a terra, il secondo un carrello su piano 1:1, il terzo un carrello orizzontale rigido più un carrello verticale elastico con cedimento.
Due vincoli rigidi che bloccano lo stesso spostamento dello stesso nodo sono rifiutati: rendine uno elastico o eliminalo.

I file salvati prima della versione 3, con `"support": "pin"` e le molle sul nodo, si aprono ancora.

## Aste

| Sulla traccia | Campi |
| --- | --- |
| Biella | `"type": "bar"` |
| Cerniera all’estremo a / b | `"hi": true` / `"hj": true` |
| Pattino che scorre lungo l’asta / di traverso | `"slideI": "axis"` / `"slideI": "normal"` (`slideJ` all’estremo b) |
| Pattino su piano inclinato | `"slideI": "incl", "slideIdx": 1, "slideIdy": 1` |
| Carrello interno | cerniera + pattino: `"hi": true, "slideI": "normal"` |
| Molla rotazionale all’estremo | `"springI": 3` (non con la cerniera nello stesso estremo) |
| Carico uniforme q, p | `"qy": -1`, `"qx": 1` (assi globali) |
| H_BA, V_BA, W_BA sull’asta BA, dal lato dell’asta | `"fxI"`, `"fyI"`, `"mI"` (estremo a), `"fxJ"`, `"fyJ"`, `"mJ"` (estremo b) |
| ε, θ impressi | `"eps": -1`, `"kappa": -1` |
| Rigidezze | `"ei": 1`, `"ea": 1000` |

## Incognita iperstatica

`release` accetta l’identificativo o l’etichetta. Vuoto = scelta automatica.

| Incognita | Identificativo | Etichetta |
| --- | --- | --- |
| Reazione del primo vincolo del nodo G, componente V | `r/G/1` | `V_G` |
| Reazione del secondo vincolo del nodo B | `r/B/1/1` | `V_B,2` se anche il primo dà V, altrimenti `V_B` |
| Sforzo normale dell’asta AB | `A/B/n` | `N_AB` |
| Coppia all’estremo a dell’asta AE | `A/E/mi` | `W_AE` |
| Coppia all’estremo b dell’asta AE | `A/E/mj` | `W_EA` |

Componenti: 0 = H, 1 = V, 2 = W, 3 = R del carrello inclinato.

## Risposta

```js
{
  ok: true,
  errors: [],                  // [{path: "nodes[1].supports[0].type", message: "..."}] quando ok è false
  model: {...},                // il modello completo dei valori predefiniti
  result: {
    degree: 1, kind: "iperstatica", release: "r/B/1",
    unknowns: [{symbol: "X", id: "r/B/1", label: "V_B", unit: "F", value: 1.5, text: "3/2"}],
    reactions: [{id, label, node, support, type, component: "H"|"V"|"W"|"R", unit, value, text}],
    members: [{
      name: "AB", a: "A", b: "B", type: "beam", length: 4,
      N: {A: {value, text}, B: {...}}, T: {...}, M: {A, B, extreme: {x, value, text}},
      polynomials: {N: [...], T: [...], M: [...]},   // in x da a, coefficienti crescenti
      endForces: {A: {H, V, W}, B: {H, V, W}}        // azioni del nodo sull’estremo, assi globali
    }],
    compatibility: {delta: [...], flexibility: [[...]]},
    section: {...}             // solo se il modello ha la verifica della sezione
  }
}
```

`text` è il valore esatto come frazione o con radici (`"-13/16"`, `"3√5/5"`). Gli errori indicano il campo da correggere e, per i nomi sbagliati, il nome giusto (`Did you mean "supports"?`).

## Comandi nella pagina

| Comando | Effetto |
| --- | --- |
| `TrussSolver.help()` | riferimento dei campi |
| `TrussSolver.setModel(model)` | controlla, disegna e risolve; accetta oggetto, file salvato o testo JSON |
| `TrussSolver.getModel()` | modello attualmente nell’editor |
| `TrussSolver.update(m => { m.nodes[0].supports.push("rotation") })` | modifica una copia del modello e la applica |
| `TrussSolver.solve(model?)` | risolve senza toccare l’editor; senza argomento risolve il modello mostrato |
| `TrussSolver.examples()`, `TrussSolver.loadExample(i)` | temi pronti |
| `TrussSolver.show({tab, stage, member, decimals, language})` | scheda dei risultati (`diagrams`, `reactions`, `equilibrium`, `plv`, `section`), struttura (`final`, `primary`, `"0"`…), lingua (`it`, `en`) |
| `TrussSolver.problem` | errore dell’ultimo calcolo nell’editor, `""` se risolto |

Senza JavaScript: **Modello completo → Modello JSON** contiene il modello come testo. Incollane uno nuovo e premi **Applica JSON**.
