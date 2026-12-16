// Só restringe comandos conhecidos. O projeto continua dono do comando completo.
import { execFileSync, spawnSync } from 'node:child_process';
import { readdirSync, statSync } from 'node:fs';
import { dirname } from 'node:path';

function related(file, runner) {
  if (runner === 'go test ./...' && file.endsWith('.go')) {
    const dir = dirname(file);
    if (readdirSync(dir).some(name => /^[^._].*_test\.go$/.test(name))) {
      return [dir === '.' ? '.' : './' + dir];
    }
  }
  if (runner === 'node --test') {
    if (/^(src|tests)\/.+\.test\.[cm]?js$/.test(file)) return [file];
    const source = /^src\/(.+)\.(js|mjs|cjs)$/.exec(file);
    if (source) return ['src', 'tests'].map(dir => dir + '/' + source[1] + '.test.' + source[2]);
  }
  if (runner === 'python3 -m pytest') {
    if (/^tests\/(.*\/)?test_[^/]+\.py$/.test(file)) return [file];
    const source = /^src\/((?:.*\/)?)([^/]+)\.py$/.exec(file);
    if (source) return ['tests/' + source[1] + 'test_' + source[2] + '.py'];
  }
  return [];
}

function select(command) {
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8' });
  if (git('rev-parse', '--show-prefix').trim()) throw Error('Execute na raiz do repositório Git.');
  const status = git('status', '--porcelain=v1', '-z', '--renames', '--untracked-files=all', '--ignore-submodules=none');
  const runner = command.join(' ');
  if (command.some(arg => /\s/.test(arg))) return command;
  const targets = new Set();
  for (const entry of status.split('\0').slice(0, -1)) {
    // Renomeações, exclusões, conflitos e configurações podem afetar outras áreas.
    if (!/^(\?\?|[ AM][ M]) /.test(entry)) return command;
    const file = entry.slice(3);
    if (!/^[\w./-]+$/.test(file) || /(^|\/)(__init__|conftest)\.py$|\.config\.[cm]?js$/.test(file)) return command;
    const matches = related(file, runner).filter(path =>
      runner === 'go test ./...' || statSync(path, { throwIfNoEntry: false })?.isFile());
    if (!matches.length) return command;
    for (const match of matches) targets.add(match);
  }
  if (!targets.size) return command;
  const prefix = runner === 'go test ./...' ? command.slice(0, 2) : command;
  return [...prefix, ...[...targets].sort()];
}

try {
  const args = process.argv.slice(2);
  const list = args[0] === '--list';
  if (list) args.shift();
  if (args.shift() !== '--' || !args[0]) throw Error('Uso: node scripts/gates/iterate.mjs [--list] -- comando [argumentos]');
  const selected = select(args);
  if (list) console.log(JSON.stringify(selected));
  else {
    console.error(selected === args ? 'Teste completo' : 'Teste parcial de iteração');
    const result = spawnSync(selected[0], selected.slice(1), { stdio: 'inherit' });
    if (result.error) throw result.error;
    process.exitCode = result.status ?? 1;
  }
} catch (error) {
  console.error('Falha na iteração:', error.message);
  process.exitCode = 2;
}
