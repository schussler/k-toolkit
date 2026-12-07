// Ciclo de vida do `.codex/config.toml` pelo CLI (critério 3 de docs/in-progress/processo/k-toolkit-codex.md):
// conflito com servidor preexistente diferente, edição local preservada no update e no remove, e retomada depois
// de falha parcial. O backend isolado está em `toml-preservador.test.mjs`; aqui o caminho é o comando real.
// Casos nascidos na implementação da fatia 3 e vistos vermelhos contra o comportamento errado.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { getStaticTOMLValue, parseTOML } from 'toml-eslint-parser';
import {
  PENDING_REL, assertItemsConfirmed, cleanup, installer, makeEnv, makePackage, makeProject, readManifest, readRel, writeRel,
} from './helpers.mjs';

const CONFIG = '.codex/config.toml';
const toml = (text) => getStaticTOMLValue(parseTOML(text));

let pkg;
let k;

before(() => {
  pkg = makePackage();
  k = installer(pkg, makeEnv({ codex: '0.173.0' }));
});
after(cleanup);

test('criterio 3: servidor preexistente diferente é conflito: não é escrito nem registrado, e o remove o mantém', () => {
  const mine = `# config do projeto\n\n[mcp_servers.playwright]\ncommand = "meu-playwright"\nargs = ["--proprio"]\n`;
  const target = makeProject({ [CONFIG]: mine });

  const r = k('init', target, ['--harness', 'codex', '--yes']);

  assert.equal(r.status, 0, `init com conflito:\n${r.out}`);
  const after = readRel(target, CONFIG);
  assert.match(after, /command = "meu-playwright"/, 'o init sobrescreveu o servidor do projeto');
  assert.match(after, /args = \["--proprio"\]/, 'o init trocou os args do projeto');
  assert.match(r.out, /conflito/i, `o init não relata o conflito:\n${r.out}`);
  assert.match(r.out, /mcp_servers\.playwright/, `o conflito não nomeia a chave:\n${r.out}`);
  const data = toml(after);
  assert.equal(data.mcp_servers.playwright.command, 'meu-playwright');
  // O outro servidor do contrato pode entrar: o conflito é da chave, não do arquivo.
  assert.equal(data.mcp_servers.context7.command, 'pnpm');
  const listed = readManifest(target).itens.map((i) => `${i.arquivo} ${(i.chave ?? []).join('.')}`);
  assert.ok(!listed.includes(`${CONFIG} mcp_servers.playwright`), 'o init registrou a chave que não escreveu');

  assert.equal(k('remove', target, ['--yes']).status, 0, 'remove');
  const removed = readRel(target, CONFIG);
  assert.match(removed, /command = "meu-playwright"/, 'o remove apagou o servidor do projeto');
  assert.match(removed, /args = \["--proprio"\]/, 'o remove mexeu nos args do projeto');
  assert.equal(toml(removed).mcp_servers.context7, undefined, 'o remove deixou a chave gerenciada para trás');
});

test('criterio 3: edição local do config.toml sobrevive ao update e ao remove, e é relatada', () => {
  const target = makeProject();
  assert.equal(k('init', target, ['--harness', 'codex', '--yes']).status, 0, 'init');
  const edited = readRel(target, CONFIG).replace('startup_timeout_sec = 30', 'startup_timeout_sec = 99');
  writeRel(target, CONFIG, `${edited}\n# anotação do time\n`);

  const update = k('update', target, ['--yes']);
  assert.equal(update.status, 0, `update:\n${update.out}`);
  assert.match(readRel(target, CONFIG), /startup_timeout_sec = 99/, 'o update sobrescreveu a edição local');
  assert.match(readRel(target, CONFIG), /# anotação do time/, 'o update apagou o comentário do projeto');
  assert.match(update.out, /editado/i, `o update não relata o editado:\n${update.out}`);

  const remove = k('remove', target, ['--yes']);
  assert.equal(remove.status, 0, `remove:\n${remove.out}`);
  assert.equal(readRel(target, CONFIG).includes('startup_timeout_sec = 99'), true, 'o remove sobrescreveu a edição local');
  assert.equal(readRel(target, CONFIG).includes('# anotação do time'), true, 'o remove apagou o comentário do projeto');
});

test('criterio 3: init interrompido no meio é retomado sem conflito, com o config.toml válido e idempotente', () => {
  const target = makeProject();
  const fail = k('init', target, ['--harness', 'codex', '--yes'], { extraEnv: { K_TOOLKIT_FAIL_AFTER: '30' } });
  assert.equal(fail.status, 2, `falha simulada:\n${fail.out}`);
  assert.ok(existsSync(path.join(target, PENDING_REL)), 'a falha não deixou o diário');

  const again = k('init', target, ['--harness', 'codex', '--yes']);
  assert.equal(again.status, 0, `retomada:\n${again.out}`);
  assert.doesNotMatch(again.out, /conflito/i, `a retomada viu conflito:\n${again.out}`);
  assert.ok(!existsSync(path.join(target, PENDING_REL)), 'o diário ficou depois da retomada');

  const data = toml(readFileSync(path.join(target, CONFIG), 'utf8'));
  assert.equal(data.mcp_servers.playwright.command, 'pnpm');
  assertItemsConfirmed(target, readManifest(target).itens, 'manifesto depois da retomada');
  const bytes = readRel(target, CONFIG);
  assert.equal(k('init', target, ['--harness', 'codex', '--yes']).status, 0, 'init repetido');
  assert.equal(readRel(target, CONFIG), bytes, 'o init repetido mudou bytes do config.toml');
});
