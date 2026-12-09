// Regressões da revisão da fatia A de docs/implemented/processo/k-toolkit-agents-por-stack.md: um id do manifesto
// que o pacote novo não instala mais por --with (agent opcional reclassificado, item removido) sai do manifesto com
// aviso no update, no doctor e no init sem --with; só o id digitado no --with é recusado com 2.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import {
  assertExit, cleanup, existsRel, installer, makeEnv, makePackage, makeProject, readManifest,
} from './helpers.mjs';

after(cleanup);

const AG = 'rag-pipeline-reviewer';

function editCatalog(pkg, fn) {
  const file = path.join(pkg, 'toolkit', 'catalog.json');
  const items = JSON.parse(readFileSync(file, 'utf8'));
  writeFileSync(file, `${JSON.stringify(fn(items), null, 2)}\n`);
}

function installedWithAgent() {
  const env = makeEnv();
  const target = makeProject();
  const k = installer(makePackage(), env);
  assertExit(k('init', target, ['--with', AG, '--yes']), 0, `init --with ${AG}`);
  assert.ok(readManifest(target).stack.includes(AG), 'fixture: o manifesto não tem o agent');
  return { env, target };
}

const reclassified = () => {
  const pkg = makePackage();
  editCatalog(pkg, (items) => items.map((i) => (i.id === AG ? { ...i, estado: 'stack', stack: 'k-go' } : i)));
  return pkg;
};

test('revisão: update com o agent opcional reclassificado como stack sai com 0, avisa e tira o id do manifesto', () => {
  const { env, target } = installedWithAgent();
  const r = installer(reclassified(), env)('update', target, ['--yes']);
  assertExit(r, 0, 'update');
  assert.match(r.out, new RegExp(`Aviso: ${AG} sai do manifesto`), r.out);
  assert.ok(!readManifest(target).stack.includes(AG), JSON.stringify(readManifest(target).stack));
  assert.ok(!existsRel(target, `.claude/agents/${AG}.md`), 'o adaptador do agent que saiu ficou');
});

test('revisão: doctor com o agent reclassificado não aborta e avisa', () => {
  const { env, target } = installedWithAgent();
  const r = installer(reclassified(), env)('doctor', target);
  assert.notEqual(r.status, 2, `o doctor abortou:\n${r.out}`);
  assert.match(r.out, new RegExp(`${AG}, do manifesto, o pacote não instala mais`), r.out);
});

test('revisão: init sem --with sobre o manifesto com o agent reclassificado não sai com 2', () => {
  const { env, target } = installedWithAgent();
  const r = installer(reclassified(), env)('init', target, ['--yes']);
  assertExit(r, 0, 'init sem --with');
});

test('revisão: update com o item removido do catálogo sai com 0 e avisa', () => {
  const { env, target } = installedWithAgent();
  const pkg = makePackage();
  editCatalog(pkg, (items) => items.filter((i) => i.id !== AG));
  const r = installer(pkg, env)('update', target, ['--yes']);
  assertExit(r, 0, 'update');
  assert.match(r.out, /id desconhecido/, r.out);
});

test('revisão: o mesmo id digitado no --with continua recusado com 2', () => {
  const { env, target } = installedWithAgent();
  const r = installer(reclassified(), env)('init', target, ['--with', AG, '--yes']);
  assertExit(r, 2, 'init --with do agent reclassificado');
  assert.match(r.out, /vem com --with k-go/, r.out);
});
