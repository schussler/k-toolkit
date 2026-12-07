// Critério 2 (e o portão "Catálogo") de docs/in-progress/processo/k-toolkit-biblioteca.md, fatia 2a.
// Cada fixture é um repositório descartável montado em tempo de execução, com ids fictícios (k-alfa…): uma
// SKILL.md estática sob tests/ seria uma segunda cópia com o mesmo name: e quebraria o critério 1.
// O checador é exercitado só pela linha de comando que a spec nomeia, `node scripts/catalog/catalog-check.mjs`,
// rodada na raiz da fixture (cópia de scripts/ dentro dela, git init), para valer com a raiz vinda do cwd, do
// git ou da posição do próprio script.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { evaluate } from '../../scripts/hooks/guard-shell.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const CHECK_REL = path.join('scripts', 'catalog', 'catalog-check.mjs');
const CHECK = path.join(ROOT, CHECK_REL);

// Uma quebra (exceção não tratada, ou um catch genérico que só imprime e.message) também sai com ≠ 0 e pode
// citar o id pelo caminho do ENOENT: não é recusa.
const CRASH = /^\s+at .+:\d+:\d+\)?\s*$|node:internal|Uncaught|UnhandledPromiseRejection|\b(TypeError|ReferenceError|SyntaxError|RangeError|ENOENT|ENOTDIR|EISDIR|ELOOP)\b|Cannot read propert|is not a function|is not iterable/m;

// Forma assumida do contêiner: a spec mostra só uma entrada ("um item por entrada"). Ponto único de troca.
const catalogText = (items) => `${JSON.stringify(items, null, 2)}\n`;

const skillMd = (name, body = 'Veja o [guia](references/guia.md).', { description = true } = {}) =>
  [
    '---',
    `name: ${name}`,
    ...(description ? [`description: Use quando precisar do exemplo ${name} do catálogo de teste.`] : []),
    '---',
    '',
    `# ${name}`,
    '',
    body,
    '',
  ].join('\n');

const item = (id, estado, caminho, extra = {}) => ({
  id,
  tipo: 'skill',
  estado,
  ...(caminho ? { caminho } : {}),
  origem: { fonte: 'exemplo/fonte', caminho: `skills/origem-de-${id}`, ref: 'abc1234', nomeOriginal: `origem-de-${id}` },
  licenca: 'MIT',
  atribuicao: 'Exemplo',
  adaptacao: 'nenhuma',
  dependencias: [],
  ...extra,
});

const canonicalSkill = (dir, id, body) => ({
  [`${dir}/${id}/SKILL.md`]: skillMd(id, body),
  [`${dir}/${id}/references/guia.md`]: '# Guia\n\nTexto de apoio.\n',
});

/** Fixture válida na leitura mais estrita: dois `padrao` com link relativo do Claude, um `stack`, um candidato e um rejeitado. */
function baseline() {
  return {
    catalog: [
      item('k-alfa', 'padrao', '.agents/skills/k-alfa'),
      item('k-beta', 'padrao', '.agents/skills/k-beta'),
      item('k-gama', 'stack', 'toolkit/stack/k-gama'),
      item('k-delta', 'candidato', null, { motivo: 'por demanda' }),
      item('k-epsilon', 'rejeitado', null, { motivo: 'duplica outra skill' }),
    ],
    files: {
      ...canonicalSkill('.agents/skills', 'k-alfa'),
      ...canonicalSkill('.agents/skills', 'k-beta'),
      ...canonicalSkill('toolkit/stack', 'k-gama'),
    },
    links: {
      '.claude/skills/k-alfa': '../../.agents/skills/k-alfa',
      '.claude/skills/k-beta': '../../.agents/skills/k-beta',
    },
  };
}

const withCatalog = (fx, catalog) => ({ ...fx, catalog });
const withFiles = (fx, files) => ({ ...fx, files: { ...fx.files, ...files } });
const withoutFiles = (fx, prefix) => ({
  ...fx,
  files: Object.fromEntries(Object.entries(fx.files).filter(([rel]) => !rel.startsWith(prefix))),
});
const withLinks = (fx, links) => ({ ...fx, links: { ...fx.links, ...links } });
const editItem = (fx, id, edit) => withCatalog(fx, fx.catalog.map((it) => (it.id === id ? edit(it) : it)));

const ROOTS = [];
after(() => {
  for (const root of ROOTS) rmSync(root, { recursive: true, force: true });
});

function materialize(fx) {
  const root = mkdtempSync(path.join(tmpdir(), 'catalog-check-'));
  ROOTS.push(root);
  for (const [rel, text] of Object.entries(fx.files)) {
    mkdirSync(path.join(root, path.dirname(rel)), { recursive: true });
    writeFileSync(path.join(root, rel), text);
  }
  for (const [rel, target] of Object.entries(fx.links)) {
    mkdirSync(path.join(root, path.dirname(rel)), { recursive: true });
    symlinkSync(typeof target === 'function' ? target(root) : target, path.join(root, rel), 'dir');
  }
  mkdirSync(path.join(root, 'toolkit'), { recursive: true });
  const catalog = typeof fx.catalog === 'string' ? fx.catalog : catalogText(fx.catalog);
  writeFileSync(path.join(root, 'toolkit', 'catalog.json'), catalog);
  cpSync(path.join(ROOT, 'scripts'), path.join(root, 'scripts'), { recursive: true });
  const git = (args) =>
    spawnSync('git', ['-C', root, ...args], {
      encoding: 'utf8',
      env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null' },
    });
  assert.equal(git(['init', '-q', '-b', 'main']).status, 0, 'git init da fixture falhou');
  assert.equal(git(['add', '-A']).status, 0, 'git add da fixture falhou');
  return root;
}

function runCheck(fx) {
  assert.ok(existsSync(CHECK), `${CHECK_REL} não existe`);
  const root = materialize(fx);
  const r = spawnSync(process.execPath, [path.join(root, CHECK_REL)], { cwd: root, encoding: 'utf8' });
  return { ...r, out: `${r.stdout ?? ''}${r.stderr ?? ''}` };
}

function assertPasses(fx, label) {
  const r = runCheck(fx);
  assert.equal(r.signal, null, `${label}: morto por sinal ${r.signal}`);
  assert.equal(r.status, 0, `${label}: deveria sair com 0\n${r.out}`);
}

/** `reason`, quando dado, prova que a recusa veio do defeito montado, e não de outro que a fixture também tenha. */
function assertRefuses(fx, id, reason) {
  assertPasses(baseline(), 'fixture-base');
  const r = runCheck(fx);
  assert.equal(r.signal, null, `morto por sinal ${r.signal}`);
  assert.equal(typeof r.status, 'number');
  assert.notEqual(r.status, 0, `deveria sair com ≠ 0 nomeando ${id}\n${r.out}`);
  assert.doesNotMatch(r.out, CRASH, `quebrou em vez de recusar:\n${r.out}`);
  assert.ok(r.out.includes(id), `a saída não nomeia ${id}:\n${r.out}`);
  if (reason) assert.match(r.out, reason, `a recusa não é pelo defeito montado:\n${r.out}`);
}

// --- controles: o que tem de passar ---------------------------------------------------------------

test('criterio 2: sai com 0 no repositório', () => {
  assert.ok(existsSync(CHECK), `${CHECK_REL} não existe`);
  const r = spawnSync(process.execPath, [CHECK], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(r.status, 0, `${r.stdout}${r.stderr}`);
});

test('criterio 2: fixture válida (padrao com link relativo, stack sem link, candidato e rejeitado sem conteúdo) sai com 0', () => {
  assertPasses(baseline(), 'fixture-base');
});

test('criterio 2: caminho de harness dentro de references/claude.md e references/opencode.md é aceito', () => {
  const body = 'Detalhes por harness: [Claude](references/claude.md) e [OpenCode](references/opencode.md).';
  const fx = withFiles(baseline(), {
    '.agents/skills/k-alfa/SKILL.md': skillMd('k-alfa', body),
    '.agents/skills/k-alfa/references/claude.md': '# Claude\n\nO link fica em `.claude/skills/k-alfa`; veja o `CLAUDE.md`.\n',
    '.agents/skills/k-alfa/references/opencode.md': '# OpenCode\n\nA configuração fica em `.opencode/`.\n',
  });
  assertPasses(fx, 'referência por harness');
});

// --- recusas: um defeito por fixture --------------------------------------------------------------

test('criterio 2: item padrao sem diretório é recusado, nomeando o item', () => {
  const fx = withCatalog(baseline(), [...baseline().catalog, item('k-omega', 'padrao', '.agents/skills/k-omega')]);
  assertRefuses(fx, 'k-omega');
});

test('criterio 2: item stack sem diretório é recusado, nomeando o item', () => {
  const fx = withCatalog(baseline(), [...baseline().catalog, item('k-omega', 'stack', 'toolkit/stack/k-omega')]);
  assertRefuses(fx, 'k-omega');
});

test('criterio 2: item padrao com diretório mas sem SKILL.md é recusado', () => {
  const base = baseline();
  const fx = withFiles(withCatalog(base, [...base.catalog, item('k-omega', 'padrao', '.agents/skills/k-omega')]), {
    '.agents/skills/k-omega/references/guia.md': '# Guia\n',
  });
  assertRefuses(withLinks(fx, { '.claude/skills/k-omega': '../../.agents/skills/k-omega' }), 'k-omega');
});

test('criterio 2: item stack com diretório mas sem SKILL.md é recusado', () => {
  const fx = withoutFiles(baseline(), 'toolkit/stack/k-gama/SKILL.md');
  assertRefuses(fx, 'k-gama');
});

test('criterio 2: name: diferente do diretório é recusado', () => {
  const fx = withFiles(baseline(), { '.agents/skills/k-beta/SKILL.md': skillMd('k-outro-nome') });
  assertRefuses(fx, 'k-beta');
});

test('criterio 2: name: diferente do diretório num item stack é recusado', () => {
  const fx = withFiles(baseline(), { 'toolkit/stack/k-gama/SKILL.md': skillMd('k-outro-nome') });
  assertRefuses(fx, 'k-gama');
});

test('criterio 2: SKILL.md sem description é recusado', () => {
  const md = skillMd('k-beta', undefined, { description: false });
  const fx = withFiles(baseline(), { '.agents/skills/k-beta/SKILL.md': md });
  assertRefuses(fx, 'k-beta');
});

test('criterio 2: item padrao sem licenca é recusado', () => {
  const fx = editItem(baseline(), 'k-beta', ({ licenca, ...rest }) => rest);
  assertRefuses(fx, 'k-beta');
});

test('criterio 2: item stack sem licenca é recusado', () => {
  const fx = editItem(baseline(), 'k-gama', ({ licenca, ...rest }) => rest);
  assertRefuses(fx, 'k-gama');
});

test('criterio 2: item padrao sem origem.ref é recusado', () => {
  const fx = editItem(baseline(), 'k-beta', (it) => {
    const { ref, ...origem } = it.origem;
    return { ...it, origem };
  });
  assertRefuses(fx, 'k-beta');
});

test('criterio 2: item stack sem origem.ref é recusado', () => {
  const fx = editItem(baseline(), 'k-gama', (it) => {
    const { ref, ...origem } = it.origem;
    return { ...it, origem };
  });
  assertRefuses(fx, 'k-gama');
});

test('criterio 2: link Markdown interno quebrado na skill é recusado', () => {
  const fx = withFiles(baseline(), {
    '.agents/skills/k-beta/SKILL.md': skillMd('k-beta', 'Veja o [guia](references/nao-existe.md).'),
  });
  assertRefuses(fx, 'k-beta');
});

for (const [label, text] of [
  ['.claude/', 'Copie o arquivo para `.claude/skills/` antes de usar.'],
  ['.opencode/', 'Copie o arquivo para `.opencode/skills/` antes de usar.'],
  ['CLAUDE.md', 'Leia a tabela de portões no `CLAUDE.md` antes de usar.'],
]) {
  test(`criterio 2: SKILL.md que cita ${label} fora de references/<harness>.md é recusado`, () => {
    const fx = withFiles(baseline(), { '.agents/skills/k-beta/SKILL.md': skillMd('k-beta', text) });
    assertRefuses(fx, 'k-beta');
  });
}

test('criterio 2: dependência declarada que não existe é recusada, nomeando o item', () => {
  const fx = editItem(baseline(), 'k-beta', (it) => ({ ...it, dependencias: ['k-fantasma'] }));
  assertRefuses(fx, 'k-beta');
});

test('criterio 2: symlink de .claude/skills/k-* quebrado é recusado', () => {
  const fx = withLinks(baseline(), { '.claude/skills/k-omega': '../../.agents/skills/k-omega' });
  assertRefuses(fx, 'k-omega');
});

test('criterio 2: symlink de .claude/skills/k-* absoluto (alvo certo) é recusado', () => {
  const fx = withLinks(baseline(), { '.claude/skills/k-beta': (root) => path.join(root, '.agents', 'skills', 'k-beta') });
  assertRefuses(fx, 'k-beta');
});

test('criterio 2: symlink relativo de .claude/skills/k-* que aponta fora de .agents/skills é recusado', () => {
  const fx = withLinks(baseline(), { '.claude/skills/k-gama': '../../toolkit/stack/k-gama' });
  assertRefuses(fx, 'k-gama');
});

test('criterio 2: skill em .agents/skills fora do catálogo é recusada', () => {
  const fx = withFiles(baseline(), canonicalSkill('.agents/skills', 'k-omega'));
  assertRefuses(fx, 'k-omega');
});

test('criterio 2: skill em toolkit/stack fora do catálogo é recusada', () => {
  const fx = withFiles(baseline(), canonicalSkill('toolkit/stack', 'k-omega'));
  assertRefuses(fx, 'k-omega');
});

// --- o portão "Catálogo" ----------------------------------------------------------------------------

// Spec 3 (k-toolkit-task.md, fatia 3a): a tabela de portões mora no AGENTS.md.
test('criterio 2: a tabela de portões do AGENTS.md tem a linha Catálogo, na iteração', () => {
  assert.ok(existsSync(path.join(ROOT, 'AGENTS.md')), 'AGENTS.md não existe');
  const rows = readFileSync(path.join(ROOT, 'AGENTS.md'), 'utf8').split('\n').filter((l) => l.startsWith('|'));
  const row = rows.find((l) => l.split('|')[1].trim() === 'Catálogo');
  assert.ok(row, 'sem linha "Catálogo" na tabela de portões');
  assert.match(row, /`node scripts\/catalog\/catalog-check\.mjs`/);
  assert.match(row, /na iteração/);
});

test('criterio 2: VERIFY_GATES do guard-shell tem catalog-check', () => {
  const decl = readFileSync(path.join(ROOT, 'scripts', 'hooks', 'guard-shell.mjs'), 'utf8').match(/const VERIFY_GATES = \[([^\]]*)\]/);
  assert.ok(decl, 'VERIFY_GATES não encontrado');
  assert.match(decl[1], /'catalog-check'/);
});

test('criterio 2: o guard-shell barra o portão Catálogo com pipe e deixa passar o redirecionado', () => {
  assert.equal(evaluate('node scripts/catalog/catalog-check.mjs | tail -5')?.id, 'verification-pipe');
  assert.equal(evaluate('node scripts/catalog/catalog-check.mjs 2>&1 | grep k-')?.id, 'verification-pipe');
  const safe = 'node scripts/catalog/catalog-check.mjs > "$TMPDIR/c.log" 2>&1; echo "EXIT: $?"; tail -20 "$TMPDIR/c.log"';
  assert.equal(evaluate(safe), null);
});

// --- conferências da revisão da fatia 2b: cada recusa confere o motivo -------------------------------

for (const [label, text] of [
  ['chamada Agent(...)', 'Delegue com `Agent(subagent_type="Explore", prompt="...")`.'],
  ['chamada Task(...)', 'Delegue com Task(description="buscar").'],
  ['ferramenta `Task` em prosa', 'Use the `Task` tool to launch a subagent.'],
  ['ferramenta Agent em prosa', 'Chame a ferramenta Agent para delegar a busca.'],
]) {
  test(`criterio 2: SKILL.md que cita a ${label} é recusado`, () => {
    const fx = withFiles(baseline(), { '.agents/skills/k-beta/SKILL.md': skillMd('k-beta', text) });
    assertRefuses(fx, 'k-beta', /Agent`\/`Task/);
  });
}

test('criterio 2: palavra "task" comum em prosa não é marcador de harness', () => {
  const fx = withFiles(baseline(), { '.agents/skills/k-beta/SKILL.md': skillMd('k-beta', 'Each task gets a spec. An agent reads it.') });
  assertPasses(fx, 'prosa com task/agent');
});

test('criterio 2: marcador de harness dentro de bloco de código também é recusado', () => {
  const body = 'Instale assim:\n\n```bash\ncp -r x .claude/skills/k-beta\n```\n';
  const fx = withFiles(baseline(), { '.agents/skills/k-beta/SKILL.md': skillMd('k-beta', body) });
  assertRefuses(fx, 'k-beta', /\.claude\//);
});

test('criterio 2: cerca recuada não esconde o marcador nem o link que vêm depois dela', () => {
  const body = '   ```bash\n   echo oi\n```\n\nDepois copie para `.claude/skills/k-beta` e leia [x](references/nao-existe.md).';
  const fx = withFiles(baseline(), { '.agents/skills/k-beta/SKILL.md': skillMd('k-beta', body) });
  assertRefuses(fx, 'k-beta', /\.claude\//);
  assertRefuses(fx, 'k-beta', /link quebrado/);
});

test('criterio 2: marcador de harness em references/guia.md é recusado', () => {
  const fx = withFiles(baseline(), { '.agents/skills/k-beta/references/guia.md': '# Guia\n\nVeja o `CLAUDE.md`.\n' });
  assertRefuses(fx, 'k-beta', /references\/guia\.md cita `CLAUDE\.md`/);
});

test('criterio 2: link quebrado em references/guia.md é recusado', () => {
  const fx = withFiles(baseline(), { '.agents/skills/k-beta/references/guia.md': '# Guia\n\n[x](nao-existe.md)\n' });
  assertRefuses(fx, 'k-beta', /references\/guia\.md: link quebrado/);
});

test('criterio 2: SKILL.md sem name: é recusado', () => {
  const md = skillMd('k-beta').replace(/^name: .*\n/m, '');
  const fx = withFiles(baseline(), { '.agents/skills/k-beta/SKILL.md': md });
  assertRefuses(fx, 'k-beta', /sem `name:`/);
});

test('criterio 2: description em branco é recusada', () => {
  const md = skillMd('k-beta').replace(/^description: .*$/m, 'description: "   "');
  const fx = withFiles(baseline(), { '.agents/skills/k-beta/SKILL.md': md });
  assertRefuses(fx, 'k-beta', /sem `description:`/);
});

test('criterio 2: SKILL.md com CRLF é lida como as outras', () => {
  const fx = withFiles(baseline(), { '.agents/skills/k-beta/SKILL.md': skillMd('k-beta').replace(/\n/g, '\r\n') });
  assertPasses(fx, 'CRLF');
});

for (const [label, body] of [
  ['estilo referência', 'Veja o [guia][g].\n\n[g]: references/nao-existe.md'],
  ['entre <...>', 'Veja o [guia](<references/nao existe.md>).'],
  ["com título entre aspas simples", "Veja o [guia](references/nao-existe.md 'Guia')."],
]) {
  test(`criterio 2: link quebrado ${label} é recusado`, () => {
    const fx = withFiles(baseline(), { '.agents/skills/k-beta/SKILL.md': skillMd('k-beta', body) });
    assertRefuses(fx, 'k-beta', /link quebrado/);
  });
}

test('criterio 2: link com % malformado é recusado sem quebrar', () => {
  const fx = withFiles(baseline(), { '.agents/skills/k-beta/SKILL.md': skillMd('k-beta', 'Veja [x](references/100%.md).') });
  assertRefuses(fx, 'k-beta', /link/);
});

test('criterio 2: link que sai do diretório da skill é recusado', () => {
  const fx = withFiles(baseline(), {
    'README.md': '# fixture\n',
    '.agents/skills/k-beta/SKILL.md': skillMd('k-beta', 'Veja o [readme](../../../README.md).'),
  });
  assertRefuses(fx, 'k-beta', /fora da skill/);
});

test('criterio 2: link absoluto é recusado', () => {
  const fx = withFiles(baseline(), { '.agents/skills/k-beta/SKILL.md': skillMd('k-beta', 'Veja [h](/etc/hosts).') });
  assertRefuses(fx, 'k-beta', /fora da skill/);
});

test('criterio 2: link para outra skill só passa se ela estiver em dependencias', () => {
  const body = 'Veja a [alfa](../k-alfa/SKILL.md).';
  const semDep = withFiles(baseline(), { '.agents/skills/k-beta/SKILL.md': skillMd('k-beta', body) });
  assertRefuses(semDep, 'k-beta', /fora da skill/);
  assertPasses(editItem(semDep, 'k-beta', (it) => ({ ...it, dependencias: ['k-alfa'] })), 'link para dependência declarada');
});

test('criterio 2: arquivo .md symlink dentro da cópia canônica é recusado', () => {
  const fx = withLinks(baseline(), { '.agents/skills/k-beta/references/extra.md': '../../k-alfa/references/guia.md' });
  assertRefuses(fx, 'k-beta', /symlink/);
});

test('criterio 2: arquivo oculto (.DS_Store) nas pastas da biblioteca não é órfão', () => {
  const fx = withFiles(baseline(), { '.agents/skills/.DS_Store': 'x', 'toolkit/stack/.DS_Store': 'x' });
  assertPasses(fx, '.DS_Store');
});

// O agent passou a ter conferência na fatia 5a de k-toolkit-migracao.md; o hook segue sem ela.
test('criterio 2: item padrao de tipo sem conferência de conteúdo é recusado', () => {
  const fx = editItem(baseline(), 'k-beta', (it) => ({ ...it, tipo: 'hook' }));
  assertRefuses(fx, 'k-beta', /tipo hook/);
});

// --- agents (fatia 5a de docs/in-progress/processo/k-toolkit-migracao.md) ---------------------------

const agentMd = (name) => `---\nname: ${name}\ndescription: Use quando o teste pedir o agent ${name}.\ncapacidades:\n  ler: true\n---\n\nCorpo.\n`;
const agentItem = (id, extra = {}) => item(id, 'padrao', `toolkit/agents/${id}.md`, { tipo: 'agent', ...extra });
const withAgent = (fx, id = 'revisor') =>
  withFiles(withCatalog(fx, [...fx.catalog, agentItem(id)]), { [`toolkit/agents/${id}.md`]: agentMd(id) });

test('agents: agent padrao com contrato em toolkit/agents/<id>.md passa', () => {
  assertPasses(withAgent(baseline()), 'agent padrao com contrato');
});

test('agents: agent padrao com caminho fora de toolkit/agents/<id>.md é recusado', () => {
  const fx = editItem(withAgent(baseline()), 'revisor', (it) => ({ ...it, caminho: '.claude/agents/revisor.md' }));
  assertRefuses(fx, 'revisor', /caminho deveria ser toolkit\/agents\/revisor\.md/);
});

test('agents: agent padrao sem o arquivo do contrato é recusado', () => {
  const fx = withoutFiles(withAgent(baseline()), 'toolkit/agents/');
  assertRefuses(fx, 'revisor', /toolkit\/agents\/revisor\.md não existe/);
});

test('agents: agent cujo name difere do arquivo é recusado', () => {
  const fx = withFiles(withAgent(baseline()), { 'toolkit/agents/revisor.md': agentMd('outro') });
  assertRefuses(fx, 'revisor', /name: outro/);
});

test('agents: agent stack é recusado', () => {
  const fx = editItem(withAgent(baseline()), 'revisor', (it) => ({ ...it, estado: 'stack' }));
  assertRefuses(fx, 'revisor', /agent só pode ser padrao/);
});

test('agents: contrato em toolkit/agents/ fora do catálogo é recusado', () => {
  const fx = withFiles(baseline(), { 'toolkit/agents/solto.md': agentMd('solto') });
  assertRefuses(fx, 'solto', /fora do catálogo/);
});

test('agents: agent candidato com contrato em toolkit/agents/ é recusado', () => {
  const fx = withFiles(withCatalog(baseline(), [...baseline().catalog,
    item('auditor', 'candidato', null, { tipo: 'agent', motivo: 'por demanda' })]), { 'toolkit/agents/auditor.md': agentMd('auditor') });
  assertRefuses(fx, 'auditor', /candidato com conteúdo em toolkit\/agents\/auditor\.md/);
});

test('criterio 2: id duplicado é recusado', () => {
  const base = baseline();
  const fx = withCatalog(base, [...base.catalog, item('k-beta', 'rejeitado', null, { motivo: 'cópia', licenca: 'GPL' })]);
  assertRefuses(fx, 'k-beta', /duplicado/);
});

for (const [label, licenca] of [['em branco', '   '], ['não texto', true]]) {
  test(`criterio 2: licenca ${label} é recusada`, () => {
    assertRefuses(editItem(baseline(), 'k-beta', (it) => ({ ...it, licenca })), 'k-beta', /`licenca`/);
  });
}

test('criterio 3: candidato e rejeitado sem licenca ou atribuicao são recusados', () => {
  assertRefuses(editItem(baseline(), 'k-delta', ({ licenca, ...rest }) => rest), 'k-delta', /`licenca`/);
  assertRefuses(editItem(baseline(), 'k-epsilon', ({ atribuicao, ...rest }) => rest), 'k-epsilon', /`atribuicao`/);
  assertRefuses(editItem(baseline(), 'k-beta', (it) => ({ ...it, atribuicao: ' ' })), 'k-beta', /`atribuicao`/);
});

test('criterio 2: dependência que é candidato, rejeitado ou o próprio item é recusada', () => {
  assertRefuses(editItem(baseline(), 'k-beta', (it) => ({ ...it, dependencias: ['k-delta'] })), 'k-beta', /dependência k-delta/);
  assertRefuses(editItem(baseline(), 'k-beta', (it) => ({ ...it, dependencias: ['k-beta'] })), 'k-beta', /dependência k-beta/);
});

test('criterio 2: dependencias que não é lista é recusada sem quebrar', () => {
  assertRefuses(editItem(baseline(), 'k-beta', (it) => ({ ...it, dependencias: {} })), 'k-beta', /dependencias/);
});

test('criterio 2: tipo, estado, motivo, id e caminho inválidos são recusados', () => {
  assertRefuses(editItem(baseline(), 'k-delta', (it) => ({ ...it, tipo: 'plugin' })), 'k-delta', /tipo inválido/);
  assertRefuses(editItem(baseline(), 'k-delta', (it) => ({ ...it, estado: 'talvez' })), 'k-delta', /estado inválido/);
  assertRefuses(editItem(baseline(), 'k-epsilon', (it) => ({ ...it, motivo: '  ' })), 'k-epsilon', /sem `motivo`/);
  assertRefuses(editItem(baseline(), 'k-delta', ({ id, ...rest }) => rest), '(sem id)', /sem `id`/);
  assertRefuses(editItem(baseline(), 'k-gama', (it) => ({ ...it, caminho: 'toolkit/outro/k-gama' })), 'k-gama', /caminho deveria ser/);
});

test('criterio 3: candidato com conteúdo copiado é recusado, onde quer que esteja', () => {
  const base = baseline();
  const cand = item('delta-orig', 'candidato', null, { motivo: 'por demanda' });
  const fx = withCatalog(base, [...base.catalog, cand]);
  for (const dir of ['.claude/skills', '.opencode/skills', '.agents/skills']) {
    assertRefuses(withFiles(fx, { [`${dir}/delta-orig/SKILL.md`]: skillMd('delta-orig') }), 'delta-orig', /conteúdo/);
  }
  assertRefuses(withCatalog(withFiles(base, canonicalSkill('.agents/skills', 'k-delta')),
    base.catalog.map((it) => (it.id === 'k-delta' ? { ...it, caminho: '.agents/skills/k-delta' } : it))), 'k-delta', /conteúdo/);
});

test('criterio 2: cópia em .claude/skills/k-* (não symlink) é recusada', () => {
  const fx = withFiles(baseline(), { '.claude/skills/k-gama/SKILL.md': skillMd('k-gama') });
  assertRefuses(fx, 'k-gama', /cópia, não symlink/);
});

test('criterio 2: item padrao sem link do Claude é recusado', () => {
  const fx = { ...baseline(), links: { '.claude/skills/k-alfa': '../../.agents/skills/k-alfa' } };
  assertRefuses(fx, 'k-beta', /sem link/);
});

test('criterio 2: catálogo vazio ou fora de uma lista no topo é recusado', () => {
  const empty = { catalog: [], files: {}, links: {} };
  assertRefuses(empty, 'toolkit/catalog.json', /vazio/);
  const wrapped = { ...baseline(), catalog: `${JSON.stringify({ items: baseline().catalog })}\n` };
  assertRefuses(wrapped, 'toolkit/catalog.json', /lista/);
});

// --- segunda conferência da spec 2: os três defeitos listados que ainda não tinham fixture ------------

test('criterio 2: link cujo nome difere do arquivo só na caixa é recusado', () => {
  const fx = withFiles(baseline(), { '.agents/skills/k-beta/SKILL.md': skillMd('k-beta', 'Veja o [guia](references/GUIA.md).') });
  assertRefuses(fx, 'k-beta', /link quebrado para references\/GUIA\.md/);
});

test('criterio 2: dependência que é rejeitado é recusada', () => {
  const fx = editItem(baseline(), 'k-beta', (it) => ({ ...it, dependencias: ['k-epsilon'] }));
  assertRefuses(fx, 'k-beta', /dependência k-epsilon é rejeitado/);
});

test('criterio 3: cópia de rejeitado, ou de candidato em toolkit/stack, é recusada', () => {
  const base = baseline();
  const fx = withCatalog(base, [
    ...base.catalog,
    item('delta-orig', 'candidato', null, { motivo: 'por demanda' }),
    item('eps-orig', 'rejeitado', null, { motivo: 'fora do toolkit' }),
  ]);
  assertRefuses(withFiles(fx, { 'toolkit/stack/delta-orig/SKILL.md': skillMd('delta-orig') }), 'delta-orig', /candidato com conteúdo em toolkit\/stack\/delta-orig/);
  for (const dir of ['.agents/skills', 'toolkit/stack', '.claude/skills', '.opencode/skills']) {
    assertRefuses(withFiles(fx, { [`${dir}/eps-orig/SKILL.md`]: skillMd('eps-orig') }), 'eps-orig', new RegExp(`rejeitado com conteúdo em ${dir.replace(/\./g, '\\.')}/eps-orig`));
  }
});
