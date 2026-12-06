/* Programmatic access for scripts and AI agents: one JSON model in, one JSON answer out.
 * normalize() checks every field and fills the defaults, solve() also runs the force method and
 * returns plain numbers. Errors carry the path of the field, such as nodes[2].supports[0].type.
 * The same functions run in the browser (window.TrussAPI, and window.TrussSolver for the live editor)
 * and in Node.js (require('./src/api'), or node scripts/solve.cjs model.json). */
const TrussAPI = (() => {
  const need = (name, file) => {
    if (typeof globalThis[name] !== 'undefined')
      return globalThis[name];
    return typeof require === 'function' ? require(file) : null;
  };
  /* eslint-disable no-undef */
  const M = typeof Mechanics !== 'undefined' ? Mechanics : need('Mechanics', './solver');
  const Library = typeof Models !== 'undefined' ? Models : need('Models', './examples');
  const Numbers = typeof NumericDisplay !== 'undefined' ? NumericDisplay : need('NumericDisplay', './numbers');
  const Section = typeof CrossSection !== 'undefined' ? CrossSection : need('CrossSection', './section');
  const Words = typeof I18n !== 'undefined' ? I18n : need('I18n', './i18n');
  /* eslint-enable no-undef */
  const VERSION = 3;

  // Field tables: type, default and meaning. They drive the checks and the reference text of help().
  const SUPPORT_TYPES = {
    pin: 'cerniera a terra: H, V',
    rollerY: 'carrello, reazione verticale: V',
    rollerX: 'carrello, reazione orizzontale: H',
    sliderY: 'doppio pendolo che scorre in orizzontale: V, W',
    sliderX: 'doppio pendolo che scorre in verticale: H, W',
    fixed: 'incastro: H, V, W',
    rotation: 'blocco della sola rotazione: W. Con kr è una molla rotazionale a terra',
    roller: 'carrello su piano inclinato: R normale al piano. Richiede dx, dy, direzione del piano'
  };
  const fields = {
    model: {
      title: ['string', 'Struttura', 'nome del modello'],
      nodes: ['list', undefined, 'nodi, obbligatorio'],
      members: ['list', undefined, 'aste, obbligatorio'],
      axial: ['boolean', false, 'includi la deformabilità assiale nei lavori virtuali'],
      release: ['string', '', 'incognita iperstatica: id (A/E/mi, r/G/1) o etichetta (W_AE, V_G). "" = automatica'],
      grid: ['number', 0.5, 'passo della griglia dell’editor [b]'],
      ref: ['object', undefined, '{b: mm, F: N} valori di riferimento per la sezione'],
      section: ['object', undefined, '{from, to, at, cut, profile: [[y, larghezza], ...]} verifica della sezione in mm'],
      note: ['string', undefined, 'nota mostrata nell’editor'],
      displacements: ['list', [], 'spostamenti da calcolare con il PLV: ["v_C", "φ_B", "φ_AB", "Δφ_AB"] o [{name, loads: [...]}]']
    },
    displacement: {
      name: ['string', undefined, 'nome dello spostamento nei risultati'],
      loads: ['list', undefined, 'carichi virtuali unitari: [{node: "C", fy: 1}] o [{member: "A/B", end: "A", m: 1}]']
    },
    virtualLoad: {
      node: ['string', undefined, 'nodo su cui agisce il carico virtuale'],
      member: ['string', undefined, 'oppure asta "A/B": il carico agisce sul suo estremo end, dal lato dell’asta'],
      end: ['string', undefined, 'con member: nodo dell’estremo'],
      fx: ['number', 0, 'forza virtuale H (traslazione orizzontale)'],
      fy: ['number', 0, 'forza virtuale V (traslazione verticale)'],
      m: ['number', 0, 'coppia virtuale (rotazione)']
    },
    node: {
      id: ['string', undefined, 'nome del nodo: 1-14 lettere, cifre, _ o -'],
      x: ['number', undefined, 'coordinata [b], verso destra'],
      y: ['number', undefined, 'coordinata [b], verso l’alto'],
      fx: ['number', 0, 'forza H [F], positiva verso destra'],
      fy: ['number', 0, 'forza V [F], positiva verso l’alto'],
      m: ['number', 0, 'coppia W [Fb], positiva antioraria'],
      supports: ['list', [], 'vincoli esterni del nodo, anche più di uno: ["pin"] o [{type: "pin"}, {type: "rotation", kr: 3}]']
    },
    support: {
      type: ['string', undefined, 'uno fra ' + Object.keys(SUPPORT_TYPES).join(', ')],
      dx: ['number', undefined, 'solo roller: componente x della direzione del piano'],
      dy: ['number', undefined, 'solo roller: componente y della direzione del piano'],
      kx: ['number', 0, 'molla su H [EJ/b³], 0 = rigido'],
      ky: ['number', 0, 'molla su V [EJ/b³], 0 = rigido'],
      kr: ['number', 0, 'molla su W [EJ/b], 0 = rigido'],
      kn: ['number', 0, 'molla su R del roller [EJ/b³], 0 = rigido'],
      ux: ['number', 0, 'cedimento orizzontale imposto [Fb³/EJ], positivo a destra'],
      uy: ['number', 0, 'cedimento verticale imposto [Fb³/EJ], positivo in alto'],
      ur: ['number', 0, 'rotazione imposta [Fb²/EJ], positiva antioraria'],
      un: ['number', 0, 'cedimento lungo la normale del roller [Fb³/EJ]']
    },
    member: {
      a: ['string', undefined, 'nodo iniziale: l’asta CA va da C ad A'],
      b: ['string', undefined, 'nodo finale'],
      type: ['string', 'beam', '"beam" (trave) o "bar" (biella, solo sforzo normale)'],
      fiberSide: ['string', 'right', 'lato tratteggiato, teso per M > 0, percorrendo a → b: "right" o "left"'],
      hi: ['boolean', false, 'cerniera all’estremo a'],
      hj: ['boolean', false, 'cerniera all’estremo b'],
      slideI: ['string', '', 'scorrimento all’estremo a: "" nessuno, "axis" lungo l’asta, "normal" di traverso, "incl" piano inclinato'],
      slideJ: ['string', '', 'scorrimento all’estremo b, come slideI'],
      slideIdx: ['number', undefined, 'con slideI "incl": direzione x del piano'],
      slideIdy: ['number', undefined, 'con slideI "incl": direzione y del piano'],
      slideJdx: ['number', undefined, 'con slideJ "incl": direzione x del piano'],
      slideJdy: ['number', undefined, 'con slideJ "incl": direzione y del piano'],
      springI: ['number', 0, 'molla rotazionale fra asta e nodo in a [EJ/b]'],
      springJ: ['number', 0, 'molla rotazionale fra asta e nodo in b [EJ/b]'],
      ei: ['number', 1, 'rigidezza flessionale [EJ]'],
      ea: ['number', 1000, 'rigidezza assiale [EJ/b²]'],
      qx: ['number', 0, 'carico uniforme lungo x globale [F/b]'],
      qy: ['number', 0, 'carico uniforme lungo y globale [F/b], -1 verso il basso'],
      eps: ['number', 0, 'deformazione assiale impressa ε [Fb²/EJ]'],
      kappa: ['number', 0, 'curvatura impressa θ [Fb/EJ]'],
      fxI: ['number', 0, 'forza H sull’estremo a, dal lato dell’asta [F]'],
      fyI: ['number', 0, 'forza V sull’estremo a, dal lato dell’asta [F]'],
      mI: ['number', 0, 'coppia W sull’estremo a, dal lato dell’asta [Fb]'],
      fxJ: ['number', 0, 'forza H sull’estremo b, dal lato dell’asta [F]'],
      fyJ: ['number', 0, 'forza V sull’estremo b, dal lato dell’asta [F]'],
      mJ: ['number', 0, 'coppia W sull’estremo b, dal lato dell’asta [Fb]']
    }
  };
  // Fields without a default that every node, support and member must give.
  const required = new Set(['id', 'x', 'y', 'type', 'a', 'b', 'loads']);
  // Names an agent may guess for a field that has another name here.
  const hints = {
    hinge: 'Use hi: true for a hinge at end a, hj: true at end b.',
    hinges: 'Use hi: true for a hinge at end a, hj: true at end b.',
    from: 'Use a (first node) and b (second node).', to: 'Use a (first node) and b (second node).',
    start: 'Use a (first node) and b (second node).', end: 'Use a (first node) and b (second node).',
    i: 'Use a (first node) and b (second node).', j: 'Use a (first node) and b (second node).',
    ej: 'Use ei for the bending stiffness EJ.', q: 'Use qy (along global y, -1 downwards) or qx.',
    name: 'Nodes are named with id.', label: 'Nodes are named with id.',
    constraints: 'Use supports: ["pin", {type: "rotation", kr: 3}].', restraints: 'Use supports: ["pin"].',
    vincoli: 'Use supports: ["pin"].', loads: 'Use fx, fy and m on the node, qx and qy on members.'
  };
  // Fields of files written before nodes held a list of supports.
  const legacyNode = ['support', 'kx', 'ky', 'kr', 'ux', 'uy', 'ur'];
  const enums = {
    member: {type: ['beam', 'bar'], fiberSide: ['right', 'left'], slideI: ['', 'axis', 'normal', 'incl'], slideJ: ['', 'axis', 'normal', 'incl']}
  };

  function distance(a, b) {
    const d = Array.from({length: b.length + 1}, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      let previous = d[0];
      d[0] = i;
      for (let j = 1; j <= b.length; j++) {
        const keep = d[j];
        d[j] = Math.min(d[j] + 1, d[j - 1] + 1, previous + (a[i - 1] === b[j - 1] ? 0 : 1));
        previous = keep;
      }
    }
    return d[b.length];
  }
  const suggest = (word, words) => {
    const lower = String(word).toLowerCase();
    const best = words.map(w => [w, w.toLowerCase() === lower ? 0 : distance(lower, w.toLowerCase())]).sort((p, q) => p[1] - q[1])[0];
    return best && best[1] <= 2 ? ` Did you mean "${best[0]}"?` : '';
  };
  // Numbers may also be written as on the sheets: "3/2", "-1,5".
  function number(value) {
    if (typeof value === 'number')
      return value;
    if (typeof value === 'string' && Numbers)
      return Numbers.parse(value);
    return NaN;
  }

  // Checks a model and returns it with every default filled in, ready for the solver and the editor.
  // Accepts a model or a saved file {version, model}. Never throws.
  function normalize(input) {
    const errors = [], warnings = [];
    const error = (path, message) => errors.push({path, message});
    let source = input;
    if (typeof source === 'string') {
      try {
        source = JSON.parse(source);
      } catch (e) {
        error('', 'Not valid JSON: ' + e.message);
        return {ok: false, errors, warnings, model: null};
      }
    }
    if (!source || typeof source !== 'object' || Array.isArray(source)) {
      error('', 'Expected a model object {nodes: [...], members: [...]} or a saved file {version, model}.');
      return {ok: false, errors, warnings, model: null};
    }
    let version = VERSION;
    if (source.model && typeof source.model === 'object' && !Array.isArray(source.nodes)) {
      version = source.version;
      if (![1, 2, 3].includes(version))
        error('version', 'Unknown file version ' + JSON.stringify(version) + '. Supported: 1, 2, 3.');
      source = source.model;
    }
    // Copies the known fields of one object, with type checks and defaults, and reports the others.
    function read(object, table, path, extra = []) {
      const out = {};
      if (!object || typeof object !== 'object' || Array.isArray(object)) {
        error(path, 'Expected an object.');
        return null;
      }
      for (const key of Object.keys(object))
        if (!Object.hasOwn(table, key) && !extra.includes(key))
          error(path + '.' + key, `Unknown field "${key}".` +
                (Object.hasOwn(hints, key.toLowerCase()) ? ' ' + hints[key.toLowerCase()] : suggest(key, Object.keys(table))) +
                ' Allowed: ' + Object.keys(table).join(', ') + '.');
      for (const [key, [type, fallback]] of Object.entries(table)) {
        let value = object[key];
        const where = path ? path + '.' + key : key;
        if (value === undefined || value === null) {
          if (fallback === undefined && required.has(key))
            error(where, 'Required.');
          if (fallback !== undefined)
            out[key] = Array.isArray(fallback) ? [] : fallback;
          continue;
        }
        if (type === 'number') {
          value = number(value);
          if (!Number.isFinite(value)) {
            error(where, 'Expected a number, such as 2, -1.5 or "3/2"; got ' + JSON.stringify(object[key]) + '.');
            continue;
          }
        } else if (type === 'boolean' && typeof value !== 'boolean') {
          error(where, 'Expected true or false; got ' + JSON.stringify(value) + '.');
          continue;
        } else if (type === 'string' && typeof value !== 'string') {
          error(where, 'Expected a string; got ' + JSON.stringify(value) + '.');
          continue;
        } else if (type === 'list' && !Array.isArray(value)) {
          error(where, 'Expected a list [...].');
          continue;
        } else if (type === 'object' && (typeof value !== 'object' || Array.isArray(value))) {
          error(where, 'Expected an object.');
          continue;
        }
        out[key] = value;
      }
      return out;
    }

    const model = read(source, fields.model, '', ['exercise']);
    if (!model)
      return {ok: false, errors, warnings, model: null};
    if (version === 1) {
      // Version 1 files were written in kN and m: read them with F = 1 kN, b = 1 m and EJ = 1 kN·m².
      model.ref = {b: 1000, F: 1000};
    }
    if (!Array.isArray(model.nodes))
      error('nodes', 'Required: a list of nodes [{id, x, y}, ...].');
    if (!Array.isArray(model.members))
      error('members', 'Required: a list of members [{a, b}, ...].');
    if (errors.length)
      return {ok: false, errors, warnings, model: null};
    if (model.nodes.length > 120 || model.members.length > 200)
      error('', 'At most 120 nodes and 200 members.');

    const ids = new Map();
    model.nodes = model.nodes.map((raw, i) => {
      const path = `nodes[${i}]`, n = read(raw, fields.node, path, legacyNode);
      if (!n)
        return null;
      if (typeof n.id === 'string') {
        if (!/^[A-Za-z0-9_-]{1,14}$/.test(n.id))
          error(path + '.id', `Node name "${n.id}" must have 1-14 letters, digits, _ or -.`);
        else if (ids.has(n.id))
          error(path + '.id', `Node "${n.id}" already defined at nodes[${ids.get(n.id)}].`);
        else
          ids.set(n.id, i);
      }
      // Files before version 3: one support name and its springs on the node.
      const legacy = legacyNode.filter(key => raw[key] !== undefined);
      if (legacy.length) {
        if (raw.supports !== undefined && raw.supports.length && raw.support !== undefined && raw.support !== 'free')
          error(path, 'Use only "supports" (a list). "support" is the old single-support field.');
        else if (raw.supports !== undefined && raw.supports.length)
          error(path + '.' + legacy[0], `"${legacy[0]}" belongs inside one item of "supports", e.g. supports: [{type: "rollerY", ky: 2}].`);
        else {
          const type = raw.support ?? 'free';
          if (!Object.hasOwn(M.supportAxes, type))
            error(path + '.support', `Unknown support "${type}".` + suggest(type, Object.keys(SUPPORT_TYPES)));
          else if (type !== 'free') {
            const item = {type};
            M.supportAxes[type].forEach(d => {
              for (const key of [M.springKeys[d], M.settleKeys[d]])
                if (raw[key] !== undefined && raw[key] !== 0)
                  item[key] = raw[key];
            });
            n.supports = [item];
          }
        }
      }
      n.supports = (n.supports || []).map((rawItem, s) => {
        const where = `${path}.supports[${s}]`;
        if (typeof rawItem === 'string')
          rawItem = {type: rawItem};
        const item = read(rawItem, fields.support, where);
        if (!item)
          return null;
        if (item.type === 'free')
          return null;
        if (typeof item.type === 'string' && !Object.hasOwn(SUPPORT_TYPES, item.type)) {
          error(where + '.type', `Unknown support type "${item.type}".` + suggest(item.type, Object.keys(SUPPORT_TYPES)) +
                ' Allowed: ' + Object.keys(SUPPORT_TYPES).join(', ') + '.');
          return item;
        }
        const axes = M.supportAxes[item.type] || [];
        if (item.type === 'roller') {
          if (!Number.isFinite(item.dx) || !Number.isFinite(item.dy) || Math.hypot(item.dx, item.dy) < 1e-9)
            error(where, 'A "roller" needs the plane direction dx, dy, not both zero: {type: "roller", dx: 1, dy: 1}.');
        } else if (item.dx !== undefined || item.dy !== undefined)
          error(where, `dx, dy are only for type "roller" (inclined plane); "${item.type}" has fixed directions.`);
        for (let d = 0; d < 4; d++) {
          for (const key of [M.springKeys[d], M.settleKeys[d]]) {
            if (!item[key])
              continue;
            if (!axes.includes(d))
              error(where + '.' + key, `"${key}" acts on a component that "${item.type}" does not restrain (it restrains ${axes.map(a => 'HVWR'[a]).join(', ')}).`);
            else if (key === M.springKeys[d] && item[key] < 0)
              error(where + '.' + key, 'Spring stiffness must be positive; 0 means rigid.');
          }
        }
        // Defaults are left out: a support reads {type: "pin"} unless it has springs or settlements.
        for (const key of Object.keys(item))
          if (item[key] === 0 && key !== 'dx' && key !== 'dy')
            delete item[key];
        return item;
      }).filter(Boolean);
      return n;
    });
    const pairs = new Map();
    model.members = model.members.map((raw, k) => {
      const path = `members[${k}]`, e = read(raw, fields.member, path);
      if (!e)
        return null;
      for (const end of ['a', 'b'])
        if (typeof e[end] === 'string' && !ids.has(e[end]))
          error(path + '.' + end, `Node "${e[end]}" does not exist.` + suggest(e[end], [...ids.keys()]));
      if (e.a === e.b && e.a !== undefined)
        error(path, 'A member needs two different nodes.');
      if (ids.has(e.a) && ids.has(e.b) && e.a !== e.b) {
        const key = [e.a, e.b].sort().join('/');
        if (pairs.has(key))
          error(path, `Nodes ${e.a} and ${e.b} are already joined by members[${pairs.get(key)}].`);
        pairs.set(key, k);
        const p = model.nodes[ids.get(e.a)], q = model.nodes[ids.get(e.b)];
        if (p && q && Math.hypot(q.x - p.x, q.y - p.y) < 1e-8)
          error(path, `Nodes ${e.a} and ${e.b} have the same coordinates.`);
      }
      for (const [key, allowed] of Object.entries(enums.member))
        if (typeof e[key] === 'string' && !allowed.includes(e[key]))
          error(path + '.' + key, `Must be one of ${allowed.map(v => JSON.stringify(v)).join(', ')}; got ${JSON.stringify(e[key])}.`);
      if (e.ei <= 0 || e.ea <= 0)
        error(path, 'ei and ea must be positive.');
      for (const end of ['I', 'J']) {
        const mode = e['slide' + end], at = end === 'I' ? 'a' : 'b';
        if (mode === 'incl' && !(Number.isFinite(e['slide' + end + 'dx']) && Number.isFinite(e['slide' + end + 'dy']) &&
            Math.hypot(e['slide' + end + 'dx'], e['slide' + end + 'dy']) > 1e-9))
          error(path, `slide${end} "incl" needs slide${end}dx and slide${end}dy, the direction of the plane at end ${at}.`);
        if (e['spring' + end] < 0)
          error(path + '.spring' + end, 'Spring stiffness must be positive; 0 means rigid.');
        if (e['spring' + end] > 0 && e['h' + end.toLowerCase()])
          error(path + '.spring' + end, `End ${at} has a hinge (h${end.toLowerCase()}: true): a rotational spring needs a continuous end.`);
      }
      if (e.type === 'bar') {
        const extras = ['qx', 'qy', 'kappa', 'fxI', 'fyI', 'mI', 'fxJ', 'fyJ', 'mJ', 'springI', 'springJ'].filter(key => e[key]);
        if (extras.length)
          error(path, `A "bar" carries only its axial force: remove ${extras.join(', ')} or use type "beam".`);
        if (e.hi || e.hj || e.slideI || e.slideJ)
          error(path, 'A "bar" is already hinged at both ends: hi, hj, slideI and slideJ are for beams.');
      }
      return e;
    });
    // Displacements by virtual work: a symbol of the sheets, or explicit unit loads.
    if (!errors.length) {
      const named = M.displacementTargets(model), symbols = named.map(t => t.symbol);
      const ascii = text => text.replace(/^dphi_/i, 'Δφ_').replace(/^phi_/i, 'φ_');
      model.displacements = model.displacements.map((raw, k) => {
        const path = `displacements[${k}]`;
        if (typeof raw === 'string') {
          const found = named.find(t => t.symbol === ascii(raw));
          if (!found)
            error(path, `Unknown displacement "${raw}".` + suggest(ascii(raw), symbols) +
                  ' Use u_C, v_C, φ_C (node C), φ_AB (end A of beam AB) or Δφ_AB (relative rotation at a hinge in A), or {name, loads}.');
          return found ? {name: found.symbol, loads: found.loads} : null;
        }
        const item = read(raw, fields.displacement, path);
        if (!item || !Array.isArray(item.loads))
          return null;
        if (!item.loads.length)
          error(path + '.loads', 'Give at least one unit virtual load.');
        item.loads = item.loads.map((rawLoad, j) => {
          const where = `${path}.loads[${j}]`, l = read(rawLoad, fields.virtualLoad, where);
          if (!l)
            return null;
          if ((l.node === undefined) === (l.member === undefined))
            error(where, 'Give either node or member with end.');
          else if (l.node !== undefined && !ids.has(l.node))
            error(where + '.node', `Node "${l.node}" does not exist.` + suggest(l.node, [...ids.keys()]));
          else if (l.member !== undefined) {
            const [a, b] = l.member.split('/'), e = model.members.find(m => (m.a === a && m.b === b) || (m.a === b && m.b === a));
            if (!e)
              error(where + '.member', `Member "${l.member}" does not exist. Write it as "A/B".`);
            else if (![e.a, e.b].includes(l.end))
              error(where + '.end', `end must be "${e.a}" or "${e.b}", a node of member ${l.member}.`);
          }
          for (const key of ['fx', 'fy', 'm'])
            if (l[key] === 0)
              delete l[key];
          return l;
        }).filter(Boolean);
        const forces = item.loads.some(l => l.fx || l.fy), couples = item.loads.some(l => l.m);
        if (item.loads.length && forces === couples)
          error(path + '.loads', 'Use only forces (fx, fy) for a translation or only couples (m) for a rotation.');
        if (!item.name)
          item.name = 'δ' + (k + 1);
        return item;
      }).filter(Boolean);
    }
    if (model.section !== undefined) {
      const s = model.section;
      if (!(s && ['from', 'to', 'at'].every(key => typeof s[key] === 'string') && Number.isFinite(s.cut) && Section && Section.valid(s.profile)))
        error('section', 'Expected {from, to, at, cut, profile: [[y, width], ...]} with increasing y in mm.');
      if (!model.ref)
        model.ref = {b: 1000, F: 1000};
    }
    if (model.ref !== undefined && !(model.ref && [model.ref.b, model.ref.F].every(v => Number.isFinite(v) && v > 0)))
      error('ref', 'Expected {b, F} with positive values in mm and N.');
    if (!(model.grid > 0))
      error('grid', 'Expected a positive grid step.');
    if (!errors.length && !model.members.length)
      error('members', 'Draw at least one member between two nodes.');
    if (!errors.length) {
      const connected = new Set([model.nodes[0]?.id]);
      for (let pass = 0; pass < model.nodes.length; pass++)
        for (const e of model.members)
          if (connected.has(e.a) || connected.has(e.b)) {
            connected.add(e.a);
            connected.add(e.b);
          }
      const loose = model.nodes.filter(n => !connected.has(n.id)).map(n => n.id);
      if (loose.length)
        error('nodes', `Nodes not connected to the rest of the structure: ${loose.join(', ')}.`);
    }
    return errors.length ? {ok: false, errors, warnings, model: null} : {ok: true, errors, warnings, model};
  }

  const clean = v => Math.abs(v) < 1e-12 ? 0 : Number(v.toPrecision(12));
  const text = v => Numbers ? Numbers.fraction(v) : String(clean(v));
  const exact = v => ({value: clean(v), text: Math.abs(v) < 1e-12 ? '0' : text(v)});
  // A solver error as {path, message, it, en}: the Italian template filled in, and its English translation.
  function solverError(err) {
    const template = err.template || err.message, args = err.args || [];
    let en = '';
    if (Words && Object.hasOwn(Words.entries, template))
      en = Words.entries[template].replace(/\{(\d)\}/g, (_, i) => args[i]);
    return {path: '', message: en || err.message, it: err.message};
  }

  // Solves a model and returns plain JSON: the unknowns, the reactions, and N, T, M of every member.
  // Never throws: {ok: false, errors} lists what to fix.
  function solve(input) {
    const checked = normalize(input);
    if (!checked.ok)
      return checked;
    const model = checked.model;
    let r;
    try {
      r = M.solve(model);
    } catch (err) {
      return {ok: false, errors: [solverError(err)], warnings: checked.warnings, model};
    }
    if (Numbers)
      Numbers.learn(model);
    const value = j => exact(r.final.vector[j]);
    const unknowns = r.free.map((j, i) => {
      const d = r.descriptors[j];
      return {symbol: r.free.length > 1 ? 'X' + (i + 1) : 'X', id: d.id, label: d.label, unit: d.unit, ...value(j)};
    });
    const reactions = r.descriptors.flatMap((d, j) => d.kind !== 'r' || d.artificial ? [] : [{
      id: d.id, label: d.label, node: d.node, support: d.s, type: d.type, component: 'HVWR'[d.d], unit: d.unit,
      ...(d.d === 3 ? {direction: d.dir.map(clean)} : {}), ...value(j)
    }]);
    const ends = M.endActions(r, r.final);
    const members = r.elements.map((e, k) => {
      const f = r.final.fields[k], flip = model.members[k].fiberSide === 'left' ? -1 : 1;
      const poly = {N: f.N.map(clean), T: f.T.map(clean), M: f.M.map(c => clean(flip * c))};
      const at = (p, x) => exact(M.evaluate(p, x));
      const out = {
        name: e.a + e.b, a: e.a, b: e.b, type: e.type, length: clean(e.L),
        N: {[e.a]: at(poly.N, 0), [e.b]: at(poly.N, e.L)},
        T: {[e.a]: at(poly.T, 0), [e.b]: at(poly.T, e.L)},
        M: {[e.a]: at(poly.M, 0), [e.b]: at(poly.M, e.L)},
        polynomials: poly,
        endForces: Object.fromEntries(ends[k].map(a => [a.from, {H: exact(a.h), V: exact(a.v), W: exact(a.w)}]))
      };
      // Interior extreme of a parabolic moment.
      if (poly.M[2]) {
        const x = -poly.M[1] / (2 * poly.M[2]);
        if (x > 1e-9 && x < e.L - 1e-9)
          out.M.extreme = {x: clean(x), ...at(poly.M, x)};
      }
      return out;
    });
    const result = {
      degree: r.free.length,
      kind: r.free.length ? 'iperstatica' : 'isostatica',
      release: r.free.length === 1 ? r.descriptors[r.free[0]].id : '',
      unknowns, reactions, members,
      compatibility: {delta: r.delta.map(clean), flexibility: r.flexibility.map(row => row.map(clean))}
    };
    // The virtual work sheet of every unknown: known term and flexibility, member by member.
    const parts = t => ({bend: clean(t.bend), axial: clean(t.axial), imposed: clean(t.imposed), spring: clean(t.spring), total: clean(t.total)});
    const supportParts = p => ({label: p.label, node: p.node, stiffness: clean(p.stiffness), moved: clean(p.moved),
                                spring: clean(p.spring), settle: clean(p.settle), total: clean(p.total)});
    result.plv = unknowns.map((u, i) => ({
      symbol: u.symbol, label: u.label,
      knownTerm: {...exact(r.delta[i]), members: r.work0[i].map((t, k) => ({member: r.elements[k].name.replace('–', ''), ...parts(t)})),
                  supports: r.support0[i].map(supportParts)},
      flexibility: unknowns.map((v, j) => ({with: v.symbol, ...exact(r.flexibility[i][j]),
                                            members: r.workX[i][j].map((t, k) => ({member: r.elements[k].name.replace('–', ''), ...parts(t)})),
                                            supports: r.supportX[i][j].map(supportParts)}))
    }));
    // Displacements asked in model.displacements, each from its own virtual system.
    result.displacements = model.displacements.map(request => {
      try {
        const d = M.displacement(model, request, r);
        return {
          name: request.name, kind: d.kind, unit: d.unit, ...exact(d.value), loads: request.loads,
          members: d.terms.map((t, k) => ({member: r.elements[k].name.replace('–', ''), bend: clean(t.bend), axial: clean(t.axial),
                                           stretch: clean(t.stretch), curvature: clean(t.curvature), spring: clean(t.spring), total: clean(t.total)})),
          supports: d.supports.map(supportParts)
        };
      } catch (err) {
        return {name: request.name, error: solverError(err)};
      }
    });
    if (model.section && Section) {
      const s = Section.evaluate(model, r);
      if (s)
        result.section = Object.fromEntries(Object.entries(s).filter(([, v]) => typeof v === 'number').map(([k, v]) => [k, clean(v)]));
    }
    return {ok: true, errors: [], warnings: checked.warnings, model, result};
  }

  // A saved file as written by the editor's Save button.
  const toFile = model => ({version: VERSION, model});
  const examples = () => Library.examples.map((m, index) => ({index, title: m.title}));
  const example = index => {
    const m = Library.examples[index];
    return m ? normalize(JSON.parse(JSON.stringify(m))).model : null;
  };

  function help() {
    const table = (name, rows) => name + ':\n' + Object.entries(rows).map(([key, [type, fallback, meaning]]) =>
      `  ${key} (${type}${fallback === undefined ? ', required' : ', default ' + JSON.stringify(fallback)}): ${meaning}`).join('\n');
    return [
      'TrussSolver: telai piani risolti con il metodo delle forze. Unità F, b, EJ: scrivi solo i coefficienti della traccia.',
      'Assi globali: x a destra, y in alto, coppie positive antiorarie. Numeri anche come "3/2" o "-1,5".',
      'Uso: TrussAPI.solve(model) → {ok, errors[{path, message}], model, result}. Nell’editor: TrussSolver.setModel(model).',
      'Esempio minimo: {nodes: [{id: "A", x: 0, y: 0, supports: ["fixed"]}, {id: "B", x: 4, y: 0, supports: ["rollerY"], fy: -1}], members: [{a: "A", b: "B", qy: -1}]}',
      'Più vincoli sullo stesso nodo: supports: ["pin", {type: "rotation", kr: 3}] = cerniera + molla rotazionale a terra.',
      'Incognite (release): reazioni r/NODO/COMP con COMP 0=H 1=V 2=W 3=R, più /INDICE dal secondo vincolo del nodo;',
      '  aste A/B/n (sforzo normale), A/B/mi (coppia W_AB all’estremo a), A/B/mj (W_BA all’estremo b). Vale anche l’etichetta: "W_AB".',
      'Collegamenti agli estremi delle travi: cerniera hi/hj: true; pattino slideI/slideJ; carrello interno = cerniera + slide.',
      'Risultato: M positivo tende il lato tratteggiato (fiberSide); polinomi in x da a, coefficienti crescenti.',
      'PLV: result.plv dà termine noto e flessibilità di ogni incognita asta per asta. Spostamenti: displacements: ["v_C", "φ_B", "φ_AB", "Δφ_AB"]',
      '  (oppure "phi_B", "dphi_AB") → result.displacements con valore, unità Fb³/EJ o Fb²/EJ e contributi; positivi a destra, in alto, antiorari.',
      'Tipi di vincolo (supports[].type):\n' + Object.entries(SUPPORT_TYPES).map(([k, v]) => '  ' + k + ': ' + v).join('\n'),
      table('Modello', fields.model), table('Nodo (nodes[])', fields.node), table('Vincolo (nodes[].supports[])', fields.support),
      table('Asta (members[])', fields.member), table('Spostamento (displacements[])', fields.displacement),
      table('Carico virtuale (displacements[].loads[])', fields.virtualLoad)
    ].join('\n');
  }

  return {VERSION, normalize, solve, help, examples, example, toFile, supportTypes: SUPPORT_TYPES, fields};
})();
if (typeof module !== 'undefined')
  module.exports = TrussAPI;
