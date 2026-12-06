#!/usr/bin/env node
// Command line access to the solver, for scripts and AI agents.
//   node scripts/solve.cjs model.json        solve a model or a saved file, print JSON
//   node scripts/solve.cjs - < model.json    read the model from standard input
//   node scripts/solve.cjs --check model.json  only check the fields, print the completed model
//   node scripts/solve.cjs --model model.json  also print the completed model next to the results
//   node scripts/solve.cjs --example 0       print a ready model from the Modelli menu
//   node scripts/solve.cjs --examples        list the ready models
//   node scripts/solve.cjs --help            describe the model format
// The exit code is 0 when the model was solved (or checked), 1 when it has errors.
const fs = require('node:fs');
const TrussAPI = require('../src/api');

function main(argv) {
  const flags = argv.filter(a => a.startsWith('--')), files = argv.filter(a => !a.startsWith('--'));
  const print = value => process.stdout.write((typeof value === 'string' ? value : JSON.stringify(value, null, 2)) + '\n');
  if (flags.includes('--help') || (!files.length && !flags.length)) {
    print('Uso: node scripts/solve.cjs [--check | --model] model.json | - | --example N | --examples\n\n' + TrussAPI.help());
    return 0;
  }
  if (flags.includes('--examples')) {
    print(TrussAPI.examples());
    return 0;
  }
  if (flags.includes('--example')) {
    const model = TrussAPI.example(Number(files[0]));
    if (!model) {
      print({ok: false, errors: [{path: '', message: 'No example ' + files[0] + '. See --examples.'}]});
      return 1;
    }
    print(model);
    return 0;
  }
  let text;
  try {
    text = fs.readFileSync(files[0] === '-' || !files.length ? 0 : files[0], 'utf8');
  } catch (err) {
    print({ok: false, errors: [{path: '', message: 'Cannot read ' + files[0] + ': ' + err.message}]});
    return 1;
  }
  const answer = flags.includes('--check') ? TrussAPI.normalize(text) : TrussAPI.solve(text);
  // The completed model repeats the input: it is printed only when asked, to keep the answer short.
  if (!flags.includes('--check') && !flags.includes('--model'))
    delete answer.model;
  print(answer);
  return answer.ok ? 0 : 1;
}

if (require.main === module)
  process.exitCode = main(process.argv.slice(2));
module.exports = main;
