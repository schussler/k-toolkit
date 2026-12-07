// Hook gerenciado que muda de caminho entre versões do pacote (o caso da troca de toolset-staleness.mjs por
// docs-staleness.mjs, docs/in-progress/processo/k-toolkit-migracao.md): o `update` troca o script e a entrada do
// `SessionStart` juntos; se a entrada antiga foi editada no projeto e fica, o script que ela chama fica também,
// em vez de virar um hook que aponta para um arquivo apagado.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import {
  assertExit, cleanup, existsRel, installer, makeEnv, makePackage, makeProject, readConfig, readPkgJson, readRel,
} from './helpers.mjs';

const OLD = 'scripts/hooks/docs-staleness.mjs';
const NEW = 'scripts/hooks/novo-staleness.mjs';

let k;
let kRenamed;

function renamedPackage() {
  const p = makePackage();
  const pj = readPkgJson(p);
  writeFileSync(path.join(p, 'package.json'), `${JSON.stringify({ ...pj, version: '0.99.1' }, null, 2)}\n`);
  renameSync(path.join(p, OLD), path.join(p, NEW));
  const payload = 'scripts/install/payload.mjs';
  writeFileSync(path.join(p, payload), readRel(p, payload).replaceAll('docs-staleness.mjs', 'novo-staleness.mjs'));
  return p;
}

before(() => {
  const env = makeEnv();
  k = installer(makePackage(), env);
  kRenamed = installer(renamedPackage(), env);
});
after(cleanup);

function installed() {
  const target = makeProject();
  assertExit(k('init', target, ['--yes', '--harness', 'claude']), 0, 'init --yes');
  return target;
}

const sessionStartCommands = (target) => readConfig(target, '.claude/settings.json').hooks.SessionStart
  .flatMap((e) => e.hooks.map((h) => h.command));

test('update troca o script do hook e a entrada do SessionStart juntos quando nada foi editado', () => {
  const target = installed();

  const r = kRenamed('update', target, ['--yes']);

  assertExit(r, 0, 'update com o hook renomeado');
  assert.ok(!existsRel(target, OLD), 'o script antigo, intocado, ficou');
  assert.ok(existsRel(target, NEW), 'o script novo não foi escrito');
  const commands = sessionStartCommands(target);
  assert.ok(commands.some((c) => c.includes(NEW)), `a entrada nova não entrou: ${commands}`);
  assert.ok(!commands.some((c) => c.includes(OLD)), `a entrada antiga ficou: ${commands}`);
});

test('update mantém o script antigo enquanto a entrada editada que o chama fica, e diz o nome dele', () => {
  const target = installed();
  const settings = readConfig(target, '.claude/settings.json');
  const entry = settings.hooks.SessionStart.find((e) => JSON.stringify(e).includes(OLD));
  entry.hooks[0].timeout = 99;
  writeFileSync(path.join(target, '.claude/settings.json'), `${JSON.stringify(settings, null, 2)}\n`);

  const r = kRenamed('update', target, ['--yes']);

  assertExit(r, 0, 'update com o hook renomeado e a entrada antiga editada');
  const commands = sessionStartCommands(target);
  assert.ok(commands.some((c) => c.includes(OLD)), `controle: a entrada editada saiu: ${commands}`);
  assert.ok(existsRel(target, OLD), 'o script que a entrada mantida chama foi apagado');
  assert.ok(r.out.includes(OLD), `o update não diz o nome do script mantido:\n${r.out}`);
});
