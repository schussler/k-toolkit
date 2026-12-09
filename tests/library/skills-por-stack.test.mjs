// Fatia C de docs/implemented/processo/k-toolkit-agents-por-stack.md (skills), lado do catálogo: k-postgres como
// skill stack índice com as duas dependências, postgres-patterns e database-migrations como stack em toolkit/stack/,
// contract-first, docker-patterns e deployment-patterns como opcional em toolkit/opcional/, k-go dependendo de
// k-go-test e k-react de k-react-test, e cada item novo com licenca, origem.ref e adaptacao (critério 5, parte das
// skills). Lê só o repositório real; a instalação dessas skills está em tests/install/skills-por-stack.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, lstatSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const at = (...p) => path.join(ROOT, ...p);
const ECC_REF_PREFIX = '76aaa77';

/** A seção "Skills (fatia C)" da spec. `ecc`: conteúdo do ECC (k-postgres é escrito aqui). */
const NEW_SKILLS = [
  { id: 'k-postgres', estado: 'stack', dir: 'toolkit/stack', ecc: false },
  { id: 'postgres-patterns', estado: 'stack', dir: 'toolkit/stack', ecc: true },
  { id: 'database-migrations', estado: 'stack', dir: 'toolkit/stack', ecc: true },
  { id: 'contract-first', estado: 'opcional', dir: 'toolkit/opcional', ecc: true },
  { id: 'docker-patterns', estado: 'opcional', dir: 'toolkit/opcional', ecc: true },
  { id: 'deployment-patterns', estado: 'opcional', dir: 'toolkit/opcional', ecc: true },
];

const nonEmpty = (v) => typeof v === 'string' && v.trim().length > 0;

function catalogItems() {
  const items = JSON.parse(readFileSync(at('toolkit', 'catalog.json'), 'utf8'));
  assert.ok(Array.isArray(items), 'toolkit/catalog.json não é uma lista no topo');
  return items;
}

function onlyItem(id) {
  const found = catalogItems().filter((x) => x.id === id);
  assert.equal(found.length, 1, `o catálogo tem ${found.length} itens com id ${id}`);
  return found[0];
}

// Só o bloco de frontmatter conta: um `name:` no corpo não é o nome.
const frontmatterName = (text) => {
  const block = text.replace(/\r\n/g, '\n').match(/^---\n([\s\S]*?)\n---(?:\n|$)/)?.[1];
  return block?.match(/^name:[ \t]*["']?([^"'#\n]+?)["']?[ \t]*(?:#.*)?$/m)?.[1] ?? null;
};

function readSkill(dir, id) {
  const file = at(dir, id, 'SKILL.md');
  assert.ok(existsSync(file), `${dir}/${id}/SKILL.md não existe`);
  return readFileSync(file, 'utf8');
}

const present = (rel) => {
  try {
    lstatSync(at(rel));
    return true;
  } catch {
    return false;
  }
};

// Nome inteiro: sem letra, dígito ou hífen colado antes ou depois.
const cites = (text, name) => new RegExp(`(?<![A-Za-z0-9-])${name}(?![A-Za-z0-9-])`).test(text);

// --- exceções: o que o porte tira e onde a skill não pode estar -----------------------------------------------

/** A seção "Related" (do título até o próximo título de mesmo nível ou mais alto); sem ela, o arquivo inteiro. */
function relatedSection(text) {
  const m = text.replace(/\r\n/g, '\n').match(/^(#{1,6})\s+Related\b[^\n]*\n([\s\S]*)$/m);
  if (!m) return text;
  const level = m[1].length;
  const end = m[2].search(new RegExp(`^#{1,${level}}\\s`, 'm'));
  return end === -1 ? m[2] : m[2].slice(0, end);
}

test('fatia C: o Related da postgres-patterns não cita clickhouse-io nem backend-patterns', () => {
  const text = relatedSection(readSkill('toolkit/stack', 'postgres-patterns'));
  const hits = ['clickhouse-io', 'backend-patterns'].filter((name) => cites(text, name));
  assert.deepEqual(hits, [], 'citações a skills fora do toolkit que ficaram');
});

for (const s of NEW_SKILLS) {
  test(`fatia C: ${s.id} não tem cópia em .agents/skills nem link em .claude/skills deste repositório`, () => {
    assert.ok(existsSync(at(s.dir, s.id, 'SKILL.md')), `controle: ${s.dir}/${s.id}/SKILL.md não existe`);
    const extra = [path.join('.agents', 'skills', s.id), path.join('.claude', 'skills', s.id)].filter(present);
    assert.deepEqual(extra, [], `${s.id} instalada como padrao neste repositório`);
  });
}

// --- itens do catálogo ------------------------------------------------------------------------------------------

for (const s of NEW_SKILLS) {
  test(`fatia C: ${s.id} é skill ${s.estado} com caminho ${s.dir}/${s.id} e SKILL.md de name: ${s.id}`, () => {
    const it = onlyItem(s.id);
    assert.deepEqual(
      { tipo: it.tipo, estado: it.estado, caminho: it.caminho },
      { tipo: 'skill', estado: s.estado, caminho: `${s.dir}/${s.id}` },
    );
    assert.equal(frontmatterName(readSkill(s.dir, s.id)), s.id, `name: do ${s.dir}/${s.id}/SKILL.md`);
  });

  test(`criterio 5: ${s.id} tem licenca, origem.ref e adaptacao${s.ecc ? `, com a origem no ECC em ${ECC_REF_PREFIX}` : ''}`, () => {
    const it = onlyItem(s.id);
    const missing = ['licenca', 'adaptacao'].filter((k) => !nonEmpty(it[k]));
    if (!nonEmpty(it.origem?.ref)) missing.push('origem.ref');
    assert.deepEqual(missing, [], `${s.id}: campos vazios ou ausentes`);
    if (s.ecc) {
      assert.ok(it.origem.ref.startsWith(ECC_REF_PREFIX), `${s.id}: origem.ref ${it.origem.ref} não é o ${ECC_REF_PREFIX} do ECC`);
      assert.equal(it.licenca, 'MIT', `${s.id}: licenca ${it.licenca}`);
    }
  });
}

test('fatia C: k-postgres depende exatamente de postgres-patterns e database-migrations', () => {
  assert.deepEqual([...(onlyItem('k-postgres').dependencias ?? [])].sort(), ['database-migrations', 'postgres-patterns']);
});

test('fatia C: o índice k-postgres cita as duas skills da stack e o revisor dela', () => {
  const text = readSkill('toolkit/stack', 'k-postgres');
  const missing = ['postgres-patterns', 'database-migrations', 'database-reviewer'].filter((name) => !cites(text, name));
  assert.deepEqual(missing, [], 'nomes que o índice k-postgres não cita');
});

test('fatia C: k-go passa a depender de k-go-test', () => {
  const deps = onlyItem('k-go').dependencias ?? [];
  assert.ok(deps.includes('k-go-test'), `dependencias de k-go: ${JSON.stringify(deps)}`);
});

test('fatia C: k-react passa a depender de k-react-test, e k-react-test continua dependendo de k-react', () => {
  const deps = onlyItem('k-react').dependencias ?? [];
  assert.ok(deps.includes('k-react-test'), `dependencias de k-react: ${JSON.stringify(deps)}`);
  const back = onlyItem('k-react-test').dependencias ?? [];
  assert.ok(back.includes('k-react'), `dependencias de k-react-test: ${JSON.stringify(back)}`);
});
