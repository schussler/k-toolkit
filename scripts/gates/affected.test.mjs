// Iteração por impacto no próprio toolkit, critérios 1 e 2.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

const cli = 'scripts/gates/affected.mjs';
const doc = 'docs/planned/processo/a.md';
const skill = '.agents/skills/k-example/SKILL.md';
const hook = 'scripts/hooks/guard-shell.mjs';
const library = ['tests/library/biblioteca.test.mjs', 'tests/library/curadoria.test.mjs'];
const instructions = 'tests/lifecycle/instrucoes.test.mjs';
const guards = readdirSync('scripts/hooks').filter(n => /^guard-shell.*\.test\.mjs$/.test(n))
  .map(n => 'scripts/hooks/' + n);
const mapped = [...library, instructions, ...guards];
const all = [...mapped, 'tests/other/control.test.mjs'];

function fixture(t) {
  assert.ok(existsSync(cli), 'falta o comando ' + cli);
  const cwd = mkdtempSync(join(tmpdir(), 'impact-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const env = { ...process.env };
  // O runner filho precisa executar os testes mesmo dentro de node --test.
  delete env.NODE_TEST_CONTEXT;
  for (const key of Object.keys(env)) if (key.startsWith('GIT_')) delete env[key];
  const options = { cwd, env, encoding: 'utf8' };
  const git = (...args) => execFileSync('git', args, options);
  function write(name, body = 'alterado') {
    mkdirSync(dirname(join(cwd, name)), { recursive: true });
    writeFileSync(join(cwd, name), body);
  }
  cpSync('scripts/gates', join(cwd, 'scripts/gates'), {
    recursive: true, filter: path => !path.endsWith('.test.mjs'),
  });
  // Só os comandos. Copiar dependências faria o pnpm instalar e alterar o diff da fixture.
  const { scripts } = JSON.parse(readFileSync('package.json', 'utf8'));
  write('package.json', JSON.stringify({ scripts }));
  write('.gitignore', '*.ignored\nnode_modules\npnpm-lock.yaml\nmarks\n');
  for (const path of [doc, skill, hook, 'toolkit/catalog.json']) write(path, path);
  for (const path of all) write(path, `
    import { appendFileSync } from 'node:fs';
    appendFileSync('marks', '${path}\\n');
    if (process.env.FAIL_FILE === '${path}') throw Error('falha-sentinela');
  `);
  git('init', '-q');
  git('add', '.');
  git('-c', 'user.name=Test', '-c', 'user.email=test@example.org', '-c', 'commit.gpgsign=false', 'commit', '-qm', 'base');
  const list = () => spawnSync(process.execPath, [cli, '--list'], options);
  function expectList(expected) {
    const r = list();
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(r.stdout.replace(/\n$/, '').split('\n').sort(), [...expected].sort());
    assert.ok(!existsSync(join(cwd, 'marks')));
  }
  function run(expected, fail = '') {
    env.FAIL_FILE = fail;
    const r = spawnSync('pnpm', ['run', 'test:affected'], options);
    const log = r.stdout + r.stderr;
    assert.ok(existsSync(join(cwd, 'marks')), log);
    assert.deepEqual(readFileSync(join(cwd, 'marks'), 'utf8').trimEnd().split('\n').sort(), [...expected].sort());
    if (fail) {
      assert.ok(r.status > 0, log);
      assert.match(log, /falha-sentinela/);
    } else assert.equal(r.status, 0, log);
  }
  return { git, write, list, expectList, run, remove: path => rmSync(join(cwd, path), { recursive: true }) };
}

test('erro do Git interrompe a seleção', t => {
  const f = fixture(t);
  f.expectList(['FULL']);
  f.remove('.git');
  const r = f.list();
  assert.ok(r.status > 0);
  assert.match(r.stderr, /git/i);
  assert.doesNotMatch(r.stderr, /MODULE_NOT_FOUND|SyntaxError|TypeError/);
});

for (const [reason, change] of [
  ['base limpa', () => {}],
  ['exclusão', f => f.remove(skill)],
  ['compartilhado', f => f.write('toolkit/catalog.json')],
  ['desconhecido', f => f.write('novo.txt')],
  ['origem desconhecida', f => f.git('mv', 'toolkit/catalog.json', 'docs/outro.md')],
  ['destino desconhecido', f => f.git('mv', skill, 'outro.txt')],
]) {
  test('FULL por ' + reason, t => {
    const f = fixture(t);
    if (reason !== 'base limpa') f.write(doc);
    change(f);
    f.expectList(['FULL']);
    if (reason === 'desconhecido') f.run(all);
  });
}

test('renomeação soma origem e destino', t => {
  const f = fixture(t);
  f.git('mv', skill, 'docs/outro.md');
  f.expectList([...library, instructions]);
});

test('une índice, edição local e novos sem duplicar nem incluir ignorados', t => {
  const f = fixture(t);
  f.write(hook);
  f.git('add', hook);
  f.write(doc);
  f.write('.agents/skills/k-example/references/com espaço.md');
  f.write('.agents/skills/k-example/extra.md');
  f.write('novo.ignored');
  f.expectList(mapped);
  f.run(mapped);
});

test('executa apenas documentação e propaga falha', t => {
  const f = fixture(t);
  f.write(doc);
  f.expectList([instructions]);
  f.run([instructions], instructions);
});
