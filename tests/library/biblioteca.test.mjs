// Critérios 1, 4 e 5 de docs/in-progress/processo/k-toolkit-biblioteca.md, fatia 2a.
// Este é o arquivo de teste que faz a busca do critério 4: os nomes antigos são montados em tempo de execução,
// como em tests/lifecycle/sem-roteamento.test.mjs, para não aparecerem literais em nenhum arquivo do escopo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, lstatSync, readFileSync, readdirSync, readlinkSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SELF = fileURLToPath(import.meta.url);
const at = (...p) => path.join(ROOT, ...p);
const CATALOG = at('toolkit', 'catalog.json');

const OLD_TO_NEW = [
  [['search', 'first'], 'k-search'],
  [['documentation', 'lookup'], 'k-docs-lookup'],
  [['tdd', 'workflow'], 'k-tdd'],
  [['verification', 'loop'], 'k-verify'],
  [['coding', 'standards'], 'k-coding'],
  [['error', 'handling'], 'k-errors'],
  [['security', 'review'], 'k-security'],
  [['api', 'design'], 'k-api'],
  [['conventional', 'commit', 'review'], 'k-commit'],
  [['pr', 'body'], 'k-pr'],
  [['context', 'budget'], 'k-context'],
  [['strategic', 'compact'], 'k-compact'],
].map(([parts, id]) => [parts.join('-'), id]);
const OLD_NAMES = OLD_TO_NEW.map(([old]) => old);
const NEW_IDS = OLD_TO_NEW.map(([, id]) => id);

// Nome inteiro: sem letra, dígito ou hífen colado antes ou depois.
const OLD_NAME_RE = new RegExp(`(?<![A-Za-z0-9-])(?:${OLD_NAMES.join('|')})(?![A-Za-z0-9-])`, 'g');

/** Arquivos regulares sob `dir`, sem seguir symlink (o link do Claude não é segunda cópia a ler). */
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

/** Itens do catálogo: lista JSON no topo (spec, seção Catálogo). */
function catalogItems() {
  assert.ok(existsSync(CATALOG), 'toolkit/catalog.json não existe');
  const items = JSON.parse(readFileSync(CATALOG, 'utf8'));
  assert.ok(Array.isArray(items), 'toolkit/catalog.json não é uma lista no topo');
  return items;
}

// Só o bloco de frontmatter conta (CRLF aceito, comentário YAML descartado): um `name:` no corpo não é o nome.
const frontmatterName = (text) => {
  const block = text.replace(/\r\n/g, '\n').match(/^---\n([\s\S]*?)\n---(?:\n|$)/)?.[1];
  return block?.match(/^name:[ \t]*["']?([^"'#\n]+?)["']?[ \t]*(?:#.*)?$/m)?.[1] ?? null;
};

function oldNameHits(files) {
  const hits = [];
  for (const f of files) {
    const text = readFileSync(f, 'utf8');
    if (text.includes('\0')) continue;
    text.split('\n').forEach((line, i) => {
      for (const m of line.matchAll(OLD_NAME_RE)) hits.push(`${path.relative(ROOT, f)}:${i + 1}: ${m[0]}`);
    });
  }
  return hits;
}

// --- critério 1 ------------------------------------------------------------------------------------

test('criterio 1: o catálogo tem os 12 IDs novos como skill padrao em .agents/skills', () => {
  const items = catalogItems();
  for (const id of NEW_IDS) {
    const it = items.find((x) => x.id === id);
    assert.ok(it, `${id} fora do catálogo`);
    assert.equal(it.estado, 'padrao', `${id} não é padrao`);
    assert.equal(it.tipo, 'skill', `${id} não é skill`);
    assert.equal(it.caminho, `.agents/skills/${id}`, `${id} com caminho errado`);
  }
});

test('criterio 1: cada item padrao tem cópia física em .agents/skills e link relativo em .claude/skills com realpath nela', () => {
  // Só skill: os agents padrao (fatia 5a de k-toolkit-migracao.md) vivem em toolkit/agents/, sem SKILL.md.
  const padrao = catalogItems().filter((x) => x.estado === 'padrao' && x.tipo === 'skill');
  assert.ok(padrao.length >= NEW_IDS.length, 'catálogo sem os itens padrao');
  const problems = [];
  for (const { id } of padrao) {
    const canonical = at('.agents', 'skills', id);
    const link = at('.claude', 'skills', id);
    if (!existsSync(canonical) || lstatSync(canonical).isSymbolicLink() || !lstatSync(canonical).isDirectory()) {
      problems.push(`${id}: .agents/skills/${id} não é diretório real`);
      continue;
    }
    if (!existsSync(path.join(canonical, 'SKILL.md'))) problems.push(`${id}: sem SKILL.md na cópia canônica`);
    let st;
    try {
      st = lstatSync(link);
    } catch {
      problems.push(`${id}: .claude/skills/${id} não existe`);
      continue;
    }
    if (!st.isSymbolicLink()) {
      problems.push(`${id}: .claude/skills/${id} não é symlink`);
      continue;
    }
    const target = readlinkSync(link);
    if (path.isAbsolute(target)) problems.push(`${id}: link absoluto (${target})`);
    if (!existsSync(link)) problems.push(`${id}: link quebrado (${target})`);
    else if (realpathSync(link) !== realpathSync(canonical)) problems.push(`${id}: realpath ${realpathSync(link)}`);
  }
  assert.deepEqual(problems, []);
});

test('criterio 1: nenhuma outra SKILL.md no repositório tem o name: de um item padrao', () => {
  // Só skill: os agents padrao (fatia 5a de k-toolkit-migracao.md) vivem em toolkit/agents/, sem SKILL.md.
  const padrao = catalogItems().filter((x) => x.estado === 'padrao' && x.tipo === 'skill').map((x) => x.id);
  assert.ok(padrao.length >= NEW_IDS.length, 'catálogo sem os itens padrao');
  const byName = new Map();
  for (const f of walk(ROOT).filter((f) => path.basename(f) === 'SKILL.md')) {
    const name = frontmatterName(readFileSync(f, 'utf8'));
    if (name) byName.set(name, [...(byName.get(name) ?? []), path.relative(ROOT, f)]);
  }
  const problems = padrao
    .map((id) => [id, byName.get(id) ?? []])
    .filter(([id, files]) => files.length !== 1 || files[0] !== path.join('.agents', 'skills', id, 'SKILL.md'))
    .map(([id, files]) => `${id}: ${JSON.stringify(files)}`);
  assert.deepEqual(problems, []);
});

test('criterio 1: nenhum nome antigo sobra em .claude/skills (diretório ou link)', () => {
  const left = OLD_NAMES.filter((old) => {
    try {
      lstatSync(at('.claude', 'skills', old));
      return true;
    } catch {
      return false;
    }
  });
  assert.deepEqual(left, []);
});

// --- critério 4 ------------------------------------------------------------------------------------

test('criterio 4: o casamento por nome inteiro pega o nome antigo e não pega um nome mais longo', () => {
  const matches = (s) => (s.match(OLD_NAME_RE) ?? []).length > 0;
  const sec = OLD_NAMES.find((n) => n.startsWith('security'));
  const search = OLD_NAMES.find((n) => n.startsWith('search'));
  assert.ok(matches(`use \`${search}\` antes`));
  assert.ok(matches(`.claude/skills/${search}/SKILL.md`));
  assert.ok(!matches(`${sec}er`), 'casou com o nome do agent mais longo');
  assert.ok(!matches(`x${search}`));
  assert.ok(!matches(`${search}2`));
  assert.ok(!matches(`-${search}`));
});

// Spec 3 (k-toolkit-task.md, fatia 3a): a varredura passa a incluir AGENTS.md e toolkit/ (o catalog.json tem
// teste próprio, abaixo, porque guarda o nome antigo em origem.nomeOriginal).
test('criterio 4: nenhum nome antigo em .claude, .agents, scripts, tests, toolkit, AGENTS.md, CLAUDE.md e README.md (fora da máquina do ECC)', () => {
  const eccSync = 'ecc' + '-sync';
  const excluded = [at('.claude', eccSync) + path.sep, at('scripts', eccSync) + path.sep];
  const files = [
    ...walk(at('.claude')), ...walk(at('.agents')), ...walk(at('scripts')), ...walk(at('tests')), ...walk(at('toolkit')),
    at('CLAUDE.md'), at('README.md'), ...(existsSync(at('AGENTS.md')) ? [at('AGENTS.md')] : []),
  ].filter((f) => f !== SELF && f !== CATALOG && !excluded.some((dir) => f.startsWith(dir)));
  assert.deepEqual(oldNameHits(files), []);
});

test('criterio 4: em toolkit/catalog.json os nomes antigos só aparecem em origem.nomeOriginal', () => {
  assert.ok(existsSync(CATALOG), 'toolkit/catalog.json não existe');
  const raw = JSON.parse(readFileSync(CATALOG, 'utf8'));
  const strip = (it) => (it?.origem ? { ...it, origem: { ...it.origem, nomeOriginal: null } } : it);
  const stripped = Array.isArray(raw)
    ? raw.map(strip)
    : Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Array.isArray(v) ? v.map(strip) : v]));
  const hits = JSON.stringify(stripped, null, 2).split('\n').filter((l) => l.match(OLD_NAME_RE));
  assert.deepEqual(hits, []);
});

test('criterio 4: cada um dos 12 itens guarda o nome antigo em origem.nomeOriginal', () => {
  const items = catalogItems();
  for (const [old, id] of OLD_TO_NEW) {
    assert.equal(items.find((x) => x.id === id)?.origem?.nomeOriginal, old, `${id} sem origem.nomeOriginal "${old}"`);
  }
});

// --- critério 5 ------------------------------------------------------------------------------------

// Piso: o critério 5 é semântico e precisa de leitura (acceptance-verifier); este teste só garante que a
// skill existe com o name: certo e trata do Context7.
test('criterio 5 (piso): k-docs-lookup existe na cópia canônica e fala do Context7', () => {
  const file = at('.agents', 'skills', 'k-docs-lookup', 'SKILL.md');
  assert.ok(existsSync(file), '.agents/skills/k-docs-lookup/SKILL.md não existe');
  const text = readFileSync(file, 'utf8');
  assert.equal(frontmatterName(text), 'k-docs-lookup');
  assert.match(text, /Context7/);
});
