// Critério 2 (e o portão "Catálogo") de docs/in-progress/processo/k-toolkit-biblioteca.md, fatia 2a.
// Cada fixture é um repositório descartável montado em tempo de execução, com ids fictícios (k-alfa…): uma
// SKILL.md estática sob tests/ seria uma segunda cópia com o mesmo name: e quebraria o critério 1.
// O checador é exercitado só pela linha de comando que a spec nomeia, `node scripts/catalog/catalog-check.mjs`,
// rodada na raiz da fixture (cópia de scripts/ dentro dela, git init), para valer com a raiz vinda do cwd, do
// git ou da posição do próprio script.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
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

function materialize(fx) {
  const root = mkdtempSync(path.join(tmpdir(), 'catalog-check-'));
  for (const [rel, text] of Object.entries(fx.files)) {
    mkdirSync(path.join(root, path.dirname(rel)), { recursive: true });
    writeFileSync(path.join(root, rel), text);
  }
  for (const [rel, target] of Object.entries(fx.links)) {
    mkdirSync(path.join(root, path.dirname(rel)), { recursive: true });
    symlinkSync(typeof target === 'function' ? target(root) : target, path.join(root, rel), 'dir');
  }
  mkdirSync(path.join(root, 'toolkit'), { recursive: true });
  writeFileSync(path.join(root, 'toolkit', 'catalog.json'), catalogText(fx.catalog));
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

function assertRefuses(fx, id) {
  assertPasses(baseline(), 'fixture-base');
  const r = runCheck(fx);
  assert.equal(r.signal, null, `morto por sinal ${r.signal}`);
  assert.equal(typeof r.status, 'number');
  assert.notEqual(r.status, 0, `deveria sair com ≠ 0 nomeando ${id}\n${r.out}`);
  assert.doesNotMatch(r.out, CRASH, `quebrou em vez de recusar:\n${r.out}`);
  assert.ok(r.out.includes(id), `a saída não nomeia ${id}:\n${r.out}`);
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

test('criterio 2: a tabela de portões do CLAUDE.md tem a linha Catálogo, na iteração', () => {
  const rows = readFileSync(path.join(ROOT, 'CLAUDE.md'), 'utf8').split('\n').filter((l) => l.startsWith('|'));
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
