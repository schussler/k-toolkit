// Critérios 6 e 7 de docs/implemented/processo/k-toolkit-revisores-e-portoes.md (fatia C — `typescript-reviewer`):
// o agent padrão com contrato, item do catálogo e adaptadores Claude, OpenCode e Codex iguais ao render, sem
// modelo nem esforço; as contagens de agents nos textos; a regra code-review nomeando o revisor. O conjunto dos 16
// papéis nos testes já existentes vem de AGENTS (helpers.mjs). O render só roda em cópias do repositório.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { getStaticTOMLValue, parseTOML } from 'toml-eslint-parser';
import {
  at, cleanupTemp, copyRepo, enabledCapabilities, frontmatter, readRaw, readRequired, runRender,
} from './helpers.mjs';

after(cleanupTemp);

const ROLE = 'typescript-reviewer';
const CONTRACT = `toolkit/agents/${ROLE}.md`;
const CLAUDE = `.claude/agents/${ROLE}.md`;
const OPENCODE = `.opencode/agents/${ROLE}.md`;
const CODEX = `.codex/agents/${ROLE}.toml`;
const ADAPTERS = [CLAUDE, OPENCODE, CODEX];
const ECC_REF_PREFIX = '76aaa77';
const FORBIDDEN_PHRASES = ['PROACTIVELY', 'MUST BE USED', 'Automatically activated'];

function tomlOf(text, label) {
  try {
    return getStaticTOMLValue(parseTOML(text));
  } catch (err) {
    assert.fail(`${label} não é TOML válido: ${err.message}`);
  }
}

const contract = () => frontmatter(readRequired(CONTRACT), CONTRACT);

// --- critério 6: exceções — o que não pode estar lá -----------------------------------------------------

test('criterio 6: nem o contrato nem os três adaptadores do typescript-reviewer fixam model ou effort', () => {
  const pinned = [];
  for (const rel of [CONTRACT, CLAUDE, OPENCODE]) {
    if (/^\s*(model|effort)\s*:/m.test(frontmatter(readRequired(rel), rel).raw)) pinned.push(rel);
  }
  const codex = tomlOf(readRequired(CODEX), CODEX);
  const codexPinned = Object.keys(codex).filter((k) => /model|effort|reasoning/i.test(k));
  if (codexPinned.length) pinned.push(`${CODEX}: ${codexPinned.join(', ')}`);
  assert.deepEqual(pinned, []);
});

test('criterio 6: a description do typescript-reviewer não traz a ordem de delegar sempre do upstream', () => {
  const descriptions = [
    [CONTRACT, contract().data.description],
    [CLAUDE, frontmatter(readRequired(CLAUDE), CLAUDE).data.description],
    [OPENCODE, frontmatter(readRequired(OPENCODE), OPENCODE).data.description],
    [CODEX, tomlOf(readRequired(CODEX), CODEX).description],
  ];
  const hits = descriptions.flatMap(([rel, d]) => {
    assert.ok(typeof d === 'string' && d.trim().length > 0, `${rel} sem description`);
    return FORBIDDEN_PHRASES.filter((p) => d.includes(p)).map((p) => `${rel}: "${p}"`);
  });
  assert.deepEqual(hits, []);
});

// --- critério 6: contrato e catálogo ----------------------------------------------------------------------

test('criterio 6: o contrato toolkit/agents/typescript-reviewer.md tem name, description, corpo e as capacidades ler e shell', () => {
  const { data, body } = contract();
  assert.equal(data.name, ROLE);
  assert.ok(typeof data.description === 'string' && data.description.trim().length > 0, 'contrato sem description');
  assert.ok(body.trim().length > 0, 'contrato sem corpo de instruções');
  const caps = enabledCapabilities(data.capacidades, ROLE);
  assert.ok(caps.has('ler'), 'o contrato não liga a capacidade ler');
  assert.ok(caps.has('shell'), 'o contrato não liga a capacidade shell (tsc e lint)');
});

test('criterio 6: o catálogo registra o typescript-reviewer como agent padrao, de origem ECC 76aaa77, MIT', () => {
  const catalog = JSON.parse(readRequired('toolkit/catalog.json'));
  const items = catalog.filter((i) => i.id === ROLE);
  assert.equal(items.length, 1, `itens com id ${ROLE} no catálogo: ${items.length}`);
  const [item] = items;
  assert.equal(item.tipo, 'agent');
  assert.equal(item.estado, 'padrao');
  assert.equal(item.caminho, CONTRACT);
  assert.equal(item.origem?.fonte, 'affaan-m/ECC');
  assert.ok(String(item.origem?.ref ?? '').startsWith(ECC_REF_PREFIX), `origem.ref ${item.origem?.ref} não é a ${ECC_REF_PREFIX}`);
  assert.equal(item.licenca, 'MIT');
});

// --- critério 6: adaptadores iguais ao render -----------------------------------------------------------

test('criterio 6: os três adaptadores do typescript-reviewer apagados de uma cópia voltam do render iguais, byte a byte, aos versionados', () => {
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

test('criterio 6: cada adaptador do typescript-reviewer leva o corpo do contrato', () => {
  const body = contract().body.trim();
  const problems = [];
  for (const rel of [CLAUDE, OPENCODE]) {
    if (!frontmatter(readRequired(rel), rel).body.includes(body)) problems.push(rel);
  }
  const codex = tomlOf(readRequired(CODEX), CODEX);
  if (codex.name !== ROLE) problems.push(`${CODEX}: name ${JSON.stringify(codex.name)}`);
  if (typeof codex.developer_instructions !== 'string' || !codex.developer_instructions.includes(body)) problems.push(CODEX);
  assert.deepEqual(problems, []);
});

// --- critério 6 (texto que acompanha): contagens e tabela de agents ----------------------------------------

for (const rel of ['.claude/README.md', 'toolkit/compatibility.md']) {
  // O total passou a 21 com docs/implemented/processo/k-toolkit-agents-por-stack.md; a contagem nova é conferida
  // em tests/library/contagens-agents-por-stack.test.mjs, e aqui fica só o resto desta spec.
  test(`criterio 6: ${rel} não sobra "15 agents"`, () => {
    const text = readRequired(rel);
    assert.doesNotMatch(text, /\b15 (agents|são)\b/i, `${rel} ainda conta 15 agents`);
  });
}

test('criterio 6: a tabela de .claude/rules/common/agents.md tem a linha do typescript-reviewer', () => {
  assert.match(readRequired('.claude/rules/common/agents.md'), /^\|\s*`?typescript-reviewer`?\s*\|/m);
});

test('criterio 6: toolkit/agents tem exatamente 21 contratos (16 padrao, 4 stack e 1 opcional, desde k-toolkit-agents-por-stack.md)', () => {
  const files = readdirSync(at('toolkit/agents')).filter((f) => f.endsWith('.md') && f !== 'README.md');
  assert.equal(files.length, 21, files.join(', '));
  assert.ok(files.includes(`${ROLE}.md`), `${ROLE}.md fora de toolkit/agents`);
});

// --- critério 7: regra code-review ------------------------------------------------------------------------

test('criterio 7: nenhuma regra de toolkit/rules ou .claude/rules fala em "stack reviewer" genérico', () => {
  const dirs = ['toolkit/rules', '.claude/rules/common'];
  const hits = dirs.flatMap((dir) => readdirSync(at(dir)).filter((f) => f.endsWith('.md'))
    .map((f) => `${dir}/${f}`)
    .filter((rel) => /stack reviewer/i.test(readRequired(rel))));
  assert.deepEqual(hits, []);
});

test('criterio 7: toolkit/rules/code-review.md nomeia o typescript-reviewer como o revisor de JS/TS', () => {
  const lines = readRequired('toolkit/rules/code-review.md').split('\n').filter((l) => l.includes(ROLE));
  assert.ok(lines.length > 0, 'code-review.md não cita o typescript-reviewer');
  const naming = lines.filter((l) => /TypeScript|JavaScript|JS\/TS|\bTS\b/.test(l));
  assert.ok(naming.length > 0, `nenhuma linha liga o typescript-reviewer a JS/TS :\n${lines.join('\n')}`);
});
