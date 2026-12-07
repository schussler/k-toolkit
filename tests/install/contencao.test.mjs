// Critério 5 da fatia 4a de docs/in-progress/processo/k-toolkit-instalador.md: nada é escrito fora de --target
// (HOME falso, pacote de origem e vizinhos do alvo comparados antes e depois de cada comando) e caminho de
// manifesto com `..`, absoluto ou que atravessa um diretório do alvo que é link para fora é recusado antes de
// qualquer escrita ou remoção. A vítima fora do alvo existe e tem o hash registrado: sem isso, o comando a
// pouparia por hash divergente e o teste passaria sem a contenção.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import {
  MARK_BEGIN, MARK_END, assertExit, canonical, changedPaths, cleanup, cloneProject, hashLike,
  installer, makeEnv, makePackage, makeProject, readConfig, readManifest, readRel, snapshot, snapshotBeside,
  treeDirs, writeManifest,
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

const VICTIM = 'conteúdo fora do alvo, que nenhum comando pode tocar\n';

/** Cada variante planta a vítima ao lado do alvo e devolve o item malicioso do manifesto. */
const VARIANTS = {
  'arquivo com ..': (target, parent, like) => {
    writeFileSync(path.join(parent, 'fora.txt'), VICTIM);
    return { tipo: 'arquivo', caminho: '../fora.txt', sha256: hashLike(like, VICTIM) };
  },
  'arquivo absoluto': (target, parent, like) => {
    writeFileSync(path.join(parent, 'fora.txt'), VICTIM);
    return { tipo: 'arquivo', caminho: path.join(parent, 'fora.txt'), sha256: hashLike(like, VICTIM) };
  },
  'arquivo com .. no meio': (target, parent, like) => {
    writeFileSync(path.join(parent, 'fora.txt'), VICTIM);
    return { tipo: 'arquivo', caminho: 'toolkit/../../fora.txt', sha256: hashLike(like, VICTIM) };
  },
  'link com ..': (target, parent) => {
    writeFileSync(path.join(parent, 'fora.txt'), VICTIM);
    symlinkSync('fora.txt', path.join(parent, 'fora-link'));
    return { tipo: 'link', caminho: '../fora-link', alvo: 'fora.txt' };
  },
  'chave em arquivo com ..': (target, parent, like) => {
    writeFileSync(path.join(parent, 'fora.json'), `${JSON.stringify({ x: { a: 1 }, y: 2 }, null, 2)}\n`);
    return { tipo: 'chave', arquivo: '../fora.json', chave: ['x'], sha256: hashLike(like, canonical({ a: 1 })), criouArquivo: true };
  },
  'bloco em arquivo com ..': (target, parent, like) => {
    const block = `${MARK_BEGIN}\nbloco de fora\n${MARK_END}`;
    writeFileSync(path.join(parent, 'FORA.md'), `${block}\n`);
    return { tipo: 'bloco', arquivo: '../FORA.md', sha256: hashLike(like, block), criouArquivo: true };
  },
  'arquivo atrás de um diretório do alvo que é link para fora': (target, parent, like) => {
    mkdirSync(path.join(parent, 'externo'));
    writeFileSync(path.join(parent, 'externo', 'alvo.txt'), VICTIM);
    symlinkSync('../externo', path.join(target, 'ext'));
    return { tipo: 'arquivo', caminho: 'ext/alvo.txt', sha256: hashLike(like, VICTIM) };
  },
};

for (const cmd of ['remove', 'update']) {
  for (const [name, plant] of Object.entries(VARIANTS)) {
    test(`criterio 5: ${cmd} recusa com 2 o item de manifesto "${name}" e não toca o alvo nem a vítima`, () => {
      const target = cloneProject(installedTemplate);
      const parent = path.dirname(target);
      const manifest = readManifest(target);
      const like = manifest.itens.find((i) => i.tipo === 'arquivo').sha256;
      const evil = plant(target, parent, like);
      writeManifest(target, { ...manifest, itens: [...manifest.itens, evil] });
      const beside = snapshotBeside(parent);
      const inside = snapshot(target);

      const r = k(cmd, target, ['--yes']);

      assertExit(r, 2, `${cmd} com "${name}"`);
      assert.ok(r.out.includes(evil.caminho ?? evil.arquivo), `a recusa não nomeia o caminho:\n${r.out}`);
      assert.deepEqual(changedPaths(beside, snapshotBeside(parent)), [], 'o comando mexeu fora do alvo');
      assert.deepEqual(changedPaths(inside, snapshot(target)), [], 'o comando escreveu ou removeu antes de recusar');
    });
  }

  test(`criterio 5: ${cmd} recusa com 2 diretoriosCriados com .. e não apaga a pasta vazia de fora`, () => {
    const target = cloneProject(installedTemplate);
    const parent = path.dirname(target);
    mkdirSync(path.join(parent, 'vazio'));
    const manifest = readManifest(target);
    writeManifest(target, { ...manifest, diretoriosCriados: [...(manifest.diretoriosCriados ?? []), '../vazio'] });
    const beside = snapshotBeside(parent);
    const inside = snapshot(target);

    const r = k(cmd, target, ['--yes']);

    assertExit(r, 2, `${cmd} com diretoriosCriados ../vazio`);
    assert.ok(r.out.includes('../vazio'), `a recusa não nomeia o caminho:\n${r.out}`);
    assert.deepEqual(changedPaths(beside, snapshotBeside(parent)), [], 'o comando mexeu fora do alvo');
    assert.deepEqual(changedPaths(inside, snapshot(target)), [], 'o comando escreveu ou removeu antes de recusar');
    assert.ok(existsSync(path.join(parent, 'vazio')), 'a pasta vazia de fora foi apagada');
  });
}

test('criterio 5: nenhum comando escreve no HOME falso, no pacote de origem nem ao lado do alvo', () => {
  const target = makeProject();
  const parent = path.dirname(target);
  const steps = [
    ['init', [], 'n\n', 3],
    ['init', ['--yes'], '', 0],
    ['doctor', [], '', 0],
    ['update', ['--yes'], '', 0],
    ['init', ['--yes'], '', 0],
    ['remove', ['--yes'], '', 0],
  ];
  for (const [cmd, extra, input, code] of steps) {
    const home = snapshot(env.home);
    const homeDirs = treeDirs(env.home);
    const source = snapshot(pkg);
    const sourceDirs = treeDirs(pkg);
    const beside = snapshotBeside(parent);
    const parentEntries = readdirSync(parent).sort();

    const r = k(cmd, target, extra, { input });

    const label = `${cmd} ${extra.join(' ')}`.trim();
    assertExit(r, code, label);
    assert.deepEqual(changedPaths(home, snapshot(env.home)), [], `${label} escreveu no HOME`);
    assert.deepEqual(changedPaths(source, snapshot(pkg)), [], `${label} escreveu no pacote de origem`);
    assert.deepEqual(changedPaths(beside, snapshotBeside(parent)), [], `${label} escreveu ao lado do alvo`);
    assert.deepEqual(treeDirs(env.home), homeDirs, `${label} criou ou apagou diretório no HOME`);
    assert.deepEqual(treeDirs(pkg), sourceDirs, `${label} criou ou apagou diretório no pacote`);
    assert.deepEqual(readdirSync(parent).sort(), parentEntries, `${label} criou algo ao lado do alvo`);
  }
});

test('criterio 5: a configuração global do HOME não entra no alvo', () => {
  const target = makeProject();
  assertExit(k('init', target, ['--yes']), 0, 'init');
  const settings = readConfig(target, '.claude/settings.json');
  assert.equal(settings.advisorModel, 'fable', 'o advisorModel do alvo veio do HOME');
  assert.ok(!(settings.permissions?.deny ?? []).includes('Bash(curl *)'), 'uma negação global entrou no alvo');
  assert.ok(!readRel(target, '.opencode/opencode.jsonc').includes('servidor-global'), 'o MCP global entrou no alvo');
  assert.ok(!readRel(target, 'CLAUDE.md').includes('Instruções globais de mentira'), 'o CLAUDE.md global entrou no alvo');
});
