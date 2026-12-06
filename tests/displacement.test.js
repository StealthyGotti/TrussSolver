// Displacements by the principle of virtual work, with unit loads on the released structure.
const test = require('node:test');
const assert = require('node:assert/strict');
const {solve, displacement} = require('../src/solver');
const {node, beam, examples} = require('../src/examples');
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-8 * Math.max(1, Math.abs(b)), `${a} ≠ ${b}`);
const delta = (model, ...loads) => displacement(model, {loads}).value;
const span = (left, right, data = {qy: -1}, middle = {}) => ({
  nodes: [node('A', 0, 0, left), node('C', 2, 0, [], middle), node('B', 4, 0, right)],
  members: [beam('A', 'C', data), beam('C', 'B', data)], axial: false, release: ''
});

test('Mensola: abbassamento e rotazione dell’estremo libero', () => {
  const m = {nodes: [node('A', 0, 0, 'fixed'), node('B', 4, 0, [], {fy: -1})], members: [beam('A', 'B')], axial: false, release: ''};
  const v = displacement(m, {loads: [{node: 'B', fy: 1}]});
  near(v.value, -64 / 3);
  assert.equal(v.unit, 'Fb³/EJ');
  assert.equal(v.kind, 'translation');
  near(delta(m, {node: 'B', m: 1}), -8);
  // The same rotation from a couple on the member end.
  near(delta(m, {member: 'A/B', end: 'B', m: 1}), -8);
  assert.equal(displacement(m, {loads: [{node: 'B', m: 1}]}).unit, 'Fb²/EJ');
});

test('Trave appoggiata: freccia in mezzeria 5qL⁴/384EJ', () => {
  near(delta(span('pin', 'rollerY'), {node: 'C', fy: 1}), -5 * 256 / 384);
  near(delta(span('pin', 'rollerY'), {node: 'A', m: 1}), -64 / 24);
});

test('Mensola puntellata: la rotazione non dipende dall’incognita scelta', () => {
  const m = span('fixed', 'rollerY');
  for (const release of ['r/B/1', 'r/A/2', 'A/C/mi', '']) {
    m.release = release;
    near(delta(m, {node: 'B', m: 1}), 4 / 3);
    // Where the structure is restrained the virtual work gives zero.
    near(delta(m, {node: 'B', fy: 1}), 0);
    near(delta(m, {node: 'A', m: 1}), 0);
  }
});

test('Cedimenti e molle dei vincoli entrano nel lavoro virtuale', () => {
  const settled = span('pin', {type: 'rollerY', uy: -2}, {});
  near(delta(settled, {node: 'C', fy: 1}), -1);
  near(delta(settled, {node: 'B', fy: 1}), -2);
  near(delta(settled, {node: 'A', m: 1}), -1 / 2);
  const elastic = span('pin', {type: 'rollerY', ky: 4});
  const r = displacement(elastic, {loads: [{node: 'B', fy: 1}]});
  near(r.value, -2 / 4);
  assert.equal(r.supports.length, 1);
  near(r.supports[0].spring, -1 / 2);
});

test('Corpo libero: solo spostamenti relativi, come la rotazione relativa a una cerniera', () => {
  const exam = examples[0];
  assert.throws(() => displacement(exam, {loads: [{node: 'G', fx: 1}]}), /spostamento assoluto non è definito/);
  // A relative rotation is self-balanced: the end of CD at D turns with respect to the node D.
  const relative = displacement(exam, {loads: [{member: 'C/D', end: 'D', m: 1}, {node: 'D', m: -1}]});
  assert.equal(relative.kind, 'rotation');
  assert.ok(Number.isFinite(relative.value) && Math.abs(relative.value) > 1e-9);
  // The imposed elongation of the bar AB moves its ends apart: N' ε L with a unit pair along AB.
  const apart = displacement(exam, {loads: [{node: 'A', fx: -1}, {node: 'B', fx: 1}]});
  assert.ok(apart.terms.some(t => Math.abs(t.stretch) > 1e-9));
});

test('Richieste sbagliate hanno messaggi precisi', () => {
  const m = span('pin', 'rollerY');
  assert.throws(() => delta(m), /almeno un carico virtuale/);
  assert.throws(() => delta(m, {node: 'C', fy: 1, m: 1}), /solo forze/);
  assert.throws(() => delta(m, {node: 'Z', fy: 1}), /nodo Z/);
  assert.throws(() => delta(m, {member: 'A/B', end: 'A', m: 1}), /asta A\/B/);
  assert.throws(() => delta(m, {member: 'A/C', end: 'B', m: 1}), /uno dei suoi nodi/);
  // The solution itself is left as it was.
  near(solve(m).final.vector[0], solve(span('pin', 'rollerY')).final.vector[0]);
});
