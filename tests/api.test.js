// JSON access for scripts and agents: field checks with their path, defaults, answer in plain JSON.
const test = require('node:test');
const assert = require('node:assert/strict');
const {execFileSync, spawnSync} = require('node:child_process');
const path = require('node:path');
const TrussAPI = require('../src/api');
const cli = path.join(__dirname, '..', 'scripts', 'solve.cjs');
const minimal = () => ({
  nodes: [{id: 'A', x: 0, y: 0, supports: ['fixed']}, {id: 'B', x: 4, y: 0, supports: ['rollerY']}],
  members: [{a: 'A', b: 'B', qy: -1}]
});

test('Un modello minimo riceve i valori predefiniti e si risolve', () => {
  const answer = TrussAPI.solve(minimal());
  assert.equal(answer.ok, true);
  assert.deepEqual(answer.errors, []);
  const {result, model} = answer;
  assert.equal(model.members[0].ei, 1);
  assert.equal(model.nodes[0].fx, 0);
  assert.equal(result.degree, 1);
  assert.deepEqual(result.unknowns.map(u => [u.label, u.text]), [['V_B', '3/2']]);
  assert.equal(result.members[0].M.A.text, '-2');
  assert.equal(result.members[0].M.extreme.text, '9/8');
  assert.deepEqual(result.members[0].polynomials.M, [-2, 2.5, -0.5]);
  // The answer is plain JSON: it survives a round trip unchanged.
  assert.deepEqual(JSON.parse(JSON.stringify(answer)), answer);
});

test('I temi pronti danno i risultati pubblicati anche attraverso l’API', () => {
  const published = ['W_AE=-13/16', 'W_FD=31/42', 'W_BC=-553/264', 'W_AD=39/31', 'V_G=-59/8', 'W_IG=7/57'];
  TrussAPI.examples().forEach(({index}) => {
    const {result} = TrussAPI.solve(TrussAPI.example(index));
    assert.equal(result.unknowns.map(u => u.label + '=' + u.text).join(), published[index]);
  });
});

test('Gli errori indicano il campo e suggeriscono il nome giusto', () => {
  const m = minimal();
  m.nodes[0].suports = m.nodes[0].supports;
  delete m.nodes[0].supports;
  m.nodes[1].supports = ['rolerY', {type: 'rollerY', kx: 2}, {type: 'roller'}];
  m.members[0].hinge = true;
  m.members.push({a: 'A', b: 'C'});
  const {ok, errors} = TrussAPI.solve(m);
  assert.equal(ok, false);
  const by = p => errors.find(e => e.path === p)?.message || '';
  assert.match(by('nodes[0].suports'), /Did you mean "supports"/);
  assert.match(by('nodes[1].supports[0].type'), /Did you mean "rollerY"/);
  assert.match(by('nodes[1].supports[1].kx'), /does not restrain/);
  assert.match(by('nodes[1].supports[2]'), /plane direction dx, dy/);
  assert.match(by('members[0].hinge'), /hi: true/);
  assert.match(by('members[1].b'), /Node "C" does not exist/);
  assert.match(TrussAPI.solve('{nodes').errors[0].message, /Not valid JSON/);
  assert.match(TrussAPI.solve({nodes: []}).errors[0].path, /members/);
});

test('Gli errori del solutore arrivano in inglese e in italiano', () => {
  const m = minimal();
  m.nodes[1].supports = ['rollerY', 'rollerY'];
  const {ok, errors} = TrussAPI.solve(m);
  assert.equal(ok, false);
  assert.match(errors[0].message, /Node B has redundant rigid supports/);
  assert.match(errors[0].it, /nodo B ha vincoli rigidi ridondanti/);
});

test('Numeri come sulla traccia, rilascio per etichetta, file salvati e vecchio formato', () => {
  const m = minimal();
  m.members[0].qy = '-1';
  m.nodes[0].supports = ['pin', {type: 'rotation', kr: '3/2'}];
  m.release = 'W_A';
  const {result} = TrussAPI.solve(m);
  assert.equal(result.release, 'r/A/2/1');
  assert.equal(result.reactions.find(r => r.label === 'W_A').support, 1);
  // A saved file and a version 2 file with one support name and its springs on the node.
  assert.equal(TrussAPI.solve(TrussAPI.toFile(minimal())).ok, true);
  const old = {version: 2, model: {title: 'x', axial: false, release: '', nodes: [
    {id: 'A', x: 0, y: 0, support: 'fixed', fx: 0, fy: 0, m: 0},
    {id: 'B', x: 4, y: 0, support: 'rollerY', ky: 2, kx: 5, fx: 0, fy: 0, m: 0}],
    members: [{a: 'A', b: 'B', type: 'beam', hi: false, hj: false, ei: 1, ea: 1000, qx: 0, qy: -1, eps: 0, kappa: 0}]}};
  const checked = TrussAPI.normalize(old);
  assert.equal(checked.ok, true);
  // The spring of a component that the roller does not restrain was ignored by the old files and is dropped.
  assert.deepEqual(checked.model.nodes[1].supports, [{type: 'rollerY', ky: 2}]);
  assert.equal(checked.model.nodes[1].support, undefined);
});

test('Il riferimento elenca ogni tipo di vincolo e ogni campo', () => {
  const text = TrussAPI.help();
  for (const type of Object.keys(TrussAPI.supportTypes))
    assert.match(text, new RegExp('\\b' + type + ':'));
  for (const table of Object.values(TrussAPI.fields))
    for (const key of Object.keys(table))
      assert.match(text, new RegExp('\\b' + key + ' \\('));
});

test('Riga di comando: risultati in JSON e codice di uscita', () => {
  const out = JSON.parse(execFileSync('node', [cli, path.join(__dirname, '..', 'tutorial', '13-cedimento-imposto', 'modello.json')], {encoding: 'utf8'}));
  assert.equal(out.ok, true);
  assert.equal(out.model, undefined);
  assert.equal(out.result.unknowns[0].text, '-59/8');
  const bad = spawnSync('node', [cli, '-'], {input: '{"nodes": [], "members": []}', encoding: 'utf8'});
  assert.equal(bad.status, 1);
  assert.equal(JSON.parse(bad.stdout).ok, false);
  const example = JSON.parse(execFileSync('node', [cli, '--example', '0'], {encoding: 'utf8'}));
  assert.equal(example.release, 'A/E/mi');
  assert.match(execFileSync('node', [cli, '--help'], {encoding: 'utf8'}), /supports/);
});

test('Quadro PLV e spostamenti nel JSON', () => {
  const exam = TrussAPI.solve(TrussAPI.example(0)).result;
  // Tema 1: δo = 13/6, f = 8/3 and the elongation of the bar AB gives −2 in the known term.
  assert.equal(exam.plv[0].knownTerm.text, '13/6');
  assert.equal(exam.plv[0].flexibility[0].text, '8/3');
  assert.equal(exam.plv[0].knownTerm.members.find(t => t.member === 'AB').imposed, -2);
  const m = {
    nodes: [{id: 'A', x: 0, y: 0, supports: ['pin']}, {id: 'C', x: 2, y: 0}, {id: 'B', x: 4, y: 0, supports: ['rollerY']}],
    members: [{a: 'A', b: 'C', qy: -1}, {a: 'C', b: 'B', qy: -1}],
    displacements: ['v_C', 'phi_A', 'φ_CA', {name: 'w', loads: [{member: 'A/C', end: 'C', m: 1}]}]
  };
  const {result} = TrussAPI.solve(m);
  assert.deepEqual(result.displacements.map(d => [d.name, d.text, d.unit]),
                   [['v_C', '-10/3', 'Fb³/EJ'], ['φ_A', '-8/3', 'Fb²/EJ'], ['φ_CA', '0', 'Fb²/EJ'], ['w', '0', 'Fb²/EJ']]);
  assert.equal(result.displacements[0].members.length, 2);
  // An absolute displacement of a free body is reported on its own, without failing the solution.
  const free = TrussAPI.example(0);
  free.displacements = ['v_G', 'Δφ_DC'];
  const answer = TrussAPI.solve(free);
  assert.equal(answer.ok, true);
  assert.match(answer.result.displacements[0].error.message, /free body/);
  assert.equal(answer.result.displacements[1].kind, 'rotation');
  // Wrong requests point to the field.
  const bad = TrussAPI.solve({...m, displacements: ['v_Z', {loads: [{node: 'C', fy: 1, m: 1}]}, {loads: [{member: 'A/C', end: 'B', m: 1}]}]});
  assert.deepEqual(bad.errors.map(e => e.path), ['displacements[0]', 'displacements[1].loads', 'displacements[2].loads[0].end']);
});
