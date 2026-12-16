// Rode da raiz do K Speckit contra uma cópia isolada do consumidor, com uma edição local.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const [dir, mode] = process.argv.slice(2);
if (!dir) throw Error('Informe a raiz de um consumidor pnpm isolado.');
const selector = resolve('scripts/gates/iterate.mjs');
const revision = createHash('sha256').update(readFileSync(selector)).digest('hex').slice(0, 12);
const options = { cwd: dir, encoding: 'utf8' };
const full = ['pnpm', 'test'];
const measure = (program, args) => {
  const start = performance.now();
  execFileSync(program, args, { cwd: dir, stdio: 'inherit' });
  return (performance.now() - start) / 1000;
};
function plan(flags) {
  const args = [selector, ...flags, '--', ...full];
  const plan = JSON.parse(execFileSync(process.execPath, [selector, '--list', ...args.slice(1)], options));
  if (JSON.stringify(plan) === JSON.stringify(full)) throw Error('Sem recorte. Escolha uma edição de fonte compatível.');
  return args;
}
const modes = [[], ['--commit']];
const baseline = measure('pnpm', ['test']);
const samples = modes.map(() => []);
for (let round = 0; round < 3; round++) {
  for (const i of [round % 2, 1 - round % 2]) samples[i].push(measure(process.execPath, plan(modes[i])));
}
const values = [baseline, ...samples.map(times => times.sort((a, b) => a - b)[1])];
const row = '| ' + [revision, ...values.map(t => t.toFixed(2) + ' s')].join(' | ') + ' |';
console.log(row);
if (mode === '--record') {
  const text = readFileSync('README.md', 'utf8');
  const history = text.split('## Benchmarks')[1].split('## ')[0];
  const previous = history.match(/^\| (?:[a-f0-9]{12}|\d+\.\d+\.\d+) \|.*$/gm)?.at(-1);
  if (!previous || history.includes('| ' + revision + ' |')) throw Error('Histórico ausente ou revisão já registrada.');
  writeFileSync('README.md', text.replace(previous, previous + '\n' + row));
}
