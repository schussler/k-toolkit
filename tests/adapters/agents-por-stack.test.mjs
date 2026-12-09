// Critério 5 e o porte mínimo da fatia B de docs/in-progress/processo/k-toolkit-agents-por-stack.md (agents): os
// cinco revisores novos com contrato em toolkit/agents/, item do catálogo com estado e stack da tabela, licença,
// origem e adaptação, e adaptadores Claude, OpenCode e Codex iguais ao render, sem modelo nem esforço. O render só
// roda em cópias do repositório. Um teste por agent, para a falha nomear qual deles falta.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { getStaticTOMLValue, parseTOML } from 'toml-eslint-parser';
import {
  at, cleanupTemp, copyRepo, enabledCapabilities, frontmatter, readRaw, readRequired, runRender,
} from './helpers.mjs';

after(cleanupTemp);

const ECC_REF_PREFIX = '76aaa77';

/** A tabela "Agents (fatia B)" da spec; `aponta` são os equivalentes que o porte põe no lugar das citações. */
const NEW_AGENTS = [
  { id: 'go-reviewer', estado: 'stack', stack: 'k-go', aponta: ['k-go'] },
  { id: 'react-reviewer', estado: 'stack', stack: 'k-react', aponta: ['k-react', 'k-react-test'] },
  { id: 'vue-reviewer', estado: 'stack', stack: 'k-vue', aponta: ['k-vue'] },
  { id: 'database-reviewer', estado: 'stack', stack: 'k-postgres', aponta: [] },
  { id: 'rag-pipeline-reviewer', estado: 'opcional', stack: undefined, aponta: [] },
];

/** Citações do upstream a itens que o toolkit não tem (seção "Comportamento atual e evidências"). */
const MISSING_ITEMS = ['golang-patterns', 'react-patterns', 'react-testing', 'vue-patterns', 'rules/react/', 'rules/vue/'];
/** Comando `/x-review` do upstream: barra no começo da palavra, não no meio de um caminho. */
const REVIEW_COMMAND = /(^|[\s`(*"'])\/[a-z][a-z-]*-review\b/m;

const contractRel = (id) => `toolkit/agents/${id}.md`;
const adapterRels = (id) => ({
  claude: `.claude/agents/${id}.md`,
  opencode: `.opencode/agents/${id}.md`,
  codex: `.codex/agents/${id}.toml`,
});

function tomlOf(text, label) {
  try {
    return getStaticTOMLValue(parseTOML(text));
  } catch (err) {
    assert.fail(`${label} não é TOML válido: ${err.message}`);
  }
}

const contract = (id) => frontmatter(readRequired(contractRel(id)), contractRel(id));
const catalog = () => JSON.parse(readRequired('toolkit/catalog.json'));

for (const agent of NEW_AGENTS) {
  const { id } = agent;
  const CONTRACT = contractRel(id);
  const { claude: CLAUDE, opencode: OPENCODE, codex: CODEX } = adapterRels(id);
  const ADAPTERS = [CLAUDE, OPENCODE, CODEX];

  // --- exceções: o que o porte tira -----------------------------------------------------------------------

  test(`criterio 5: nem o contrato nem os três adaptadores do ${id} fixam model ou effort, e o contrato não traz tools`, () => {
    const contractRaw = contract(id).raw;
    const pinned = [];
    if (/^\s*tools\s*:/m.test(contractRaw)) pinned.push(`${CONTRACT}: tools`);
    for (const rel of [CONTRACT, CLAUDE, OPENCODE]) {
      if (/^\s*(model|effort)\s*:/m.test(frontmatter(readRequired(rel), rel).raw)) pinned.push(rel);
    }
    const codex = tomlOf(readRequired(CODEX), CODEX);
    const codexPinned = Object.keys(codex).filter((k) => /model|effort|reasoning/i.test(k));
    if (codexPinned.length) pinned.push(`${CODEX}: ${codexPinned.join(', ')}`);
    assert.deepEqual(pinned, []);
  });

  test(`fatia B: a description do ${id} diz quando usar, sem o "MUST BE USED" do upstream`, () => {
    const descriptions = [
      [CONTRACT, contract(id).data.description],
      [CLAUDE, frontmatter(readRequired(CLAUDE), CLAUDE).data.description],
      [OPENCODE, frontmatter(readRequired(OPENCODE), OPENCODE).data.description],
      [CODEX, tomlOf(readRequired(CODEX), CODEX).description],
    ];
    const hits = descriptions.flatMap(([rel, d]) => {
      assert.ok(typeof d === 'string' && d.trim().length > 0, `${rel} sem description`);
      return /MUST BE USED/i.test(d) ? [rel] : [];
    });
    assert.deepEqual(hits, []);
  });

  test(`fatia B: o corpo do ${id} não cita item que o toolkit não tem nem comando /x-review${agent.aponta.length ? `, e aponta para ${agent.aponta.join(' e ')}` : ''}`, () => {
    const { body } = contract(id);
    assert.ok(body.trim().length > 0, `${CONTRACT} sem corpo de instruções`);
    const missingPointers = agent.aponta.filter((eq) => !new RegExp(`(^|[^a-z0-9-])${eq}([^a-z0-9-]|$)`, 'm').test(body));
    assert.deepEqual(missingPointers, [], `${CONTRACT} não aponta para o equivalente do toolkit`);
    const hits = MISSING_ITEMS.filter((s) => body.includes(s));
    const cmd = body.match(REVIEW_COMMAND);
    if (cmd) hits.push(cmd[0].trim());
    assert.deepEqual(hits, [], `${CONTRACT} ainda cita itens fora do toolkit`);
  });

  // --- contrato e catálogo -------------------------------------------------------------------------------

  test(`criterio 5: o contrato ${CONTRACT} tem name, description, corpo e as capacidades ler e shell`, () => {
    const { data, body } = contract(id);
    assert.equal(data.name, id);
    assert.ok(typeof data.description === 'string' && data.description.trim().length > 0, 'contrato sem description');
    assert.ok(body.trim().length > 0, 'contrato sem corpo de instruções');
    const caps = enabledCapabilities(data.capacidades, id);
    assert.ok(caps.has('ler'), 'o contrato não liga a capacidade ler');
    assert.ok(caps.has('shell'), 'o contrato não liga a capacidade shell');
  });

  test(`criterio 5: o catálogo registra o ${id} como agent ${agent.estado}${agent.stack ? ` da stack ${agent.stack}` : ', sem stack'}, de origem ECC ${ECC_REF_PREFIX}, com licenca e adaptacao`, () => {
    const items = catalog().filter((i) => i.id === id);
    assert.equal(items.length, 1, `itens com id ${id} no catálogo: ${items.length}`);
    const [item] = items;
    assert.equal(item.tipo, 'agent');
    assert.equal(item.estado, agent.estado);
    assert.notEqual(item.estado, 'padrao');
    if (agent.stack) assert.equal(item.stack, agent.stack);
    else assert.equal(Object.hasOwn(item, 'stack'), false, `agent opcional ${id} com campo stack: ${JSON.stringify(item.stack)}`);
    assert.equal(item.caminho, CONTRACT);
    assert.match(String(item.origem?.fonte ?? ''), /ECC/, `origem.fonte ${item.origem?.fonte} não é o ECC`);
    assert.equal(item.origem?.caminho, `agents/${id}.md`);
    assert.ok(String(item.origem?.ref ?? '').startsWith(ECC_REF_PREFIX), `origem.ref ${item.origem?.ref} não é a ${ECC_REF_PREFIX}`);
    assert.equal(item.licenca, 'MIT');
    assert.ok(typeof item.adaptacao === 'string' && item.adaptacao.trim().length > 0, `${id} sem adaptacao`);
  });

  // --- adaptadores iguais ao render ----------------------------------------------------------------------

  test(`criterio 5: os três adaptadores do ${id} apagados de uma cópia voltam do render iguais, byte a byte, aos versionados`, () => {
    const missing = ADAPTERS.filter((rel) => !existsSync(at(rel)));
    assert.deepEqual(missing, [], 'adaptadores versionados ausentes');
    const root = copyRepo();
    for (const rel of ADAPTERS) rmSync(path.join(root, rel));

    const r = runRender(root);

    assert.equal(r.status, 0, r.out);
    const differ = ADAPTERS.filter((rel) => !existsSync(path.join(root, rel)) || readRaw(root, rel) !== readFileSync(at(rel), 'utf8'));
    assert.deepEqual(differ, [], 'adaptadores que diferem da saída do render');
    assert.equal(runRender(root, ['--check']).status, 0, 'o --check acusou deriva logo depois do render');
  });

  test(`criterio 5: cada adaptador do ${id} leva o corpo do contrato`, () => {
    const body = contract(id).body.trim();
    const problems = [];
    for (const rel of [CLAUDE, OPENCODE]) {
      if (!frontmatter(readRequired(rel), rel).body.includes(body)) problems.push(rel);
    }
    const codex = tomlOf(readRequired(CODEX), CODEX);
    if (codex.name !== id) problems.push(`${CODEX}: name ${JSON.stringify(codex.name)}`);
    if (typeof codex.developer_instructions !== 'string' || !codex.developer_instructions.includes(body)) problems.push(CODEX);
    assert.deepEqual(problems, []);
  });
}
