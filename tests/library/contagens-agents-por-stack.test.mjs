// Critérios 6 e 7 da fatia D de docs/implemented/processo/k-toolkit-agents-por-stack.md (contagens e docs): os
// números de agents e de skills `opcional` conferidos contra o catálogo, nos contratos, nos adaptadores deste
// repositório e nos docs que os contam; e o pacote sem os itens que "ficam locais", sem item de licença não
// confirmada com conteúdo e sem item novo `padrao`. As conferências do critério 7 são funções sobre (catálogo,
// caminhos do pacote, servidores MCP), cada uma com um caso de controle envenenado: o repositório real já pode
// estar limpo, e um detector que nunca acusa passaria igual.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, lstatSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const at = (...p) => path.join(ROOT, ...p);

function readRequired(rel) {
  assert.ok(existsSync(at(rel)), `${rel} não existe`);
  return readFileSync(at(rel), 'utf8');
}

const catalog = () => JSON.parse(readRequired('toolkit/catalog.json'));

/** Estados com conteúdo no pacote (os outros, `candidato` e `rejeitado`, não têm). */
const CONTENT_STATES = new Set(['padrao', 'stack', 'opcional']);

/** Seção "Contagens e docs (fatia D)" e critério 6 da spec. */
const EXPECTED = { total: 21, padrao: 16, stack: 4, opcional: 1 };
// O par Paper entrou em 2026-12-16 (docs/in-progress/processo/k-toolkit-paper.md).
const OPCIONAL_SKILLS = ['accessibility', 'contract-first', 'docker-patterns', 'deployment-patterns', 'k-paper', 'k-paper-to-code'];

/** Os itens novos das tabelas "Agents (fatia B)" e "Skills (fatia C)", com o estado que a spec dá a cada um. */
const NEW_ITEMS = {
  'go-reviewer': 'stack',
  'react-reviewer': 'stack',
  'vue-reviewer': 'stack',
  'database-reviewer': 'stack',
  'rag-pipeline-reviewer': 'opcional',
  'k-postgres': 'stack',
  'postgres-patterns': 'stack',
  'database-migrations': 'stack',
  'contract-first': 'opcional',
  'docker-patterns': 'opcional',
  'deployment-patterns': 'opcional',
};

/** Seção "Perdas aceitas e itens que ficam locais": skills, agents e hooks, pelo nome inteiro. */
const LOCAL_IDS = [
  'dashboard-builder', 'backend-patterns', 'vite-patterns', 'hexagonal-architecture', 'click-path-audit',
  'legal-conformance', 'legal-compliance-reviewer', 'offline-data-pipeline', 'offline-data-reviewer',
  'e2e-deploy-healer', 'agent-harness-construction', 'agent-security-hardening', 'cost-aware-llm-pipeline',
  'session-bootstrap', 'frontend-ui-reminder', 'frontend-ui-lint', 'legal-doc-reminder',
];
/** `healthcare-*` (4) é prefixo. */
const LOCAL_PREFIXES = ['healthcare-'];
const LOCAL_MCP = ['chrome-devtools'];
/** Licença que o catálogo registra como não esclarecida. */
const UNCLEAR_LICENSE = /não confirmad|desconhecid|sem licen|unknown|unclear/i;

const agentsWithContract = (items) => items.filter((i) => i.tipo === 'agent' && CONTENT_STATES.has(i.estado));
const countBy = (items, key) => items.reduce((acc, i) => ({ ...acc, [i[key]]: (acc[i[key]] ?? 0) + 1 }), {});
const sorted = (xs) => [...xs].sort();

// --- critério 7: as conferências, como funções ------------------------------------------------------------

/** Um nome é local se é um dos ids da lista ou começa por um prefixo local. Compara nome inteiro, nunca trecho. */
const isLocalName = (name) => LOCAL_IDS.includes(name) || LOCAL_PREFIXES.some((p) => name.startsWith(p));

/** Itens do catálogo que levam conteúdo ao pacote e são locais (pelo id ou pelo nome de origem). */
function localCatalogHits(items) {
  return items
    .filter((i) => CONTENT_STATES.has(i.estado) || i.caminho || i.arquivo)
    .filter((i) => isLocalName(i.id) || (i.origem?.nomeOriginal && isLocalName(i.origem.nomeOriginal)))
    .map((i) => i.id);
}

/**
 * Caminhos do pacote que trazem item local: um segmento (sem extensão) com nome local, ou uma rule do MN
 * (`typescript/*`, `web/*`, `verification-*`) numa pasta `rules`. `verification.md` não é `verification-*`.
 */
function localPathHits(paths) {
  return paths.filter((rel) => {
    const segs = rel.split('/');
    if (segs.some((s) => isLocalName(s.replace(/\.[^.]+$/, '')))) return true;
    const r = segs.lastIndexOf('rules');
    if (r === -1) return false;
    const rest = segs.slice(r + 1);
    if (rest.length > 1 && (rest[0] === 'typescript' || rest[0] === 'web')) return true;
    return rest.some((s) => s.startsWith('verification-'));
  });
}

const localMcpHits = (servers) => Object.keys(servers ?? {}).filter((k) => LOCAL_MCP.includes(k));

/** Itens com conteúdo no pacote cuja licença falta ou está registrada como não esclarecida. */
function unclearLicenseHits(items) {
  return items
    .filter((i) => CONTENT_STATES.has(i.estado) || i.caminho || i.arquivo)
    .filter((i) => typeof i.licenca !== 'string' || i.licenca.trim() === '' || UNCLEAR_LICENSE.test(i.licenca))
    .map((i) => i.id);
}

/** Itens novos ausentes do catálogo ou com estado diferente do da spec (inclusive `padrao`). */
function newItemProblems(items) {
  return Object.entries(NEW_ITEMS).flatMap(([id, estado]) => {
    const item = items.find((i) => i.id === id);
    if (!item) return [`${id}: fora do catálogo`];
    if (item.estado === 'padrao') return [`${id}: padrao`];
    return item.estado === estado ? [] : [`${id}: estado ${item.estado}, a spec diz ${estado}`];
  });
}

/** Todo arquivo que o `files` do package.json leva, relativo à raiz, sem seguir links. */
function packagePaths() {
  const files = JSON.parse(readRequired('package.json')).files;
  assert.ok(Array.isArray(files) && files.length > 0, 'package.json sem files');
  const out = [];
  const walk = (rel) => {
    const st = lstatSync(at(rel));
    if (!st.isDirectory()) {
      out.push(rel);
      return;
    }
    for (const name of readdirSync(at(rel))) walk(path.posix.join(rel, name));
  };
  for (const entry of files) {
    const rel = entry.replace(/\/$/, '');
    assert.ok(existsSync(at(rel)), `entrada do files sem arquivo: ${entry}`);
    walk(rel);
  }
  return out;
}

// --- critério 7: controles (cada conferência acusa a entrada que deveria acusar) ----------------------------

test('criterio 7 (controle): a conferência do catálogo acusa item local com conteúdo, pelo id, pelo prefixo e pelo nome de origem', () => {
  const poisoned = [
    { id: 'vite-patterns', tipo: 'skill', estado: 'opcional', caminho: 'toolkit/opcional/vite-patterns' },
    { id: 'healthcare-lgpd', tipo: 'skill', estado: 'stack', caminho: 'toolkit/stack/healthcare-lgpd' },
    { id: 'k-backend', tipo: 'skill', estado: 'stack', origem: { nomeOriginal: 'backend-patterns' } },
    { id: 'legal-compliance-reviewer', tipo: 'agent', estado: 'opcional', caminho: 'toolkit/agents/legal-compliance-reviewer.md' },
    // Sem conteúdo no pacote: candidato não conta.
    { id: 'dashboard-builder', tipo: 'skill', estado: 'candidato' },
    // Citar um item local no texto não é trazê-lo.
    { id: 'contract-first', tipo: 'skill', estado: 'opcional', adaptacao: 'saem backend-patterns e frontend-patterns' },
  ];
  assert.deepEqual(sorted(localCatalogHits(poisoned)), sorted(['vite-patterns', 'healthcare-lgpd', 'k-backend', 'legal-compliance-reviewer']));
});

test('criterio 7 (controle): a conferência de caminhos acusa skill, agent, hook e rule locais, e não acusa verification.md', () => {
  const poisoned = [
    'toolkit/opcional/vite-patterns/SKILL.md',
    'toolkit/stack/healthcare-records/SKILL.md',
    'toolkit/agents/offline-data-reviewer.md',
    'scripts/hooks/session-bootstrap.mjs',
    'toolkit/rules/typescript/coding-style.md',
    'toolkit/rules/web/a11y.md',
    'toolkit/rules/verification-before-commit.md',
  ];
  const clean = [
    'toolkit/rules/verification.md',
    'toolkit/rules/web.md',
    'toolkit/opcional/contract-first/SKILL.md',
    'scripts/hooks/guard-shell.mjs',
    '.agents/skills/k-api/SKILL.md',
  ];
  assert.deepEqual(sorted(localPathHits([...poisoned, ...clean])), sorted(poisoned));
});

test('criterio 7 (controle): as conferências de MCP, de licença e de itens novos acusam a entrada envenenada', () => {
  assert.deepEqual(localMcpHits({ context7: {}, 'chrome-devtools': {} }), ['chrome-devtools']);
  assert.deepEqual(
    sorted(unclearLicenseHits([
      { id: 'a', tipo: 'skill', estado: 'opcional', licenca: 'não confirmada (o conteúdo é CC-BY-4.0 só às vezes)' },
      { id: 'b', tipo: 'skill', estado: 'stack' },
      { id: 'c', tipo: 'skill', estado: 'candidato', licenca: 'não confirmada' },
      { id: 'd', tipo: 'skill', estado: 'padrao', licenca: 'MIT' },
    ])),
    ['a', 'b'],
  );
  const items = Object.entries(NEW_ITEMS).map(([id, estado]) => ({ id, estado }));
  assert.deepEqual(newItemProblems(items), [], 'controle: o catálogo da spec deveria passar');
  const padrao = items.map((i) => (i.id === 'docker-patterns' ? { ...i, estado: 'padrao' } : i));
  assert.deepEqual(newItemProblems(padrao), ['docker-patterns: padrao']);
  assert.deepEqual(newItemProblems(items.filter((i) => i.id !== 'k-postgres')), ['k-postgres: fora do catálogo']);
});

// --- critério 7: o repositório ---------------------------------------------------------------------------

test('criterio 7: nenhum item que fica local está no catálogo com conteúdo', () => {
  assert.deepEqual(localCatalogHits(catalog()), []);
});

test('criterio 7: nenhum arquivo do pacote (files do package.json) traz skill, agent, hook ou rule que fica local', () => {
  const paths = packagePaths();
  assert.ok(paths.some((p) => p.startsWith('toolkit/agents/')), 'controle: a lista do pacote não leva toolkit/agents');
  assert.deepEqual(localPathHits(paths), []);
});

test('criterio 7: o toolkit/mcp.json do pacote não declara o MCP chrome-devtools', () => {
  const servers = JSON.parse(readRequired('toolkit/mcp.json')).servers;
  assert.ok(servers && Object.keys(servers).length > 0, 'controle: toolkit/mcp.json sem servers');
  assert.deepEqual(localMcpHits(servers), []);
});

test('criterio 7: todo item com conteúdo no pacote tem licença registrada e esclarecida', () => {
  assert.deepEqual(unclearLicenseHits(catalog()), []);
});

test('criterio 7: os 11 itens novos estão no catálogo, nenhum é padrao, cada um com o estado da spec', () => {
  assert.deepEqual(newItemProblems(catalog()), []);
});

// --- critério 6: o catálogo, os contratos e os adaptadores -------------------------------------------------

test('criterio 6: o catálogo tem 21 agents com contrato, 16 padrao, 4 stack e 1 opcional', () => {
  const agents = agentsWithContract(catalog());
  const byState = countBy(agents, 'estado');
  assert.deepEqual(
    { total: agents.length, padrao: byState.padrao ?? 0, stack: byState.stack ?? 0, opcional: byState.opcional ?? 0 },
    EXPECTED,
  );
});

test('criterio 6: o catálogo tem exatamente 6 skills opcional: accessibility, as 3 da fatia C e o par Paper', () => {
  const ids = catalog().filter((i) => i.tipo === 'skill' && i.estado === 'opcional').map((i) => i.id);
  assert.deepEqual(sorted(ids), sorted(OPCIONAL_SKILLS));
});

test('criterio 6: toolkit/agents tem um contrato por agent do catálogo com conteúdo, e só eles', () => {
  const contracts = readdirSync(at('toolkit/agents')).filter((f) => f.endsWith('.md') && f !== 'README.md').map((f) => f.slice(0, -3));
  assert.deepEqual(sorted(contracts), sorted(agentsWithContract(catalog()).map((i) => i.id)));
  assert.equal(contracts.length, EXPECTED.total);
});

for (const [dir, ext] of [['.claude/agents', '.md'], ['.opencode/agents', '.md'], ['.codex/agents', '.toml']]) {
  test(`criterio 6: ${dir} tem os 21 adaptadores, um por contrato`, () => {
    assert.ok(existsSync(at(dir)), `${dir} não existe`);
    const ids = readdirSync(at(dir)).filter((f) => f.endsWith(ext)).map((f) => f.slice(0, -ext.length));
    assert.deepEqual(sorted(ids), sorted(agentsWithContract(catalog()).map((i) => i.id)));
  });
}

// --- critério 6: os docs que contam --------------------------------------------------------------------

/**
 * Totais de agents ditos num trecho: o número antes de "agents", "contratos", "papéis" ou "são gerados". Um
 * número qualificado por um estado logo depois ("16 agents `padrao`", "4 agents `stack`") é uma parte, não o
 * total, e fica fora.
 */
function agentTotals(passage) {
  const flat = passage.replace(/\s+/g, ' ');
  const re = /\b(\d+) (?:agents|contratos|papéis|são gerados)\b(?! ?`?(?:padrao|stack|opcional))/g;
  return [...flat.matchAll(re)].map((m) => Number(m[1]));
}

/** O primeiro parágrafo depois do título `heading` (linha exata). */
function firstParagraphAfter(text, heading) {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const start = lines.indexOf(heading);
  assert.ok(start !== -1, `título "${heading}" não encontrado`);
  const body = [];
  for (const line of lines.slice(start + 1)) {
    if (line.trim() === '') {
      if (body.length) break;
      continue;
    }
    body.push(line);
  }
  return body.join('\n');
}

test('criterio 6 (controle): a leitura de totais pega o total e ignora a parte padrao', () => {
  assert.deepEqual(agentTotals('Os 16 são gerados de `toolkit/agents/`'), [16]);
  assert.deepEqual(agentTotals('Os 21 agents de `toolkit/agents/` são gerados: 16 `padrao`, 4 `stack`'), [21]);
  assert.deepEqual(agentTotals('os 16 agents `padrao` e os 5 por stack'), []);
  assert.deepEqual(agentTotals('21 agents: 16 `padrao`, 4 agents `stack` e 1 agents `opcional`'), [21]);
  assert.deepEqual(agentTotals('Gera de `toolkit/` os 21\n agents (Claude, OpenCode e Codex)'), [21]);
});

test('criterio 6: .claude/README.md, seção Agents, diz que o render gera os 21 contratos de toolkit/agents', () => {
  const passage = firstParagraphAfter(readRequired('.claude/README.md'), '## Agents');
  const totals = agentTotals(passage);
  assert.ok(totals.length > 0, `a seção Agents não diz quantos agents o render gera:\n${passage}`);
  assert.deepEqual(totals.filter((n) => n !== EXPECTED.total), [], `total diferente de ${EXPECTED.total}:\n${passage}`);
});

test('criterio 6: .claude/README.md, linha do render.mjs na tabela de scripts, conta os 21 agents gerados', () => {
  const row = readRequired('.claude/README.md').split('\n').find((l) => /^\|\s*`render\/render\.mjs`/.test(l));
  assert.ok(row, 'linha do render/render.mjs não encontrada');
  const totals = agentTotals(row);
  assert.ok(totals.length > 0, `a linha do render não conta os agents:\n${row}`);
  assert.deepEqual(totals.filter((n) => n !== EXPECTED.total), [], `total diferente de ${EXPECTED.total}:\n${row}`);
});

test('criterio 6: toolkit/compatibility.md, seção Agents por harness, conta os 21 agents de toolkit/agents', () => {
  const passage = firstParagraphAfter(readRequired('toolkit/compatibility.md'), '## Agents por harness');
  const totals = agentTotals(passage);
  assert.ok(totals.length > 0, `a seção não diz quantos agents são gerados:\n${passage}`);
  assert.deepEqual(totals.filter((n) => n !== EXPECTED.total), [], `total diferente de ${EXPECTED.total}:\n${passage}`);
});

test('criterio 6: no README.md, a linha do init lista as entradas do --with que a spec dá e só ids que o --with aceita', () => {
  const row = readRequired('README.md').split('\n').find((l) => /^\|\s*`init`\s*\|/.test(l));
  assert.ok(row, 'linha do init não encontrada no README.md');
  const items = catalog();
  const cited = [...row.matchAll(/`([^`]+)`/g)].map((m) => m[1]).filter((t) => items.some((i) => i.id === t));
  // Aceitos pelo --with (seção "Modelo do catálogo"): skill stack ou opcional, e agent opcional.
  const accepted = new Set(items
    .filter((i) => (i.tipo === 'skill' && (i.estado === 'stack' || i.estado === 'opcional')) || (i.tipo === 'agent' && i.estado === 'opcional'))
    .map((i) => i.id));
  // Os comandos da tabela "Resultado da instalação" e as skills opcional.
  const required = ['k-go', 'k-react', 'k-vue', 'k-postgres', 'rag-pipeline-reviewer', ...OPCIONAL_SKILLS];
  assert.deepEqual(required.filter((id) => !cited.includes(id)), [], `ids que a linha do init não cita:\n${row}`);
  assert.deepEqual(cited.filter((id) => !accepted.has(id)), [], `ids citados que o --with não aceita:\n${row}`);
});
