import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync, mkdtempSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ROOT } from '../adapters/helpers.mjs';

const packageJsonPath = path.join(ROOT, 'package.json');

function packageJson() {
  return JSON.parse(readFileSync(packageJsonPath, 'utf8'));
}

function repositoryValue(repository) {
  return typeof repository === 'string' ? repository : repository?.url;
}

test('critério 3: o package.json descreve o pacote escopado e o registry do GitHub Packages', () => {
  const pkg = packageJson();

  assert.equal(pkg.name, '@schussler/k-toolkit');
  assert.equal(pkg.private, false);
  assert.match(repositoryValue(pkg.repository) ?? '', /schussler\/k0d3r-template/);
  assert.equal(pkg.publishConfig?.registry, 'https://npm.pkg.github.com');
  assert.equal(pkg.bin?.['k-toolkit'], 'scripts/install/k-toolkit.mjs');
  assert.ok(Array.isArray(pkg.files) && pkg.files.length > 0, 'o pacote publicado não declara files');
});

test('critério 3: o tarball usa o nome e a versão do package.json e exclui credenciais e artefatos temporários', () => {
  const destination = mkdtempSync(path.join(os.tmpdir(), 'k-pack-contract-'));
  const result = spawnSync('pnpm', ['pack', '--pack-destination', destination, '--silent'], {
    cwd: ROOT,
    encoding: 'utf8',
    env: { ...process.env, npm_config_update_notifier: 'false' },
  });

  assert.equal(result.status, 0, `pnpm pack falhou:\n${result.stdout}${result.stderr}`);
  const tarballs = readdirSync(destination).filter((entry) => entry.endsWith('.tgz'));
  assert.equal(tarballs.length, 1, `quantidade inesperada de tarballs: ${tarballs.join(', ')}`);

  const pkg = packageJson();
  assert.equal(tarballs[0], `${pkg.name.replace('@', '').replace('/', '-')}-${pkg.version}.tgz`);

  const listing = spawnSync('tar', ['-tzf', path.join(destination, tarballs[0])], { encoding: 'utf8' });
  assert.equal(listing.status, 0, `tar -tzf falhou: ${listing.stderr}`);
  const extracted = spawnSync('tar', ['-xzf', path.join(destination, tarballs[0]), '-C', destination], { encoding: 'utf8' });
  assert.equal(extracted.status, 0, `extração do tarball falhou: ${extracted.stderr}`);
  const packedPackage = JSON.parse(readFileSync(path.join(destination, 'package', 'package.json'), 'utf8'));
  assert.equal(packedPackage.name, pkg.name, 'o package.json do tarball tem nome divergente');
  assert.equal(packedPackage.version, pkg.version, 'o package.json do tarball tem versão divergente');
  for (const forbidden of ['.env', '.npmrc', 'storage-state', 'credentials', 'token']) {
    assert.doesNotMatch(listing.stdout, new RegExp(`(^|/)${forbidden}($|[/\\.])`, 'i'),
      `o tarball contém caminho sensível: ${forbidden}`);
  }
});

test('critério 7: o pacote publicado expõe o binário k-toolkit para instalação global', () => {
  const pkg = packageJson();
  assert.equal(typeof pkg.bin?.['k-toolkit'], 'string');
  assert.ok(pkg.files.includes('scripts/install/'), 'o instalador não está no conjunto publicado');
  assert.ok(pkg.files.some((entry) => entry.endsWith('scripts/install/')), 'files não publica a árvore do instalador');
});

test('critério 8: o README documenta autenticação, instalação, atualização explícita e ausência de auto-update', () => {
  const readme = readFileSync(path.join(ROOT, 'README.md'), 'utf8');

  assert.match(readme, /GitHub Packages/i);
  assert.match(readme, /@schussler\/k-toolkit/);
  assert.match(readme, /pnpm\s+(?:config|set).*registry|registry.*@schussler/i);
  assert.match(readme, /pnpm\s+(?:add|install)\s+-g\s+@schussler\/k-toolkit/);
  assert.match(readme, /pnpm\s+update\s+-g\s+@schussler\/k-toolkit/);
  assert.match(readme, /merge/i);
  assert.match(readme, /não.*(?:atualiza|update).*instalaç|não.*auto-update|explicitamente/i);
});
