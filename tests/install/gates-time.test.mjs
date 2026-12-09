// Critério 4 da fatia P2 de docs/implemented/processo/k-toolkit-portoes-rapidos.md: `scripts/gates/gates-time.mjs`
// é instalado pelo payload, junto de `scripts/docs-check/`, e roda no alvo. O comportamento do script em si está
// em scripts/gates/gates-time.test.mjs; aqui, só o caminho do pacote até o projeto: o `init` (pela cópia do
// pacote e pelo tarball do `pnpm pack`, que cobre o `files` do package.json), o manifesto e o `remove`.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import {
  ROOT, assertExit, cleanup, existsRel, hashMatches, installer, makeEnv, makePackage, makeProject, mkTemp,
  presentRel, readManifest,
} from './helpers.mjs';

const GATES_REL = 'scripts/gates/gates-time.mjs';

let pkg;
let env;
let k;

before(() => {
  pkg = makePackage();
  env = makeEnv();
  k = installer(pkg, env);
});
after(cleanup);

// Tabela do próprio projeto, semeada antes do init: a do template tem `<comando>` e não roda.
const PROJECT_AGENTS = [
  '# AGENTS.md',
  '',
  '## Portões de verificação',
  '',
  '| Portão | Comando | Quando | Observação |',
  '| --- | --- | --- | --- |',
  '| Lint | n/a | | sem linter |',
  '| Teste | `node g/ok.mjs` | na iteração | |',
  '',
].join('\n');

function installed() {
  const target = makeProject({ 'AGENTS.md': PROJECT_AGENTS, 'g/ok.mjs': "process.stdout.write('ok\\n');\n" });
  assertExit(k('init', target, ['--yes']), 0, 'init');
  // Fixture: o init acrescenta o bloco e mantém a tabela do projeto, sem os `<comando>` do template.
  const agents = readFileSync(path.join(target, 'AGENTS.md'), 'utf8');
  assert.ok(agents.includes('| Teste | `node g/ok.mjs` | na iteração | |'), `fixture: a tabela do projeto sumiu do AGENTS.md:\n${agents}`);
  assert.ok(!agents.includes('<comando>'), `fixture: o AGENTS.md do alvo tem <comando> do template:\n${agents}`);
  return target;
}

test('criterio 4: o init instala scripts/gates/gates-time.mjs com os bytes do pacote', () => {
  assert.ok(existsSync(path.join(ROOT, GATES_REL)), `${GATES_REL} não existe no pacote`);
  const target = installed();
  assert.ok(existsRel(target, GATES_REL), `${GATES_REL} não foi instalado`);
  assert.ok(readFileSync(path.join(target, GATES_REL)).equals(readFileSync(path.join(pkg, GATES_REL))), `${GATES_REL} difere do pacote`);
});

test('criterio 4: o manifesto registra o gates-time como arquivo gerenciado, e o remove o apaga', () => {
  const target = installed();
  const item = readManifest(target).itens.find((i) => i.tipo === 'arquivo' && i.caminho === GATES_REL);
  assert.ok(item, `o manifesto não registra ${GATES_REL} como arquivo`);
  assert.ok(hashMatches(item.sha256, readFileSync(path.join(target, GATES_REL))), `sha256 de ${GATES_REL} não confere`);
  assertExit(k('remove', target, ['--yes']), 0, 'remove');
  assert.ok(!presentRel(target, GATES_REL), `${GATES_REL} ficou depois do remove`);
});

test('criterio 4: no projeto instalado, o gates-time roda a tabela do AGENTS.md do projeto', () => {
  const target = installed();
  assert.ok(existsRel(target, GATES_REL), `${GATES_REL} não foi instalado`);
  const runEnv = { ...env.env };
  delete runEnv.NODE_TEST_CONTEXT;
  const r = spawnSync(process.execPath, [GATES_REL], { cwd: target, env: runEnv, encoding: 'utf8', timeout: 120_000 });
  assert.equal(r.status, 0, `gates-time no projeto instalado:\n${r.stdout}${r.stderr}`);
  assert.ok((r.stdout ?? '').includes('Teste'), `a saída não mostra o portão Teste:\n${r.stdout}`);
});

test('criterio 4: o tarball do pnpm pack leva scripts/gates/gates-time.mjs (package.json#files)', () => {
  const dest = mkTemp('k-tarball-');
  const r = spawnSync('pnpm', ['pack', '--pack-destination', dest, '--silent'], {
    cwd: pkg,
    encoding: 'utf8',
    // PATH real: os stubs do ambiente falso respondem ao `--version`, não ao `pack`.
    env: { ...env.env, PATH: process.env.PATH, npm_config_cache: mkTemp('k-npm-cache-'), npm_config_update_notifier: 'false' },
  });
  assert.equal(r.status, 0, `pnpm pack falhou:\n${r.stdout}${r.stderr}`);
  const tarball = readdirSync(dest).find((f) => f.endsWith('.tgz'));
  assert.ok(tarball, `pnpm pack não produziu o .tgz em ${dest}`);
  const list = spawnSync('tar', ['-tzf', path.join(dest, tarball)], { encoding: 'utf8' });
  assert.equal(list.status, 0, `tar falhou: ${list.stderr}`);
  assert.ok(list.stdout.split('\n').includes(`package/${GATES_REL}`), `o tarball não leva ${GATES_REL}`);
});
