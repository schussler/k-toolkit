// Critério 6 de docs/implemented/processo/k-toolkit-revisores-e-portoes.md (fatia C), parte do instalador: o
// typescript-reviewer, agent padrão, é instalado nos três harnesses, entra no manifesto e o doctor o confere como
// instalado. Cada defeito parte de uma instalação cujo doctor sai com 0 (o controle).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import path from 'node:path';
import {
  assertExit, changedPaths, cleanup, cloneProject, existsRel, installer, itemPath, makeEnv, makePackage, makeProject,
  readManifest, snapshot,
} from './helpers.mjs';

const ADAPTERS = [
  '.claude/agents/typescript-reviewer.md',
  '.opencode/agents/typescript-reviewer.md',
  '.codex/agents/typescript-reviewer.toml',
];

let k;
let installedTemplate;

before(() => {
  const pkg = makePackage();
  const env = makeEnv({ codex: '0.173.0' });
  k = installer(pkg, env);
  installedTemplate = makeProject();
  assertExit(k('init', installedTemplate, ['--harness', 'claude,opencode,codex', '--yes']), 0, 'init do projeto modelo');
});
after(cleanup);

test('criterio 6: o init nos três harnesses instala os adaptadores do typescript-reviewer e os registra no manifesto', () => {
  const missing = ADAPTERS.filter((rel) => !existsRel(installedTemplate, rel));
  assert.deepEqual(missing, [], 'adaptadores do typescript-reviewer não instalados');
  const recorded = new Set(readManifest(installedTemplate).itens.map(itemPath));
  assert.deepEqual(ADAPTERS.filter((rel) => !recorded.has(rel)), [], 'adaptadores fora do manifesto');
});

for (const rel of ADAPTERS) {
  test(`criterio 6: o doctor confere ${rel} — com ele, sai com 0; sem ele, sai com 1 e o nomeia`, () => {
    const target = cloneProject(installedTemplate);
    assertExit(k('doctor', target), 0, 'controle: doctor da instalação intacta');
    // Sem o arquivo instalado, o rm quebraria o teste e o 1 do doctor viria de outra coisa.
    assert.ok(existsRel(target, rel), `${rel} não foi instalado pelo init`);
    rmSync(path.join(target, rel));
    const before = snapshot(target);

    const r = k('doctor', target);

    assertExit(r, 1, `doctor sem ${rel}`);
    assert.ok(r.out.includes(rel), `o doctor não nomeia ${rel}:\n${r.out}`);
    assert.deepEqual(changedPaths(before, snapshot(target)), [], 'o doctor escreveu no alvo');
  });
}
