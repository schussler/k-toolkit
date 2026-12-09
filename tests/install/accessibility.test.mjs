// Critérios 1, 2 e 3 de docs/implemented/processo/k-toolkit-revisores-e-portoes.md (fatia B, `accessibility`):
// a skill real `accessibility`, `opcional` com conteúdo em toolkit/opcional/accessibility/, instalada só por
// `--with accessibility`, registrada no manifesto, mantida pelo `update` e com a edição local preservada.
// Cada teste confere antes, no repositório real, que o item é `opcional` com conteúdo no pacote: sem isso o
// critério 3 passaria hoje sem provar nada, porque a skill nem existe para ser instalada.
// O update com edição local só prova algo quando a versão nova do pacote muda o mesmo arquivo: o pacote v2 é
// uma segunda cópia com versão nova e o SKILL.md da skill mudado; o controle é um arquivo intocado que o mesmo
// update atualiza. Escotilhas primeiro (regra 10 do verification.md).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, lstatSync, readFileSync, readlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import {
  ROOT, assertExit, assertItemsConfirmed, changedPaths, cleanup, existsRel, filesUnder, installer, itemPath, makeEnv,
  makePackage, makeProject, presentRel, readManifest, readPkgJson, readRel, snapshot,
} from './helpers.mjs';

const ID = 'accessibility';
const SRC = path.join('toolkit', 'opcional', ID);
const DEST = path.join('.agents', 'skills', ID);
const LINK = path.join('.claude', 'skills', ID);
const SKILL = path.join(DEST, 'SKILL.md');
const CONTROL = path.join('toolkit', 'rules', 'testing.md');

const V2 = '0.99.0';
const V2_LINE = `\nLinha nova da versão ${V2} do pacote.\n`;
const EDIT_LINE = '\nLinha que o projeto acrescentou à mão.\n';
const EDITED = /edi(tad|ção|cao)/i;

let pkg;
let pkgV2;
let k;
let kV2;

/** Versão nova do pacote que muda o SKILL.md da skill (se ele já existir) e o arquivo de controle. */
function makeV2() {
  const p = makePackage();
  writeFileSync(path.join(p, 'package.json'), `${JSON.stringify({ ...readPkgJson(p), version: V2 }, null, 2)}\n`);
  for (const rel of [path.join(SRC, 'SKILL.md'), CONTROL]) {
    // Sem o conteúdo da skill o before() não pode quebrar: o teste falha depois, na pré-condição, com o motivo.
    if (existsSync(path.join(p, rel))) writeFileSync(path.join(p, rel), `${readRel(p, rel)}${V2_LINE}`);
  }
  return p;
}

before(() => {
  pkg = makePackage();
  pkgV2 = makeV2();
  const env = makeEnv();
  k = installer(pkg, env);
  kV2 = installer(pkgV2, env);
});
after(cleanup);

/** O pacote real tem `accessibility` como `opcional`, com o SKILL.md em toolkit/opcional/accessibility/. */
function assertOpcionalInPackage() {
  const catalog = JSON.parse(readRel(ROOT, 'toolkit/catalog.json'));
  const found = catalog.filter((i) => i.id === ID);
  assert.equal(found.length, 1, `o catálogo tem ${found.length} itens ${ID}`);
  assert.equal(found[0].tipo, 'skill', `${ID} não é skill`);
  assert.equal(found[0].estado, 'opcional', `${ID} está como ${found[0].estado}, não opcional`);
  assert.equal(found[0].caminho, `toolkit/opcional/${ID}`, `caminho de ${ID}: ${found[0].caminho}`);
  assert.ok(existsRel(ROOT, path.join(SRC, 'SKILL.md')), `${SRC}/SKILL.md não existe no pacote`);
}

function installedWithAccessibility(extra = []) {
  assertOpcionalInPackage();
  const target = makeProject();
  assertExit(k('init', target, ['--with', ID, ...extra, '--yes']), 0, `init --with ${ID}`);
  return target;
}

function assertLinkToSkill(target) {
  const file = path.join(target, LINK);
  assert.ok(presentRel(target, LINK), `${LINK} não existe`);
  assert.ok(lstatSync(file).isSymbolicLink(), `${LINK} não é link`);
  const dest = readlinkSync(file);
  assert.ok(!path.isAbsolute(dest), `${LINK} aponta para caminho absoluto (${dest})`);
  assert.equal(path.resolve(path.dirname(file), dest), path.join(target, DEST), `${LINK} → ${dest}`);
}

/** Cada arquivo de toolkit/opcional/accessibility/ do pacote existe em .agents/skills/accessibility/ com os mesmos bytes. */
function assertSkillFrom(target, source) {
  const files = filesUnder(source, SRC);
  assert.ok(files.length > 0, `${SRC} vazio no pacote`);
  for (const f of files) {
    const rel = path.join(DEST, path.relative(SRC, f));
    assert.ok(existsRel(target, rel), `${rel} não foi instalado`);
    assert.ok(readFileSync(path.join(target, rel)).equals(readFileSync(path.join(source, f))), `${rel} difere de ${f}`);
  }
}

function appendEdit(target, rel) {
  const edited = `${readRel(target, rel)}${EDIT_LINE}`;
  writeFileSync(path.join(target, rel), edited);
  return edited;
}

const itemPaths = (target) => readManifest(target).itens.map(itemPath);

// --- critério 3: o init sem --with não instala ----------------------------------------------------------------

test('criterio 3: init sem --with não instala accessibility (nem a pasta, nem o link, nem no manifesto)', () => {
  assertOpcionalInPackage();
  const target = makeProject();
  assertExit(k('init', target, ['--yes']), 0, 'init --yes');
  assert.ok(existsRel(target, '.agents/skills/k-task/SKILL.md'), 'controle: o init não instalou nem as skills padrao');
  assert.ok(!presentRel(target, DEST), `${DEST} foi instalado sem --with`);
  assert.ok(!presentRel(target, LINK), `${LINK} foi criado sem --with`);
  const manifest = readManifest(target);
  assert.ok(!(manifest.stack ?? []).includes(ID), `o manifesto lista ${ID} em stack: ${JSON.stringify(manifest.stack)}`);
  const leaked = itemPaths(target).filter((p) => String(p).split('/').includes(ID));
  assert.deepEqual(leaked, [], `o manifesto registra caminhos de ${ID} sem --with`);
});

// --- critério 2: update com edição local (escotilha antes do caminho normal) ----------------------------------

test('criterio 2: update --yes com versão nova mantém o SKILL.md de accessibility editado à mão e o relata', () => {
  const target = installedWithAccessibility();
  const edited = appendEdit(target, SKILL);

  const r = kV2('update', target, ['--yes']);

  assertExit(r, 0, 'update para a versão nova');
  assert.equal(readRel(target, SKILL), edited, '--yes substituiu a edição local do SKILL.md');
  assert.ok(r.out.includes(SKILL), `o update não relata ${SKILL}:\n${r.out}`);
  assert.match(r.out, EDITED, `o update não diz que o arquivo foi editado:\n${r.out}`);
  assert.equal(readRel(target, CONTROL), readRel(pkgV2, CONTROL),
    'controle: o arquivo intocado não foi atualizado para a versão nova');
  assert.ok(readManifest(target).stack.includes(ID), 'o update tirou accessibility do manifesto');
});

test('criterio 2: update --yes sem versão nova mantém accessibility instalada, com o link e no manifesto', () => {
  const target = installedWithAccessibility();
  const before = snapshot(target);
  assertExit(k('update', target, ['--yes']), 0, 'update');
  assert.deepEqual(changedPaths(before, snapshot(target)), [], 'o update sem versão nova mudou bytes');
  assertSkillFrom(target, ROOT);
  assertLinkToSkill(target);
  assert.ok(readManifest(target).stack.includes(ID), 'o update tirou accessibility do manifesto');
});

test('criterio 2: update --yes com versão nova atualiza o SKILL.md intocado de accessibility', () => {
  const target = installedWithAccessibility();
  assertExit(kV2('update', target, ['--yes']), 0, 'update para a versão nova');
  assertSkillFrom(target, pkgV2);
  assert.ok(readRel(target, SKILL).endsWith(V2_LINE), 'fixture: o SKILL.md da versão nova não tem a linha nova');
  assertLinkToSkill(target);
  assert.ok(readManifest(target).stack.includes(ID), 'o update tirou accessibility do manifesto');
  assertItemsConfirmed(target, readManifest(target).itens, 'manifesto depois do update');
});

// --- critério 1: init --with accessibility ---------------------------------------------------------------------

test('criterio 1: init --with accessibility instala toolkit/opcional/accessibility em .agents/skills/accessibility, com link relativo no Claude', () => {
  const target = installedWithAccessibility();
  assertSkillFrom(target, ROOT);
  assertLinkToSkill(target);
});

test('criterio 1: init --with accessibility registra a skill no manifesto (id em stack, arquivos e link em itens)', () => {
  const target = installedWithAccessibility();
  const manifest = readManifest(target);
  assert.ok(Array.isArray(manifest.stack) && manifest.stack.includes(ID), `stack do manifesto: ${JSON.stringify(manifest.stack)}`);
  const paths = itemPaths(target).map((p) => path.normalize(p));
  for (const f of filesUnder(ROOT, SRC)) {
    const rel = path.join(DEST, path.relative(SRC, f));
    assert.ok(paths.includes(rel), `o manifesto não registra ${rel}`);
  }
  assert.ok(paths.includes(LINK), `o manifesto não registra o link ${LINK}`);
  assertItemsConfirmed(target, manifest.itens, 'manifesto');
});

test('criterio 1: um segundo init --with accessibility não muda nenhum byte do alvo', () => {
  const target = installedWithAccessibility();
  const before = snapshot(target);
  assertExit(k('init', target, ['--with', ID, '--yes']), 0, 'segundo init');
  assert.deepEqual(changedPaths(before, snapshot(target)), [], 'o segundo init mudou bytes');
});

test('criterio 1: init --with accessibility --harness opencode instala a skill sem criar o link do Claude', () => {
  const target = installedWithAccessibility(['--harness', 'opencode']);
  assertSkillFrom(target, ROOT);
  assert.ok(!presentRel(target, LINK), `${LINK} foi criado sem o harness claude`);
  assert.ok(!presentRel(target, '.claude'), 'escreveu .claude/ com --harness opencode');
});
