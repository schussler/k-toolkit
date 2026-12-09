// Critérios 1 e 6 da fatia 5a de docs/implemented/processo/k-toolkit-migracao.md: os 16 agents com contrato em
// toolkit/agents/ e adaptadores iguais ao render, sem campo de modelo e sem ordem de delegar sempre; o campo
// opcional `mcp` do contrato (seção "Desvios técnicos decididos antes dos testes da 5a"). O render só roda em
// cópias do repositório (helpers.mjs); o repositório real só é lido.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import {
  AGENTS, at, changedPaths, cleanupTemp, copyRepo, enabledCapabilities, frontmatter, readRaw, readRequired,
  runRender, snapshot, toolList,
} from './helpers.mjs';

after(cleanupTemp);

const STACK_TRACE = /^\s+at .+:\d+:\d+\)?$/m;
const AGENT_DIRS = ['toolkit/agents', '.claude/agents', '.opencode/agents'];
const CAPABILITIES = ['ler', 'editar', 'shell', 'web'];
// Capacidade neutra → ferramentas do Claude, na ordem da spec 3 (k-toolkit-task.md).
const CLAUDE_TOOLS = [
  ['ler', ['Read', 'Grep', 'Glob']],
  ['editar', ['Write', 'Edit']],
  ['shell', ['Bash']],
  ['web', ['WebFetch', 'WebSearch']],
];
const OPENCODE_PERMISSIONS = [['editar', 'edit'], ['shell', 'bash'], ['web', 'webfetch']];
const FORBIDDEN_PHRASES = ['PROACTIVELY', 'MUST BE USED', 'Automatically activated'];

// "Ferramentas por capacidade": as tools do Claude de antes da migração, que para 11 papéis "já batem com as
// capacidades"; tdd-guide e docs-lookup ganham Glob, e o docs-lookup alcança o Context7 por mcp__context7__*.
// Só os papéis migrados: o typescript-reviewer não tinha tools "de antes"; as dele vêm das capacidades, conferidas
// no laço por papel e em typescript-reviewer.test.mjs.
const READ = ['Read', 'Grep', 'Glob'];
const READ_SHELL = [...READ, 'Bash'];
const READ_EDIT_SHELL = [...READ, 'Write', 'Edit', 'Bash'];
const EXPECTED_CLAUDE_TOOLS = {
  'acceptance-verifier': READ_SHELL,
  architect: READ,
  'code-architect': READ_SHELL,
  'code-reviewer': READ_SHELL,
  'code-simplifier': READ_EDIT_SHELL,
  'doc-updater': READ_EDIT_SHELL,
  'docs-lookup': [...READ, 'mcp__context7__*'],
  planner: READ,
  'pr-test-analyzer': READ_SHELL,
  'refactor-cleaner': READ_EDIT_SHELL,
  'security-reviewer': READ_SHELL,
  'silent-failure-hunter': READ_SHELL,
  'tdd-guide': READ_EDIT_SHELL,
  'test-author': READ_EDIT_SHELL,
  'type-design-analyzer': READ,
};

const contractRel = (role) => `toolkit/agents/${role}.md`;
const contractOf = (role) => frontmatter(readRequired(contractRel(role)), contractRel(role));
const adapterOf = (rel) => frontmatter(readRequired(rel), rel);
const agentFiles = (role) => AGENT_DIRS.map((dir) => `${dir}/${role}.md`);
const mdIn = (rel) => readdirSync(at(rel)).filter((f) => f.endsWith('.md') && f !== 'README.md');

/** Servidores do campo `mcp` (texto separado por vírgula, ou lista), ou [] sem o campo. */
function mcpServers(value) {
  if (value === undefined || value === null) return [];
  return (Array.isArray(value) ? value : String(value).split(',')).map((s) => String(s).trim()).filter(Boolean);
}

/** Acrescenta `mcp: <valor>` ao contrato do papel numa cópia, logo antes de `capacidades:`. */
function setMcp(root, role, mcpValue) {
  const file = path.join(root, 'toolkit', 'agents', `${role}.md`);
  const text = readFileSync(file, 'utf8');
  assert.ok(text.includes('\ncapacidades:'), `${role}: contrato sem capacidades: para ancorar o mcp`);
  assert.ok(!/^mcp:/m.test(text), `${role}: o contrato já tem mcp, o teste não montaria a situação que anuncia`);
  writeFileSync(file, text.replace('\ncapacidades:', `\nmcp: ${mcpValue}\ncapacidades:`));
}

/** Os 21 arquivos existem em cada uma das três pastas: sem isso, um "nenhum X" passaria no vazio. */
function assertAllAgentsPresent() {
  const missing = AGENTS.flatMap(agentFiles).filter((rel) => !existsSync(at(rel)));
  assert.deepEqual(missing, [], 'agents sem contrato ou sem adaptador');
}

// --- caminhos de exceção: campo mcp ----------------------------------------------------------------

test('criterio 1: mcp com servidor fora de toolkit/mcp.json é recusado (2, sem escrever) e o mesmo papel com context7 é aceito', () => {
  // Controle: sem ele, a recusa de hoje ("campo mcp fora do contrato") passaria por recusa do servidor.
  const accepted = copyRepo();
  setMcp(accepted, 'test-author', 'context7');
  const ok = runRender(accepted);
  assert.equal(ok.status, 0, `mcp: context7 não foi aceito:\n${ok.out}`);

  const root = copyRepo();
  setMcp(root, 'test-author', 'context7, servidor-inexistente');
  const before = snapshot(root);
  for (const args of [[], ['--check']]) {
    const r = runRender(root, args);
    assert.equal(r.status, 2, `render ${args.join(' ')} não recusou o servidor desconhecido com 2:\n${r.out}`);
    assert.match(r.out, /servidor-inexistente/, `a recusa não nomeia o servidor:\n${r.out}`);
    assert.doesNotMatch(r.out, /campo mcp fora do contrato/, `recusou o campo, não o servidor:\n${r.out}`);
    assert.doesNotMatch(r.out, STACK_TRACE, `o render quebrou em vez de recusar:\n${r.out}`);
  }
  assert.deepEqual(changedPaths(before, snapshot(root)), [], 'o render escreveu com o servidor desconhecido');
});

test('criterio 1: mcp acrescenta mcp__<servidor>__* às tools do Claude e deixa o adaptador do OpenCode igual, byte a byte', () => {
  const root = copyRepo();
  const role = 'test-author';
  const claudeRel = `.claude/agents/${role}.md`;
  const opencodeRel = `.opencode/agents/${role}.md`;
  const toolsBefore = toolList(frontmatter(readRaw(root, claudeRel), claudeRel).data.tools);
  const opencodeBefore = readRaw(root, opencodeRel);
  setMcp(root, role, 'context7, playwright');

  const r = runRender(root);

  assert.equal(r.status, 0, r.out);
  const toolsAfter = toolList(frontmatter(readRaw(root, claudeRel), claudeRel).data.tools);
  assert.deepEqual(toolsAfter.slice(0, toolsBefore.length), toolsBefore, 'as ferramentas das capacidades mudaram');
  assert.deepEqual([...toolsAfter.slice(toolsBefore.length)].sort(), ['mcp__context7__*', 'mcp__playwright__*']);
  assert.equal(readRaw(root, opencodeRel), opencodeBefore, 'o adaptador do OpenCode mudou com o mcp');
  assert.equal(runRender(root, ['--check']).status, 0, 'o --check acusou deriva logo depois do render');
});

// --- critério 1: os 21 contratos ---------------------------------------------------------------------

test('criterio 1: toolkit/agents/ tem exatamente os 21 papéis (os 16 da fatia 5a e os 5 de k-toolkit-agents-por-stack.md), cada um com name, description, capacidades conhecidas e corpo', () => {
  assert.deepEqual(mdIn('toolkit/agents').map((f) => f.replace(/\.md$/, '')).sort(), [...AGENTS].sort());
  for (const role of AGENTS) {
    const { data, body } = contractOf(role);
    assert.equal(data.name, role);
    assert.ok(typeof data.description === 'string' && data.description.length > 0, `${role} sem description`);
    const unknownCaps = [...enabledCapabilities(data.capacidades, role)].filter((c) => !CAPABILITIES.includes(c));
    assert.deepEqual(unknownCaps, [], `${role}: capacidade fora de ${CAPABILITIES.join(', ')}`);
    const unknownFields = Object.keys(data).filter((k) => !['name', 'description', 'capacidades', 'mcp'].includes(k));
    assert.deepEqual(unknownFields, [], `${role}: campo fora do contrato`);
    assert.ok(body.trim().length > 0, `${role} sem corpo de instruções`);
  }
});

test('criterio 1: o docs-lookup declara mcp: context7 no contrato', () => {
  assert.deepEqual(mcpServers(contractOf('docs-lookup').data.mcp), ['context7']);
});

test('criterio 1: as tools do Claude de cada papel são as de antes da migração, com Glob no tdd-guide e no docs-lookup e o Context7 no docs-lookup', () => {
  const wrong = Object.keys(EXPECTED_CLAUDE_TOOLS).flatMap((role) => {
    const rel = `.claude/agents/${role}.md`;
    const tools = [...toolList(adapterOf(rel).data.tools)].sort();
    const expected = [...EXPECTED_CLAUDE_TOOLS[role]].sort();
    return JSON.stringify(tools) === JSON.stringify(expected) ? [] : [`${role}: ${tools.join(', ')} ≠ ${expected.join(', ')}`];
  });
  assert.deepEqual(wrong, []);
});

// --- critério 1: adaptadores iguais ao render --------------------------------------------------------

test('criterio 1: os 32 adaptadores apagados de uma cópia voltam do render iguais, byte a byte, aos versionados', () => {
  const root = copyRepo();
  const adapters = AGENTS.flatMap((role) => [`.claude/agents/${role}.md`, `.opencode/agents/${role}.md`]);
  const missing = adapters.filter((rel) => !existsSync(at(rel)));
  assert.deepEqual(missing, [], 'adaptadores ausentes no repositório');
  for (const rel of adapters) rmSync(path.join(root, rel));

  const r = runRender(root);

  assert.equal(r.status, 0, r.out);
  const differ = adapters.filter((rel) => !existsSync(path.join(root, rel)) || readRaw(root, rel) !== readFileSync(at(rel), 'utf8'));
  assert.deepEqual(differ, [], 'adaptadores que diferem da saída do render');
});

for (const role of AGENTS) {
  test(`criterio 1: ${role} no Claude tem name, description e corpo do contrato, e tools das capacidades mais o mcp`, () => {
    const contract = contractOf(role);
    const adapter = adapterOf(`.claude/agents/${role}.md`);
    const caps = enabledCapabilities(contract.data.capacidades, role);
    const fromCaps = CLAUDE_TOOLS.filter(([cap]) => caps.has(cap)).flatMap(([, tools]) => tools);
    const fromMcp = mcpServers(contract.data.mcp).map((s) => `mcp__${s}__*`);
    const tools = toolList(adapter.data.tools);
    assert.equal(adapter.data.name, role);
    assert.equal(adapter.data.description, contract.data.description);
    assert.deepEqual(tools.slice(0, fromCaps.length), fromCaps, 'ferramentas das capacidades fora da ordem da spec 3');
    assert.deepEqual([...tools.slice(fromCaps.length)].sort(), [...fromMcp].sort(), 'ferramentas além das capacidades e do mcp');
    assert.ok(adapter.body.includes(contract.body.trim()), 'o corpo do contrato não está no adaptador do Claude');
  });

  test(`criterio 1: ${role} no OpenCode é subagent com description, corpo do contrato e permissões das capacidades`, () => {
    const contract = contractOf(role);
    const adapter = adapterOf(`.opencode/agents/${role}.md`);
    const caps = enabledCapabilities(contract.data.capacidades, role);
    assert.equal(adapter.data.mode, 'subagent');
    assert.equal(adapter.data.description, contract.data.description);
    for (const [cap, perm] of OPENCODE_PERMISSIONS) {
      assert.equal(adapter.data.permission?.[perm], caps.has(cap) ? 'allow' : 'deny', `permission.${perm}`);
    }
    assert.ok(adapter.body.includes(contract.body.trim()), 'o corpo do contrato não está no adaptador do OpenCode');
  });
}

// --- critério 1: descrições sem ordem de delegar sempre ----------------------------------------------

test('criterio 1: nenhuma description de contrato ou adaptador diz "PROACTIVELY", "MUST BE USED" ou "Automatically activated"', () => {
  assertAllAgentsPresent();
  const files = AGENT_DIRS.flatMap((dir) => mdIn(dir).map((f) => `${dir}/${f}`));
  const hits = files.flatMap((rel) => {
    const description = String(adapterOf(rel).data.description ?? '');
    return FORBIDDEN_PHRASES.filter((p) => description.includes(p)).map((p) => `${rel}: "${p}"`);
  });
  assert.deepEqual(hits, []);
});

// --- critério 6: sem model nem effort --------------------------------------------------------------

test('criterio 6: nenhum frontmatter em toolkit/agents, .claude/agents e .opencode/agents tem chave model ou effort', () => {
  assertAllAgentsPresent();
  const files = AGENT_DIRS.flatMap((dir) => mdIn(dir).map((f) => `${dir}/${f}`));
  const withKey = files.filter((rel) => /^\s*(model|effort)\s*:/m.test(adapterOf(rel).raw));
  assert.deepEqual(withKey, []);
});

test('criterio 6: o render recusa contrato com effort, com 2 e sem escrever', () => {
  const root = copyRepo();
  const file = path.join(root, 'toolkit', 'agents', 'test-author.md');
  writeFileSync(file, readFileSync(file, 'utf8').replace('\ncapacidades:', '\neffort: high\ncapacidades:'));
  const before = snapshot(root);
  for (const args of [[], ['--check']]) {
    const r = runRender(root, args);
    assert.equal(r.status, 2, `render ${args.join(' ')} aceitou effort no contrato:\n${r.out}`);
    assert.match(r.out, /effort/, r.out);
    assert.doesNotMatch(r.out, STACK_TRACE, r.out);
  }
  assert.deepEqual(changedPaths(before, snapshot(root)), [], 'o render escreveu com effort no contrato');
});
