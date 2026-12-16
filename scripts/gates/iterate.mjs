// Só restringe comandos conhecidos. O projeto continua dono do comando completo.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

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

function testScript(dir) {
  const path = dir + '/package.json';
  if (!existsSync(path)) return;
  const { scripts } = JSON.parse(readFileSync(path, 'utf8'));
  if (!scripts?.pretest && !scripts?.posttest) return scripts?.test;
}

function pnpmTests(files, command, commit) {
  const root = testScript('.');
  const workspace = existsSync('pnpm-workspace.yaml');
  let dir;
  if (workspace) {
    if (root !== 'pnpm -r --if-present test && pnpm test:scripts') return command;
    dir = /^(functions\/[\w-]+|[\w-]+)\/src\//.exec(files[0])?.[1];
    if (!dir || !files.every(file => file.startsWith(dir + '/src/'))) return command;
    // O manifesto pode existir em uma pasta excluída pelos padrões do workspace.
    const members = execFileSync('pnpm', ['-r', 'list', '--depth', '-1', '--json'], { encoding: 'utf8' });
    if (!JSON.parse(members).some(member => member.path === resolve(dir))) return command;
    files = files.map(file => file.slice(dir.length + 1));
  }
  const script = workspace ? testScript(dir) : root;
  if (script !== 'vitest run' && script !== 'jest') return command;
  if (!files.every(file => /^src\/.+\.[jt]sx?$/.test(file) &&
      !/(?:[./](?:test|spec|config)\.[jt]sx?$|\.d\.ts$|\/__tests__\/)/i.test(file))) return command;
  if (commit) {
    return workspace ? ['pnpm', '--filter', '...{./' + dir + '}', '--fail-if-no-match', 'test'] : command;
  }
  const prefix = workspace ? ['pnpm', '--dir', dir, 'exec'] : ['pnpm', 'exec'];
  return script === 'jest'
    ? [...prefix, 'jest', '--findRelatedTests', ...files]
    : [...prefix, 'vitest', 'related', '--run', ...files];
}

function select(command, commit) {
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8' });
  if (git('rev-parse', '--show-prefix').trim()) throw Error('Execute na raiz do repositório Git.');
  const status = git('status', '--porcelain=v1', '-z', '--renames', '--untracked-files=all', '--ignore-submodules=none');
  const runner = command.join(' ');
  if (command.some(arg => /\s/.test(arg))) return command;
  const files = [];
  for (const entry of status.split('\0').slice(0, -1)) {
    // Renomeações, exclusões, conflitos e configurações podem afetar outras áreas.
    if (!/^(\?\?|[ AM][ M]) /.test(entry)) return command;
    const file = entry.slice(3);
    if (!/^[\w./-]+$/.test(file) || /(^|\/)(__init__|conftest)\.py$|\.config\.[cm]?js$/.test(file)) return command;
    files.push(file);
  }
  if (!files.length) return command;
  if (runner === 'pnpm test') return pnpmTests(files, command, commit);
  if (commit) return command;
  const targets = new Set();
  for (const file of files) {
    const matches = related(file, runner).filter(path =>
      runner === 'go test ./...' || statSync(path, { throwIfNoEntry: false })?.isFile());
    if (!matches.length) return command;
    for (const match of matches) targets.add(match);
  }
  const prefix = runner === 'go test ./...' ? command.slice(0, 2) : command;
  return [...prefix, ...[...targets].sort()];
}

try {
  const args = process.argv.slice(2);
  const flags = new Set();
  while (['--list', '--commit'].includes(args[0])) flags.add(args.shift());
  if (args.shift() !== '--' || !args[0]) throw Error('Uso: node scripts/gates/iterate.mjs [--list] [--commit] -- comando [argumentos]');
  const selected = select(args, flags.has('--commit'));
  if (flags.has('--list')) console.log(JSON.stringify(selected));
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
