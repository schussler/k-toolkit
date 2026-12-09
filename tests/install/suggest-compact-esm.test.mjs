// Regressão: o hook de /compact roda em projeto com "type": "module" (ensaio de migração, 2026-12-09).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

function hookScript() {
  const settings = readFileSync(join(ROOT, '.claude', 'settings.json'), 'utf8');
  const match = settings.match(/scripts\/hooks\/suggest-compact\.[cm]?js/);
  assert.ok(match, 'hook de suggest-compact não registrado em .claude/settings.json');
  return match[0];
}

test('o hook de suggest-compact sai com 0 num projeto ESM', () => {
  const rel = hookScript();
  const project = mkdtempSync(join(tmpdir(), 'k-compact-esm-'));
  writeFileSync(join(project, 'package.json'), JSON.stringify({ name: 'x', type: 'module' }));
  mkdirSync(join(project, 'scripts', 'hooks'), { recursive: true });
  copyFileSync(join(ROOT, rel), join(project, rel));

  const run = spawnSync(process.execPath, [join(project, rel)], {
    cwd: project, input: '{}', encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: project },
  });

  assert.equal(run.status, 0, run.stderr);
  assert.doesNotMatch(run.stderr, /require is not defined/);
});

test('o pacote e o payload citam o mesmo arquivo do hook', () => {
  const rel = hookScript();
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
  assert.ok(pkg.files.includes(rel), `${rel} fora de package.json#files`);
  assert.match(readFileSync(join(ROOT, 'scripts', 'install', 'payload.mjs'), 'utf8'), new RegExp(rel.replace('.', '\\.')));
});
