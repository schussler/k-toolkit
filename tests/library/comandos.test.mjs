// Fatia 5b de docs/implemented/processo/k-toolkit-migracao.md: os 8 comandos da tabela "Comandos viram skills
// `k-*`" saem de .claude/commands/ e entram como skills padrao na biblioteca, no catálogo e no instalador
// (critério 2). O conjunto esperado vem da tabela da spec, escrito aqui, e nunca do catálogo: derivado do
// catálogo, ele seria vazio antes da fatia e o teste passaria sem conferir nada.
// Lê só o repositório real: uma SKILL.md de fixture sob tests/ seria segunda cópia com o mesmo name: e quebraria
// o critério 1 da biblioteca (tests/library/biblioteca.test.mjs). Os nomes da máquina do ECC e do comando antigo
// de tarefa não aparecem literais aqui, porque os critérios 3 e 4 (fatia 5c) os buscam em tests/.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, lstatSync, readFileSync, readdirSync, readlinkSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  assertExit, assertSameTree, cleanup, installer, makeEnv, makePackage, makeProject,
} from '../install/helpers.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const at = (...p) => path.join(ROOT, ...p);
const CATALOG = at('toolkit', 'catalog.json');

// A tabela da spec: comando antigo (sem a barra) → skill nova.
const COMMANDS = [
  ['feature-dev', 'k-feature'],
  ['code-review', 'k-review'],
  ['build-fix', 'k-build-fix'],
  ['test-coverage', 'k-coverage'],
  ['refactor-clean', 'k-refactor'],
  ['update-docs', 'k-update-docs'],
  ['security-scan', 'k-scan'],
  ['toolset-retro', 'k-retro'],
];
const NEW_IDS = COMMANDS.map(([, id]) => id);

const readText = (f) => readFileSync(f, 'utf8');

/** true se há algo no caminho, inclusive um link quebrado (existsSync segue o link e o daria por ausente). */
function present(file) {
  try {
    lstatSync(file);
    return true;
  } catch {
    return false;
  }
}

function catalogItems() {
  assert.ok(existsSync(CATALOG), 'toolkit/catalog.json não existe');
  const items = JSON.parse(readText(CATALOG));
  assert.ok(Array.isArray(items), 'toolkit/catalog.json não é uma lista no topo');
  return items;
}

// Só o bloco de frontmatter conta (CRLF aceito): um `name:` no corpo não é o nome. O valor pode ter apóstrofo
// ("human's"), vir entre aspas ou como bloco `>`/`|` nas linhas recuadas seguintes; um ` #` abre comentário YAML.
const frontmatterField = (text, field) => {
  const block = text.replace(/\r\n/g, '\n').match(/^---\n([\s\S]*?)\n---(?:\n|$)/)?.[1];
  const m = block?.match(new RegExp(`^${field}:[ \\t]*(.*)((?:\\n[ \\t]+.*)*)`, 'm'));
  if (!m) return null;
  const inline = m[1].replace(/(?:^|[ \t]+)#.*$/, '').trim();
  const value = /^[>|][+-]?$/.test(inline) ? m[2].replace(/\s+/g, ' ').trim() : inline.replace(/^(["'])(.*)\1$/, '$2');
  return value || null;
};

/** Arquivos .md regulares sob `dir`, sem seguir symlink. */
function markdownUnder(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) markdownUnder(full, out);
    else if (entry.isFile() && entry.name.endsWith('.md')) out.push(full);
  }
  return out;
}

/**
 * Texto de todos os .md da skill (SKILL.md e referências): o portão Catálogo empurra o que é de um harness para
 * references/<harness>.md, então o conteúdo pedido pela spec pode morar fora da SKILL.md.
 */
function skillText(id) {
  const dir = at('.agents', 'skills', id);
  assert.ok(existsSync(path.join(dir, 'SKILL.md')), `.agents/skills/${id}/SKILL.md não existe`);
  return markdownUnder(dir).map(readText).join('\n');
}

// --- critério 2: os comandos saem de .claude/commands/ ---------------------------------------------

test('criterio 2: nenhum dos 8 comandos da tabela sobra em .claude/commands/ (nem como link quebrado)', () => {
  const left = COMMANDS.map(([old]) => `.claude/commands/${old}.md`).filter((rel) => present(at(rel)));
  assert.deepEqual(left, []);
});

test('criterio 2: .claude/commands/ não tem comando com o id ou o nome original de uma skill do catálogo', () => {
  const skills = catalogItems().filter((x) => x.tipo === 'skill');
  const ids = new Set(skills.map((x) => x.id));
  // Sem as 8 no catálogo, a varredura abaixo não confere nada do que a fatia entrega.
  assert.deepEqual(NEW_IDS.filter((id) => !ids.has(id)), [], 'skills da tabela fora do catálogo');
  const taskOriginal = skills.find((x) => x.id === 'k-task')?.origem?.nomeOriginal;
  const names = new Set();
  for (const it of skills) {
    names.add(it.id);
    // O comando antigo de tarefa sai só na fatia 5c (critério 4), depois dos ensaios T1–T7.
    if (it.origem?.nomeOriginal && it.origem.nomeOriginal !== taskOriginal) names.add(it.origem.nomeOriginal);
  }
  const left = [...names].sort().map((n) => `.claude/commands/${n}.md`).filter((rel) => present(at(rel)));
  assert.deepEqual(left, []);
});

// --- critério 2: catálogo, biblioteca e link do Claude ---------------------------------------------

test('criterio 2: as 8 skills da tabela são skill padrao no catálogo, com caminho .agents/skills/<id>', () => {
  const items = catalogItems();
  const problems = [];
  for (const id of NEW_IDS) {
    const it = items.find((x) => x.id === id);
    if (!it) {
      problems.push(`${id}: fora do catálogo`);
      continue;
    }
    if (it.tipo !== 'skill') problems.push(`${id}: tipo ${it.tipo}`);
    if (it.estado !== 'padrao') problems.push(`${id}: estado ${it.estado}`);
    if (it.caminho !== `.agents/skills/${id}`) problems.push(`${id}: caminho ${it.caminho}`);
  }
  assert.deepEqual(problems, []);
});

test('criterio 2: cada uma das 8 tem diretório real em .agents/skills com SKILL.md, name: igual ao id e description', () => {
  const problems = [];
  for (const id of NEW_IDS) {
    const dir = at('.agents', 'skills', id);
    if (!present(dir) || lstatSync(dir).isSymbolicLink() || !lstatSync(dir).isDirectory()) {
      problems.push(`${id}: .agents/skills/${id} não é diretório real`);
      continue;
    }
    const file = path.join(dir, 'SKILL.md');
    if (!existsSync(file)) {
      problems.push(`${id}: sem SKILL.md`);
      continue;
    }
    const text = readText(file);
    if (frontmatterField(text, 'name') !== id) problems.push(`${id}: name: ${frontmatterField(text, 'name')}`);
    if (!frontmatterField(text, 'description')?.trim()) problems.push(`${id}: sem description:`);
  }
  assert.deepEqual(problems, []);
});

test('criterio 2: cada uma das 8 tem link do Claude relativo exato para a cópia canônica', () => {
  const problems = [];
  for (const id of NEW_IDS) {
    const link = at('.claude', 'skills', id);
    if (!present(link)) {
      problems.push(`${id}: .claude/skills/${id} não existe`);
      continue;
    }
    if (!lstatSync(link).isSymbolicLink()) {
      problems.push(`${id}: .claude/skills/${id} não é symlink`);
      continue;
    }
    const target = readlinkSync(link);
    if (target !== `../../.agents/skills/${id}`) problems.push(`${id}: link para ${target}`);
    else if (!existsSync(link)) problems.push(`${id}: link quebrado`);
    else if (realpathSync(link) !== realpathSync(at('.agents', 'skills', id))) problems.push(`${id}: realpath ${realpathSync(link)}`);
  }
  assert.deepEqual(problems, []);
});

// --- critério 2: o que a tabela diz de três das skills (piso) ---------------------------------------
// Piso: só as âncoras literais da tabela. O sentido (o modo PR recusar sem o gh, o que o AgentShield audita, a
// ordem da k-retro, licença, ref, atribuição, conflito, aprovação e personalização) é leitura do
// acceptance-verifier.

test('criterio 2 (piso): k-review cita o gh, que o modo PR continua exigindo', () => {
  const text = skillText('k-review');
  assert.match(text, /\bgh\b/);
  assert.match(text, /\bPR\b/);
});

// As formas de chamar um pacote do npm pela linha de comando; o token logo depois é a referência ao pacote.
const PACKAGE_REF = /\b(?:npx|bunx|(?:npm|pnpm|yarn)\s+(?:exec|dlx|install|i|add))(?:\s+-{1,2}[\w-]+(?:=\S+)?)*\s+((?:@[\w.-]+\/)?[\w.-]*agentshield[^\s`'")\]]*)/gi;
// Versão exata: semver completo, ou o SHA inteiro de um commit (a forma fixa de uma GitHub Action).
const EXACT_VERSION = /@(?:\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?|[0-9a-f]{40})$/;
// Qualquer pacote do AgentShield com versão escrita, mesmo fora de uma linha de comando (prosa, tabela); o ponto
// final da frase não entra na versão.
const VERSIONED_REF = /(?:@[\w.-]+\/)?[\w.-]*agentshield@(?:[^\s`'")\]|,;]*[^\s`'")\]|,;.])?/gi;

test('criterio 2: o reconhecedor de referência ao AgentShield separa versão exata de solta', () => {
  const refs = (s) => [...s.matchAll(PACKAGE_REF)].map((m) => m[1]);
  assert.deepEqual(refs('npx ecc-agentshield@1.6.0 scan --path .'), ['ecc-agentshield@1.6.0']);
  assert.deepEqual(refs('npx -y ecc-agentshield@latest scan'), ['ecc-agentshield@latest']);
  assert.deepEqual(refs('`npm exec ecc-agentshield scan`'), ['ecc-agentshield']);
  assert.deepEqual(refs('Run AgentShield against the project'), []);
  const versioned = (s) => s.match(VERSIONED_REF) ?? [];
  assert.deepEqual(versioned('| pacote | `ecc-agentshield@latest` |'), ['ecc-agentshield@latest']);
  assert.deepEqual(versioned('use ecc-agentshield@1.6.0, fixo'), ['ecc-agentshield@1.6.0']);
  assert.deepEqual(versioned('fixado em ecc-agentshield@1.6.0.'), ['ecc-agentshield@1.6.0']);
  assert.ok(EXACT_VERSION.test('ecc-agentshield@1.6.0'));
  assert.deepEqual(versioned('- uses: affaan-m/agentshield@b0891303bdcd6037376a94263d45cfd2ff3dfb98 # v1.6.0'),
    ['agentshield@b0891303bdcd6037376a94263d45cfd2ff3dfb98']);
  assert.ok(EXACT_VERSION.test('affaan-m/agentshield@b0891303bdcd6037376a94263d45cfd2ff3dfb98'));
  for (const loose of ['ecc-agentshield', 'ecc-agentshield@latest', 'ecc-agentshield@^1.6.0', 'ecc-agentshield@1.6', 'ecc-agentshield@~1.6.0', 'affaan-m/agentshield@v1', 'affaan-m/agentshield@b089130']) {
    assert.ok(!EXACT_VERSION.test(loose), `${loose} passou por versão exata`);
  }
});

test('criterio 2: k-scan chama o AgentShield com versão exata em toda referência ao pacote', () => {
  const text = skillText('k-scan');
  assert.match(text, /AgentShield/i, 'k-scan não fala do AgentShield');
  const refs = [...text.matchAll(PACKAGE_REF)].map((m) => m[1]);
  assert.ok(refs.length > 0, 'k-scan não chama o pacote do AgentShield pela linha de comando');
  assert.deepEqual(refs.filter((r) => !EXACT_VERSION.test(r)), [], 'referência ao AgentShield sem versão exata');
  const versioned = text.match(VERSIONED_REF) ?? [];
  assert.deepEqual(versioned.filter((r) => !EXACT_VERSION.test(r)), [], 'AgentShield com versão solta fora da linha de comando');
});

test('criterio 2 (piso): k-retro consulta toolkit/catalog.json e nomeia as três fontes externas', () => {
  const text = skillText('k-retro');
  const missing = ['toolkit/catalog.json', 'tech-leads-club/agent-skills', 'mattpocock/skills', 'affaan-m/ECC']
    .filter((needle) => !text.includes(needle));
  assert.deepEqual(missing, []);
});

// --- critério 2: o instalador ------------------------------------------------------------------------

let pkg;
let k;

before(() => {
  pkg = makePackage();
  k = installer(pkg, makeEnv());
});
after(cleanup);

test('criterio 2: init instala as 8 skills em .agents/skills com os bytes da biblioteca e o link do Claude', () => {
  // Sem a cópia canônica, a comparação de bytes abaixo não tem origem: falha aqui, com o nome da skill.
  const missing = NEW_IDS.filter((id) => !existsSync(at('.agents', 'skills', id, 'SKILL.md')));
  assert.deepEqual(missing, [], 'skills da tabela fora da biblioteca');
  const target = makeProject();
  assertExit(k('init', target, ['--yes']), 0, 'init --yes');
  for (const id of NEW_IDS) {
    assertSameTree(target, path.join('.agents', 'skills', id));
    const link = path.join(target, '.claude', 'skills', id);
    assert.ok(present(link) && lstatSync(link).isSymbolicLink(), `.claude/skills/${id} não instalado como link`);
    assert.equal(readlinkSync(link), `../../.agents/skills/${id}`, `.claude/skills/${id} aponta para outro lugar`);
  }
});
