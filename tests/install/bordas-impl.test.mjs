// Casos de borda decididos na implementação da fatia 4a (docs/implemented/processo/k-toolkit-instalador.md,
// "Notas da implementação da 4a"): escritos depois do código, cada um provado contra o código errado antes de
// entrar.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import {
  MANIFEST_REL, assertExit, canonical, changedPaths, cleanup, existsRel, installer, makeEnv, makePackage, makeProject,
  readConfig, readManifest, run, snapshot,
} from './helpers.mjs';

let pkg;
let env;
let k;

before(() => {
  pkg = makePackage();
  env = makeEnv();
  k = installer(pkg, env);
});
after(cleanup);

test('chave que o projeto já declara igual é do projeto: não entra no manifesto e o remove não a tira', () => {
  const settings = `${JSON.stringify({ advisorModel: 'fable' }, null, 2)}\n`;
  const target = makeProject({ '.claude/settings.json': settings });
  const r = k('init', target, ['--yes']);
  assertExit(r, 0, 'init');
  // O projeto só tem o settings.json: qualquer conflito aqui seria o advisorModel igual tratado como alheio.
  assert.doesNotMatch(r.out, /conflito/i, `o valor igual do projeto saiu como conflito:\n${r.out}`);
  const owned = readManifest(target).itens.filter((i) => i.tipo === 'chave' && i.arquivo === '.claude/settings.json'
    && canonical(i.chave) === canonical(['advisorModel']));
  assert.deepEqual(owned, [], 'o instalador registrou como seu o advisorModel que o projeto já tinha');
  assertExit(k('remove', target, ['--yes']), 0, 'remove');
  assert.equal(readConfig(target, '.claude/settings.json').advisorModel, 'fable', 'o remove tirou o advisorModel do projeto');
});

test('update sem manifesto é recusado com 2 e não escreve', () => {
  const target = makeProject();
  const before = snapshot(target);
  const r = k('update', target, ['--yes']);
  assertExit(r, 2, 'update sem manifesto');
  assert.ok(r.out.includes(MANIFEST_REL.replaceAll('\\', '/')), `a recusa não diz que falta o manifesto:\n${r.out}`);
  assert.deepEqual(changedPaths(before, snapshot(target)), [], 'o update sem manifesto escreveu');
});

test('remove sem manifesto diz que nada está instalado, sai com 0 e não escreve', () => {
  const target = makeProject();
  const before = snapshot(target);
  const r = k('remove', target, ['--yes']);
  assertExit(r, 0, 'remove sem manifesto');
  assert.match(r.out, /nada instalado/i);
  assert.deepEqual(changedPaths(before, snapshot(target)), [], 'o remove sem manifesto escreveu');
});

test('alvo igual ao próprio pacote é recusado com 2 e não escreve', () => {
  const before = snapshot(pkg);
  const r = run(pkg, ['init', '--target', pkg, '--yes'], { env: env.env });
  assertExit(r, 2, 'init no próprio pacote');
  assert.ok(!existsRel(pkg, MANIFEST_REL), 'o init gravou um manifesto no pacote');
  assert.deepEqual(changedPaths(before, snapshot(pkg)), [], 'o init escreveu no pacote');
});
