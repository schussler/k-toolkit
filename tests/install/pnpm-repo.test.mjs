// Critério 6 de docs/in-progress/processo/k-toolkit-scaffolder.md (fatia A): o repositório roda com pnpm —
// `packageManager`, `pnpm-lock.yaml` no lugar do `package-lock.json`, comandos de uso e ensaios em pnpm. A
// tabela de portões é conferida em tests/lifecycle/instrucoes.test.mjs e tests/lifecycle/sem-roteamento.test.mjs.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import path from 'node:path';
import {
  ROOT, assertExit, cleanup, installer, makeEnv, makePackage, makeProject, readRel,
} from './helpers.mjs';

after(cleanup);

test('criterio 6: package.json declara packageManager pnpm e o repositório tem pnpm-lock.yaml, sem package-lock.json', () => {
  const pkg = JSON.parse(readRel(ROOT, 'package.json'));
  assert.match(pkg.packageManager ?? '', /^pnpm@\d+\.\d+\.\d+(?:\+.+)?$/, `packageManager ausente ou fora de pnpm@x.y.z: ${pkg.packageManager}`);
  assert.ok(existsSync(path.join(ROOT, 'pnpm-lock.yaml')), 'pnpm-lock.yaml não existe');
  assert.ok(!existsSync(path.join(ROOT, 'package-lock.json')), 'package-lock.json ainda existe');
});

test('criterio 6: a documentação de uso não manda rodar npm ou npx e usa pnpm', () => {
  const readme = readRel(ROOT, 'README.md');
  assert.doesNotMatch(readme, /\bnpm\s+(?:ci|install|i|pack|test|run|audit|exec)\b/, 'README ainda manda rodar um comando npm');
  assert.doesNotMatch(readme, /\bnpx\s/, 'README ainda manda rodar npx');
  assert.match(readme, /\bpnpm\s+(?:ci|install|i|pack|test|run|audit|exec|link|add)\b/, 'README não manda rodar pnpm');
});

test('criterio 6: o empacotamento dos ensaios usa pnpm pack e o executor usa o binário local do playwright', () => {
  const packing = ['tests/install/pacote.test.mjs', 'tests/multiharness/real/projeto.mjs'];
  for (const rel of packing) {
    const text = readRel(ROOT, rel);
    assert.match(text, /['"]pnpm['"]\s*,\s*\[\s*['"]pack['"]/, `${rel} não usa pnpm pack`);
    assert.doesNotMatch(text, /\bnpx\b/, `${rel} ainda cita npx`);
    assert.doesNotMatch(text, /\bnpm\s+(?:pack|run|exec|test|ci|install)\b/, `${rel} ainda chama npm`);
  }
  // O executor roda o binário local do Playwright: `pnpm exec` faria o deps status check no projeto descartável.
  const trials = readRel(ROOT, 'tests/multiharness/real/trials.mjs');
  assert.match(trials, /node_modules['"],\s*['"]\.bin['"],\s*['"]playwright['"]|'\.bin',\s*'playwright'|"\.bin",\s*"playwright"/, 'o executor não usa o binário local do playwright');
  assert.doesNotMatch(trials, /\bnpx\b|\bnpm\s+(?:exec|run)\b/, 'o executor ainda usa npx/npm');
  const e2e = readRel(ROOT, 'tests/e2e/versionado.test.mjs');
  assert.match(e2e, /['"]pnpm['"]\s*,\s*\[\s*['"]run['"]\s*,\s*['"]e2e['"]/, 'o teste do E2E não roda pnpm run e2e');
  assert.doesNotMatch(e2e, /\bnpx\b/, 'o teste do E2E ainda cita npx');
});

test('criterio 6: o aviso do doctor sobre o Playwright manda usar pnpm, não npm ou npx', () => {
  const pkg = makePackage();
  const env = makeEnv();
  const k = installer(pkg, env);
  const target = makeProject();
  assertExit(k('init', target, ['--yes']), 0, 'init');
  const r = k('doctor', target);
  assertExit(r, 0, 'doctor');
  const warnings = r.out.split('\n').filter((l) => /playwright/i.test(l));
  assert.ok(warnings.length > 0, `o doctor não avisou sobre o Playwright:\n${r.out}`);
  for (const line of warnings) {
    assert.doesNotMatch(line, /\bnpm\b|\bnpx\b/, `o aviso ainda manda usar npm/npx:\n${line}`);
    assert.match(line, /\bpnpm\b/, `o aviso não manda usar pnpm:\n${line}`);
  }
});
