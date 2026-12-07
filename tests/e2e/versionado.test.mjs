// Critério 4 de docs/in-progress/processo/k-toolkit-spike.md: o teste Playwright do T7 está versionado e passa
// sem MCP. `npm run e2e` usa --pass-with-no-tests, então "saiu com 0" não basta: exige testes de fato rodados.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdtempSync, readdirSync, symlinkSync, realpathSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const E2E = path.join(ROOT, 'tests', 'e2e');
const specs = () => readdirSync(E2E).filter((n) => /\.spec\.(ts|mjs|js)$/.test(n));
const passedCount = (out) => Number((out.match(/(\d+) passed/) ?? [])[1] ?? 0);

test('tests/e2e tem ao menos um *.spec.* originado da exploração do T7', () => {
  assert.ok(specs().length >= 1, 'nenhum *.spec.* em tests/e2e');
});

test('@playwright/test é devDependency em versão exata', () => {
  const v = JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8')).devDependencies?.['@playwright/test'];
  assert.match(v ?? '', /^\d+\.\d+\.\d+$/);
});

test('npm run e2e roda testes de fato e passa', { timeout: 240000 }, () => {
  assert.ok(specs().length >= 1, 'nenhum *.spec.* em tests/e2e');
  const r = spawnSync('npm', ['run', 'e2e'], { cwd: ROOT, encoding: 'utf8', timeout: 220000 });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.ok(passedCount(r.stdout) >= 1, 'nenhum teste passou:\n' + r.stdout);
});

test('o teste passa num diretório temporário sem .mcp.json nem .opencode, só com @playwright/test', { timeout: 240000 }, () => {
  assert.ok(specs().length >= 1, 'nenhum *.spec.* em tests/e2e');
  const dir = realpathSync(mkdtempSync(path.join(tmpdir(), 'e2e-sem-mcp-')));
  cpSync(E2E, path.join(dir, 'tests', 'e2e'), { recursive: true, filter: (s) => !s.endsWith('versionado.test.mjs') });
  cpSync(path.join(ROOT, 'playwright.config.mjs'), path.join(dir, 'playwright.config.mjs'));
  cpSync(path.join(ROOT, 'package.json'), path.join(dir, 'package.json'));
  symlinkSync(path.join(ROOT, 'node_modules'), path.join(dir, 'node_modules'));
  assert.ok(!existsSync(path.join(dir, '.mcp.json')) && !existsSync(path.join(dir, '.opencode')));
  const env = { ...process.env };
  for (const k of Object.keys(env)) if (/^(CLAUDE|OPENCODE|MCP)/i.test(k)) delete env[k];
  const r = spawnSync('npx', ['playwright', 'test'], { cwd: dir, encoding: 'utf8', env, timeout: 220000 });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.ok(passedCount(r.stdout) >= 1, 'nenhum teste passou:\n' + r.stdout);
});
