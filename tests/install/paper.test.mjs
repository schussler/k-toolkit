// Critérios 2 e 3 de docs/in-progress/processo/k-toolkit-paper.md: o par Paper entra por `--with`, fica no
// manifesto e no bloco gerenciado, e o `update` sobre uma instalação com as skills de interface antigas as retira
// sem restaurá-las e sem perder a opção; o segundo `update` não muda nenhum byte e o `doctor` sai com 0.
// A instalação antiga é simulada por uma cópia do pacote com as duas skills antigas como `padrao` (o CI não tem
// garantia do histórico git para extrair a versão publicada). Escotilhas primeiro (regra 10 do verification.md):
// a edição local numa skill antiga, e o manifesto que perdeu metade do par.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { lstatSync, readFileSync, readlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import {
  ROOT, assertExit, assertItemsConfirmed, changedPaths, cleanup, existsRel, filesUnder, installer, makeEnv,
  makePackage, makeProject, presentRel, readManifest, readRel, snapshot, writeManifest, writeRel,
} from './helpers.mjs';

const PAPER = ['k-paper', 'k-paper-to-code'];
const OLD = ['k-ui-design', 'k-ui-review'];
const EDITED = /edi(tad|ção|cao)/i;

let k;
let kOld;

/** Pacote "anterior": o atual com as duas skills de interface antigas como `padrao` em .agents/skills. */
function oldPackage() {
  const pkg = makePackage();
  for (const id of OLD) {
    writeRel(pkg, `.agents/skills/${id}/SKILL.md`, `---\nname: ${id}\ndescription: Skill antiga ${id}, de antes do par Paper.\n---\n\n# ${id}\n`);
  }
  const file = path.join(pkg, 'toolkit', 'catalog.json');
  const catalog = JSON.parse(readFileSync(file, 'utf8')).filter((i) => !PAPER.includes(i.id));
  for (const id of OLD) {
    catalog.push({
      id, tipo: 'skill', estado: 'padrao', caminho: `.agents/skills/${id}`,
      origem: { fonte: 'exemplo/fonte', ref: 'abc1234', nomeOriginal: id },
      licenca: 'MIT', atribuicao: 'Exemplo', adaptacao: 'nenhuma', dependencias: [],
    });
  }
  writeFileSync(file, `${JSON.stringify(catalog, null, 2)}\n`);
  return pkg;
}

before(() => {
  const env = makeEnv();
  k = installer(makePackage(), env);
  kOld = installer(oldPackage(), env);
});
after(cleanup);

const block = (target) => readRel(target, 'AGENTS.md').split('<!-- k-toolkit:begin -->')[1].split('<!-- k-toolkit:end -->')[0];

function assertPairInstalled(target) {
  for (const id of PAPER) {
    const src = path.join('toolkit', 'opcional', id);
    for (const f of filesUnder(ROOT, src)) {
      const rel = path.join('.agents', 'skills', id, path.relative(src, f));
      assert.ok(existsRel(target, rel), `${rel} não foi instalado`);
      assert.ok(readFileSync(path.join(target, rel)).equals(readFileSync(path.join(ROOT, f))), `${rel} difere do pacote`);
    }
    const link = path.join(target, '.claude', 'skills', id);
    assert.ok(lstatSync(link).isSymbolicLink(), `.claude/skills/${id} não é link`);
    assert.equal(readlinkSync(link), `../../.agents/skills/${id}`);
  }
  const stack = readManifest(target).stack;
  for (const id of PAPER) assert.ok(stack.includes(id), `o manifesto perdeu ${id}: ${JSON.stringify(stack)}`);
  for (const id of PAPER) assert.ok(block(target).includes(`\`${id}\``), `o bloco do AGENTS.md não cita ${id}`);
}

function assertOldGone(target) {
  for (const id of OLD) {
    for (const rel of [`.agents/skills/${id}`, `.claude/skills/${id}`]) assert.ok(!presentRel(target, rel), `${rel} continua no projeto`);
    assert.ok(!JSON.stringify(readManifest(target)).includes(id), `o manifesto ainda registra ${id}`);
    assert.ok(!block(target).includes(id), `o bloco ainda cita ${id}`);
  }
}

/** Instalação antiga (com as duas skills de interface) migrada pelo init --with k-paper do pacote novo. */
function migrated() {
  const target = makeProject();
  assertExit(kOld('init', target, ['--yes']), 0, 'init do pacote antigo');
  for (const id of OLD) assert.ok(existsRel(target, `.agents/skills/${id}/SKILL.md`), `controle: o pacote antigo não instalou ${id}`);
  assertExit(k('init', target, ['--with', 'k-paper', '--yes']), 0, 'init --with k-paper do pacote novo');
  return target;
}

// --- escotilhas ------------------------------------------------------------------------------------------------

test('migração: skill antiga editada no projeto fica, é relatada e não volta a ser gerenciada', () => {
  const target = migrated();
  const rel = '.agents/skills/k-ui-review/SKILL.md';
  const edited = `${readRel(target, rel)}\nLinha que o projeto acrescentou.\n`;
  writeFileSync(path.join(target, rel), edited);

  const r = k('update', target, ['--yes']);

  assertExit(r, 0, 'update');
  assert.equal(readRel(target, rel), edited, 'o update apagou ou trocou a edição local');
  assert.ok(r.out.includes(rel) && EDITED.test(r.out), `o update não relata a skill editada:\n${r.out}`);
  assert.ok(!presentRel(target, '.agents/skills/k-ui-design'), 'a skill antiga intocada não saiu');
  assertPairInstalled(target);
});

test('opção: manifesto com só metade do par recebe a outra no update, sem perder a opção', () => {
  const target = makeProject();
  assertExit(k('init', target, ['--with', 'k-paper', '--yes']), 0, 'init --with k-paper');
  const manifest = readManifest(target);
  writeManifest(target, { ...manifest, stack: manifest.stack.filter((id) => id !== 'k-paper-to-code') });

  assertExit(k('update', target, ['--yes']), 0, 'update');

  assertPairInstalled(target);
  assertItemsConfirmed(target, readManifest(target).itens, 'manifesto depois do update');
});

// --- caminho normal --------------------------------------------------------------------------------------------

test('init sem --with não instala o par nem fala de Paper no bloco', () => {
  const target = makeProject();
  assertExit(k('init', target, ['--yes']), 0, 'init');
  for (const id of PAPER) assert.ok(!presentRel(target, `.agents/skills/${id}`), `${id} instalado sem --with`);
  assert.doesNotMatch(block(target), /k-paper|Paper/);
  for (const id of OLD) assert.ok(!presentRel(target, `.agents/skills/${id}`), `${id} instalado pelo pacote novo`);
});

test('init --with k-paper-to-code também traz o par inteiro', () => {
  const target = makeProject();
  assertExit(k('init', target, ['--with', 'k-paper-to-code', '--yes']), 0, 'init --with k-paper-to-code');
  assertPairInstalled(target);
});

test('init --with k-paper instala o par, registra a opção, escreve o bloco, repete sem mudar byte e o doctor sai com 0', () => {
  const target = makeProject();
  assertExit(k('init', target, ['--with', 'k-paper', '--yes']), 0, 'init --with k-paper');
  assertPairInstalled(target);
  const before = snapshot(target);
  assertExit(k('init', target, ['--with', 'k-paper', '--yes']), 0, 'segundo init');
  assert.deepEqual(changedPaths(before, snapshot(target)), [], 'o segundo init mudou bytes');
  assertExit(k('doctor', target), 0, 'doctor');
});

test('migração: update retira as skills antigas sem restaurá-las, mantém a opção; o segundo update é nulo e o doctor sai com 0', () => {
  const target = migrated();
  for (const id of OLD) assert.ok(existsRel(target, `.agents/skills/${id}/SKILL.md`), `controle: o init já tirou ${id} (o init só retira no update)`);

  assertExit(k('update', target, ['--yes']), 0, 'primeiro update');
  assertOldGone(target);
  assertPairInstalled(target);

  const before = snapshot(target);
  const r = k('update', target, ['--yes']);
  assertExit(r, 0, 'segundo update');
  assert.deepEqual(changedPaths(before, snapshot(target)), [], 'o segundo update mudou bytes');
  assert.match(r.out, /Nada a fazer/, `o segundo update não diz que nada mudou:\n${r.out}`);
  assertExit(k('doctor', target), 0, 'doctor depois da migração');
});
