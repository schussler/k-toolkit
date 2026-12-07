// Leitura do registro estruturado dos ensaios reais (tests/multiharness/real/registro.mjs). Os eventos abaixo
// têm a forma capturada do `opencode run --format json` 2.2.7 num ensaio T7 de 2026-12-07, encurtados.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { agentOf, parseOpencode, toolIs } from './real/registro.mjs';

const line = (o) => JSON.stringify(o);
const execute = (toolCalls, output) => line({
  type: 'tool_use', sessionID: 'ses_mae',
  part: { tool: 'execute', state: { status: 'completed', input: { code: '…' }, output, metadata: { metadata: { toolCalls, truncated: false } } } },
});

test('chamadas de MCP feitas por dentro do execute do OpenCode entram com o nome de fora do modo código', () => {
  const out = [
    line({ type: 'step_start', sessionID: 'ses_mae', part: {} }),
    execute([{ tool: 'search', status: 'completed', input: { query: 'playwright' } }], '{"items":[]}'),
    execute([
      { tool: 'playwright.browser_navigate', status: 'completed', input: { url: 'http://127.0.0.1:1' } },
      { tool: 'playwright.browser_snapshot', status: 'completed' },
    ], 'heading "Contador do spike"'),
    execute([{ tool: 'playwright.browser_run_code_unsafe', status: 'error', input: {} }], 'negado'),
  ].join('\n');
  const { tools } = parseOpencode(out);
  const names = tools.map((t) => t.name);
  assert.deepEqual(names.filter((n) => n !== 'execute'), [
    'playwright_browser_navigate', 'playwright_browser_snapshot', 'playwright_browser_run_code_unsafe',
  ], 'a busca interna (sem servidor) não vira chamada de MCP');
  const snapshot = tools.find((t) => t.name === 'playwright_browser_snapshot');
  assert.equal(snapshot.status, 'ok');
  assert.match(snapshot.output, /Contador do spike/);
  assert.equal(tools.find((t) => t.name === 'playwright_browser_run_code_unsafe').status, 'error');
  assert.ok(toolIs(snapshot, 'playwright/browser_snapshot'));
});

test('a ferramenta subagent do OpenCode 2.2.7 conta como chamada de agent, com o nome em input.agent', () => {
  const out = line({ type: 'tool_use', sessionID: 'ses_mae', part: { tool: 'subagent', state: { status: 'completed', input: { agent: 'test-author', prompt: 'spec: docs/spec-calc.md' }, output: '<subagent state="completed">' } } });
  const [t] = parseOpencode(out).tools;
  assert.ok(toolIs(t, 'agent'));
  assert.equal(agentOf(t), 'test-author');
});

test('ferramenta comum do OpenCode continua uma entrada só', () => {
  const out = line({ type: 'tool_use', sessionID: 'ses_mae', part: { tool: 'read', state: { status: 'completed', input: { filePath: 'a' }, output: 'x' } } });
  assert.deepEqual(parseOpencode(out).tools.map((t) => t.name), ['read']);
});
