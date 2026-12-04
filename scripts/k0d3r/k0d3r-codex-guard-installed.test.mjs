// Fatia D, D7 (docs/in-progress/processo/harness-codex-paridade.md): o guard do Codex entra no conjunto gerenciado e
// funciona num projeto instalado. Run: node --test scripts/k0d3r/k0d3r-codex-guard-installed.test.mjs

import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanup, makeProject, run, tmp } from './fixtures.mjs';

after(cleanup);

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const GUARD_FILES = ['scripts/harness/shell-rules.mjs', 'scripts/harness/codex-guard.mjs', '.codex/hooks.json'];

function releasedPackage() {
  const pkg = tmp('k0d3r-guardpkg-');
  cpSync(REPO, pkg, {
    recursive: true,
    filter: (src) => !['.git', '.k0d3r', 'node_modules'].includes(path.relative(REPO, src).split(path.sep)[0]),
  });
  const rel = run(['release', '--source', pkg]);
  assert.equal(rel.status, 0, rel.out);
  return pkg;
}

function installed(pkg) {
  const root = makeProject({ 'CLAUDE.md': '# CLAUDE.md\n\nProjeto minimo\n' });
  const inst = run(['install', '--root', root, '--source', pkg, '--yes']);
  assert.equal(inst.status, 0, inst.out);
  return root;
}

const node = (root, script, input, ...args) => {
  const r = spawnSync(process.execPath, [path.join(root, script), ...args], { encoding: 'utf8', cwd: root, input, timeout: 30000 });
  assert.doesNotMatch(r.stderr, /^\s+at .+:\d+:\d+\)?$/m, 'o script quebrou:\n' + r.stderr);
  return { status: r.status, stdout: r.stdout, out: r.stdout + r.stderr };
};
const payload = (command) => JSON.stringify({ tool_name: 'Bash', tool_input: { command } });

test('D7: o release lista shell-rules.mjs, codex-guard.mjs e .codex/hooks.json', () => {
  const pkg = releasedPackage();
  const paths = JSON.parse(readFileSync(path.join(pkg, 'harness/release.json'), 'utf8')).files.map((f) => f.path);
  for (const f of GUARD_FILES) assert.ok(paths.includes(f), `o release não lista ${f}`);
});

test('D7: install num projeto vazio grava os três arquivos, idênticos aos do pacote', () => {
  const pkg = releasedPackage();
  const root = installed(pkg);
  for (const f of GUARD_FILES) {
    assert.ok(existsSync(path.join(root, f)), `falta ${f} no projeto instalado`);
    assert.equal(readFileSync(path.join(root, f), 'utf8'), readFileSync(path.join(pkg, f), 'utf8'), `${f} difere do pacote`);
  }
});

test('D7: o codex-guard instalado, chamado da raiz do projeto, barra e libera como no repositório', () => {
  const root = installed(releasedPackage());
  const barrado = node(root, 'scripts/harness/codex-guard.mjs', payload('git push origin main'));
  assert.equal(barrado.status, 0, barrado.out);
  const decisao = JSON.parse(barrado.stdout).hookSpecificOutput;
  assert.equal(decisao.permissionDecision, 'deny');
  assert.ok(decisao.permissionDecisionReason.startsWith('[guard-shell:protected-branch] '));
  const livre = node(root, 'scripts/harness/codex-guard.mjs', payload('git status'));
  assert.equal(livre.status, 0, livre.out);
  assert.equal(livre.stdout, '');
});

test('D7: harness-contract check e release --check saem 0 no projeto instalado', () => {
  const root = installed(releasedPackage());
  const c = node(root, 'scripts/harness/harness-contract.mjs', '', 'check', '--root', root);
  assert.equal(c.status, 0, c.out);
  const rel = run(['release', '--check'], { cwd: root });
  assert.equal(rel.status, 0, rel.out);
});
