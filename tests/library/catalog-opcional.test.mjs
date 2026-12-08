// Critério 5 de docs/in-progress/processo/k-toolkit-revisores-e-portoes.md (fatia A, estado `opcional`):
// o `catalog-check` aceita `opcional` com conteúdo em toolkit/opcional/<id> e o recusa pelos mesmos defeitos de
// `padrao` e `stack`; diretório em toolkit/opcional/ fora do catálogo é órfão.
// Fixtures descartáveis montadas em tempo de execução, como em catalog-check.test.mjs (uma SKILL.md estática sob
// tests/ seria uma segunda cópia com o mesmo name:). O id do `opcional` de fixture não começa com `k-`, como os
// opcionais reais (accessibility), para não cair na conferência de links do Claude, que olha só `k-*`.
// Antes da fatia A, todo item `opcional` saía recusado por "estado inválido": por isso cada recusa confere antes
// que a fixture válida com `opcional` sai com 0, e confere o motivo da recusa.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const CHECK_REL = path.join('scripts', 'catalog', 'catalog-check.mjs');
const OPC = 'zeta-opc';

const CRASH = /^\s+at .+:\d+:\d+\)?\s*$|node:internal|Uncaught|UnhandledPromiseRejection|\b(TypeError|ReferenceError|SyntaxError|RangeError|ENOENT|ENOTDIR|EISDIR|ELOOP)\b|Cannot read propert|is not a function|is not iterable/m;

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

/** A fixture válida de catalog-check.test.mjs, sem `opcional`: um `padrao` com link, um `stack`, um candidato. */
function semOpcional() {
  return {
    catalog: [
      item('k-alfa', 'padrao', '.agents/skills/k-alfa'),
      item('k-gama', 'stack', 'toolkit/stack/k-gama'),
      item('k-delta', 'candidato', null, { motivo: 'por demanda' }),
    ],
    files: {
      ...canonicalSkill('.agents/skills', 'k-alfa'),
      ...canonicalSkill('toolkit/stack', 'k-gama'),
    },
    links: { '.claude/skills/k-alfa': '../../.agents/skills/k-alfa' },
  };
}

/** A mesma fixture com um `opcional` válido: conteúdo em toolkit/opcional/<id> e nenhum link em .claude/skills/. */
function comOpcional() {
  const base = semOpcional();
  return {
    ...base,
    catalog: [...base.catalog, item(OPC, 'opcional', `toolkit/opcional/${OPC}`)],
    files: { ...base.files, ...canonicalSkill('toolkit/opcional', OPC) },
  };
}

const withCatalog = (fx, catalog) => ({ ...fx, catalog });
const withFiles = (fx, files) => ({ ...fx, files: { ...fx.files, ...files } });
const withoutFiles = (fx, prefix) => ({
  ...fx,
  files: Object.fromEntries(Object.entries(fx.files).filter(([rel]) => !rel.startsWith(prefix))),
});
const editItem = (fx, id, edit) => withCatalog(fx, fx.catalog.map((it) => (it.id === id ? edit(it) : it)));

const ROOTS = [];
after(() => {
  for (const root of ROOTS) rmSync(root, { recursive: true, force: true });
});

function materialize(fx) {
  const root = mkdtempSync(path.join(tmpdir(), 'catalog-opcional-'));
  ROOTS.push(root);
  for (const [rel, text] of Object.entries(fx.files)) {
    mkdirSync(path.join(root, path.dirname(rel)), { recursive: true });
    writeFileSync(path.join(root, rel), text);
  }
  for (const [rel, target] of Object.entries(fx.links)) {
    mkdirSync(path.join(root, path.dirname(rel)), { recursive: true });
    symlinkSync(target, path.join(root, rel), 'dir');
  }
  mkdirSync(path.join(root, 'toolkit'), { recursive: true });
  writeFileSync(path.join(root, 'toolkit', 'catalog.json'), `${JSON.stringify(fx.catalog, null, 2)}\n`);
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
  assert.ok(existsSync(path.join(ROOT, CHECK_REL)), `${CHECK_REL} não existe`);
  const root = materialize(fx);
  const r = spawnSync(process.execPath, [path.join(root, CHECK_REL)], { cwd: root, encoding: 'utf8' });
  return { ...r, out: `${r.stdout ?? ''}${r.stderr ?? ''}` };
}

function assertPasses(fx, label) {
  const r = runCheck(fx);
  assert.equal(r.signal, null, `${label}: morto por sinal ${r.signal}`);
  assert.equal(r.status, 0, `${label}: deveria sair com 0\n${r.out}`);
}

/** Recusa nomeando `id`, pelo motivo `reason`, de uma fixture cuja versão sem o defeito (`control`) passa. */
function assertRefuses(fx, id, reason, control = comOpcional()) {
  assertPasses(control, 'controle sem o defeito');
  const r = runCheck(fx);
  assert.equal(r.signal, null, `morto por sinal ${r.signal}`);
  assert.equal(typeof r.status, 'number');
  assert.notEqual(r.status, 0, `deveria sair com ≠ 0 nomeando ${id}\n${r.out}`);
  assert.doesNotMatch(r.out, CRASH, `quebrou em vez de recusar:\n${r.out}`);
  assert.ok(r.out.includes(id), `a saída não nomeia ${id}:\n${r.out}`);
  assert.match(r.out, reason, `a recusa não é pelo defeito montado:\n${r.out}`);
  assert.doesNotMatch(r.out, /estado inválido/, `o estado opcional ainda é recusado como inválido:\n${r.out}`);
}

// --- o que tem de passar --------------------------------------------------------------------------------------

test('criterio 5: opcional com conteúdo em toolkit/opcional/<id>, sem link em .claude/skills, sai com 0', () => {
  assertPasses(comOpcional(), 'opcional válido');
});

// --- recusas: um defeito por fixture --------------------------------------------------------------------------

test('criterio 5: opcional sem origem.ref é recusado', () => {
  const fx = editItem(comOpcional(), OPC, (it) => {
    const { ref, ...origem } = it.origem;
    return { ...it, origem };
  });
  assertRefuses(fx, OPC, /origem\.ref/);
});

test('criterio 5: opcional sem licenca é recusado', () => {
  const fx = editItem(comOpcional(), OPC, ({ licenca, ...rest }) => rest);
  assertRefuses(fx, OPC, /`licenca`/);
});

test('criterio 5: opcional com link quebrado na SKILL.md é recusado', () => {
  const fx = withFiles(comOpcional(), {
    [`toolkit/opcional/${OPC}/SKILL.md`]: skillMd(OPC, 'Veja o [guia](references/nao-existe.md).'),
  });
  assertRefuses(fx, OPC, /link quebrado/);
});

test('criterio 5: opcional com link quebrado em references/ é recusado', () => {
  const fx = withFiles(comOpcional(), { [`toolkit/opcional/${OPC}/references/guia.md`]: '# Guia\n\n[x](nao-existe.md)\n' });
  assertRefuses(fx, OPC, /references\/guia\.md: link quebrado/);
});

for (const dir of ['.agents/skills', 'toolkit/stack']) {
  test(`criterio 5: opcional com caminho em ${dir}/<id> (conteúdo lá) é recusado`, () => {
    const base = withoutFiles(comOpcional(), `toolkit/opcional/${OPC}/`);
    const fx = withFiles(editItem(base, OPC, (it) => ({ ...it, caminho: `${dir}/${OPC}` })), canonicalSkill(dir, OPC));
    assertRefuses(fx, OPC, new RegExp(`caminho deveria ser toolkit/opcional/${OPC}`));
  });
}

test('criterio 5: opcional como agent é recusado', () => {
  const agentMd = `---\nname: ${OPC}\ndescription: Use quando o teste pedir o agent ${OPC}.\ncapacidades:\n  ler: true\n---\n\nCorpo.\n`;
  const base = withoutFiles(comOpcional(), `toolkit/opcional/${OPC}/`);
  const fx = withFiles(
    editItem(base, OPC, (it) => ({ ...it, tipo: 'agent', caminho: `toolkit/agents/${OPC}.md` })),
    { [`toolkit/agents/${OPC}.md`]: agentMd },
  );
  assertRefuses(fx, OPC, /agent só pode ser padrao/);
});

test('criterio 5: diretório em toolkit/opcional/ fora do catálogo é órfão', () => {
  // Sobre a fixture sem nenhum `opcional` no catálogo: o único defeito é o diretório solto.
  const fx = withFiles(semOpcional(), canonicalSkill('toolkit/opcional', 'solto-opc'));
  assertRefuses(fx, 'solto-opc', /toolkit\/opcional\/solto-opc.*fora do catálogo/, semOpcional());
});

test('criterio 5: arquivo oculto (.DS_Store) em toolkit/opcional/ não é órfão', () => {
  assertPasses(withFiles(comOpcional(), { 'toolkit/opcional/.DS_Store': 'x' }), '.DS_Store em toolkit/opcional');
});

// "As regras de conteúdo [...], `name` igual ao diretório, `description` [...] valem como para `stack`".

test('criterio 5: opcional com diretório mas sem SKILL.md é recusado', () => {
  const fx = withoutFiles(comOpcional(), `toolkit/opcional/${OPC}/SKILL.md`);
  assertRefuses(fx, OPC, /sem SKILL\.md/);
});

test('criterio 5: opcional com name: diferente do diretório é recusado', () => {
  const fx = withFiles(comOpcional(), { [`toolkit/opcional/${OPC}/SKILL.md`]: skillMd('outro-nome') });
  assertRefuses(fx, OPC, /name: outro-nome/);
});

test('criterio 5: opcional sem description é recusado', () => {
  const fx = withFiles(comOpcional(), {
    [`toolkit/opcional/${OPC}/SKILL.md`]: skillMd(OPC, undefined, { description: false }),
  });
  assertRefuses(fx, OPC, /sem `description:`/);
});

test('criterio 5: opcional cuja SKILL.md cita .claude/ fora de references/<harness>.md é recusado', () => {
  const fx = withFiles(comOpcional(), {
    [`toolkit/opcional/${OPC}/SKILL.md`]: skillMd(OPC, 'Copie o arquivo para `.claude/skills/` antes de usar.'),
  });
  assertRefuses(fx, OPC, /cita `\.claude\/` fora de references\/<harness>\.md/);
});

test('criterio 5: caminho de harness em references/claude.md de um opcional é aceito', () => {
  const fx = withFiles(comOpcional(), {
    [`toolkit/opcional/${OPC}/SKILL.md`]: skillMd(OPC, 'Detalhes do Claude em [claude](references/claude.md).'),
    [`toolkit/opcional/${OPC}/references/claude.md`]: '# Claude\n\nO link fica em `.claude/skills/`; veja o `CLAUDE.md`.\n',
  });
  assertPasses(fx, 'referência por harness num opcional');
});

// "a [varredura] de cópias de candidato/rejeitado passam a olhar também `toolkit/opcional/`".

test('criterio 5: candidato com conteúdo em toolkit/opcional/<id> é recusado', () => {
  const fx = withFiles(comOpcional(), canonicalSkill('toolkit/opcional', 'k-delta'));
  assertRefuses(fx, 'k-delta', /candidato com conteúdo em toolkit\/opcional\/k-delta/);
});

test('criterio 5: rejeitado com conteúdo em toolkit/opcional/<id> é recusado', () => {
  const base = comOpcional();
  const fx = withFiles(
    withCatalog(base, [...base.catalog, item('eps-orig', 'rejeitado', null, { motivo: 'fora do toolkit' })]),
    canonicalSkill('toolkit/opcional', 'eps-orig'),
  );
  assertRefuses(fx, 'eps-orig', /rejeitado com conteúdo em toolkit\/opcional\/eps-orig/);
});
