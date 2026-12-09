// Fatia 3a de docs/implemented/processo/k-toolkit-task.md: a skill k-task, o contrato toolkit/lifecycle/,
// o comando fino do OpenCode, a k-audit-docs e o template de spec (critérios 1, 6, 7, 8, 9 e 10).
// Lê só o repositório real: uma SKILL.md de fixture sob tests/ seria segunda cópia com o mesmo name: e quebraria
// o critério 1 da biblioteca (tests/library/biblioteca.test.mjs). Os termos de roteamento são montados em tempo
// de execução para este arquivo não se achar na varredura de tests/lifecycle/sem-roteamento.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, lstatSync, readFileSync, readdirSync, readlinkSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const at = (...p) => path.join(ROOT, ...p);
const rel = (f) => path.relative(ROOT, f).split(path.sep).join('/');

const SKILL_DIR = at('.agents', 'skills', 'k-task');
const AUDIT_DIR = at('.agents', 'skills', 'k-audit-docs');
const LIFECYCLE_DIR = at('toolkit', 'lifecycle');
const OPENCODE_CMD = at('.opencode', 'commands', 'k-task.md');
const TEMPLATE = at('docs', 'implemented', 'processo', 'feature-spec-template.md');
const CATALOG = at('toolkit', 'catalog.json');
// Montado por concatenação: a busca do critério 4 de k-toolkit-migracao.md cobre tests/.
const ECC_SYNC = 'ecc' + '-sync';

const REFERENCES = ['vias', 'spec', 'construir', 'verificar', 'entrega', 'claude', 'opencode'];
const ENTRY_LABELS = ['OBJETIVO', 'FLUXO DESEJADO', 'CRITÉRIOS DE ACEITE'];
// As vias da seção "/k-task" da spec; "editar spec/delta" aparece como as duas palavras.
const VIAS = [/sem spec/i, /corre[çc][ãa]o/i, /ajuste pontual/i, /delta/i, /spec nova/i];
const ROLES = ['test-author', 'acceptance-verifier'];
const MOVED_RULES = [
  'code-review', 'coding-style', 'development-workflow', 'docs-writing', 'feature-lifecycle',
  'git-workflow', 'patterns', 'security', 'testing', 'verification',
];
// Os mesmos marcadores de harness que o portão Catálogo recusa fora de references/<harness>.md.
const HARNESS_MARKERS = [
  [/\.claude\//, '.claude/'],
  [/\.opencode\//, '.opencode/'],
  [/CLAUDE\.md/, 'CLAUDE.md'],
  [/\b(?:Agent|Task)\(|`(?:Agent|Task)`|\b(?:Agent|Task) tool\b|\bferramenta `?(?:Agent|Task)\b/, 'ferramenta Agent/Task'],
];
const T_ROUTING = ['model', 'routing'].join('-');
const T_ROUTING_DOC = ['roteamento', 'de', 'modelos'].join('-');

const readText = (f) => readFileSync(f, 'utf8');
// Os docs quebram a prosa por volta da coluna 115: uma expressão de várias palavras pode cruzar a linha.
const flat = (text) => text.replace(/\s+/g, ' ');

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

const frontmatterBlock = (text) => text.replace(/\r\n/g, '\n').match(/^---\n([\s\S]*?)\n---(?:\n|$)/)?.[1] ?? null;
const frontmatterField = (text, key) =>
  frontmatterBlock(text)?.match(new RegExp(`^${key}:[ \\t]*["']?([^"'#\\n]+?)["']?[ \\t]*(?:#.*)?$`, 'm'))?.[1] ?? null;

/** Os arquivos da skill k-task, garantindo que ela existe e não está vazia (negativa sobre nada não vale). */
function skillFiles() {
  assert.ok(existsSync(path.join(SKILL_DIR, 'SKILL.md')), '.agents/skills/k-task/SKILL.md não existe');
  const files = markdownUnder(SKILL_DIR);
  for (const f of files) assert.ok(readText(f).trim().length > 0, `${rel(f)} vazio`);
  return files;
}

/** O texto do contrato: toolkit/lifecycle/*.md mais as referências da k-task, cada parte presente. */
function contractText() {
  const lifecycle = markdownUnder(LIFECYCLE_DIR);
  assert.ok(lifecycle.length >= 1, 'toolkit/lifecycle/ sem nenhum .md');
  const refsDir = path.join(SKILL_DIR, 'references');
  const refs = markdownUnder(refsDir);
  assert.ok(refs.length >= REFERENCES.length, `.agents/skills/k-task/references/ com ${refs.length} arquivo(s)`);
  return [...lifecycle, ...refs].map(readText).join('\n\n');
}

/** O texto do comando sem o frontmatter: a description não é corpo do fluxo. */
const bodyOf = (text) => text.replace(/\r\n/g, '\n').replace(/^---\n[\s\S]*?\n---(?:\n|$)/, '');

const lifecycleText = () => {
  const files = markdownUnder(LIFECYCLE_DIR);
  assert.ok(files.length >= 1, 'toolkit/lifecycle/ sem nenhum .md');
  return files.map(readText).join('\n\n');
};

const paragraphs = (text) => text.split(/\n\s*\n/).map(flat);

function catalogItem(id) {
  assert.ok(existsSync(CATALOG), 'toolkit/catalog.json não existe');
  const items = JSON.parse(readText(CATALOG));
  assert.ok(Array.isArray(items), 'toolkit/catalog.json não é uma lista');
  return items.find((x) => x.id === id);
}

/** O link do Claude: symlink relativo exato para a cópia canônica, sem seguir o link para decidir. */
function assertClaudeLink(id) {
  const link = at('.claude', 'skills', id);
  let st;
  try {
    st = lstatSync(link);
  } catch {
    assert.fail(`.claude/skills/${id} não existe`);
  }
  assert.ok(st.isSymbolicLink(), `.claude/skills/${id} não é symlink`);
  assert.equal(readlinkSync(link), `../../.agents/skills/${id}`);
  assert.ok(existsSync(link), `.claude/skills/${id} é link quebrado`);
  assert.equal(realpathSync(link), realpathSync(at('.agents', 'skills', id)));
}

// --- critério 1: caminhos de exceção ---------------------------------------------------------------

test('criterio 1: o comando do OpenCode só carrega a skill: cita k-task e nenhuma via, papel ou portão', () => {
  assert.ok(existsSync(OPENCODE_CMD), '.opencode/commands/k-task.md não existe');
  const text = flat(bodyOf(readText(OPENCODE_CMD)));
  assert.match(text, /\bk-task\b/, 'o corpo do comando não nomeia a skill k-task');
  const leaked = [
    ...VIAS.filter((re) => re.test(text)).map(String),
    ...ROLES.filter((r) => text.includes(r)),
    ...(/port[õo]es?\b/i.test(text) ? ['portões'] : []),
  ];
  assert.deepEqual(leaked, [], 'o comando fino repete parte do fluxo');
});

test('criterio 1: o SKILL.md da k-task não cita caminho nem ferramenta de um harness só', () => {
  skillFiles();
  const text = readText(path.join(SKILL_DIR, 'SKILL.md'));
  const hits = HARNESS_MARKERS.filter(([re]) => re.test(text)).map(([, label]) => label);
  assert.deepEqual(hits, []);
});

test('criterio 1: fora de references/<harness>.md, nenhum arquivo da k-task cita caminho de harness', () => {
  const files = skillFiles().filter((f) => !/references[\\/](claude|opencode)\.md$/.test(f));
  const hits = files.flatMap((f) =>
    HARNESS_MARKERS.filter(([re]) => re.test(readText(f))).map(([, label]) => `${rel(f)}: ${label}`));
  assert.deepEqual(hits, []);
});

test('criterio 1: não há segundo corpo do fluxo em comando, agent ou outra skill', () => {
  // Corpo do fluxo = arquivo de instrução que nomeia as cinco vias. Regras e docs que resumem o processo ficam
  // fora da varredura: o critério fala de corpo do fluxo, não de menção a ele.
  skillFiles();
  const dirs = [
    at('.claude', 'commands'), at('.claude', 'agents'), at('.opencode', 'commands'), at('.opencode', 'agents'),
    at('.agents', 'skills'), at('toolkit', 'stack'), at('toolkit', 'agents'),
  ];
  const allowed = [SKILL_DIR + path.sep];
  const hits = dirs.flatMap((d) => markdownUnder(d))
    .filter((f) => !allowed.some((a) => f === a || f.startsWith(a)))
    .filter((f) => VIAS.every((re) => re.test(flat(readText(f)))))
    .map(rel);
  assert.deepEqual(hits, []);
});

test('criterio 1: o Claude não ganha um comando k-task próprio, só o link para a skill', () => {
  assert.equal(existsSync(at('.claude', 'commands', 'k-task.md')), false, '.claude/commands/k-task.md existe');
  assertClaudeLink('k-task');
});

// --- critério 1: estrutura -------------------------------------------------------------------------

test('criterio 1: .agents/skills/k-task tem SKILL.md com name: k-task e description', () => {
  skillFiles();
  const text = readText(path.join(SKILL_DIR, 'SKILL.md'));
  assert.equal(frontmatterField(text, 'name'), 'k-task');
  assert.ok(frontmatterField(text, 'description'), 'SKILL.md sem description:');
});

test('criterio 1: as sete referências nomeadas pela spec existem e não estão vazias', () => {
  const missing = REFERENCES.filter((r) => {
    const f = path.join(SKILL_DIR, 'references', `${r}.md`);
    return !existsSync(f) || readText(f).trim() === '';
  });
  assert.deepEqual(missing, []);
});

test('criterio 1: o SKILL.md expõe a entrada (OBJETIVO, FLUXO DESEJADO, CRITÉRIOS DE ACEITE) e as vias', () => {
  skillFiles();
  const text = flat(readText(path.join(SKILL_DIR, 'SKILL.md')));
  assert.deepEqual(ENTRY_LABELS.filter((l) => !text.includes(l)), [], 'rótulo de entrada ausente');
  assert.deepEqual(VIAS.filter((re) => !re.test(text)).map(String), [], 'via ausente do SKILL.md');
});

test('criterio 1: o SKILL.md aponta para cada referência de fase e de harness', () => {
  skillFiles();
  const text = readText(path.join(SKILL_DIR, 'SKILL.md'));
  assert.deepEqual(REFERENCES.filter((r) => !text.includes(`references/${r}.md`)), []);
});

test('criterio 1: as referências de harness dizem como chamar o papel independente e o que o hook cobre', () => {
  for (const h of ['claude', 'opencode']) {
    const f = path.join(SKILL_DIR, 'references', `${h}.md`);
    assert.ok(existsSync(f), `references/${h}.md não existe`);
    const text = readText(f);
    assert.ok(ROLES.some((r) => text.includes(r)) || /papel/i.test(text), `references/${h}.md não fala do papel`);
    assert.match(text, /hook/i, `references/${h}.md não diz o que o hook cobre`);
  }
});

test('criterio 1: todo toolkit/lifecycle/<arquivo>.md citado pela k-task ou pela k-audit-docs existe', () => {
  const files = [...skillFiles(), ...markdownUnder(AUDIT_DIR)];
  const cited = new Set(files.flatMap((f) => [...readText(f).matchAll(/toolkit\/lifecycle\/([\w.-]+\.md)/g)].map((m) => m[1])));
  assert.ok(cited.size >= 1, 'a k-task não cita nenhum arquivo de toolkit/lifecycle/');
  assert.deepEqual([...cited].filter((name) => !existsSync(path.join(LIFECYCLE_DIR, name))), []);
});

test('OpenCode: k-task chama os revisores instalados em vez de dispensar revisão independente', () => {
  const text = readText(path.join(SKILL_DIR, 'references', 'opencode.md'));
  const reviewers = text.split('## Revisores\n')[1]?.split('\n## ')[0];
  assert.ok(reviewers, 'seção de revisores ausente');
  for (const role of ['code-reviewer', 'security-reviewer', 'silent-failure-hunter']) {
    assert.ok(reviewers.includes(`\`${role}\``), `referência não chama ${role}`);
    const adapter = readText(at('.opencode', 'agents', `${role}.md`));
    assert.equal(frontmatterField(adapter, 'mode'), 'subagent');
    assert.match(adapter, /edit: deny/);
  }
  assert.match(reviewers, /ferramenta `subagent`/);
  assert.match(flat(reviewers), /não (?:estiver|estiverem) dispon[íi]ve/i);
  assert.doesNotMatch(flat(reviewers), /recebe só os dois papéis|não têm equivalente|essas revisões não aconteceram/);
});

test('criterio 1: toolkit/catalog.json lista k-task como skill padrao de origem local (nomeOriginal k0d3r-task)', () => {
  const it = catalogItem('k-task');
  assert.ok(it, 'k-task fora do catálogo');
  assert.equal(it.tipo, 'skill');
  assert.equal(it.estado, 'padrao');
  assert.equal(it.caminho, '.agents/skills/k-task');
  // Origem local, como a do k-pr ("k0d3r-template (local)"): a spec nomeia a origem, não o texto exato do campo.
  assert.match(it.origem?.fonte ?? '', /k0d3r-template/);
  assert.equal(it.origem?.nomeOriginal, 'k0d3r-task');
});

// --- critério 6 ------------------------------------------------------------------------------------

test('criterio 6: nenhum arquivo da k-task recomenda modelo nem cita arquivo de roteamento', () => {
  const MODEL = /\b(opus|sonnet|haiku|fable|gpt-\d)/i;
  const hits = [];
  for (const f of skillFiles()) {
    readText(f).split('\n').forEach((line, i) => {
      if (MODEL.test(line) || line.includes(T_ROUTING) || line.includes(T_ROUTING_DOC) || /^\s*model:/.test(line) || /`\/model`/.test(line)) {
        hits.push(`${rel(f)}:${i + 1}: ${line.trim()}`);
      }
    });
  }
  assert.deepEqual(hits, []);
});

test('criterio 6: a k-task cita toolkit/catalog.json e não o catálogo do ECC', () => {
  const files = skillFiles();
  const all = files.map(readText).join('\n');
  assert.ok(all.includes('toolkit/catalog.json'), 'a k-task não cita toolkit/catalog.json');
  const hits = files.flatMap((f) => readText(f).split('\n').map((line, i) => [f, i + 1, line]))
    .filter(([, , line]) => new RegExp(`${ECC_SYNC}|Ferramentas do ECC|adopted: false`).test(line))
    .map(([f, n, line]) => `${rel(f)}:${n}: ${line.trim()}`);
  assert.deepEqual(hits, []);
});

test('criterio 6: o template de spec tem "Ferramentas do catálogo para esta tarefa" no lugar da seção do ECC', () => {
  const text = readText(TEMPLATE);
  assert.equal(text.match(/^## Ferramentas do catálogo para esta tarefa\s*$/gm)?.length ?? 0, 1, 'seção nova ausente');
  assert.doesNotMatch(text, /Ferramentas do ECC/, 'a seção do ECC ficou');
  assert.doesNotMatch(text, new RegExp(`${ECC_SYNC}|adopted: false`), 'o template ainda manda ao catálogo do ECC');
});

// O conjunto proponível passou a `opcional` e `stack` na fatia D de
// docs/implemented/processo/k-toolkit-revisores-e-portoes.md: `candidato` não tem conteúdo no pacote.
test('criterio 6: a seção do template manda aos itens opcional ou stack de toolkit/catalog.json, como proposta', () => {
  const text = readText(TEMPLATE).replace(/\r\n/g, '\n');
  const section = text.match(/^## Ferramentas do catálogo para esta tarefa\s*\n([\s\S]*?)(?=^## |(?![\s\S]))/m)?.[1];
  assert.ok(section, 'seção "Ferramentas do catálogo para esta tarefa" ausente');
  assert.match(section, /toolkit\/catalog\.json/);
  assert.match(section, /`opcional`/);
  assert.match(section, /`stack`/);
  assert.doesNotMatch(section.replace(/\s+/g, ' '), /`candidato`\s*(?:,|\bou\b|\be\b|\/)\s*`(?:stack|opcional)`/);
  assert.match(section, /[Pp]roposta/);
});

// --- critério 7 ------------------------------------------------------------------------------------

test('criterio 7: as instruções não citam regra movida pelo caminho antigo .claude/rules/common/', () => {
  const OLD = new RegExp(`(?:\\.claude/rules/common/|\\.\\./rules/common/)(?:${MOVED_RULES.join('|')})\\.md`);
  const files = [
    at('CLAUDE.md'), at('AGENTS.md'), at('README.md'),
    ...markdownUnder(at('.claude', 'commands')), ...markdownUnder(at('.claude', 'agents')),
    ...markdownUnder(at('.claude', 'rules')), ...markdownUnder(at('.agents', 'skills')), ...markdownUnder(at('toolkit')),
  // toolkit/templates/ fica fora: a spec não diz onde as regras moram num projeto instalado.
  ].filter((f) => existsSync(f) && !f.startsWith(at('toolkit', 'templates') + path.sep));
  const hits = files.flatMap((f) => readText(f).split('\n').map((line, i) => [f, i + 1, line]))
    .filter(([, , line]) => OLD.test(line))
    .map(([f, n]) => `${rel(f)}:${n}`);
  assert.deepEqual(hits, []);
});

test('criterio 7: os portões Catálogo e docs-check links saem com 0', () => {
  for (const args of [['scripts/catalog/catalog-check.mjs'], ['scripts/docs-check/docs-check.mjs', 'links']]) {
    const r = spawnSync('node', args, { cwd: ROOT, encoding: 'utf8' });
    assert.equal(r.status, 0, `${args.join(' ')}: ${r.stdout}${r.stderr}`);
  }
});

// --- critério 8 (piso: o critério é semântico e se confere em ensaio real, T2, T3 e T5 da spec 4) ----

test('criterio 8 (piso): o contrato nomeia aprovação explícita, test-author e acceptance-verifier', () => {
  const text = contractText();
  const explicit = paragraphs(text).filter((p) => /aprova/i.test(p) && /expl[íi]cit/i.test(p));
  assert.ok(explicit.length >= 1, 'nenhum parágrafo fala de aprovação explícita');
  for (const r of ROLES) assert.ok(text.includes(r), `contrato sem ${r}`);
  assert.match(lifecycleText(), /test-author/, 'toolkit/lifecycle/ não fala do test-author');
  assert.match(lifecycleText(), /acceptance-verifier/, 'toolkit/lifecycle/ não fala do acceptance-verifier');
});

test('criterio 8 (piso): o contrato relata o resultado por harness como passou, falhou ou não testado', () => {
  const text = flat(contractText());
  const missing = ['passou', 'falhou', 'não testado'].filter((r) => !text.includes(r));
  assert.deepEqual(missing, []);
});

test('criterio 8 (piso): um harness que não chama papel independente declara bloqueio', () => {
  assert.match(contractText(), /bloque/i);
});

// --- critério 9 (piso) -----------------------------------------------------------------------------

test('criterio 9 (piso): o contrato condiciona PR a pedido explícito', () => {
  const hits = paragraphs(contractText()).filter((p) => /\bPRs?\b/.test(p) && /ped[eio]|peça/i.test(p));
  assert.ok(hits.length >= 1, 'nenhum parágrafo liga PR a pedido');
});

test('criterio 9 (piso): o contrato separa a aprovação da spec da graduação', () => {
  const hits = paragraphs(contractText()).filter((p) => /gradu/i.test(p) && /aprova/i.test(p));
  assert.ok(hits.length >= 1, 'nenhum parágrafo trata de graduação e aprovação juntas');
});

// --- critério 10 -----------------------------------------------------------------------------------

test('criterio 10 (piso): o contrato de entrega cita docs-check diff e links e as duas linhas por doc', () => {
  const text = flat(contractText());
  assert.match(text, /docs-check/);
  assert.match(text, /\bdiff\b/);
  assert.match(text, /\blinks\b/);
  assert.ok(text.includes('atualizado'), 'contrato sem "atualizado"');
  assert.ok(text.includes('conferido, sem mudança'), 'contrato sem "conferido, sem mudança"');
});

test('criterio 10: docs-check stale segue disponível e sai com 0', () => {
  const r = spawnSync('node', ['scripts/docs-check/docs-check.mjs', 'stale'], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /docs-check stale:/);
});

test('criterio 10: k-audit-docs existe como skill, com link do Claude, e o comando audit-docs sai', () => {
  const file = path.join(AUDIT_DIR, 'SKILL.md');
  assert.ok(existsSync(file), '.agents/skills/k-audit-docs/SKILL.md não existe');
  const text = readText(file);
  assert.equal(frontmatterField(text, 'name'), 'k-audit-docs');
  assert.ok(frontmatterField(text, 'description'), 'SKILL.md sem description:');
  assertClaudeLink('k-audit-docs');
  assert.equal(existsSync(at('.claude', 'commands', 'audit-docs.md')), false, '.claude/commands/audit-docs.md ficou');
});

test('criterio 10 (piso): k-audit-docs mantém a parada de aprovação antes de corrigir e usa docs-check stale', () => {
  const files = markdownUnder(AUDIT_DIR);
  assert.ok(files.length >= 1, '.agents/skills/k-audit-docs sem arquivos');
  const text = files.map(readText).join('\n');
  assert.match(text, /aprova/i);
  assert.match(text, /docs-check\.mjs stale|docs-check stale/);
});

test('criterio 10: toolkit/catalog.json lista k-audit-docs como skill padrao de origem local (nomeOriginal audit-docs)', () => {
  const it = catalogItem('k-audit-docs');
  assert.ok(it, 'k-audit-docs fora do catálogo');
  assert.equal(it.tipo, 'skill');
  assert.equal(it.estado, 'padrao');
  assert.equal(it.caminho, '.agents/skills/k-audit-docs');
  assert.match(it.origem?.fonte ?? '', /k0d3r-template/);
  assert.equal(it.origem?.nomeOriginal, 'audit-docs');
});

// Só o link para o comando que sai: o doc pode citar a linha do hook toolset-staleness, que hoje diz
// "(k-audit-docs)".
test('criterio 10: verificacao-de-docs.md cita k-audit-docs e não aponta para o comando audit-docs', () => {
  const text = readText(at('docs', 'implemented', 'processo', 'verificacao-de-docs.md'));
  assert.match(text, /k-audit-docs/);
  assert.doesNotMatch(text, /commands\/audit-docs\.md/);
});
