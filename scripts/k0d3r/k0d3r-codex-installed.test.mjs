// Fatia C da spec de paridade do Codex (docs/in-progress/processo/harness-codex-paridade.md), caso de borda decidido
// na implementação: os papéis do Codex e o `codex-roles` chegam a um projeto instalado, onde `.claude/agents/` não vem
// junto, e o portão não quebra por isso. Run: node --test scripts/k0d3r/k0d3r-codex-installed.test.mjs

import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanup, makeProject, run, tmp } from './fixtures.mjs';

after(cleanup);

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const ROLES = ['test-author', 'acceptance-verifier'];

function installedFromRealPackage() {
  const pkg = tmp('k0d3r-codexpkg-');
  cpSync(REPO, pkg, {
    recursive: true,
    filter: (src) => !['.git', '.k0d3r', 'node_modules'].includes(path.relative(REPO, src).split(path.sep)[0]),
  });
  assert.equal(run(['release', '--source', pkg]).status, 0);
  const root = makeProject({ 'CLAUDE.md': '# CLAUDE.md\n\nProjeto minimo\n' });
  const inst = run(['install', '--root', root, '--source', pkg, '--yes']);
  assert.equal(inst.status, 0, inst.out);
  return { root };
}

const node = (root, script, ...args) => {
  const r = spawnSync(process.execPath, [path.join(root, script), ...args], { encoding: 'utf8', cwd: root, timeout: 30000 });
  assert.doesNotMatch(r.stderr, /^\s+at .+:\d+:\d+\)?$/m, 'o script quebrou:\n' + r.stderr);
  return { status: r.status, out: r.stdout + r.stderr };
};

test('os papéis do Codex e o codex-roles entram no projeto instalado, sem .claude/agents/', () => {
  const { root } = installedFromRealPackage();
  for (const r of ROLES) assert.ok(existsSync(path.join(root, `.codex/agents/${r}.toml`)), `falta .codex/agents/${r}.toml`);
  assert.ok(existsSync(path.join(root, 'scripts/harness/codex-roles.mjs')));
  assert.equal(existsSync(path.join(root, '.claude/agents')), false, 'o controle falhou: .claude/agents/ veio junto');
});

test('codex-roles check no projeto instalado sai 0 e avisa que não conferiu o corpo', () => {
  const { root } = installedFromRealPackage();
  const r = node(root, 'scripts/harness/codex-roles.mjs', 'check');
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /aviso/);
});

test('codex-roles check no projeto instalado ainda pega o esforço editado à mão', () => {
  const { root } = installedFromRealPackage();
  const f = path.join(root, '.codex/agents/acceptance-verifier.toml');
  writeFileSync(f, readFileSync(f, 'utf8').replace(/model_reasoning_effort = "[^"]*"/, 'model_reasoning_effort = "none"'));
  const r = node(root, 'scripts/harness/codex-roles.mjs', 'check');
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /acceptance-verifier\.toml/);
});

test('routing-policy e harness-contract no projeto instalado saem 0 com os papéis', () => {
  const { root } = installedFromRealPackage();
  assert.equal(node(root, 'scripts/harness/routing-policy.mjs', 'check', '--root', root).status, 0);
  const c = node(root, 'scripts/harness/harness-contract.mjs', 'check', '--root', root);
  assert.equal(c.status, 0, c.out);
});
