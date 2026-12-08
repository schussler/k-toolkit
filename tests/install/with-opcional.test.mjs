// Critério 4 de docs/in-progress/processo/k-toolkit-revisores-e-portoes.md (fatia A, estado `opcional`): o
// `--with` aceita skill `opcional`, com a mesma expansão de dependências de `stack`, e recusa com 2 e mensagem que
// nomeia o id o que não é skill instalável (id desconhecido, item que não é skill, candidato).
// O item `opcional` é de fixture, injetado no catálogo da cópia do pacote (o real, accessibility, chega na fatia B):
// as recusas rodam no mesmo pacote em que o `opcional` é aceito, para "candidato recusado" valer onde o estado
// novo existe. Fica de fora o que é dos critérios 1 a 3 (manifesto, link, idempotência, update, init sem flag).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import {
  assertExit, changedPaths, cleanup, existsRel, installer, makeEnv, makePackage, makeProject, mkTemp, readRel, snapshot,
  writeRel,
} from './helpers.mjs';

const OPC = 'opc-fixture';
const OPC_DEP = 'opc-com-dep';
const CAND = 'cand-fixture';
const AGENT_OPC = 'agent-opc';

const skillMd = (name) =>
  `---\nname: ${name}\ndescription: Use quando o teste pedir a skill ${name}.\n---\n\n# ${name}\n\nVeja o [guia](references/guia.md).\n`;

const fixtureItem = (id, extra) => ({
  id,
  tipo: 'skill',
  origem: { fonte: 'exemplo/fonte', caminho: `skills/${id}`, ref: 'abc1234', nomeOriginal: id },
  licenca: 'MIT',
  atribuicao: 'Exemplo',
  adaptacao: 'nenhuma',
  dependencias: [],
  ...extra,
});

/** Cópia do pacote com dois `opcional`, um candidato e um agent `opcional` (entrada que o catalog-check recusaria). */
function packageWithOpcional() {
  const pkg = makePackage();
  for (const id of [OPC, OPC_DEP]) {
    writeRel(pkg, `toolkit/opcional/${id}/SKILL.md`, skillMd(id));
    writeRel(pkg, `toolkit/opcional/${id}/references/guia.md`, `# Guia de ${id}\n`);
  }
  // Sem o arquivo do contrato: um .md em toolkit/agents/ vira papel no render e mudaria o pacote inteiro.
  const catalogFile = path.join(pkg, 'toolkit', 'catalog.json');
  const catalog = JSON.parse(readFileSync(catalogFile, 'utf8'));
  const stackDep = catalog.find((i) => i.tipo === 'skill' && i.estado === 'stack' && !(i.dependencias ?? []).length);
  assert.ok(stackDep, 'fixture: o catálogo não tem skill stack sem dependências');
  const extra = [
    fixtureItem(OPC, { estado: 'opcional', caminho: `toolkit/opcional/${OPC}` }),
    fixtureItem(OPC_DEP, { estado: 'opcional', caminho: `toolkit/opcional/${OPC_DEP}`, dependencias: [stackDep.id] }),
    fixtureItem(CAND, { estado: 'candidato', motivo: 'por demanda' }),
    fixtureItem(AGENT_OPC, { tipo: 'agent', estado: 'opcional', caminho: `toolkit/agents/${AGENT_OPC}.md` }),
  ];
  writeFileSync(catalogFile, `${JSON.stringify([...catalog, ...extra], null, 2)}\n`);
  return { pkg, stackDep: stackDep.id };
}

let pkg;
let stackDep;
let k;
let env;

before(() => {
  ({ pkg, stackDep } = packageWithOpcional());
  env = makeEnv();
  k = installer(pkg, env);
});
after(cleanup);

function assertRefused(id) {
  const target = makeProject();
  const before = snapshot(target);
  const r = k('init', target, ['--with', id, '--yes']);
  assertExit(r, 2, `init --with ${id}`);
  assert.ok(r.out.includes(id), `a recusa não nomeia ${id}:\n${r.out}`);
  assert.deepEqual(changedPaths(before, snapshot(target)), [], `init --with ${id} escreveu no alvo`);
}

// --- o controle: o estado novo é aceito -----------------------------------------------------------------------

test('criterio 4: --with <opcional> sai com 0 e instala a skill de toolkit/opcional/<id> em .agents/skills/<id>', () => {
  const target = makeProject();
  assertExit(k('init', target, ['--with', OPC, '--yes']), 0, `init --with ${OPC}`);
  for (const rel of ['SKILL.md', 'references/guia.md']) {
    const installed = `.agents/skills/${OPC}/${rel}`;
    assert.ok(existsRel(target, installed), `${installed} não foi instalado`);
    assert.equal(readRel(target, installed), readRel(pkg, `toolkit/opcional/${OPC}/${rel}`), `${installed} difere da origem`);
  }
});

test('criterio 4: --with <opcional> expande as dependências do item, como para stack', () => {
  const target = makeProject();
  assertExit(k('init', target, ['--with', OPC_DEP, '--yes']), 0, `init --with ${OPC_DEP}`);
  assert.ok(existsRel(target, `.agents/skills/${OPC_DEP}/SKILL.md`), `${OPC_DEP} não foi instalado`);
  assert.ok(existsRel(target, `.agents/skills/${stackDep}/SKILL.md`), `a dependência ${stackDep} não foi instalada`);
});

// --- recusas no mesmo pacote ----------------------------------------------------------------------------------

test('criterio 4: --with de id desconhecido sai com 2, nomeia o id e não escreve', () => {
  assertRefused('nao-existe-no-catalogo');
});

test('criterio 4: --with de item que não é skill (agent padrao) sai com 2, nomeia o id e não escreve', () => {
  assertRefused('code-reviewer');
});

test('criterio 4: --with de agent marcado opcional no catálogo sai com 2, nomeia o id e não escreve', () => {
  assertRefused(AGENT_OPC);
});

test('criterio 4: --with de skill candidato continua recusado com 2, nomeia o id e não escreve', () => {
  assertRefused(CAND);
});

// --- package.json#files: conteúdo da fatia A sem critério próprio ----------------------------------------------

test('fatia A: o tarball do pnpm pack leva toolkit/opcional/', () => {
  const dest = mkTemp('k-tarball-opc-');
  const r = spawnSync('pnpm', ['pack', '--pack-destination', dest, '--silent'], {
    cwd: pkg,
    encoding: 'utf8',
    env: { ...env.env, PATH: process.env.PATH, npm_config_cache: mkTemp('k-npm-cache-'), npm_config_update_notifier: 'false' },
  });
  assert.equal(r.status, 0, `pnpm pack falhou:\n${r.stdout}${r.stderr}`);
  const tarball = readdirSync(dest).find((f) => f.endsWith('.tgz'));
  assert.ok(tarball, `pnpm pack não produziu o .tgz em ${dest}`);
  const x = spawnSync('tar', ['-xzf', path.join(dest, tarball), '-C', dest], { encoding: 'utf8' });
  assert.equal(x.status, 0, `tar falhou: ${x.stderr}`);
  assert.ok(existsSync(path.join(dest, 'package', 'toolkit', 'stack')), 'fixture: o tarball não leva nem toolkit/stack/');
  for (const rel of [`toolkit/opcional/${OPC}/SKILL.md`, `toolkit/opcional/${OPC}/references/guia.md`]) {
    assert.ok(existsSync(path.join(dest, 'package', rel)), `o tarball não leva ${rel}`);
  }
});
