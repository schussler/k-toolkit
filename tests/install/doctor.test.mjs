// Critério 6 da fatia 4a de docs/in-progress/processo/k-toolkit-instalador.md: o doctor sai com 1 (o código de
// "achou problema" decidido antes dos testes) e nomeia o problema para link quebrado, conteúdo divergente, MCP
// sem versão exata, Node < 22 e OpenCode < 2.0; e só lê. Cada caso parte de uma instalação cujo doctor sai com 0
// (o controle), com um defeito só. As versões vêm dos stubs no começo do PATH (helpers.mjs).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import {
  assertExit, canonical, changedPaths, cleanup, cloneProject, hashLike, installer, makeEnv, makePackage, makeProject,
  readConfig, readManifest, readRel, snapshot, stubVersion, writeManifest,
} from './helpers.mjs';

let pkg;
let env;
let k;
let installedTemplate;

before(() => {
  pkg = makePackage();
  env = makeEnv();
  k = installer(pkg, env);
  installedTemplate = makeProject();
  assertExit(k('init', installedTemplate, ['--yes']), 0, 'init do projeto modelo');
});
after(cleanup);

/** Instalação nova cujo doctor sai com 0: sem isso, o 1 de depois não prova que o defeito plantado foi o motivo. */
function healthy() {
  const target = cloneProject(installedTemplate);
  assertExit(k('doctor', target), 0, 'controle: doctor da instalação intacta');
  return target;
}

/** doctor sai com 1, nomeia o que se espera e não escreve no alvo. */
function assertDoctorFinds(target, needles, kk = k) {
  const before = snapshot(target);
  const r = kk('doctor', target);
  assertExit(r, 1, 'doctor com defeito');
  for (const n of needles) {
    const ok = n instanceof RegExp ? n.test(r.out) : r.out.includes(n);
    assert.ok(ok, `o doctor não nomeia ${n}:\n${r.out}`);
  }
  assert.deepEqual(changedPaths(before, snapshot(target)), [], 'o doctor escreveu no alvo');
  return r;
}

test('criterio 6: controle — doctor numa instalação intacta sai com 0, não escreve e marca Playwright ausente como limited', () => {
  const target = cloneProject(installedTemplate);
  const before = snapshot(target);
  const r = k('doctor', target);
  assertExit(r, 0, 'doctor');
  assert.deepEqual(changedPaths(before, snapshot(target)), [], 'o doctor escreveu no alvo');
  assert.match(r.out, /playwright/i, `o doctor não fala do Playwright ausente:\n${r.out}`);
  assert.match(r.out, /\blimited\b/, `o doctor não marca o estado limited:\n${r.out}`);
});

test('criterio 6: link quebrado — doctor sai com 1 e nomeia .claude/skills/k-task', () => {
  const target = healthy();
  rmSync(path.join(target, '.agents/skills/k-task'), { recursive: true });
  assertDoctorFinds(target, ['.claude/skills/k-task']);
});

test('criterio 6: conteúdo divergente do manifesto — doctor sai com 1 e nomeia o arquivo', () => {
  const target = healthy();
  writeFileSync(path.join(target, 'toolkit/rules/testing.md'), `${readRel(target, 'toolkit/rules/testing.md')}\nEditado.\n`);
  assertDoctorFinds(target, ['toolkit/rules/testing.md']);
});

for (const [label, spec] of [['@latest', '@upstash/context7-mcp@latest'], ['sem versão', '@upstash/context7-mcp']]) {
  test(`criterio 6: MCP sem versão exata (${label}) — doctor sai com 1 e nomeia o context7`, () => {
    const target = healthy();
    const mcp = readConfig(target, '.mcp.json');
    const server = mcp.mcpServers.context7;
    server.args = server.args.map((a) => (a.startsWith('@upstash/context7-mcp') ? spec : a));
    assert.ok(server.args.includes(spec), 'fixture: o .mcp.json não tinha o pacote do context7 nos args');
    writeFileSync(path.join(target, '.mcp.json'), `${JSON.stringify(mcp, null, 2)}\n`);
    // O manifesto passa a registrar o valor novo: assim a chave não diverge e sobra só o problema da versão.
    const manifest = readManifest(target);
    const item = manifest.itens.find((i) => i.tipo === 'chave' && i.arquivo === '.mcp.json'
      && canonical(i.chave) === canonical(['mcpServers', 'context7']));
    assert.ok(item, 'o manifesto não tem o item chave .mcp.json mcpServers.context7 da spec');
    item.sha256 = hashLike(item.sha256, canonical(server));
    writeManifest(target, manifest);

    assertDoctorFinds(target, ['context7']);
  });
}

test('criterio 6: Node < 22 no PATH — doctor sai com 1 e nomeia o Node', () => {
  const target = healthy();
  const old = makeEnv({ node: 'v20.11.1' });
  assert.equal(stubVersion(old, 'node'), 'v20.11.1', 'fixture: o stub do node não responde v20.11.1');
  const r = assertDoctorFinds(target, [/node/i], installer(pkg, old));
  assert.ok(r.out.includes('20.11.1') || r.out.includes('22'), `o doctor não diz a versão do Node:\n${r.out}`);
});

test('criterio 6: OpenCode < 2.0 — doctor sai com 1 e nomeia o OpenCode', () => {
  const target = healthy();
  const old = makeEnv({ opencode: '1.4.3' });
  assert.equal(stubVersion(old, 'opencode'), '1.4.3', 'fixture: o stub do opencode não responde 1.4.3');
  const r = assertDoctorFinds(target, [/opencode/i], installer(pkg, old));
  assert.ok(r.out.includes('1.4.3') || r.out.includes('2.0'), `o doctor não diz a versão do OpenCode:\n${r.out}`);
});
