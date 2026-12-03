const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const buildStandalone = require('../scripts/build-standalone.cjs');

test('Il file da condividere include stili e script aggiornati senza file esterni', () => {
  const page = buildStandalone();
  for (const file of ['index.html', 'TrussSolver.html']) {
    const saved = fs.readFileSync(require.resolve('../' + file), 'utf8').replace(/\r\n/g, '\n');
    assert.equal(saved, page, 'Rigenera ' + file + ' con node scripts/build-standalone.cjs');
  }
  assert.doesNotMatch(page, /<script\b[^>]*\bsrc=|<link\b[^>]*\brel="stylesheet"/i);
  assert.match(page, /<style>[\s\S]+?<\/style>/);
});
