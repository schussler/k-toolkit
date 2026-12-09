// Critério 1 de docs/in-progress/processo/k-toolkit-agents-por-stack.md (fatia A, modelo do catálogo): o
// `catalog-check` aceita agent `stack` cujo campo `stack` aponta para uma skill `stack` do catálogo e agent
// `opcional` sem `stack`; recusa o agent `stack` órfão (sem `stack`, com `stack` inexistente, ou apontando para
// item que não é skill `stack`); mantém para todo agent as conferências do contrato (`caminho`, `name`,
// `description`) e continua recusando agent candidato/rejeitado com contrato.
// Fixtures descartáveis montadas em tempo de execução, como em catalog-check.test.mjs, com agents de fixture.
// Antes da fatia A, todo agent fora de `padrao` saía recusado por "agent só pode ser padrao": por isso cada recusa
// confere antes que a mesma fixture com o defeito consertado sai com 0, e confere que a recusa não é a antiga.
// A spec não dá o texto das recusas: a conferência pede a linha que nomeia o agent e, quando o defeito é um alvo,
// o id do alvo na mesma linha (ids escolhidos para nenhum ser trecho de outro nem de palavra da mensagem).
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const CHECK_REL = path.join('scripts', 'catalog', 'catalog-check.mjs');

const AG_STACK = 'zeta-rev';
const AG_OPC = 'eta-rev';
const AG_PAD = 'theta-pad';
const SK_STACK = 'k-gama';
const SK_PAD = 'k-alfa';
const SK_OPC = 'iota-opc';
const SK_CAND = 'k-delta';
const MISSING = 'k-omega';

const OLD_REFUSAL = /agent só pode ser padrao/;
const CRASH = /^\s+at .+:\d+:\d+\)?\s*$|node:internal|Uncaught|UnhandledPromiseRejection|\b(TypeError|ReferenceError|SyntaxError|RangeError|ENOENT|ENOTDIR|EISDIR|ELOOP)\b|Cannot read propert|is not a function|is not iterable/m;

const skillMd = (name) =>
  `---\nname: ${name}\ndescription: Use quando precisar do exemplo ${name} do catálogo de teste.\n---\n\n# ${name}\n\nVeja o [guia](references/guia.md).\n`;

const agentMd = (name, { description = true } = {}) =>
  [
    '---',
    `name: ${name}`,
    ...(description ? [`description: Use quando o teste pedir o agent ${name}.`] : []),
    'capacidades:',
    '  ler: true',
    '  shell: true',
    '---',
    '',
    'Corpo do agent de fixture.',
    '',
  ].join('\n');

const item = (id, estado, caminho, extra = {}) => ({
  id,
  tipo: 'skill',
  estado,
  ...(caminho ? { caminho } : {}),
  origem: { fonte: 'exemplo/fonte', caminho: `origem/${id}`, ref: 'abc1234', nomeOriginal: `origem-de-${id}` },
  licenca: 'MIT',
  atribuicao: 'Exemplo',
  adaptacao: 'nenhuma',
  dependencias: [],
  ...extra,
});

const agentItem = (id, estado, extra = {}) => item(id, estado, `toolkit/agents/${id}.md`, { tipo: 'agent', ...extra });

const canonicalSkill = (dir, id) => ({
  [`${dir}/${id}/SKILL.md`]: skillMd(id),
  [`${dir}/${id}/references/guia.md`]: '# Guia\n\nTexto de apoio.\n',
});

/** Skills de cada estado, um agent padrao, um agent stack válido e um agent opcional válido. */
function valid() {
  return {
    catalog: [
      item(SK_PAD, 'padrao', `.agents/skills/${SK_PAD}`),
      item(SK_STACK, 'stack', `toolkit/stack/${SK_STACK}`),
      item(SK_OPC, 'opcional', `toolkit/opcional/${SK_OPC}`),
      item(SK_CAND, 'candidato', null, { motivo: 'por demanda' }),
      agentItem(AG_PAD, 'padrao'),
      agentItem(AG_STACK, 'stack', { stack: SK_STACK }),
      agentItem(AG_OPC, 'opcional'),
    ],
    files: {
      ...canonicalSkill('.agents/skills', SK_PAD),
      ...canonicalSkill('toolkit/stack', SK_STACK),
      ...canonicalSkill('toolkit/opcional', SK_OPC),
      [`toolkit/agents/${AG_PAD}.md`]: agentMd(AG_PAD),
      [`toolkit/agents/${AG_STACK}.md`]: agentMd(AG_STACK),
      [`toolkit/agents/${AG_OPC}.md`]: agentMd(AG_OPC),
    },
    links: { [`.claude/skills/${SK_PAD}`]: `../../.agents/skills/${SK_PAD}` },
  };
}

const withCatalog = (fx, catalog) => ({ ...fx, catalog });
const withFiles = (fx, files) => ({ ...fx, files: { ...fx.files, ...files } });
const withoutFiles = (fx, rel) => ({ ...fx, files: Object.fromEntries(Object.entries(fx.files).filter(([r]) => r !== rel)) });
const editItem = (fx, id, edit) => withCatalog(fx, fx.catalog.map((it) => (it.id === id ? edit(it) : it)));
const without = (fx, ids) => ({
  ...withCatalog(fx, fx.catalog.filter((it) => !ids.includes(it.id))),
  files: Object.fromEntries(Object.entries(fx.files).filter(([rel]) => !ids.some((id) => rel === `toolkit/agents/${id}.md`))),
});

const ROOTS = [];
after(() => {
  for (const root of ROOTS) rmSync(root, { recursive: true, force: true });
});

function materialize(fx) {
  const root = mkdtempSync(path.join(tmpdir(), 'catalog-agents-stack-'));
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

/**
 * Recusa de `fx` numa linha que nomeia `id` e casa com cada item de `mustMatch` (texto literal ou regex), sem ser
 * a recusa antiga; `control` é a mesma fixture sem o defeito e tem de sair com 0.
 */
function assertRefuses(fx, id, mustMatch = [], control = valid()) {
  assertPasses(control, 'controle sem o defeito');
  const r = runCheck(fx);
  assert.equal(r.signal, null, `morto por sinal ${r.signal}`);
  assert.equal(typeof r.status, 'number');
  assert.notEqual(r.status, 0, `deveria sair com ≠ 0 nomeando ${id}\n${r.out}`);
  assert.doesNotMatch(r.out, CRASH, `quebrou em vez de recusar:\n${r.out}`);
  assert.doesNotMatch(r.out, OLD_REFUSAL, `a recusa ainda é a regra antiga de agent só padrao:\n${r.out}`);
  const lines = r.out.split('\n').filter((l) => l.includes(id));
  assert.ok(lines.length > 0, `a saída não nomeia ${id}:\n${r.out}`);
  const hit = lines.some((l) => mustMatch.every((m) => (typeof m === 'string' ? l.includes(m) : m.test(l))));
  assert.ok(hit, `nenhuma linha de ${id} diz o defeito montado (${mustMatch.join(', ')}):\n${r.out}`);
}

// --- o que tem de passar --------------------------------------------------------------------------------------

test('criterio 1: agent stack com `stack` apontando para skill stack do catálogo sai com 0', () => {
  assertPasses(without(valid(), [AG_OPC]), 'agent stack válido');
});

test('criterio 1: agent opcional sem `stack`, com contrato em toolkit/agents/<id>.md, sai com 0', () => {
  assertPasses(without(valid(), [AG_STACK]), 'agent opcional válido');
});

test('criterio 1: agent padrao, stack e opcional juntos no mesmo catálogo saem com 0', () => {
  assertPasses(valid(), 'os três estados de agent');
});

// --- agent stack órfão ----------------------------------------------------------------------------------------

test('criterio 1: agent stack sem o campo `stack` é recusado', () => {
  const fx = editItem(valid(), AG_STACK, ({ stack, ...rest }) => rest);
  assertRefuses(fx, AG_STACK, [/stack/]);
});

test('criterio 1: agent stack com `stack` vazio é recusado', () => {
  const fx = editItem(valid(), AG_STACK, (it) => ({ ...it, stack: '' }));
  assertRefuses(fx, AG_STACK, [/stack/]);
});

test('criterio 1: agent stack com `stack` que não existe no catálogo é recusado e nomeia o id apontado', () => {
  const fx = editItem(valid(), AG_STACK, (it) => ({ ...it, stack: MISSING }));
  assertRefuses(fx, AG_STACK, [MISSING]);
});

for (const [label, target] of [
  ['skill padrao', SK_PAD],
  ['skill opcional', SK_OPC],
  ['skill candidato', SK_CAND],
  ['outro agent (padrao)', AG_PAD],
  ['outro agent (opcional)', AG_OPC],
]) {
  test(`criterio 1: agent stack com \`stack\` apontando para ${label} é recusado e nomeia o id apontado`, () => {
    const fx = editItem(valid(), AG_STACK, (it) => ({ ...it, stack: target }));
    assertRefuses(fx, AG_STACK, [target]);
  });
}

// --- as mesmas conferências de contrato para agent stack e opcional --------------------------------------------

for (const [estado, id] of [['stack', AG_STACK], ['opcional', AG_OPC]]) {
  test(`criterio 1: agent ${estado} com caminho fora de toolkit/agents/<id>.md é recusado`, () => {
    const fx = withFiles(
      withoutFiles(editItem(valid(), id, (it) => ({ ...it, caminho: `.claude/agents/${id}.md` })), `toolkit/agents/${id}.md`),
      { [`.claude/agents/${id}.md`]: agentMd(id) },
    );
    assertRefuses(fx, id, [`toolkit/agents/${id}.md`]);
  });

  test(`criterio 1: agent ${estado} sem o arquivo do contrato é recusado`, () => {
    const fx = withoutFiles(valid(), `toolkit/agents/${id}.md`);
    assertRefuses(fx, id, [`toolkit/agents/${id}.md`, /não existe/]);
  });

  test(`criterio 1: agent ${estado} cujo name difere do arquivo é recusado`, () => {
    const fx = withFiles(valid(), { [`toolkit/agents/${id}.md`]: agentMd('outro-nome') });
    assertRefuses(fx, id, [/name: outro-nome/]);
  });

  test(`criterio 1: agent ${estado} sem description no contrato é recusado`, () => {
    const fx = withFiles(valid(), { [`toolkit/agents/${id}.md`]: agentMd(id, { description: false }) });
    assertRefuses(fx, id, [/description/]);
  });
}

// --- o que continua recusado ----------------------------------------------------------------------------------

for (const estado of ['candidato', 'rejeitado']) {
  test(`criterio 1: agent ${estado} com contrato em toolkit/agents/ continua recusado`, () => {
    const id = `kappa-${estado}`;
    const fx = withFiles(
      withCatalog(valid(), [...valid().catalog, item(id, estado, null, { tipo: 'agent', motivo: 'fora do toolkit' })]),
      { [`toolkit/agents/${id}.md`]: agentMd(id) },
    );
    assertRefuses(fx, id, [`${estado} com conteúdo em toolkit/agents/${id}.md`]);
  });
}

// --- regressões da revisão da fatia A: dependência entre tipos e campo `stack` fora de agent stack ---------------

test('revisão: skill que depende de agent é recusada (o instalador quebraria ao copiar o agent como pasta)', () => {
  assertRefuses(editItem(valid(), SK_OPC, (it) => ({ ...it, dependencias: [AG_OPC] })), SK_OPC, [AG_OPC, /só skill depende de skill/]);
});

test('revisão: agent opcional com dependência é recusado (o instalador não segue dependência de agent)', () => {
  assertRefuses(editItem(valid(), AG_OPC, (it) => ({ ...it, dependencias: [SK_OPC] })), AG_OPC, [SK_OPC, /só skill depende de skill/]);
});

test('revisão: campo `stack` em agent opcional é recusado', () => {
  assertRefuses(editItem(valid(), AG_OPC, (it) => ({ ...it, stack: SK_STACK })), AG_OPC, [/campo `stack` só vale em agent de estado stack/]);
});
