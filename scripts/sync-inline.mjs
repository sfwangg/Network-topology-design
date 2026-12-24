// Keep the distributable page self-contained for file:// and the offline updater.
import {readFileSync, writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';

const page = new URL('../index.html', import.meta.url);
const modules = ['layout', 'history', 'cable-drag', 'os10', 'port-marks', 'import-matches', 'merge-endpoints'];

export function assemble(html) {
  const newline = html.includes('\r\n') ? '\r\n' : '\n';
  for (const name of modules) {
    const file = 'src/' + name + '.js';
    const begin = '// <inline ' + file + '>';
    const end = '// </inline ' + file + '>';
    const a = html.indexOf(begin), b = html.indexOf(end);
    if (a < 0 || b < a || html.lastIndexOf(begin) !== a || html.lastIndexOf(end) !== b)
      throw new Error('Check inline markers for ' + file);
    const code = readFileSync(new URL('../' + file, import.meta.url), 'utf8')
      .replace(/\r?\n/g, newline).trimEnd();
    if (/<\/script\b/i.test(code)) throw new Error('Unexpected script end in ' + file);
    html = html.slice(0, a + begin.length) + newline + code + newline + html.slice(b);
  }
  return html;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const html = readFileSync(page, 'utf8');
  const output = assemble(html);
  if (html !== output) {
    if (process.argv.includes('--check')) throw new Error('Run node scripts/sync-inline.mjs');
    writeFileSync(page, output);
  }
}
