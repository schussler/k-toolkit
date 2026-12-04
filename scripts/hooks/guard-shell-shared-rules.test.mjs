// Fatia D, D1 (docs/in-progress/processo/harness-codex-paridade.md): as regras moram em
// scripts/harness/shell-rules.mjs e o guard-shell do Claude nunca falha aberto se elas não carregam
// (só o exit 2 barra; um import quebrado sairia 1). Run: node --test scripts/hooks/guard-shell-shared-rules.test.mjs

import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const dirs = [];
after(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));

// Árvore mínima: scripts/hooks/guard-shell.mjs e, opcionalmente, os módulos de scripts/harness (sem testes).
function tree({ harness }) {
  const root = mkdtempSync(path.join(tmpdir(), 'guard-rules-'));
  dirs.push(root);
  mkdirSync(path.join(root, 'scripts/hooks'), { recursive: true });
  mkdirSync(path.join(root, 'scripts/harness'), { recursive: true });
  cpSync(path.join(REPO, 'scripts/hooks/guard-shell.mjs'), path.join(root, 'scripts/hooks/guard-shell.mjs'));
  if (harness) {
    for (const f of readdirSync(path.join(REPO, 'scripts/harness'))) {
      if (f.endsWith('.mjs') && !f.endsWith('.test.mjs')) cpSync(path.join(REPO, 'scripts/harness', f), path.join(root, 'scripts/harness', f));
    }
  }
  return root;
}

function guard(root, command) {
  const r = spawnSync(process.execPath, [path.join(root, 'scripts/hooks/guard-shell.mjs')], {
    input: JSON.stringify({ tool_name: 'Bash', tool_input: { command } }),
    encoding: 'utf8',
    timeout: 30000,
  });
  return { status: r.status, stderr: r.stderr };
}

const BENIGN = 'git status';
const noStackTrace = (s) => assert.doesNotMatch(s, /^\s+at .+:\d+:\d+\)?$/m, 'trace de exceção não tratada:\n' + s);

test('D1: sem o shell-rules.mjs, o guard-shell sai 2 com uma mensagem, mesmo para um comando inofensivo', () => {
  const root = tree({ harness: false });
  assert.equal(existsSync(path.join(root, 'scripts/harness/shell-rules.mjs')), false, 'controle: o arquivo está mesmo ausente');
  const r = guard(root, BENIGN);
  assert.equal(r.status, 2, 'só o exit 2 barra; saiu ' + r.status + ': ' + r.stderr);
  assert.ok(r.stderr.trim().length > 0, 'precisa de uma mensagem');
  noStackTrace(r.stderr);
});

test('D1: com um shell-rules.mjs que não carrega (erro de sintaxe), o guard-shell sai 2 com uma mensagem', () => {
  const root = tree({ harness: false });
  writeFileSync(path.join(root, 'scripts/harness/shell-rules.mjs'), 'export const x = ;\n');
  const r = guard(root, BENIGN);
  assert.equal(r.status, 2, 'saiu ' + r.status + ': ' + r.stderr);
  assert.ok(r.stderr.trim().length > 0);
  noStackTrace(r.stderr);
});

test('D1: com um shell-rules.mjs que lança ao carregar, o guard-shell sai 2 com uma mensagem', () => {
  const root = tree({ harness: false });
  writeFileSync(path.join(root, 'scripts/harness/shell-rules.mjs'), "throw new Error('quebrou ao carregar');\n");
  const r = guard(root, BENIGN);
  assert.equal(r.status, 2, 'saiu ' + r.status + ': ' + r.stderr);
  assert.ok(r.stderr.trim().length > 0);
});

test('D1: o shell-rules.mjs existe e, com ele ao lado, o guard-shell barra e libera como antes', () => {
  assert.ok(existsSync(path.join(REPO, 'scripts/harness/shell-rules.mjs')), 'falta scripts/harness/shell-rules.mjs');
  const root = tree({ harness: true });
  const barrado = guard(root, 'git push origin main');
  assert.equal(barrado.status, 2);
  assert.match(barrado.stderr, /^\[guard-shell:protected-branch\] /);
  assert.match(guard(root, 'node scripts/x.mjs check | cat').stderr, /^\[guard-shell:verification-pipe\] /);
  const livre = guard(root, BENIGN);
  assert.equal(livre.status, 0, livre.stderr);
});
