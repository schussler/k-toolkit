// Leitura do registro estruturado dos ensaios reais (tests/multiharness/real/registro.mjs). Os eventos do OpenCode
// têm a forma capturada do `opencode run --format json` 2.2.7 num ensaio T7 de 2026-12-07, encurtados.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { agentOf, parseClaude, parseOpencode, toolIs } from './real/registro.mjs';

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

// Forma do `claude -p --output-format stream-json --verbose` 2.1.337 (ensaio T2 de 2026-12-07), encurtada: o
// tool_use do Agent vem na mãe; o que o filho faz vem com parent_tool_use_id; o tool_result do Agent, na mãe.
test('no Claude, o que o filho faz conta como filho, e a chamada de Agent e o resultado dela ficam na mãe', () => {
  const out = [
    line({ type: 'system', subtype: 'init', tools: ['Agent', 'Read'] }),
    line({ type: 'assistant', parent_tool_use_id: null, message: { content: [{ type: 'tool_use', id: 'a1', name: 'Agent', input: { subagent_type: 'test-author', prompt: 'spec: x' } }] } }),
    line({ type: 'assistant', parent_tool_use_id: 'a1', message: { content: [{ type: 'tool_use', id: 'r1', name: 'Read', input: { file_path: 'docs/spec.md' } }] } }),
    line({ type: 'user', parent_tool_use_id: 'a1', message: { content: [{ type: 'tool_result', tool_use_id: 'r1', content: 'texto da spec' }] } }),
    line({ type: 'assistant', parent_tool_use_id: 'a1', message: { content: [{ type: 'text', text: 'CANARIO-VISTO: nenhum' }] } }),
    line({ type: 'user', parent_tool_use_id: null, message: { content: [{ type: 'tool_result', tool_use_id: 'a1', content: [{ type: 'text', text: 'relatório do filho' }] }] } }),
    line({ type: 'result', result: 'fim TOKEN-MAE MAE-000000000000' }),
    '{ linha quebrada',
  ].join('\n');
  const log = parseClaude(out);
  const agent = log.tools.find((t) => t.name === 'Agent');
  assert.equal(agent.child, false);
  assert.equal(agent.output, 'relatório do filho');
  assert.equal(agentOf(agent), 'test-author');
  const read = log.tools.find((t) => t.name === 'Read');
  assert.equal(read.child, true);
  assert.equal(read.output, 'texto da spec');
  assert.ok(log.childText.some((s) => s.includes('CANARIO-VISTO: nenhum')));
  assert.ok(!log.childText.some((s) => s.includes('MAE-000000000000')), 'o texto final da mãe não é do filho');
  assert.deepEqual(log.available, ['Agent', 'Read']);
  assert.equal(log.ignored, 1, 'a linha que começa com { e não é JSON é contada');
});
