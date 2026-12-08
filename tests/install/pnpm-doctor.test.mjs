// Critério 5 de docs/in-progress/processo/k-toolkit-scaffolder.md (fatia A): o doctor confere o `pnpm` no PATH,
// a forma `pnpm dlx` nos três harnesses e reporta a instalação antiga com `npx` como deriva. Cada caso parte de
// uma instalação cujo doctor sai com 0 (o controle), com um defeito só.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import {
  assertExit, changedPaths, cleanup, cloneProject, installer, makeEnv, makePackage, makeProject, snapshot,
} from './helpers.mjs';
import {
  MCP_FILES, mcpNames, refreshManifestMcpHashes, rewriteMcpToLegacy, rewriteMcpWithoutDlx,
} from './pnpm-fixtures.mjs';

let pkg;
let env;
let k;
let installedTemplate;

before(() => {
  pkg = makePackage();
  env = makeEnv({ codex: '0.173.0' });
  k = installer(pkg, env);
  installedTemplate = makeProject();
  assertExit(k('init', installedTemplate, ['--harness', 'claude,opencode,codex', '--yes']), 0, 'init do projeto modelo');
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

test('criterio 5: controle — doctor numa instalação pnpm intacta sai com 0', () => {
  const target = cloneProject(installedTemplate);
  const before = snapshot(target);
  const r = k('doctor', target);
  assertExit(r, 0, 'doctor');
  assert.deepEqual(changedPaths(before, snapshot(target)), [], 'o doctor escreveu no alvo');
});

test('criterio 5: pnpm ausente do PATH — doctor sai com 1 e nomeia o pnpm', () => {
  const target = healthy();
  const withoutPnpm = makeEnv({ pnpm: false, codex: '0.173.0' });
  const r = assertDoctorFinds(target, [/\bpnpm\b/i], installer(pkg, withoutPnpm));
  assert.ok(r.out.split('\n').some((l) => /^problema:.*pnpm/i.test(l)),
    `o pnpm não aparece como problema:\n${r.out}`);
});

test('criterio 5: instalação antiga com npx — doctor sai com 1 e reporta deriva de pnpm dlx', () => {
  const target = healthy();
  const names = mcpNames(target);
  for (const rel of MCP_FILES) rewriteMcpToLegacy(target, rel, names);
  refreshManifestMcpHashes(target, names);

  const r = assertDoctorFinds(target, [/pnpm|dlx/i, /context7/i]);
  assert.match(r.out, /drift|deriva|npx/i, `o doctor não diz que o npx é deriva:\n${r.out}`);
});

test('criterio 5: pnpm sem dlx — doctor sai com 1 e nomeia a forma dlx', () => {
  const target = healthy();
  const names = mcpNames(target);
  for (const rel of MCP_FILES) rewriteMcpWithoutDlx(target, rel, names);
  refreshManifestMcpHashes(target, names);

  assertDoctorFinds(target, [/\bdlx\b/i, /context7/i]);
});
