// Recorte local para feedback. A suíte completa continua obrigatória antes do commit.
import { execFileSync, spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';

function select() {
  const status = execFileSync('git', ['status', '--porcelain=v1', '-z', '--untracked-files=all',
    '--renames', '--ignore-submodules=none'], { encoding: 'utf8' });
  const entries = status.split('\0');
  const files = [];
  for (let i = 0; i < entries.length - 1; i++) {
    const flags = entries[i].slice(0, 2);
    if (!/^(\?\?|[ AMR][ M])$/.test(flags)) return [];
    files.push(entries[i].slice(3));
    // Com -z o Git escreve a origem depois do destino, sem escape.
    if (flags.startsWith('R')) files.push(entries[++i]);
  }

  const tests = new Set();
  for (const file of files) {
    if (/^\.agents\/skills\/k-[^/]+\/.+\.md$/u.test(file)) {
      tests.add('tests/library/biblioteca.test.mjs');
      tests.add('tests/library/curadoria.test.mjs');
    } else if (file === 'scripts/hooks/guard-shell.mjs') {
      for (const name of readdirSync('scripts/hooks')) {
        if (/^guard-shell.*\.test\.mjs$/.test(name)) tests.add('scripts/hooks/' + name);
      }
    } else if (/^docs\/.+\.md$/u.test(file)) {
      tests.add('tests/lifecycle/instrucoes.test.mjs');
    } else return [];
  }
  return [...tests].sort();
}

const tests = select();
if (process.argv[2] === '--list') {
  console.log(tests.join('\n') || 'FULL');
} else {
  const full = tests.length === 0;
  console.error(full ? 'Suíte completa' : 'Recorte de iteração: ' + tests.join(', '));
  const result = full
    ? spawnSync('pnpm', ['test'], { stdio: 'inherit' })
    : spawnSync(process.execPath, ['--test', ...tests], { stdio: 'inherit' });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
}
