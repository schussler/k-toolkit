// Fatias B e D de docs/in-progress/processo/k-toolkit-discover.md: a skill k-discover (critérios 1 a 7) e a
// linha do backlog do ensaio (critério 8, só essa parte).
// Lê só o repositório real: uma SKILL.md de fixture sob tests/ seria segunda cópia com o mesmo name: e quebraria o
// critério 1 da biblioteca (tests/library/biblioteca.test.mjs). Os critérios 2, 4, 5 e 7 são semânticos: aqui fica
// o piso lido no texto; o resto se confere por leitura (acceptance-verifier) e pelo ensaio do critério 8.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, lstatSync, readFileSync, readdirSync, readlinkSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const at = (...p) => path.join(ROOT, ...p);
const rel = (f) => path.relative(ROOT, f).split(path.sep).join('/');

const ID = 'k-discover';
const SKILL_DIR = at('.agents', 'skills', ID);
const SKILL_MD = path.join(SKILL_DIR, 'SKILL.md');
const K_TASK_MD = at('.agents', 'skills', 'k-task', 'SKILL.md');
const CATALOG = at('toolkit', 'catalog.json');
const HARNESS_REFS = ['claude', 'opencode', 'codex'];
const BLOCK_SECTIONS = ['OBJETIVO', 'FLUXO DESEJADO', 'CRITÉRIOS DE ACEITE', 'DECISÕES', 'DIVERGÊNCIAS', 'LACUNAS'];
const K_TASK_ENTRY = ['OBJETIVO', 'FLUXO DESEJADO', 'CRITÉRIOS DE ACEITE'];
// A mesma definição de "corpo do fluxo" de tests/lifecycle/k-task.test.mjs: arquivo que nomeia as cinco vias.
const VIAS = [/sem spec/i, /corre[çc][ãa]o/i, /ajuste pontual/i, /delta/i, /spec nova/i];

const readText = (f) => readFileSync(f, 'utf8');
// Os docs quebram a prosa por volta da coluna 115: uma expressão de várias palavras pode cruzar a linha.
const flat = (text) => text.replace(/\s+/g, ' ');
const paragraphs = (text) => text.split(/\n\s*\n/).map(flat);

const frontmatterBlock = (text) => text.replace(/\r\n/g, '\n').match(/^---\n([\s\S]*?)\n---(?:\n|$)/)?.[1] ?? null;
const frontmatterField = (text, key) =>
  frontmatterBlock(text)?.match(new RegExp(`^${key}:[ \\t]*["']?([^"'#\\n]+?)["']?[ \\t]*(?:#.*)?$`, 'm'))?.[1] ?? null;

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

/** Os arquivos da skill, garantindo que ela existe e não está vazia (negativa sobre nada não vale). */
function skillFiles() {
  assert.ok(existsSync(SKILL_MD), '.agents/skills/k-discover/SKILL.md não existe');
  const files = markdownUnder(SKILL_DIR);
  for (const f of files) assert.ok(readText(f).trim().length > 0, `${rel(f)} vazio`);
  return files;
}

/** Todo o texto da skill (SKILL.md e referências). */
const skillText = () => skillFiles().map(readText).join('\n\n');

function catalogItem(id) {
  assert.ok(existsSync(CATALOG), 'toolkit/catalog.json não existe');
  const items = JSON.parse(readText(CATALOG));
  assert.ok(Array.isArray(items), 'toolkit/catalog.json não é uma lista');
  return items.find((x) => x.id === id);
}

/** A seção `## <título>` de um markdown, até o próximo `## ` ou o fim. */
function section(text, title) {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const start = lines.findIndex((l) => l.trim() === `## ${title}`);
  if (start < 0) return null;
  const end = lines.findIndex((l, i) => i > start && /^## /.test(l));
  return lines.slice(start + 1, end < 0 ? undefined : end).join('\n');
}

// --- critério 6: caminhos de exceção ---------------------------------------------------------------

test('criterio 6: nenhum arquivo da k-discover nomeia as cinco vias (não é segundo corpo do fluxo)', () => {
  const hits = skillFiles().filter((f) => VIAS.every((re) => re.test(flat(readText(f))))).map(rel);
  assert.deepEqual(hits, []);
});

test('criterio 6 (piso): a k-discover declara que não escreve arquivo, não commita e não aprova a spec', () => {
  const text = flat(skillText());
  const missing = [
    [/n[ãa]o (?:escreve|grava|cria)[^.]{0,40}arquivo/i, 'não escreve arquivo'],
    [/n[ãa]o (?:faz )?commit/i, 'não commita'],
    [/n[ãa]o aprova/i, 'não aprova'],
  ].filter(([re]) => !re.test(text)).map(([, label]) => label);
  assert.deepEqual(missing, []);
});

test('criterio 6: o SKILL.md da k-discover não cita caminho nem ferramenta de um harness só', () => {
  skillFiles();
  const text = readText(SKILL_MD);
  const markers = [
    [/\.claude\//, '.claude/'],
    [/\.opencode\//, '.opencode/'],
    [/CLAUDE\.md/, 'CLAUDE.md'],
    [/\b(?:Agent|Task)\(|`(?:Agent|Task)`|\b(?:Agent|Task) tool\b|\bferramenta `?(?:Agent|Task)\b/, 'ferramenta Agent/Task'],
  ];
  assert.deepEqual(markers.filter(([re]) => re.test(text)).map(([, label]) => label), []);
});

// --- critério 2 ------------------------------------------------------------------------------------

test('criterio 2 (piso): a condição de emissão liga o bloco ao ok do operador', () => {
  const hits = paragraphs(skillText()).filter((p) => /\bok\b/i.test(p) && /operador/i.test(p) && /emit|emiss/i.test(p));
  assert.ok(hits.length >= 1, 'nenhum parágrafo liga a emissão do bloco ao ok do operador');
});

test('criterio 2 (piso): quando não emite, a skill diz o que ainda falta', () => {
  const hits = paragraphs(skillText()).filter((p) => /falta/i.test(p) && /emit|emiss|bloco/i.test(p));
  assert.ok(hits.length >= 1, 'nenhum parágrafo diz o que falta antes de emitir');
});

// --- critério 1 ------------------------------------------------------------------------------------

test('criterio 1: .agents/skills/k-discover tem SKILL.md com name: k-discover e description', () => {
  skillFiles();
  const text = readText(SKILL_MD);
  assert.equal(frontmatterField(text, 'name'), ID);
  assert.ok(frontmatterField(text, 'description'), 'SKILL.md sem description:');
});

test('criterio 1: as referências de harness (claude, opencode, codex) existem, não estão vazias e o SKILL.md aponta para elas', () => {
  skillFiles();
  const missing = HARNESS_REFS.filter((h) => {
    const f = path.join(SKILL_DIR, 'references', `${h}.md`);
    return !existsSync(f) || readText(f).trim() === '';
  });
  assert.deepEqual(missing, [], 'referência de harness ausente ou vazia');
  const skill = readText(SKILL_MD);
  assert.deepEqual(HARNESS_REFS.filter((h) => !skill.includes(`references/${h}.md`)), [], 'SKILL.md não aponta para a referência');
});

test('criterio 1: o SKILL.md tem as seis seções do bloco, com os rótulos literais', () => {
  skillFiles();
  const text = flat(readText(SKILL_MD));
  assert.deepEqual(BLOCK_SECTIONS.filter((s) => !text.includes(s)), []);
});

test('criterio 1 (piso): os passos exploram, rodam docs-check stale e entrevistam uma pergunta por vez', () => {
  const text = flat(skillText());
  const missing = [
    [/explor/i, 'explora'],
    [/docs-check(?:\.mjs)? stale/, 'docs-check stale'],
    [/uma (?:pergunta )?(?:por|de cada) vez/i, 'uma por vez'],
    [/objetivo/i, 'entrada: objetivo'],
  ].filter(([re]) => !re.test(text)).map(([, label]) => label);
  assert.deepEqual(missing, []);
});

test('criterio 1: o Claude vê a skill pelo link relativo .claude/skills/k-discover', () => {
  const link = at('.claude', 'skills', ID);
  let st;
  try {
    st = lstatSync(link);
  } catch {
    assert.fail(`.claude/skills/${ID} não existe`);
  }
  assert.ok(st.isSymbolicLink(), `.claude/skills/${ID} não é symlink`);
  assert.equal(readlinkSync(link), `../../.agents/skills/${ID}`);
  assert.ok(existsSync(link), `.claude/skills/${ID} é link quebrado`);
  assert.equal(realpathSync(link), realpathSync(SKILL_DIR));
});

test('criterio 1: toolkit/catalog.json lista k-discover como skill padrao em .agents/skills', () => {
  const it = catalogItem(ID);
  assert.ok(it, `${ID} fora do catálogo`);
  assert.equal(it.tipo, 'skill');
  assert.equal(it.estado, 'padrao');
  assert.equal(it.caminho, `.agents/skills/${ID}`);
});

test('criterio 1: com a k-discover no catálogo, o portão Catálogo sai com 0', () => {
  assert.ok(catalogItem(ID), `${ID} fora do catálogo`);
  skillFiles();
  const r = spawnSync('node', ['scripts/catalog/catalog-check.mjs'], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

// --- critério 3 ------------------------------------------------------------------------------------

test('criterio 3: as seções de entrada do bloco são as que o SKILL.md da k-task espera, com a mesma grafia', () => {
  const kTask = flat(readText(K_TASK_MD));
  assert.deepEqual(K_TASK_ENTRY.filter((l) => !kTask.includes(l)), [], 'a k-task mudou os rótulos de entrada');
  skillFiles();
  const text = flat(readText(SKILL_MD));
  assert.deepEqual(K_TASK_ENTRY.filter((l) => !text.includes(l)), []);
});

test('criterio 3 (piso): o bloco é colado na chamada da k-task, em outra sessão', () => {
  const hits = paragraphs(skillText()).filter((p) => /\/k-task\b/.test(p) && /sess[ãa]o/i.test(p));
  assert.ok(hits.length >= 1, 'nenhum parágrafo diz que o bloco vai colado em /k-task numa outra sessão');
});

// --- critério 4 ------------------------------------------------------------------------------------

test('criterio 4 (piso): a validação de docs é só dos docs que a skill usa para perguntar', () => {
  const hits = paragraphs(skillText()).filter((p) => /\bdocs?\b/i.test(p) && /confer|valid/i.test(p) && /\busa\b|usad|usar/i.test(p));
  assert.ok(hits.length >= 1, 'nenhum parágrafo limita a conferência aos docs usados');
});

test('criterio 4 (piso): a divergência cita arquivo e evidência', () => {
  const hits = paragraphs(skillText()).filter((p) => /DIVERG[ÊE]NCIA|diverg[êe]ncia/.test(p) && /arquivo/i.test(p) && /evid[êe]ncia/i.test(p));
  assert.ok(hits.length >= 1, 'nenhum parágrafo pede arquivo e evidência na divergência');
});

// --- critério 5 ------------------------------------------------------------------------------------

test('criterio 5 (piso): o formato da pergunta tem problema em linguagem simples, opções com consequência e recomendação com o porquê', () => {
  const ps = paragraphs(skillText());
  const missing = [
    [(p) => /problema/i.test(p) && /(?:sem jarg[ãa]o|linguagem simples|uma frase)/i.test(p), 'problema em linguagem simples'],
    [(p) => /op[çc](?:ão|ões)/i.test(p) && /consequ[êe]ncia/i.test(p), 'opções com consequência'],
    [(p) => /recomenda/i.test(p) && /porqu[êe]|por qu[êe]/i.test(p), 'recomendação com o porquê'],
  ].filter(([pred]) => !ps.some(pred)).map(([, label]) => label);
  assert.deepEqual(missing, []);
});

// --- critério 7 ------------------------------------------------------------------------------------

test('criterio 7: a seção Entrada do SKILL.md da k-task cita a k-discover como opcional', () => {
  const entrada = section(readText(K_TASK_MD), 'Entrada');
  assert.ok(entrada, 'SKILL.md da k-task sem a seção "## Entrada"');
  const hits = paragraphs(entrada).filter((p) => p.includes(ID) && /opcional/i.test(p));
  assert.ok(hits.length >= 1, 'a seção Entrada não cita a k-discover como opcional');
});

test('criterio 7: o inventário do Claude (.claude/README.md) tem a linha da k-discover na tabela de skills', () => {
  const rows = readText(at('.claude', 'README.md')).split('\n').filter((l) => l.startsWith('|'));
  assert.ok(rows.some((l) => l.split('|')[1]?.trim() === `\`${ID}\``), '.claude/README.md sem a linha `k-discover`');
});

test('criterio 7: o README.md da raiz cita a k-discover', () => {
  assert.match(readText(at('README.md')), /\bk-discover\b/);
});

// --- critério 8 (fatia D) --------------------------------------------------------------------------
// O ensaio em si (três chamadas de subagente, com `git status` limpo depois de cada uma) não é determinístico e
// se confere pela saída na entrega. Aqui fica só a parte durável: a medição que o ensaio não faz vira linha do
// backlog. A spec não fixa a redação nem a coluna; o piso é uma linha de dados que fale de turnos e de tempo.

test('criterio 8 (só a linha do backlog): turnos e tempo, não medidos no ensaio, viram linha do backlog', () => {
  const backlog = at('docs', 'planned', 'backlog.md');
  assert.ok(existsSync(backlog), 'docs/planned/backlog.md não existe');
  const rows = readText(backlog).split('\n').filter((l) => l.startsWith('|'));
  assert.ok(rows.some((l) => /^\|\s*Item\s*\|/.test(l)), 'backlog sem o cabeçalho da tabela');
  const data = rows.filter((l) => !/^\|\s*Item\s*\|/.test(l) && !/^\|\s*-{3}/.test(l));
  const hits = data.filter((l) => /\bturnos?\b/i.test(l) && /\btempo\b/i.test(l));
  assert.ok(hits.length >= 1, 'nenhuma linha do backlog registra a medição de turnos e tempo que o ensaio não faz');
});
