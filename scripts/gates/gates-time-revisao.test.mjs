// Regressões dos achados da revisão do `gates-time` (spec docs/implemented/processo/k-toolkit-portoes-rapidos.md,
// fatia P2): cada caso é um jeito de o script ler verde um portão vermelho, ou vermelho um portão verde.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'gates-time.mjs');

const temps = [];
after(() => {
  for (const d of temps) rmSync(d, { recursive: true, force: true });
});

function mkTemp(prefix) {
  const dir = realpathSync(mkdtempSync(path.join(tmpdir(), prefix)));
  temps.push(dir);
  return dir;
}

function project(dir, cells, files = {}) {
  mkdirSync(path.join(dir, 'scripts', 'gates'), { recursive: true });
  copyFileSync(SCRIPT, path.join(dir, 'scripts', 'gates', 'gates-time.mjs'));
  const rows = cells.map(([name, cmd]) => `| ${name} | ${cmd} | na iteração | |`);
  writeFileSync(path.join(dir, 'AGENTS.md'), [
    '# AGENTS.md', '', '## Portões de verificação', '',
    '| Portão | Comando | Quando | Observação |', '| --- | --- | --- | --- |', ...rows, '', '## Convenções', '',
  ].join('\n'));
  for (const [rel, content] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    writeFileSync(path.join(dir, rel), content);
  }
  return dir;
}

function run(cwd, scriptPath = path.join('scripts', 'gates', 'gates-time.mjs'), extraEnv = {}) {
  const env = { ...process.env, ...extraEnv };
  delete env.NODE_TEST_CONTEXT;
  env.PATH = [path.dirname(process.execPath), env.PATH].join(path.delimiter);
  const r = spawnSync(process.execPath, [scriptPath], { cwd, env, encoding: 'utf8', timeout: 120_000 });
  return { status: r.status, out: `${r.stdout ?? ''}${r.stderr ?? ''}` };
}

const PASSING_TEST = "import { test } from 'node:test';\ntest('passa', () => {});\n";

test('revisão H1: chamado por caminho com espaço, acento e link, o script roda os portões e sai com o código deles', () => {
  const base = mkTemp('k-gates-rev-');
  const real = project(path.join(base, 'pasta com espaço e área'), [['Lint', '`false`']]);
  const link = path.join(base, 'atalho');
  symlinkSync(real, link);
  const direct = run(real);
  assert.equal(direct.status, 1, `controle pelo caminho real:\n${direct.out}`);
  const viaLink = run(link, path.join(link, 'scripts', 'gates', 'gates-time.mjs'));
  assert.equal(viaLink.status, 1, `pelo link, o portão vermelho leu verde:\n${viaLink.out}`);
  assert.match(viaLink.out, /Lint/, viaLink.out);
});

test('revisão M1: portão de teste com --test-reporter próprio não é derrubado pelo script', () => {
  const dir = project(mkTemp('k-gates-rev-'), [['Teste', '`node --test --test-reporter=dot t/a.test.mjs`']], { 't/a.test.mjs': PASSING_TEST });
  const r = run(dir);
  assert.equal(r.status, 0, r.out);
});

// Não visto falhando contra a versão anterior no Node 24 (o filho com reporter próprio passou mesmo herdando os
// reporters): fica como guarda do NODE_OPTIONS devolvido pelo reporter, que a revisão viu quebrar.
test('revisão M1: um node --test aninhado com reporter próprio não herda os reporters do script', () => {
  const nested = [
    "import { test } from 'node:test';",
    "import assert from 'node:assert/strict';",
    "import { spawnSync } from 'node:child_process';",
    "test('aninhado', () => {",
    "  const r = spawnSync(process.execPath, ['--test', '--test-reporter=tap', 't/fixture.mjs'], { encoding: 'utf8' });",
    '  assert.equal(r.status, 0, r.stderr);',
    '});',
    '',
  ].join('\n');
  const dir = project(mkTemp('k-gates-rev-'), [['Teste', '`node --test t/a.test.mjs`']], {
    't/a.test.mjs': nested, 't/fixture.mjs': PASSING_TEST,
  });
  const r = run(dir);
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /a\.test\.mjs/, `o tempo por arquivo sumiu:\n${r.out}`);
});

test('revisão M2: TMPDIR com espaço não quebra os processos Node do portão de teste', () => {
  const tmp = mkTemp('k-gates rev tmp-');
  const dir = project(mkTemp('k-gates-rev-'), [['Teste', '`node --test t/a.test.mjs`']], { 't/a.test.mjs': PASSING_TEST });
  const r = run(dir, undefined, { TMPDIR: tmp });
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /a\.test\.mjs/, r.out);
});

test('revisão M4: tabela sem portão com comando sai com 2 e diz que nada foi medido', () => {
  const dir = project(mkTemp('k-gates-rev-'), [['Lint', 'n/a'], ['Teste', '<comando>']]);
  const r = run(dir);
  assert.equal(r.status, 2, r.out);
  assert.match(r.out, /nada foi medido/, r.out);
});

test('revisão M5: célula com dois trechos de código não vira substituição de shell', () => {
  const dir = project(mkTemp('k-gates-rev-'), [['Lint', '`node -e "require(\'fs\').writeFileSync(\'rodou\',\'x\')"` e `true`']]);
  const r = run(dir);
  assert.equal(r.status, 2, r.out);
  assert.match(r.out, /mais de um trecho de código/, r.out);
});

test('revisão M5: barra escapada na célula é a barra do comando', () => {
  const dir = project(mkTemp('k-gates-rev-'), [['Lint', '`false \\|\\| true`']]);
  const r = run(dir);
  assert.equal(r.status, 0, r.out);
});
