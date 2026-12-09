// Critério 4 e a parte do critério 3 que é da fatia A de docs/implemented/processo/k-toolkit-agents-por-stack.md
// (modelo do catálogo): `--with` aceita agent `opcional` e recusa com 2 o agent `stack` pedido direto, dizendo qual
// stack o traz; os agents instalados são os `padrao`, os `opcional` pedidos e os `stack` cuja skill está entre as
// resolvidas; os adaptadores de Claude, OpenCode e Codex saem só desses; init repetido, update, doctor e remove
// seguem o manifesto.
// Agents e skills de fixture, injetados numa cópia do pacote (os reais são das fatias B e C). Os contratos são
// cópias do typescript-reviewer com outro `name:` e uma linha marcadora no corpo, para passarem no render. As
// asserções olham só os ids de fixture e um `padrao` de controle, nunca totais: as fatias seguintes acrescentam
// agents reais. Ids escolhidos para nenhum ser trecho de outro, nem de palavra das mensagens.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import {
  assertExit, changedPaths, cleanup, cloneProject, existsRel, installer, makeEnv, makePackage, makeProject, presentRel,
  readManifest, readPkgJson, readRel, snapshot, writeRel,
} from './helpers.mjs';

const SK_STACK = 'mu-lang';
const SK_STACK_OUTRA = 'nu-lang';
const SK_OPC_DEP = 'xi-opc';
const AG_STACK = 'rev-zeta';
const AG_OPC = 'rev-eta';
const SK_CAND = 'omi-cand';
const AG_CAND = 'rev-cand';
const PADRAO = 'typescript-reviewer';
const ALL_HARNESS = ['--harness', 'claude,opencode,codex'];
const V2 = '0.99.0';
const V2_LINE = 'Linha nova do contrato na versão nova do pacote.';

const marker = (id) => `Marcador do agent de fixture ${id}.`;

const ADAPTER = {
  claude: (id) => `.claude/agents/${id}.md`,
  opencode: (id) => `.opencode/agents/${id}.md`,
  codex: (id) => `.codex/agents/${id}.toml`,
};
const adapters = (id, harnesses = Object.keys(ADAPTER)) => harnesses.map((h) => ADAPTER[h](id));

const skillMd = (name) =>
  `---\nname: ${name}\ndescription: Use quando o teste pedir a skill ${name}.\n---\n\n# ${name}\n\nVeja o [guia](references/guia.md).\n`;

const fixtureItem = (id, extra) => ({
  id,
  tipo: 'skill',
  origem: { fonte: 'exemplo/fonte', caminho: `origem/${id}`, ref: 'abc1234', nomeOriginal: id },
  licenca: 'MIT',
  atribuicao: 'Exemplo',
  adaptacao: 'nenhuma',
  dependencias: [],
  ...extra,
});

/** Contrato de agent de fixture: o do typescript-reviewer com outro `name:` e o marcador no fim do corpo. */
function agentContract(pkg, id, extraLine = '') {
  const base = readRel(pkg, `toolkit/agents/${PADRAO}.md`);
  const renamed = base.replace(/^name: .*$/m, `name: ${id}`);
  assert.notEqual(renamed, base, 'fixture: o contrato do typescript-reviewer não tem `name:`');
  return `${renamed.trimEnd()}\n\n${marker(id)}\n${extraLine ? `${extraLine}\n` : ''}`;
}

function packageWithAgents({ version, extraLine } = {}) {
  const pkg = makePackage();
  for (const [dir, id] of [['toolkit/stack', SK_STACK], ['toolkit/stack', SK_STACK_OUTRA], ['toolkit/opcional', SK_OPC_DEP]]) {
    writeRel(pkg, `${dir}/${id}/SKILL.md`, skillMd(id));
    writeRel(pkg, `${dir}/${id}/references/guia.md`, `# Guia de ${id}\n`);
  }
  for (const id of [AG_STACK, AG_OPC]) writeRel(pkg, `toolkit/agents/${id}.md`, agentContract(pkg, id, extraLine));
  const catalogFile = path.join(pkg, 'toolkit', 'catalog.json');
  const catalog = JSON.parse(readFileSync(catalogFile, 'utf8'));
  const extra = [
    fixtureItem(SK_STACK, { estado: 'stack', caminho: `toolkit/stack/${SK_STACK}` }),
    fixtureItem(SK_STACK_OUTRA, { estado: 'stack', caminho: `toolkit/stack/${SK_STACK_OUTRA}` }),
    fixtureItem(SK_OPC_DEP, { estado: 'opcional', caminho: `toolkit/opcional/${SK_OPC_DEP}`, dependencias: [SK_STACK] }),
    fixtureItem(AG_STACK, { tipo: 'agent', estado: 'stack', caminho: `toolkit/agents/${AG_STACK}.md`, stack: SK_STACK }),
    fixtureItem(AG_OPC, { tipo: 'agent', estado: 'opcional', caminho: `toolkit/agents/${AG_OPC}.md` }),
    fixtureItem(SK_CAND, { estado: 'candidato', motivo: 'por demanda' }),
    fixtureItem(AG_CAND, { tipo: 'agent', estado: 'candidato', motivo: 'por demanda' }),
  ];
  writeFileSync(catalogFile, `${JSON.stringify([...catalog, ...extra], null, 2)}\n`);
  if (version) writeFileSync(path.join(pkg, 'package.json'), `${JSON.stringify({ ...readPkgJson(pkg), version }, null, 2)}\n`);
  return pkg;
}

let k;
let kV2;
let plain;

before(() => {
  const env = makeEnv({ codex: '0.173.0' });
  k = installer(packageWithAgents(), env);
  kV2 = installer(packageWithAgents({ version: V2, extraLine: V2_LINE }), env);
  plain = makeProject();
  assertExit(k('init', plain, [...ALL_HARNESS, '--yes']), 0, 'init sem --with do projeto modelo');
});
after(cleanup);

function initWith(ids, harness = ALL_HARNESS) {
  const target = makeProject();
  assertExit(k('init', target, [...harness, '--with', ids, '--yes']), 0, `init --with ${ids}`);
  return target;
}

const missingOf = (target, rels) => rels.filter((rel) => !existsRel(target, rel));
const presentOf = (target, rels) => rels.filter((rel) => presentRel(target, rel));

function assertAgentInstalled(target, id, harnesses) {
  assert.deepEqual(missingOf(target, adapters(id, harnesses)), [], `adaptadores de ${id} que faltam`);
  for (const rel of adapters(id, harnesses)) {
    assert.ok(readRel(target, rel).includes(marker(id)), `${rel} não traz o corpo do contrato de ${id}`);
  }
}

const assertAgentAbsent = (target, id, label) =>
  assert.deepEqual(presentOf(target, adapters(id)), [], `${label}: adaptadores de ${id} instalados sem terem sido pedidos`);

// --- recusas ----------------------------------------------------------------------------------------------------

function assertRefused(id, mustInclude = [id]) {
  const target = makeProject();
  const before = snapshot(target);
  const r = k('init', target, [...ALL_HARNESS, '--with', id, '--yes']);
  assertExit(r, 2, `init --with ${id}`);
  for (const s of mustInclude) assert.ok(r.out.includes(s), `a recusa de --with ${id} não diz ${s}:\n${r.out}`);
  assert.deepEqual(changedPaths(before, snapshot(target)), [], `init --with ${id} escreveu no alvo`);
  return r;
}

test('criterio 4: --with de agent stack sai com 2, nomeia o agent e diz qual stack o traz, sem escrever', () => {
  assertRefused(AG_STACK, [AG_STACK, SK_STACK]);
});

test('criterio 4: --with de id desconhecido continua saindo com 2, nomeando o id', () => {
  assertRefused('nao-existe-no-catalogo');
});

test('criterio 4: --with de skill candidato continua saindo com 2, nomeando o id', () => {
  assertRefused(SK_CAND);
});

test('criterio 4: --with de agent candidato continua saindo com 2, nomeando o id', () => {
  assertRefused(AG_CAND);
});

// --- seleção de papéis ----------------------------------------------------------------------------------------

test('criterio 3: init sem --with instala os agents padrao e nenhum adaptador de agent stack ou opcional', () => {
  assert.deepEqual(missingOf(plain, adapters(PADRAO)), [], `controle: adaptadores do ${PADRAO} (padrao) que faltam`);
  assertAgentAbsent(plain, AG_STACK, 'init sem --with');
  assertAgentAbsent(plain, AG_OPC, 'init sem --with');
});

test('criterio 3: doctor sai com 0 na instalação sem --with', () => {
  assertExit(k('doctor', cloneProject(plain)), 0, 'doctor da instalação sem --with');
});

test('fatia A: --with <skill stack> instala nos três harnesses o agent stack dela, e não o opcional', () => {
  const target = initWith(SK_STACK);
  assert.ok(existsRel(target, `.agents/skills/${SK_STACK}/SKILL.md`), `controle: a skill ${SK_STACK} não foi instalada`);
  assertAgentInstalled(target, AG_STACK, ['claude', 'opencode', 'codex']);
  assertAgentAbsent(target, AG_OPC, `--with ${SK_STACK}`);
});

test('fatia A: o agent stack sai só para os harnesses escolhidos', () => {
  const target = initWith(SK_STACK, ['--harness', 'claude,opencode']);
  assertAgentInstalled(target, AG_STACK, ['claude', 'opencode']);
  assert.equal(presentRel(target, ADAPTER.codex(AG_STACK)), false, `${ADAPTER.codex(AG_STACK)} instalado sem o Codex escolhido`);
  assertAgentAbsent(target, AG_OPC, `--with ${SK_STACK} sem o Codex`);
});

test('fatia A: --with de outra skill stack não instala o agent de uma stack não resolvida', () => {
  const target = initWith(SK_STACK_OUTRA);
  assert.ok(existsRel(target, `.agents/skills/${SK_STACK_OUTRA}/SKILL.md`), `controle: a skill ${SK_STACK_OUTRA} não foi instalada`);
  assertAgentAbsent(target, AG_STACK, `--with ${SK_STACK_OUTRA}`);
});

test('fatia A: a skill stack resolvida como dependência também traz o agent dela', () => {
  const target = initWith(SK_OPC_DEP);
  assert.ok(existsRel(target, `.agents/skills/${SK_STACK}/SKILL.md`), `controle: a dependência ${SK_STACK} não foi instalada`);
  assertAgentInstalled(target, AG_STACK, ['claude', 'opencode', 'codex']);
  assertAgentAbsent(target, AG_OPC, `--with ${SK_OPC_DEP}`);
});

test('criterio 4: --with <agent opcional> sai com 0 e instala os adaptadores dele, e não o agent stack', () => {
  const target = initWith(AG_OPC);
  assertAgentInstalled(target, AG_OPC, ['claude', 'opencode', 'codex']);
  assertAgentAbsent(target, AG_STACK, `--with ${AG_OPC}`);
  assert.equal(presentRel(target, `.agents/skills/${AG_OPC}`), false, `o agent ${AG_OPC} foi instalado como skill`);
});

test('fatia A: o manifesto registra no campo stack o id do agent opcional pedido', () => {
  const stack = readManifest(initWith(AG_OPC)).stack;
  assert.ok(Array.isArray(stack) && stack.includes(AG_OPC), `stack do manifesto sem ${AG_OPC}: ${JSON.stringify(stack)}`);
});

// --- init repetido, update, doctor, remove --------------------------------------------------------------------

const SELECTED = `${SK_STACK},${AG_OPC}`;

test('criterio 3: um segundo init com o mesmo --with não muda byte', () => {
  const target = initWith(SELECTED);
  const before = snapshot(target);
  assertExit(k('init', target, [...ALL_HARNESS, '--with', SELECTED, '--yes']), 0, 'segundo init');
  assert.deepEqual(changedPaths(before, snapshot(target)), [], 'o segundo init mudou arquivos');
});

test('criterio 3: update para um pacote novo mantém e regera os adaptadores dos agents instalados por --with', () => {
  const target = initWith(SELECTED);
  assertExit(kV2('update', target, ['--yes']), 0, 'update para o pacote novo');
  for (const id of [AG_STACK, AG_OPC]) {
    assertAgentInstalled(target, id, ['claude', 'opencode', 'codex']);
    for (const rel of adapters(id)) assert.ok(readRel(target, rel).includes(V2_LINE), `${rel} não foi regerado pelo update`);
  }
});

test('criterio 3: update de uma instalação sem --with não traz agent stack nem opcional', () => {
  const target = cloneProject(plain);
  assertExit(kV2('update', target, ['--yes']), 0, 'update para o pacote novo');
  assert.deepEqual(missingOf(target, adapters(PADRAO)), [], `controle: adaptadores do ${PADRAO} que faltam`);
  assertAgentAbsent(target, AG_STACK, 'update sem --with');
  assertAgentAbsent(target, AG_OPC, 'update sem --with');
});

test('criterio 3: doctor sai com 0 na instalação com agent stack e opcional', () => {
  assertExit(k('doctor', initWith(SELECTED)), 0, 'doctor da instalação com --with');
});

for (const id of [AG_STACK, AG_OPC]) {
  test(`fatia A: o doctor confere o adaptador de ${id} instalado por --with — sem ele, sai com 1 e o nomeia`, () => {
    const target = initWith(SELECTED);
    assertExit(k('doctor', target), 0, 'controle: doctor da instalação intacta');
    const rel = ADAPTER.claude(id);
    rmSync(path.join(target, rel));
    const r = k('doctor', target);
    assertExit(r, 1, `doctor sem ${rel}`);
    assert.ok(r.out.includes(rel), `o doctor não nomeia ${rel}:\n${r.out}`);
  });
}

test('fatia A: remove apaga os adaptadores dos agents instalados por --with', () => {
  const target = initWith(SELECTED);
  assert.deepEqual(missingOf(target, [...adapters(AG_STACK), ...adapters(AG_OPC)]), [], 'controle: adaptadores não instalados');
  assertExit(k('remove', target, ['--yes']), 0, 'remove');
  assert.deepEqual(presentOf(target, [...adapters(AG_STACK), ...adapters(AG_OPC)]), [], 'adaptadores que o remove deixou');
});
