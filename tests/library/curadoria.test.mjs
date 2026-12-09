// Critérios 3, 6 e 7 de docs/implemented/processo/k-toolkit-biblioteca.md, fatia 2b (design, E2E e stack).
// Lê só o repositório real: uma SKILL.md estática sob tests/ seria uma segunda cópia com o mesmo name: e
// quebraria o critério 1. Os IDs da fatia 2a aparecem só pelo ID novo, porque este arquivo entra na busca do
// critério 4 (tests/library/biblioteca.test.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, lstatSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const at = (...p) => path.join(ROOT, ...p);
const CATALOG = at('toolkit', 'catalog.json');

const PADRAO_2A = [
  'k-search', 'k-docs-lookup', 'k-tdd', 'k-verify', 'k-coding', 'k-errors',
  'k-security', 'k-api', 'k-commit', 'k-pr', 'k-context', 'k-compact',
];
// k-ui-review fica fora: entra como padrao só se a licença do upstream se confirmar (ver o teste próprio).
const PADRAO_2B = { 'k-ui-design': 'frontend-design', 'k-e2e': 'e2e-testing' };
const UI_REVIEW = { id: 'k-ui-review', nomeOriginal: 'web-design-guidelines' };
const STACK = {
  'k-go': 'golang-patterns',
  'k-go-test': 'golang-testing',
  'k-vue': 'vue-patterns',
  'k-react': 'react-patterns',
  'k-react-test': 'react-testing',
  // Stack PostgreSQL (docs/implemented/processo/k-toolkit-agents-por-stack.md, fatia C).
  'k-postgres': 'k-postgres',
  'postgres-patterns': 'postgres-patterns',
  'database-migrations': 'database-migrations',
};
// accessibility saiu desta lista: virou `opcional` na fatia B de docs/implemented/processo/k-toolkit-revisores-e-portoes.md
// (coberta por tests/install/accessibility.test.mjs).
const CANDIDATOS = [
  'browser-qa', 'design-system', 'security-threat-model', 'harness-eval',
  'a11y-architect', 'playwright-skill', 'make-interfaces-feel-better',
];
const REJEITADOS = ['e2e-runner', 'ux-checklist'];
const TLC = { fonte: 'tech-leads-club/agent-skills', ref: 'dfcc75e' };

/** Itens do catálogo: lista JSON no topo (spec, seção Catálogo). */
function catalogItems() {
  assert.ok(existsSync(CATALOG), 'toolkit/catalog.json não existe');
  const raw = JSON.parse(readFileSync(CATALOG, 'utf8'));
  assert.ok(Array.isArray(raw), 'toolkit/catalog.json não é uma lista no topo');
  return raw;
}

const byId = (items, id) => items.find((x) => x.id === id);
// A spec nomeia candidatos e rejeitados pelo nome de origem sem dizer se ele é o id ou o origem.nomeOriginal.
const byName = (items, name) => items.filter((x) => x.id === name || x.origem?.nomeOriginal === name);

// Só o bloco de frontmatter conta (CRLF aceito, comentário YAML descartado): um `name:` no corpo não é o nome.
const frontmatterName = (text) => {
  const block = text.replace(/\r\n/g, '\n').match(/^---\n([\s\S]*?)\n---(?:\n|$)/)?.[1];
  return block?.match(/^name:[ \t]*["']?([^"'#\n]+?)["']?[ \t]*(?:#.*)?$/m)?.[1] ?? null;
};
const nonEmpty = (v) => typeof v === 'string' && v.trim().length > 0;

const exists = (rel) => {
  try {
    lstatSync(at(rel));
    return true;
  } catch {
    return false;
  }
};

/** Arquivos regulares sob `dir`, sem seguir symlink. */
function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    // .claude/worktrees/ guarda worktrees do Claude Code (cópias inteiras do repositório), fora do git.
    if (entry.name === '.git' || entry.name === 'node_modules' || full.endsWith(path.join('.claude', 'worktrees'))) continue;
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) walk(full, out);
    else if (entry.isFile()) out.push(full);
  }
  return out;
}

/** name: de cada SKILL.md do repositório → caminhos relativos. */
function skillsByName() {
  const map = new Map();
  for (const f of walk(ROOT).filter((f) => path.basename(f) === 'SKILL.md')) {
    const name = frontmatterName(readFileSync(f, 'utf8'));
    if (name) map.set(name, [...(map.get(name) ?? []), path.relative(ROOT, f)]);
  }
  return map;
}

/** Conteúdo físico de um nome: diretório (ou link) em qualquer dos lugares de skill, ou SKILL.md com esse name:. */
function contentOf(name, skills) {
  const places = [
    path.join('.agents', 'skills', name),
    path.join('.claude', 'skills', name),
    path.join('toolkit', 'stack', name),
  ].filter(exists);
  return [...places, ...(skills.get(name) ?? [])];
}

function readSkill(dir, id) {
  const file = at(dir, id, 'SKILL.md');
  assert.ok(existsSync(file), `${dir}/${id}/SKILL.md não existe`);
  return readFileSync(file, 'utf8');
}

// --- critério 3: caminhos de exceção ---------------------------------------------------------------

test('criterio 3: k-ui-review é padrao com conteúdo, ou candidato com motivo e sem nenhum conteúdo copiado', () => {
  const items = catalogItems();
  const it = byId(items, UI_REVIEW.id);
  assert.ok(it, `${UI_REVIEW.id} fora do catálogo`);
  assert.ok(['padrao', 'candidato'].includes(it.estado), `${UI_REVIEW.id} com estado ${it.estado}`);
  assert.equal(it.origem?.nomeOriginal, UI_REVIEW.nomeOriginal, `${UI_REVIEW.id} sem origem.nomeOriginal`);
  const skills = skillsByName();
  if (it.estado === 'candidato') {
    assert.ok(nonEmpty(it.motivo), `${UI_REVIEW.id} candidato sem motivo`);
    const copied = [...contentOf(UI_REVIEW.id, skills), ...contentOf(UI_REVIEW.nomeOriginal, skills)];
    assert.deepEqual(copied, [], `${UI_REVIEW.id} candidato com conteúdo copiado`);
    return;
  }
  assert.equal(it.caminho, `.agents/skills/${UI_REVIEW.id}`);
  assert.ok(nonEmpty(it.licenca), `${UI_REVIEW.id} padrao sem licenca`);
  assert.equal(frontmatterName(readSkill('.agents/skills', UI_REVIEW.id)), UI_REVIEW.id);
});

test('criterio 3: nenhum candidato ou rejeitado tem conteúdo copiado (diretório, link ou SKILL.md)', () => {
  const items = catalogItems();
  const semConteudo = items.filter((x) => x.estado === 'candidato' || x.estado === 'rejeitado');
  assert.ok(semConteudo.length >= CANDIDATOS.length + REJEITADOS.length, 'catálogo sem os candidatos e rejeitados');
  const skills = skillsByName();
  const problems = [];
  for (const it of semConteudo) {
    const names = [it.id, it.origem?.nomeOriginal].filter(nonEmpty);
    const copied = names.flatMap((n) => contentOf(n, skills));
    if (nonEmpty(it.caminho) && exists(it.caminho)) copied.push(it.caminho);
    if (copied.length) problems.push(`${it.id} (${it.estado}): ${JSON.stringify([...new Set(copied)])}`);
  }
  assert.deepEqual(problems, []);
});

test('criterio 3: e2e-runner e ux-checklist são rejeitado, com motivo', () => {
  const items = catalogItems();
  const problems = [];
  for (const name of REJEITADOS) {
    const found = byName(items, name);
    if (found.length !== 1) {
      problems.push(`${name}: ${found.length} itens no catálogo`);
      continue;
    }
    if (found[0].estado !== 'rejeitado') problems.push(`${name}: estado ${found[0].estado}`);
    if (!nonEmpty(found[0].motivo)) problems.push(`${name}: sem motivo`);
  }
  assert.deepEqual(problems, []);
});

test('criterio 3: os sete candidatos por demanda estão no catálogo como candidato', () => {
  const items = catalogItems();
  const problems = [];
  for (const name of CANDIDATOS) {
    const found = byName(items, name);
    if (found.length !== 1) problems.push(`${name}: ${found.length} itens no catálogo`);
    else if (found[0].estado !== 'candidato') problems.push(`${name}: estado ${found[0].estado}`);
  }
  assert.deepEqual(problems, []);
});

test('criterio 3: react-performance não vira skill própria (nem item padrao/stack, nem diretório, nem SKILL.md)', () => {
  const items = catalogItems();
  assert.ok(byId(items, 'k-react'), 'k-react fora do catálogo');
  const names = ['react-performance', 'k-react-performance'];
  const asSkill = items
    .filter((x) => ['padrao', 'stack'].includes(x.estado))
    .filter((x) => names.includes(x.id) || names.includes(x.origem?.nomeOriginal))
    .map((x) => x.id);
  assert.deepEqual(asSkill, [], 'react-performance como item com conteúdo');
  const skills = skillsByName();
  assert.deepEqual(names.flatMap((n) => contentOf(n, skills)), []);
});

// --- critério 3: o que o catálogo lista ------------------------------------------------------------
// Os conjuntos contam só tipo skill: agents, MCPs e regras entram no catálogo nas specs 3 e 5.

// Spec 3 (k-toolkit-task.md, fatia 3a): k-task e k-audit-docs entram como padrao, de origem local.
const PADRAO_3A = ['k-task', 'k-audit-docs'];
// Spec 5 (k-toolkit-migracao.md, fatia 5b): os 8 comandos da tabela "Comandos viram skills `k-*`" entram como padrao.
const PADRAO_5B = [
  'k-feature', 'k-review', 'k-build-fix', 'k-coverage', 'k-refactor', 'k-update-docs', 'k-scan', 'k-retro',
];
// Fatia B de docs/in-progress/processo/k-toolkit-discover.md: a k-discover entra como padrao.
const PADRAO_DISCOVER = ['k-discover'];

test('criterio 3: o conjunto padrao é o da tabela (12 da fatia 2a, k-ui-design, k-e2e, k-ui-review se a licença confirmar, k-task e k-audit-docs da spec 3, os 8 comandos da fatia 5b e a k-discover)', () => {
  const items = catalogItems();
  const expected = [...PADRAO_2A, ...Object.keys(PADRAO_2B), ...PADRAO_3A, ...PADRAO_5B, ...PADRAO_DISCOVER];
  if (byId(items, UI_REVIEW.id)?.estado === 'padrao') expected.push(UI_REVIEW.id);
  const padrao = items.filter((x) => x.tipo === 'skill' && x.estado === 'padrao').map((x) => x.id);
  assert.deepEqual([...padrao].sort(), [...expected].sort());
});

test('criterio 3: k-ui-design e k-e2e são skill padrao em .agents/skills, com origem da tabela', () => {
  const items = catalogItems();
  const problems = [];
  for (const [id, nomeOriginal] of Object.entries(PADRAO_2B)) {
    const it = byId(items, id);
    if (!it) {
      problems.push(`${id}: fora do catálogo`);
      continue;
    }
    if (it.tipo !== 'skill') problems.push(`${id}: tipo ${it.tipo}`);
    if (it.estado !== 'padrao') problems.push(`${id}: estado ${it.estado}`);
    if (it.caminho !== `.agents/skills/${id}`) problems.push(`${id}: caminho ${it.caminho}`);
    if (it.origem?.nomeOriginal !== nomeOriginal) problems.push(`${id}: nomeOriginal ${it.origem?.nomeOriginal}`);
  }
  assert.deepEqual(problems, []);
});

test('criterio 3: os itens da Tech Leads Club guardam a fonte e a ref dfcc75e', () => {
  const items = catalogItems();
  const tlc = [byId(items, 'k-ui-design'), byId(items, UI_REVIEW.id)];
  assert.ok(tlc.every(Boolean), 'k-ui-design ou k-ui-review fora do catálogo');
  const problems = tlc
    .filter((it) => it.origem?.fonte !== TLC.fonte || !String(it.origem?.ref ?? '').startsWith(TLC.ref))
    .map((it) => `${it.id}: ${JSON.stringify(it.origem)}`);
  assert.deepEqual(problems, []);
});

test('criterio 3: k-e2e, k-go, k-go-test e k-vue (cópias do ECC) têm licenca MIT', () => {
  const items = catalogItems();
  const problems = ['k-e2e', 'k-go', 'k-go-test', 'k-vue']
    .map((id) => [id, byId(items, id)])
    .filter(([, it]) => it?.licenca !== 'MIT')
    .map(([id, it]) => `${id}: ${it ? it.licenca : 'fora do catálogo'}`);
  assert.deepEqual(problems, []);
});

test('criterio 3: o conjunto stack é exatamente k-go, k-go-test, k-vue, k-react, k-react-test e a stack k-postgres, com origem da tabela', () => {
  const items = catalogItems();
  const stack = items.filter((x) => x.tipo === 'skill' && x.estado === 'stack').map((x) => x.id);
  assert.deepEqual([...stack].sort(), Object.keys(STACK).sort());
  const problems = Object.entries(STACK)
    .map(([id, nomeOriginal]) => [id, nomeOriginal, byId(items, id)])
    .filter(([id, nomeOriginal, it]) => it.tipo !== 'skill' || it.caminho !== `toolkit/stack/${id}` || it.origem?.nomeOriginal !== nomeOriginal)
    .map(([id, , it]) => `${id}: ${JSON.stringify({ tipo: it.tipo, caminho: it.caminho, origem: it.origem })}`);
  assert.deepEqual(problems, []);
});

test('criterio 3: cada skill stack tem a única cópia em toolkit/stack, fora de .agents/skills e sem link em .claude/skills', () => {
  const skills = skillsByName();
  const problems = [];
  for (const id of Object.keys(STACK)) {
    const files = skills.get(id) ?? [];
    if (files.length !== 1 || files[0] !== path.join('toolkit', 'stack', id, 'SKILL.md')) {
      problems.push(`${id}: SKILL.md em ${JSON.stringify(files)}`);
    }
    for (const rel of [path.join('.agents', 'skills', id), path.join('.claude', 'skills', id)]) {
      if (exists(rel)) problems.push(`${id}: existe ${rel}`);
    }
  }
  assert.deepEqual(problems, []);
});

test('criterio 3: cada item padrao e stack tem origem, origem.ref, licenca e atribuicao', () => {
  const items = catalogItems();
  const comConteudo = items.filter((x) => x.tipo === 'skill' && (x.estado === 'padrao' || x.estado === 'stack'));
  assert.ok(comConteudo.length >= PADRAO_2A.length + Object.keys(PADRAO_2B).length + Object.keys(STACK).length,
    `catálogo com ${comConteudo.length} itens padrao/stack`);
  const problems = comConteudo
    .filter((x) => !nonEmpty(x.origem?.fonte) || !nonEmpty(x.origem?.ref) || !nonEmpty(x.licenca) || !nonEmpty(x.atribuicao))
    .map((x) => `${x.id}: ${JSON.stringify({ origem: x.origem, licenca: x.licenca, atribuicao: x.atribuicao })}`);
  assert.deepEqual(problems, []);
});

// --- critério 6 ------------------------------------------------------------------------------------

// Piso: o critério 6 é semântico e precisa de leitura (acceptance-verifier). Este teste só garante a skill na
// cópia canônica, com o name: certo, falando de Playwright e de MCP.
test('criterio 6 (piso): k-e2e existe na cópia canônica, com name: k-e2e, e fala de Playwright e de MCP', () => {
  const text = readSkill('.agents/skills', 'k-e2e');
  assert.equal(frontmatterName(text), 'k-e2e');
  assert.match(text, /Playwright/);
  assert.match(text, /\bMCP\b/);
});

// --- critério 7 ------------------------------------------------------------------------------------

// Piso: o critério 7 é semântico (acceptance-verifier). Estes testes só garantem as skills na cópia canônica.
test('criterio 7 (piso): k-ui-design existe na cópia canônica, com name: k-ui-design', () => {
  assert.equal(frontmatterName(readSkill('.agents/skills', 'k-ui-design')), 'k-ui-design');
});

test('criterio 7 (piso): k-ui-review, se padrao, existe na cópia canônica com name: k-ui-review', (t) => {
  const it = byId(catalogItems(), UI_REVIEW.id);
  assert.ok(it, `${UI_REVIEW.id} fora do catálogo`);
  if (it.estado !== 'padrao') {
    t.skip(`${UI_REVIEW.id} é ${it.estado}: a metade de k-ui-review do critério 7 não se aplica sem conteúdo`);
    return;
  }
  assert.equal(frontmatterName(readSkill('.agents/skills', UI_REVIEW.id)), UI_REVIEW.id);
});
