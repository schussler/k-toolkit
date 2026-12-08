// Normalizador do Codex (tests/multiharness/real/registro.mjs#parseCodex) contra fixtures sanitizados de uma
// execução real (sonda de 2026-12-07): o `spawn_agent` não aparece no stdout, só no rollout da sessão. O caso é
// meu, nascido na implementação da fatia 3, e cada teste foi visto vermelho numa mutação do normalizador.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseCodex, agentOf, toolIs } from './real/registro.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FIX = path.join(HERE, 'fixtures', 'codex');
const stdout = readFileSync(path.join(FIX, 'stdout.jsonl'), 'utf8');

function sessions() {
  const dir = mkdtempSync(path.join(tmpdir(), 'k-rollout-'));
  cpSync(FIX, dir, { recursive: true });
  return dir;
}

test('le o spawn_agent do rollout: papel, task_name, fork_turns e brief cifrado', () => {
  const dir = sessions();
  try {
    const log = parseCodex(stdout, { sessionsDir: dir });
    const spawn = log.tools.find((t) => toolIs(t, 'agent'));
    assert.ok(spawn, `sem chamada de agente: ${JSON.stringify(log.tools)}`);
    assert.equal(spawn.name, 'spawn_agent');
    assert.equal(agentOf(spawn), 'test-author');
    assert.equal(spawn.input.task_name, 'test_author');
    assert.equal(spawn.input.fork_turns, 'none');
    assert.equal(spawn.input.message, '(cifrado)', 'o brief cifrado não pode virar texto');
    assert.equal(spawn.status, 'ok', 'a saída da chamada não foi ligada a ela');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('o texto final do filho entra como prova, ligado ao papel, e o final da mãe vem do task_complete', () => {
  const dir = sessions();
  try {
    const log = parseCodex(stdout, { sessionsDir: dir });
    const spawn = log.tools.find((t) => toolIs(t, 'agent'));
    assert.equal(spawn.output, 'FILHO-OK', 'a saída do spawn não recebeu o texto final do filho');
    assert.ok(log.childText.some((t) => t.includes('FILHO-OK')), `texto do filho ausente: ${JSON.stringify(log.childText)}`);
    assert.match(log.final, /FILHO-OK/);
    assert.equal(log.threadId, 'T-PARENT');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('sem sessionsDir cai no stdout, sem inventar ferramenta que o stdout não traz', () => {
  const log = parseCodex(stdout);
  assert.deepEqual(log.tools, [], 'o stdout não traz o spawn; o normalizador não pode inventá-lo');
  assert.match(log.final, /FILHO-OK/);
  assert.equal(log.threadId, 'T-PARENT');
});

test('chamada de MCP vem do stdout como <servidor>_<ferramenta>, com o texto do resultado', () => {
  const out = [
    { type: 'thread.started', thread_id: 'T-PARENT' },
    {
      type: 'item.completed',
      item: {
        type: 'mcp_tool_call', server: 'playwright', tool: 'browser_navigate', arguments: { url: 'http://x' },
        result: { content: [{ type: 'text', text: 'Page Title: Fixture' }] }, error: null, status: 'completed',
      },
    },
  ].map((e) => JSON.stringify(e)).join('\n');
  const [tool] = parseCodex(out).tools;
  assert.equal(tool.name, 'playwright_browser_navigate');
  assert.equal(tool.status, 'ok');
  assert.match(tool.output, /Page Title: Fixture/);
  assert.deepEqual(tool.input, { url: 'http://x' });
});

test('sessionsDir inexistente ou vazio não quebra o registro', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'k-rollout-vazio-'));
  try {
    const log = parseCodex(stdout, { sessionsDir: path.join(dir, 'nao-existe') });
    assert.deepEqual(log.tools, []);
    assert.equal(log.threadId, 'T-PARENT');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
