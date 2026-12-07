// Critério 10 da fatia 4a de docs/implemented/processo/k-toolkit-instalador.md (e o critério 1 pelo pacote real):
// num projeto recém-instalado, `docs-check links` sai com 0 e a k-task acha o template de spec, o backlog e as
// pastas de estado que cita. O `init` roda também a partir do tarball do `pnpm pack` extraído ("Pacote real nos
// testes"): o `files` do package.json e a falta dos links no tarball ficam cobertos.
//
// O tarball extraído não traz dependências; cada dependência de runtime entra por um node_modules ao lado,
// ligada ao real, no lugar do que a instalação do tarball baixaria da rede. A lista vem do package.json:
// dependência nova (como o parser TOML) não pode deixar o pacote real sem teste.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, symlinkSync } from 'node:fs';
import path from 'node:path';
import {
  ROOT, assertExit, assertItemsConfirmed, cleanup, existsRel, filesUnder, installer, makeEnv, makePackage,
  makeProject, mkTemp, padraoSkills, readManifest, readRel,
} from './helpers.mjs';

let pkg;
let env;

before(() => {
  pkg = makePackage();
  env = makeEnv();
});
after(cleanup);

function docsCheckLinks(target) {
  const script = path.join(target, 'scripts', 'docs-check', 'docs-check.mjs');
  assert.ok(existsSync(script), 'scripts/docs-check/docs-check.mjs não foi instalado');
  const r = spawnSync(process.execPath, [script, 'links'], { cwd: target, encoding: 'utf8', env: env.env });
  return { status: r.status, out: `${r.stdout ?? ''}${r.stderr ?? ''}` };
}

function assertLinksResolve(target) {
  for (const id of padraoSkills()) {
    assert.ok(existsSync(path.join(target, '.claude', 'skills', id, 'SKILL.md')), `.claude/skills/${id} não resolve para a skill`);
  }
}

/** `pnpm pack` na cópia do pacote, com cache e destino temporários, e o tarball extraído. */
function packAndExtract() {
  const dest = mkTemp('k-tarball-');
  const r = spawnSync('pnpm', ['pack', '--pack-destination', dest, '--silent'], {
    cwd: pkg,
    encoding: 'utf8',
    // PATH real: os stubs do ambiente falso respondem ao `--version`, não ao `pack`.
    env: { ...env.env, PATH: process.env.PATH, npm_config_cache: mkTemp('k-npm-cache-'), npm_config_update_notifier: 'false' },
  });
  assert.equal(r.status, 0, `pnpm pack falhou:\n${r.stdout}${r.stderr}`);
  const tarball = readdirSync(dest).find((f) => f.endsWith('.tgz'));
  assert.ok(tarball, `pnpm pack não produziu o .tgz em ${dest}`);
  const x = spawnSync('tar', ['-xzf', path.join(dest, tarball), '-C', dest], { encoding: 'utf8' });
  assert.equal(x.status, 0, `tar falhou: ${x.stderr}`);
  mkdirSync(path.join(dest, 'node_modules'));
  const deps = Object.keys(JSON.parse(readRel(pkg, 'package.json')).dependencies ?? {});
  assert.ok(deps.length > 0, 'fixture: o pacote não declara dependências de runtime');
  for (const dep of deps) {
    const to = path.join(dest, 'node_modules', dep);
    mkdirSync(path.dirname(to), { recursive: true });
    assert.ok(existsSync(path.join(ROOT, 'node_modules', dep)), `fixture: ${dep} não está instalado no repositório (rode pnpm install)`);
    symlinkSync(path.join(ROOT, 'node_modules', dep), to);
  }
  return path.join(dest, 'package');
}

test('criterio 1: o package.json declara o bin k-toolkit, a lista files e continua private', () => {
  const pj = JSON.parse(readRel(pkg, 'package.json'));
  assert.equal(pj.private, true);
  assert.equal(typeof pj.bin?.['k-toolkit'], 'string', `package.json sem bin k-toolkit: ${JSON.stringify(pj.bin)}`);
  assert.equal(path.normalize(pj.bin['k-toolkit']), path.normalize('scripts/install/k-toolkit.mjs'));
  assert.ok(Array.isArray(pj.files) && pj.files.length > 0, 'package.json sem files');
});

test('criterio 1 e 10: init a partir do tarball do pnpm pack instala, cria os links que o tarball não leva e passa no docs-check links', () => {
  const extracted = packAndExtract();
  assert.ok(existsSync(path.join(extracted, 'scripts', 'install', 'k-toolkit.mjs')), 'o tarball não leva o instalador');
  const target = makeProject();

  assertExit(installer(extracted, env)('init', target, ['--yes']), 0, 'init a partir do tarball');

  assertLinksResolve(target);
  assertItemsConfirmed(target, readManifest(target).itens, 'manifesto do init pelo tarball');
  const r = docsCheckLinks(target);
  assert.equal(r.status, 0, `docs-check links no projeto instalado pelo tarball:\n${r.out}`);
});

test('criterio 10: num projeto recém-instalado, docs-check links sai com 0', () => {
  const target = makeProject();
  assertExit(installer(pkg, env)('init', target, ['--yes']), 0, 'init');
  const r = docsCheckLinks(target);
  assert.equal(r.status, 0, `docs-check links no projeto recém-instalado:\n${r.out}`);
});

test('criterio 10: o template de spec, o backlog, as pastas de estado e todo caminho que a k-task cita existem no alvo', () => {
  const target = makeProject();
  assertExit(installer(pkg, env)('init', target, ['--yes']), 0, 'init');
  for (const rel of ['docs/implemented/processo/feature-spec-template.md', 'docs/planned/backlog.md',
    'docs/planned', 'docs/in-progress', 'docs/implemented']) {
    assert.ok(existsRel(target, rel), `${rel} não existe no projeto recém-instalado`);
  }
  const skillDir = path.join('.agents', 'skills', 'k-task');
  const cited = new Set();
  for (const f of filesUnder(target, skillDir).filter((x) => x.endsWith('.md'))) {
    for (const m of readFileSync(path.join(target, f), 'utf8').matchAll(/\b(?:docs|toolkit)\/[A-Za-z0-9_./-]*/g)) {
      cited.add(m[0].replace(/[.)]+$/, ''));
    }
  }
  assert.ok([...cited].some((c) => c.startsWith('docs/')), 'fixture: a k-task instalada não cita nenhum caminho de docs/');
  const missing = [...cited].filter((rel) => !existsRel(target, rel)).sort();
  assert.deepEqual(missing, [], 'caminhos citados pela k-task que não existem no projeto recém-instalado');
});
