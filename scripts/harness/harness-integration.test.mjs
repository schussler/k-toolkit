// Tests for fatia 3 (critério 14): the contract gate is in the CLAUDE.md gate table, guard-shell treats it as a
// gate, and the other doc/routing gates exit 0. Run: node --test scripts/harness/harness-integration.test.mjs
// Written from the spec alone (docs/implemented/processo/harness-mult-runtime-atualizavel.md).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { evaluate } from '../hooks/guard-shell.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const CONTRACT_CMD = 'node scripts/harness/harness-contract.mjs check';

/** Rows of the "Portões de verificação" table: [gate, command, when, note], with the backticks of the command removed. */
function gateRows() {
  const md = readFileSync(path.join(REPO, 'CLAUDE.md'), 'utf8');
  const start = md.indexOf('## Portões de verificação');
  assert.notEqual(start, -1, 'seção "Portões de verificação" não encontrada no CLAUDE.md');
  const rest = md.slice(start + 1);
  const end = rest.search(/\n## /);
  const section = end === -1 ? rest : rest.slice(0, end);
  return section
    .split('\n')
    .filter((l) => l.startsWith('|') && !/^\|\s*-/.test(l) && !/^\|\s*Portão\s*\|/.test(l))
    .map((l) => l.split('|').slice(1, -1).map((c) => c.trim()))
    .map(([gate, command, when, ...note]) => ({ gate, command: command?.replace(/^`|`$/g, ''), when, note: note.join('|') }));
}

function run(command) {
  const [bin, ...args] = command.split(/\s+/);
  const r = spawnSync(bin === 'node' ? process.execPath : bin, args, { cwd: REPO, encoding: 'utf8', timeout: 120000 });
  return { status: r.status, out: r.stdout + r.stderr };
}

test('a tabela de portões do CLAUDE.md traz o portão do contrato com o comando de check', () => {
  const row = gateRows().find((r) => r.command === CONTRACT_CMD);
  assert.ok(row, `nenhuma linha da tabela tem o comando \`${CONTRACT_CMD}\``);
  assert.ok(['na iteração', 'antes do commit'].includes(row.when), `coluna "Quando" inválida: ${row.when}`);
});

test('o comando do portão do contrato, como está na tabela, sai 0 no repositório real', () => {
  const row = gateRows().find((r) => r.command === CONTRACT_CMD);
  assert.ok(row, 'portão ausente da tabela');
  const r = run(row.command);
  assert.equal(r.status, 0, r.out);
});

test('guard-shell: o portão do contrato com pipe é bloqueado, mesmo sem a palavra "check" no comando', () => {
  // `check` já é palavra de portão; o nome do script tem de valer sozinho (como `model-routing ... apply`).
  assert.equal(evaluate('node scripts/harness/harness-contract.mjs | tail')?.id, 'verification-pipe');
  assert.equal(
    evaluate('node scripts/harness/harness-contract.mjs --root /tmp/x 2>&1 | head -5')?.id,
    'verification-pipe',
  );
});

test('guard-shell: o portão do contrato com `check` e pipe continua bloqueado (controle)', () => {
  assert.equal(evaluate(`${CONTRACT_CMD} | tail`)?.id, 'verification-pipe');
});

test('guard-shell: buscar o nome do portão do contrato não é portão, e o idioma seguro passa', () => {
  assert.equal(evaluate('grep harness-contract CLAUDE.md | head'), null, 'read-only exception');
  const safe = `${CONTRACT_CMD} > "$TMPDIR/h.log" 2>&1; echo "EXIT: $?"; tail -20 "$TMPDIR/h.log"`;
  assert.equal(evaluate(safe), null);
});

test('docs-check diff sai 0 no repositório real', () => {
  const r = run('node scripts/docs-check/docs-check.mjs diff');
  assert.equal(r.status, 0, r.out);
});

test('docs-check links sai 0 no repositório real', () => {
  const r = run('node scripts/docs-check/docs-check.mjs links');
  assert.equal(r.status, 0, r.out);
});

test('model-routing check sai 0 no repositório real', () => {
  const r = run('node scripts/model-routing/model-routing.mjs check');
  assert.equal(r.status, 0, r.out);
});
