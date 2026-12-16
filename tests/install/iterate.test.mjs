import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync, execFileSync } from 'node:child_process';
import { renameSync } from 'node:fs';
import { join } from 'node:path';
import {
  MARK_BEGIN, MARK_END, assertExit, cleanup, cloneProject, existsRel, installer, makeEnv,
  makePackage, makeProject, readPkgJson, readRel, writeRel,
} from './helpers.mjs';

const cli = 'scripts/gates/iterate.mjs';
const node = ['node', '--test'];
const table = '## Portões de verificação\n\n| Portão | Comando | Quando | Observação |\n| --- | --- | --- | --- |\n| Teste | `node --test` | antes do commit | local |\n';
let base;
before(() => {
  base = makeProject({
    'AGENTS.md': table, '.gitignore': '*.ignored\nmarks\n',
    'src/a.js': 'module.exports = 1',
    'tests/a.test.js': "require('fs').appendFileSync('marks','a'); require('assert').equal(require('../src/a.js'),1,'mutante')",
    'tests/b.test.js': "require('fs').appendFileSync('marks','b')",
    'src/sub/b.mjs': '', 'src/sub/b.test.mjs': '', 'tests/c.test.cjs': '',
    'src/sub/d.py': '', 'tests/sub/test_d.py': '', 'main_test.go': '', 'lib/x_test.go': '',
  });
  assertExit(installer(makePackage(), makeEnv())('init', base, ['--yes']), 0, 'init');
});
after(cleanup);

function fixture() {
  assert.ok(existsRel(base, cli), 'init não instalou ' + cli);
  const cwd = cloneProject(base);
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  for (const key of Object.keys(env)) if (key.startsWith('GIT_')) delete env[key];
  env.GIT_CONFIG_GLOBAL = '/dev/null';
  env.GIT_CONFIG_NOSYSTEM = '1';
  const options = { cwd, env, encoding: 'utf8' };
  const git = (...args) => execFileSync('git', args, options);
  git('add', '.');
  git('-c', 'user.name=Teste', '-c', 'user.email=test@example.org', 'commit', '-qm', 'base');
  const run = (...args) => spawnSync(process.execPath, [cli, ...args], options);
  function list(command = node) {
    const r = run('--list', '--', ...command);
    assert.equal(r.status, 0, r.stderr);
    return JSON.parse(r.stdout);
  }
  return { cwd, git, run, list, write: (file, value = 'changed') => writeRel(cwd, file, value) };
}

test('recusa comando ausente e erro do Git', () => {
  const { cwd, run } = fixture();
  function refused(r) {
    assert.ok(r.status > 0);
    assert.doesNotMatch(r.stderr, /\n\s+at |MODULE_NOT_FOUND/);
  }
  refused(run('--'));
  renameSync(join(cwd, '.git'), join(cwd, 'git-backup'));
  refused(run('--list', '--', ...node));
});

test('mantém argumentos literais e código de saída', () => {
  const { run, write, list } = fixture();
  write('src/a.js');
  const args = ['node', '-e', 'console.log(JSON.stringify(process.argv.slice(1))); process.exit(23)', 'a b', '', '$(echo x)'];
  assert.deepEqual(list(args), args);
  const r = run('--', ...args);
  assert.equal(r.status, 23, r.stderr);
  assert.deepEqual(JSON.parse(r.stdout), args.slice(3));
});

test('usa suíte completa quando o impacto é incerto', () => {
  for (const reason of ['limpa', 'exclusão', 'renomeação', 'package.json', 'src/sem-par.js', 'unknown']) {
    const { git, list, write } = fixture();
    if (reason === 'exclusão') git('rm', 'tests/b.test.js');
    else if (reason === 'renomeação') git('mv', 'tests/b.test.js', 'tests/z.test.js');
    else if (reason !== 'limpa') {
      write('src/a.js');
      write(reason);
    }
    assert.deepEqual(list(), node, reason);
  }
});

test('Node soma índice, árvore e novos sem duplicar nem executar', () => {
  const { cwd, write, git, list } = fixture();
  write('src/a.js', 'module.exports = 2');
  git('add', 'src/a.js');
  write('src/sub/b.mjs');
  write('tests/c.test.cjs');
  write('src/c.cjs');
  write('tests/new.test.js');
  write('x.ignored');
  const args = list();
  assert.deepEqual(args.slice(0, 2), node);
  assert.deepEqual(args.slice(2).sort(), ['src/sub/b.test.mjs', 'tests/a.test.js', 'tests/c.test.cjs', 'tests/new.test.js']);
  assert.ok(!existsRel(cwd, 'marks'));
});

test('Python espelha subpastas e inclui testes editados', () => {
  const { write, list } = fixture();
  write('src/sub/d.py');
  write('tests/test_new.py');
  const cmd = ['python3', '-m', 'pytest'];
  const args = list(cmd);
  assert.deepEqual(args.slice(0, 3), cmd);
  assert.deepEqual(args.slice(3).sort(), ['tests/sub/test_d.py', 'tests/test_new.py']);
});

test('Go seleciona raiz e pacote com teste local', () => {
  const { write, list } = fixture();
  write('main.go');
  write('lib/x.go');
  write('lib/x_test.go');
  const cmd = ['go', 'test', './...'];
  const args = list(cmd);
  assert.deepEqual(args.slice(0, 2), cmd.slice(0, 2));
  assert.deepEqual(args.slice(2).sort(), ['.', './lib']);
  write('other/x.go');
  assert.deepEqual(list(cmd), cmd);
});

test('recorte e suíte detectam mutação direta', () => {
  const { cwd, write, run } = fixture();
  write('src/a.js', 'module.exports = 2');
  for (const full of [false, true]) {
    if (full) write('unknown');
    write('marks', '');
    const r = run('--', ...node);
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stdout + r.stderr, /mutante/);
    assert.deepEqual([...readRel(cwd, 'marks')].sort(), full ? ['a', 'b'] : ['a']);
  }
});

for (const phase of ['init', 'update']) {
  test(phase + ' entrega seletor e orientação preservando tabela local', () => {
    const cwd = cloneProject(base);
    if (phase === 'update') {
      const pkg = makePackage();
      writeRel(pkg, 'package.json', JSON.stringify({ ...readPkgJson(pkg), version: '0.99.0' }));
      assertExit(installer(pkg, makeEnv())('update', cwd, ['--yes']), 0, phase);
    }
    assert.ok(existsRel(cwd, cli), phase + ' sem ' + cli);
    assert.ok(!existsRel(cwd, 'scripts/gates/affected.mjs'));
    const agents = readRel(cwd, 'AGENTS.md');
    assert.ok(agents.includes(table));
    assert.match(agents.split(MARK_BEGIN)[1].split(MARK_END)[0], /scripts\/gates\/iterate\.mjs/);
  });
}
