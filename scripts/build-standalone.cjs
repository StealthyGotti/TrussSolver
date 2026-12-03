// Bundle the offline app in the same order as editor.html, without a build dependency.
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');

function buildStandalone() {
  const read = file => fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');
  return read('editor.html')
    .replace(/<link rel="stylesheet" href="([^"]+)">/g, (_, file) => '<style>\n' + read(file) + '</style>')
    .replace(/<script src="([^"]+)"><\/script>/g, (_, file) => {
      const code = read(file).replace(/<\/script/gi, '<\\/script');
      return '<script>\n' + code + '\n</script>';
    });
}

if (require.main === module) {
  const html = buildStandalone();
  for (const file of ['index.html', 'TrussSolver.html'])
    fs.writeFileSync(path.join(root, file), html);
}
module.exports = buildStandalone;
