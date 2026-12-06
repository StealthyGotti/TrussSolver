# TrussSolver · note per Claude

Telai piani risolti con il metodo delle forze, in JavaScript puro senza dipendenze. Unità F, b, EJ.

## Risolvere un modello

Non serve aprire il browser: scrivi il modello JSON e usa la riga di comando.

```sh
node scripts/solve.cjs --help              # formato dei campi
node scripts/solve.cjs modello.json        # risultati in JSON, exit 1 se ci sono errori
node scripts/solve.cjs --check modello.json
node scripts/solve.cjs --example 0         # un tema pronto da cui partire
```

Il formato completo, le convenzioni dei segni e i comandi della pagina (`window.TrussSolver`) sono in [API.md](API.md).
Ogni errore ha il percorso del campo (`nodes[1].supports[0].type`): correggi quello e riprova.

## Struttura

| File | Ruolo |
| --- | --- |
| `src/solver.js` | `Mechanics`: equilibrio, vincoli (`supportsOf`, `restraints`), lavori virtuali, spostamenti col PLV (`displacement`, `displacementTargets`) |
| `src/api.js` | `TrussAPI`: controllo dei campi con percorso, valori predefiniti, risposta JSON |
| `src/examples.js` | `Models`: temi del menu, `node()` e `beam()`, `renameNode` |
| `src/app.js` | editor, pannello Modello JSON, `window.TrussSolver` |
| `src/drawing.js`, `src/report.js` | disegno e schede dei risultati |
| `src/i18n.js` | traduzioni inglesi dei testi italiani |
| `index.html`, `TrussSolver.html` | file autonomi generati da `editor.html` |

## Regole

- I testi dell’interfaccia e i messaggi di `fail()` sono in italiano e ognuno ha la traduzione in `src/i18n.js`; i segnaposto `{0}` restano uguali. Lo controlla `tests/i18n.test.js`.
- I messaggi di `TrussAPI.normalize` sono in inglese e indicano il campo.
- Un nodo ha un elenco `supports`; il vecchio campo `support` si legge ancora ma non si scrive.
- Dopo ogni modifica a `src/`, `style.css` o `editor.html` rigenera i file autonomi, poi esegui i test:

```sh
node scripts/build-standalone.cjs
node --test
```
