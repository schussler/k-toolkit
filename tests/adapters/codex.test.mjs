// Critério 4 de docs/in-progress/processo/k-toolkit-codex.md (fatia "2 — Adaptadores e lifecycle"), mais as
// partes estáticas dos critérios 2 e 6 que vivem nos adaptadores: os 21 papéis em `.codex/agents/*.toml` gerados
// de `toolkit/agents/`, o `.codex/config.toml` traduzido de `toolkit/mcp.json`, o `--check` com deriva e órfão, e
// o `acceptance-verifier` sem edição por instrução. O render só roda em cópias do repositório (helpers.mjs); o
// repositório real só é lido.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { getStaticTOMLValue, parseTOML } from 'toml-eslint-parser';
import {
  AGENTS, at, changedPaths, cleanupTemp, copyRepo, enabledCapabilities, frontmatter, readRaw, readRequired, runRender,
  snapshot,
} from './helpers.mjs';

after(cleanupTemp);

const STACK_TRACE = /^\s+at .+:\d+:\d+\)?$/m;
const AGENT_DIR = '.codex/agents';
const CONFIG = '.codex/config.toml';
const agentOf = (role) => `${AGENT_DIR}/${role}.toml`;
const CODEX_FILES = [...AGENTS.map(agentOf), CONFIG];

/** Objeto do TOML, ou falha dizendo qual arquivo não é TOML válido. */
function tomlOf(text, label) {
  try {
    return getStaticTOMLValue(parseTOML(text));
  } catch (err) {
    assert.fail(`${label} não é TOML válido: ${err.message}`);
  }
}

const configOf = (root = null) => tomlOf(root === null ? readRequired(CONFIG) : readRaw(root, CONFIG), CONFIG);

/** Os arquivos Codex existem no repositório: sem isso, um "nenhum problema" passaria no vazio. */
function assertCodexFiles() {
  const missing = CODEX_FILES.filter((rel) => !existsSync(at(rel)));
  assert.deepEqual(missing, [], 'arquivos Codex que o render ainda não produz');
}

const sources = () => JSON.parse(readRequired('toolkit/mcp.json')).servers;

// --- caminhos de exceção: deriva e órfão ------------------------------------------------------------

test('criterio 4: controle — --check numa cópia intocada sai com 0, com os 21 agents Codex e o config.toml presentes, e não escreve', () => {
  const root = copyRepo();
  assertCodexFiles();
  const before = snapshot(root);
  const r = runRender(root, ['--check']);
  assert.equal(r.status, 0, r.out);
  assert.deepEqual(changedPaths(before, snapshot(root)), [], '--check escreveu na árvore');
});

test('criterio 4: --check acusa um agent Codex editado à mão, lista o arquivo, não escreve e não quebra', () => {
  const root = copyRepo();
  const rel = agentOf('test-author');
  assert.ok(existsSync(path.join(root, rel)), `${rel} não existe: o render ainda não produz Codex`);
  assert.equal(runRender(root, ['--check']).status, 0, 'controle: a cópia intocada já devia passar no --check');
  writeFileSync(path.join(root, rel), `${readRaw(root, rel)}\n# editado à mão\n`);
  const edited = snapshot(root);

  const r = runRender(root, ['--check']);

  assert.notEqual(r.status, 0, 'o --check aceitou o agent Codex editado à mão');
  assert.equal(r.status === null, false, `o --check não terminou: ${r.error}`);
  assert.ok(r.out.includes(rel), `não lista ${rel}:\n${r.out}`);
  assert.doesNotMatch(r.out, STACK_TRACE, `o --check quebrou em vez de recusar:\n${r.out}`);
  assert.deepEqual(changedPaths(edited, snapshot(root)), [], '--check escreveu na árvore (desfez a edição?)');
});

test('criterio 4: --check acusa o .codex/config.toml editado à mão, lista o arquivo e não escreve', () => {
  const root = copyRepo();
  assert.ok(existsSync(path.join(root, CONFIG)), `${CONFIG} não existe: o render ainda não produz Codex`);
  assert.equal(runRender(root, ['--check']).status, 0, 'controle: a cópia intocada já devia passar no --check');
  writeFileSync(path.join(root, CONFIG), `${readRaw(root, CONFIG)}\n# editado à mão\n`);
  const edited = snapshot(root);

  const r = runRender(root, ['--check']);

  assert.notEqual(r.status, 0, 'o --check aceitou o .codex/config.toml editado à mão');
  assert.equal(r.status === null, false, `o --check não terminou: ${r.error}`);
  assert.ok(r.out.includes(CONFIG), `não lista ${CONFIG}:\n${r.out}`);
  assert.doesNotMatch(r.out, STACK_TRACE, `o --check quebrou em vez de recusar:\n${r.out}`);
  assert.deepEqual(changedPaths(edited, snapshot(root)), [], '--check escreveu na árvore');
});

test('criterio 4: contrato do papel editado sem rodar o render faz o --check acusar o agent Codex dele', () => {
  const root = copyRepo();
  const contract = path.join(root, 'toolkit', 'agents', 'test-author.md');
  assert.ok(existsSync(contract), 'toolkit/agents/test-author.md não existe');
  writeFileSync(contract, `${readRaw(root, 'toolkit/agents/test-author.md')}\nInstrução nova no contrato.\n`);

  const r = runRender(root, ['--check']);

  assert.notEqual(r.status, 0, 'o --check não viu o contrato mudado');
  assert.ok(r.out.includes(agentOf('test-author')), `não lista ${agentOf('test-author')}:\n${r.out}`);
  assert.doesNotMatch(r.out, STACK_TRACE, `o --check quebrou em vez de recusar:\n${r.out}`);
});

test('criterio 4: --check acusa o agent Codex gerado cujo papel saiu de toolkit/agents/, e o render o remove sem tocar no agent manual', () => {
  const root = copyRepo();
  assertCodexFiles();
  const orphan = path.join(root, agentOf('test-author'));
  const contract = path.join(root, 'toolkit', 'agents', 'test-author.md');
  const manual = path.join(root, AGENT_DIR, 'agent-do-projeto.toml');
  // O agent manual vive na mesma pasta e não tem o marcador de geração: o render nunca o apaga.
  assert.ok(existsSync(orphan) && existsSync(contract), 'fixture: o agent gerado ou o contrato de test-author não existe');
  writeFileSync(manual, 'name = "agent-do-projeto"\ndescription = "feito à mão no projeto"\ndeveloper_instructions = "Corpo do projeto."\n');
  const manualBefore = readRaw(root, `${AGENT_DIR}/agent-do-projeto.toml`);
  rmSync(contract);

  const check = runRender(root, ['--check']);
  assert.equal(check.status, 1, check.out);
  assert.ok(check.out.includes(agentOf('test-author')), `órfão ${agentOf('test-author')} não acusado:\n${check.out}`);
  assert.ok(!check.out.includes('agent-do-projeto'), `acusou agent feito à mão:\n${check.out}`);

  const r = runRender(root);
  assert.equal(r.status, 0, r.out);
  assert.ok(!existsSync(path.join(root, agentOf('test-author'))), 'órfão Codex ficou');
  assert.equal(readRaw(root, `${AGENT_DIR}/agent-do-projeto.toml`), manualBefore, 'agent feito à mão mudou');
  assert.equal(runRender(root, ['--check']).status, 0);
});

// --- critério 4: render determinístico e restauração -------------------------------------------------

test('criterio 4: os 21 agents Codex e o .codex/config.toml apagados voltam do render iguais, byte a byte, aos versionados', () => {
  const root = copyRepo();
  assertCodexFiles();
  for (const rel of CODEX_FILES) rmSync(path.join(root, rel));

  const r = runRender(root);

  assert.equal(r.status, 0, r.out);
  const differ = CODEX_FILES.filter((rel) => !existsSync(path.join(root, rel)) || readRaw(root, rel) !== readRequired(rel));
  assert.deepEqual(differ, [], 'arquivos Codex que diferem da saída do render');
});

test('criterio 4: o render rodado duas vezes, com fuso e locale diferentes, não muda nenhum byte dos arquivos Codex', () => {
  const root = copyRepo();
  assertCodexFiles();
  for (const rel of CODEX_FILES) rmSync(path.join(root, rel));

  const first = runRender(root, [], { TZ: 'UTC', LANG: 'pt_BR.UTF-8', LC_ALL: 'pt_BR.UTF-8' });
  assert.equal(first.status, 0, first.out);
  const once = snapshot(root);
  for (const rel of CODEX_FILES) assert.ok(once.has(rel), `o render não escreveu ${rel}`);

  const second = runRender(root, [], { TZ: 'Pacific/Kiritimati', LANG: 'C', LC_ALL: 'C' });
  assert.equal(second.status, 0, second.out);
  assert.deepEqual(changedPaths(once, snapshot(root)), []);
});

// --- critério 4: os 21 papéis ------------------------------------------------------------------------

test('criterio 4: os 21 papéis Codex têm name, description e developer_instructions do contrato, sem modelo nem esforço', () => {
  assert.ok(existsSync(at(AGENT_DIR)), `${AGENT_DIR}/ não existe`);
  const files = readdirSync(at(AGENT_DIR)).filter((f) => f.endsWith('.toml')).map((f) => f.slice(0, -'.toml'.length)).sort();
  assert.deepEqual(files, [...AGENTS].sort(), 'conjunto de papéis Codex difere dos 21');

  const problems = [];
  for (const role of AGENTS) {
    const rel = agentOf(role);
    const contractRel = `toolkit/agents/${role}.md`;
    const contract = frontmatter(readRequired(contractRel), contractRel);
    const data = tomlOf(readRequired(rel), rel);
    if (data.name !== role) problems.push(`${rel}: name ${JSON.stringify(data.name)} ≠ ${role}`);
    if (data.description !== contract.data.description) problems.push(`${rel}: description difere do contrato`);
    if (typeof data.developer_instructions !== 'string' || !data.developer_instructions.includes(contract.body.trim())) {
      problems.push(`${rel}: developer_instructions sem o corpo do contrato`);
    }
    const pinned = Object.keys(data).filter((k) => /model|effort|reasoning/i.test(k));
    if (pinned.length) problems.push(`${rel}: campo de modelo/esforço fixado (${pinned.join(', ')})`);
  }
  assert.deepEqual(problems, []);
});

// --- critério 4: MCP ---------------------------------------------------------------------------------

test('criterio 4: o .codex/config.toml traz os MCPs de toolkit/mcp.json com versão exata, Playwright isolado e a ferramenta negada', () => {
  const data = configOf();
  const servers = data.mcp_servers;
  assert.ok(servers && typeof servers === 'object', '.codex/config.toml sem mcp_servers');

  const problems = [];
  for (const [name, source] of Object.entries(sources())) {
    const server = servers[name];
    if (!server) {
      problems.push(`mcp_servers.${name} ausente`);
      continue;
    }
    if (server.command !== 'pnpm') problems.push(`mcp_servers.${name}: command ${JSON.stringify(server.command)} ≠ pnpm`);
    const args = Array.isArray(server.args) ? server.args : [];
    const pin = `${source.package}@${source.version}`;
    if (args[0] !== 'dlx') problems.push(`mcp_servers.${name}: args sem dlx`);
    if (args.includes('-y')) problems.push(`mcp_servers.${name}: args ainda têm -y`);
    if (!args.includes(pin)) problems.push(`mcp_servers.${name}: args sem a versão exata ${pin}`);
    if (source.args.includes('--isolated') && !args.includes('--isolated')) problems.push(`mcp_servers.${name}: args sem --isolated`);
    if (source.args.includes('--headless') && !args.includes('--headless')) problems.push(`mcp_servers.${name}: args sem --headless`);
    for (const tool of source.deny) {
      if (!Array.isArray(server.disabled_tools) || !server.disabled_tools.includes(tool)) {
        problems.push(`mcp_servers.${name}: disabled_tools sem ${tool}`);
      }
    }
  }
  assert.deepEqual(problems, []);
  const pinnedKeys = Object.keys(data).filter((k) => /model|effort|reasoning/i.test(k));
  assert.deepEqual(pinnedKeys, [], `.codex/config.toml fixa modelo ou esforço (${pinnedKeys.join(', ')})`);
  const raw = readRequired(CONFIG);
  assert.doesNotMatch(raw, /@latest\b/, '.codex/config.toml cita latest');
  assert.doesNotMatch(raw, /(context7-mcp|playwright\/mcp)@[\^~*<>=]/, '.codex/config.toml tem faixa de versão');
});

test('criterio 4: trocar a versão em toolkit/mcp.json e renderizar muda o .codex/config.toml (fonte única)', () => {
  const root = copyRepo();
  const source = path.join(root, 'toolkit', 'mcp.json');
  assert.ok(existsSync(source), 'toolkit/mcp.json não existe');
  const versions = Object.values(sources());
  const raw = readRaw(root, 'toolkit/mcp.json');
  const next = [['0.0.999', versions.find((s) => s.package === '@playwright/mcp')],
    ['9.9.999', versions.find((s) => s.package === '@upstash/context7-mcp')]];
  let edited = raw;
  for (const [version, s] of next) {
    assert.ok(s, `fixture: toolkit/mcp.json sem ${s?.package}`);
    edited = edited.replaceAll(s.version, version);
  }
  writeFileSync(source, edited);

  const r = runRender(root);

  assert.equal(r.status, 0, r.out);
  assert.ok(existsSync(path.join(root, CONFIG)), `o render não escreveu ${CONFIG}`);
  const out = readRaw(root, CONFIG);
  for (const [version, s] of next) {
    assert.ok(out.includes(`${s.package}@${version}`), `${CONFIG} não seguiu a versão de ${s.package}`);
    assert.ok(!out.includes(`${s.package}@${s.version}`), `${CONFIG} ainda tem a versão antiga de ${s.package}`);
  }
});

// --- critério 6 (parte estática): o verificador não edita ---------------------------------------------

test('criterio 6 (parte estática): o acceptance-verifier Codex recebe por instrução a proibição de editar', () => {
  const role = 'acceptance-verifier';
  const rel = agentOf(role);
  assert.ok(existsSync(at(rel)), `${rel} não existe: o render ainda não produz Codex`);
  const contractRel = `toolkit/agents/${role}.md`;
  const caps = enabledCapabilities(frontmatter(readRequired(contractRel), contractRel).data.capacidades, role);
  assert.equal(caps.has('editar'), false, 'controle: o contrato do verificador passou a ligar editar');

  const data = tomlOf(readRequired(rel), rel);
  const text = typeof data.developer_instructions === 'string' ? data.developer_instructions : '';
  assert.match(text, /\b(não|nunca)\b[^\n]*\b(edit|alter|modific|cri)\w*/i,
    `${rel}: developer_instructions não proíbe editar:\n${text}`);
});
