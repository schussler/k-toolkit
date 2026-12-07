// Casos de borda decididos na implementação da fatia 3b (docs/in-progress/processo/k-toolkit-task.md, seção
// "Desvios técnicos da implementação da 3b"): o render preserva as negações da pessoa e recusa fonte inválida
// sem escrever nada. Escritos depois do código e provados por mutação.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { changedPaths, cleanupTemp, copyRepo, runRender, snapshot } from './helpers.mjs';

after(cleanupTemp);

const STACK_TRACE = /^\s+at .+:\d+:\d+\)?$/m;

function assertRefusedWithoutWriting(root, pattern) {
  const before = snapshot(root);
  for (const args of [[], ['--check']]) {
    const r = runRender(root, args);
    assert.notEqual(r.status, 0, `o render ${args.join(' ')} aceitou a fonte inválida`);
    assert.match(r.out, pattern);
    assert.doesNotMatch(r.out, STACK_TRACE, r.out);
  }
  assert.deepEqual(changedPaths(before, snapshot(root)), [], 'o render escreveu com a fonte inválida');
}

test('render preserva as negações que a pessoa acrescentou ao permissions.deny', () => {
  const root = copyRepo();
  const file = path.join(root, '.claude', 'settings.json');
  const s = JSON.parse(readFileSync(file, 'utf8'));
  writeFileSync(file, `${JSON.stringify({ ...s, permissions: { ...s.permissions, deny: ['Bash(curl *)'] } }, null, 2)}\n`);

  assert.notEqual(runRender(root, ['--check']).status, 0, 'a negação do toolkit faltando não foi acusada');
  const r = runRender(root);

  assert.equal(r.status, 0, r.out);
  const deny = JSON.parse(readFileSync(file, 'utf8')).permissions.deny;
  assert.ok(deny.includes('Bash(curl *)'), 'o render apagou a negação da pessoa');
  assert.ok(deny.includes('mcp__playwright__browser_run_code_unsafe'));
  assert.equal(runRender(root, ['--check']).status, 0, 'o --check acusou a negação da pessoa como deriva');
});

test('render recusa versão de MCP que não é exata, sem escrever', () => {
  const root = copyRepo();
  const file = path.join(root, 'toolkit', 'mcp.json');
  writeFileSync(file, readFileSync(file, 'utf8').replace('"0.0.86"', '"latest"'));
  assertRefusedWithoutWriting(root, /playwright.*não é exata/);
});

test('render recusa contrato de papel com campo de modelo, sem escrever', () => {
  const root = copyRepo();
  const file = path.join(root, 'toolkit', 'agents', 'test-author.md');
  writeFileSync(file, readFileSync(file, 'utf8').replace('\ncapacidades:', '\nmodel: sonnet\ncapacidades:'));
  assertRefusedWithoutWriting(root, /campo model fora do contrato/);
});

test('render recusa capacidade desconhecida no contrato, sem escrever', () => {
  const root = copyRepo();
  const file = path.join(root, 'toolkit', 'agents', 'acceptance-verifier.md');
  writeFileSync(file, readFileSync(file, 'utf8').replace('  web: false', '  web: false\n  rede: true'));
  assertRefusedWithoutWriting(root, /capacidade rede fora de/);
});
