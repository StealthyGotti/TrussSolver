// Several external supports on one node: each with its own reactions, springs and settlements.
const test = require('node:test');
const assert = require('node:assert/strict');
const {solve, evaluate, restraints} = require('../src/solver');
const {node, beam, renameNode} = require('../src/examples');
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-8 * Math.max(1, Math.abs(b)), `${a} ≠ ${b}`);
const value = (r, id) => r.final.vector[r.descriptors.findIndex(d => d.id === id || d.label === id)];
const span = (left, right, data = {qy: -3}) =>
  ({nodes: [node('A', 0, 0, left), node('B', 4, 0, right)], members: [beam('A', 'B', data)], axial: false, release: ''});

test('Due carrelli ortogonali sullo stesso nodo valgono una cerniera', () => {
  const pin = solve(span('pin', 'rollerY')), pair = solve(span(['rollerY', 'rollerX'], 'rollerY'));
  near(value(pair, 'r/A/1'), value(pin, 'r/A/1'));
  near(value(pair, 'r/A/0/1'), value(pin, 'r/A/0'));
  near(evaluate(pair.final.fields[0].M, 2), evaluate(pin.final.fields[0].M, 2));
});

test('Cerniera più molla rotazionale a terra come incastro elastico', () => {
  const k = 3 / 2, elastic = solve(span({type: 'fixed', kr: k}, 'rollerY'));
  const pair = solve(span(['pin', {type: 'rotation', kr: k}], 'rollerY'));
  assert.equal(pair.free.length, 1);
  near(evaluate(pair.final.fields[0].M, 0), evaluate(elastic.final.fields[0].M, 0));
  near(value(pair, 'W_A'), value(elastic, 'W_A'));
  // A stiff spring tends to the clamp: M(0) = −qL²/8 for the propped cantilever.
  const stiff = solve(span(['pin', {type: 'rotation', kr: 1e9}], 'rollerY'));
  near(Math.round(evaluate(stiff.final.fields[0].M, 0) * 1e6) / 1e6, -3 * 16 / 8);
});

test('Carrello su piano inclinato: reazione normale al piano', () => {
  const P = 2, m = span('pin', {type: 'roller', dx: 1, dy: 1}, {});
  m.nodes.push(node('C', 2, 0, [], {fy: -P}));
  m.members = [beam('A', 'C'), beam('C', 'B')];
  const r = solve(m);
  assert.equal(r.free.length, 0);
  // The normal of the plane (1, 1) points along (−1, 1)/√2: V_B = P/2 and H_B = −P/2.
  near(value(r, 'R_B'), P / 2 * Math.SQRT2);
  near(value(r, 'r/A/0'), P / 2);
  near(value(r, 'r/A/1'), P / 2);
  // A horizontal plane is an ordinary roller.
  const flat = solve(span('pin', {type: 'roller', dx: 1, dy: 0})), roller = solve(span('pin', 'rollerY'));
  near(value(flat, 'R_B'), value(roller, 'V_B'));
});

test('Molle in parallelo sullo stesso nodo si sommano', () => {
  const both = span('fixed', [{type: 'rollerY', ky: 2}, {type: 'rollerY', ky: 3}]);
  const one = span('fixed', {type: 'rollerY', ky: 5});
  const a = solve(both), b = solve(one);
  near(value(a, 'V_B,1') + value(a, 'V_B,2'), value(b, 'V_B'));
  near(value(a, 'V_B,1') / value(a, 'V_B,2'), 2 / 3);
  // The labels tell the two supports apart and choose the unknown as well as the identifiers do.
  assert.deepEqual(restraints(both).filter(d => d.node === 'B').map(d => [d.id, d.label]),
                   [['r/B/1', 'V_B,1'], ['r/B/1/1', 'V_B,2']]);
  both.release = 'V_B,2';
  const chosen = solve(both);
  assert.ok(chosen.free.some(j => chosen.descriptors[j].id === 'r/B/1/1'));
  assert.equal(chosen.release, 'r/B/1/1');
  near(value(chosen, 'V_B,1'), value(a, 'V_B,1'));
});

test('Cedimento su un vincolo aggiunto e molla su un carrello inclinato', () => {
  const drop = 2, m = span('fixed', ['rollerX', {type: 'rollerY', uy: -drop}], {});
  m.axial = true;
  const r = solve(m);
  near(evaluate(r.final.fields[0].M, 0), -3 * drop / 16);
  const tilted = span('fixed', {type: 'roller', dx: 1, dy: 0, kn: 5 / 7}), plain = span('fixed', {type: 'rollerY', ky: 5 / 7});
  near(value(solve(tilted), 'R_B'), value(solve(plain), 'V_B'));
});

test('Vincoli ridondanti e campi sbagliati hanno messaggi precisi', () => {
  assert.throws(() => solve(span('fixed', ['rollerY', 'rollerY'])), /nodo B ha vincoli rigidi ridondanti/);
  assert.throws(() => solve(span('fixed', ['pin', {type: 'roller', dx: 1, dy: 2}])), /ridondanti/);
  assert.throws(() => solve(span(['fixed', {type: 'rotation'}], 'rollerY')), /ridondanti/);
  assert.throws(() => solve(span('fixed', {type: 'roller'})), /carrello inclinato del nodo B/);
  assert.throws(() => solve(span('fixed', {type: 'hinge'})), /tipo sconosciuto/);
  assert.throws(() => solve(span('fixed', {type: 'rollerY', kx: 2})), /componente che il vincolo non blocca/);
  const both = span('fixed', 'rollerY');
  both.nodes[1].support = 'pin';
  assert.throws(() => solve(both), /sia «support» sia «supports»/);
  try {
    solve(span('fixed', ['rollerY', 'rollerY']));
  } catch (error) {
    assert.match(error.template, /\{0\}/);
    assert.deepEqual(error.args, ['B']);
  }
});

test('I file con un solo vincolo per nodo restano validi', () => {
  const legacy = {nodes: [{id: 'A', x: 0, y: 0, support: 'fixed', fx: 0, fy: 0, m: 0},
                          {id: 'B', x: 4, y: 0, support: 'rollerY', ky: 5 / 7, fx: 0, fy: 0, m: 0}],
                  members: [beam('A', 'B', {qy: -3})], axial: false, release: 'r/B/1'};
  near(value(solve(legacy), 'V_B'), value(solve(span('fixed', {type: 'rollerY', ky: 5 / 7})), 'V_B'));
});

test('Rinominare un nodo aggiorna anche l’incognita di un secondo vincolo', () => {
  const m = span('fixed', [{type: 'rollerY', ky: 2}, {type: 'rollerY', ky: 3}]);
  m.release = 'r/B/1/1';
  assert.equal(renameNode(m, 'B', 'Z'), '');
  assert.equal(m.release, 'r/Z/1/1');
  const r = solve(m);
  assert.ok(r.free.some(j => r.descriptors[j].label === 'V_Z,2'));
});
