// Tests of "Fatia B — diretório de estado (S4)" (criteria B1 and B2), written from the spec alone
// (docs/in-progress/processo/harness-mult-runtime-atualizavel.md, "Plano de build — correções da validação").
// The state directory pieces are replaced by symbolic links to a throwaway "outside" directory; a refusal is
// proven by exit 1, by the message naming the path, and by nothing changing in the project nor in the link target.
// Run: node --test scripts/k0d3r/k0d3r-state-dir.test.mjs

import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, renameSync, symlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { cleanup, install, makePackage, makeProject, run, snapshot, tmp } from './fixtures.mjs';

after(cleanup);

const abs = (root, rel) => path.join(root, rel);

// Puts a symbolic link at `rel`. If something real is there, it is moved to the outside directory and the link
// points to it (so the target holds real state); otherwise the link points to an empty directory.
function plantLink(project, rel) {
  const outside = tmp('k0d3r-out-');
  const target = path.join(outside, 'alvo');
  const at = abs(project, rel);
  if (existsSync(at)) renameSync(at, target);
  else mkdirSync(target);
  mkdirSync(path.dirname(at), { recursive: true });
  symlinkSync(target, at);
  return outside;
}

const NEXT_FILES = {
  'AGENTS.md': '# AGENTS\n\nmudança do pacote\n',
  '.claude/rules/common/git-workflow.md': '# git v2\n',
};

const installedProject = () => {
  const pkg = makePackage();
  const project = makeProject({ 'CLAUDE.md': '# Projeto\n\ntexto do projeto\n' });
  const r = install(project, pkg);
  assert.equal(r.status, 0, 'o install de controle tem de funcionar: ' + r.out);
  return { pkg, project };
};

// Installed, then a local edit that collides with the next package: `update` leaves a pending conflict
// (exit 3) and writes into base/, conflicts/ and a second backup.
const withPendingConflict = () => {
  const { project } = installedProject();
  writeFileSync(abs(project, 'AGENTS.md'), 'edição local\n');
  const next = makePackage({ version: '0.2.0', files: NEXT_FILES });
  const up = run(['update', '--root', project, '--source', next, '--yes']);
  assert.equal(up.status, 3, 'o update de controle tem de deixar um conflito: ' + up.out);
  return { project };
};

function assertRefused(r, rel, project, projectBefore, outside, outsideBefore) {
  assert.equal(r.status, 1, r.out);
  assert.ok(r.out.includes(rel), `a mensagem nomeia o caminho ${rel}: ${r.out}`);
  assert.deepEqual(snapshot(project), projectBefore, 'nada muda no projeto');
  assert.deepEqual(snapshot(outside), outsideBefore, 'nada aparece nem muda no destino do link');
}

// ======================= B1 — install num projeto sem estado =======================

const FRESH_LOCATIONS = ['.k0d3r', '.k0d3r/backups', '.k0d3r/backups/0001', '.k0d3r/base', '.k0d3r/conflicts'];

for (const rel of FRESH_LOCATIONS) {
  test(`B1: install recusa ${rel} como link simbólico, nomeando o caminho, sem gravar no projeto nem no destino`, () => {
    const pkg = makePackage();
    const project = makeProject({ 'CLAUDE.md': '# Projeto\n\ntexto do projeto\n' });
    const outside = plantLink(project, rel);
    const projectBefore = snapshot(project);
    const outsideBefore = snapshot(outside);
    const r = run(['install', '--root', project, '--source', pkg, '--yes']);
    assertRefused(r, rel, project, projectBefore, outside, outsideBefore);
    assert.ok(!existsSync(abs(project, 'AGENTS.md')), 'nenhum arquivo gerenciado foi criado');
  });
}

test('B1: controle — o mesmo install sem link nenhum funciona', () => {
  const pkg = makePackage();
  const project = makeProject({ 'CLAUDE.md': '# Projeto\n\ntexto do projeto\n' });
  const r = run(['install', '--root', project, '--source', pkg, '--yes']);
  assert.equal(r.status, 0, r.out);
  assert.ok(existsSync(abs(project, 'AGENTS.md')));
});

// ======================= B1 — update =======================

// `.k0d3r/backups/0002` does not exist after the install: the link is planted where the next backup would go.
const UPDATE_LOCATIONS = ['.k0d3r', '.k0d3r/backups', '.k0d3r/backups/0001', '.k0d3r/backups/0002', '.k0d3r/base', '.k0d3r/conflicts'];

for (const rel of UPDATE_LOCATIONS) {
  test(`B1: update recusa ${rel} como link simbólico, nomeando o caminho, sem gravar no projeto nem no destino`, () => {
    const { project } = installedProject();
    writeFileSync(abs(project, 'AGENTS.md'), 'edição local\n'); // makes the update also write conflicts/
    const next = makePackage({ version: '0.2.0', files: NEXT_FILES });
    const outside = plantLink(project, rel);
    const projectBefore = snapshot(project);
    const outsideBefore = snapshot(outside);
    const r = run(['update', '--root', project, '--source', next, '--yes']);
    assertRefused(r, rel, project, projectBefore, outside, outsideBefore);
    assert.equal(readFileSync(abs(project, '.claude/rules/common/git-workflow.md'), 'utf8'), '# git\n', 'o arquivo do pacote novo não foi gravado');
  });
}

test('B1: controle — o mesmo update sem link nenhum sai 3 com o conflito', () => {
  withPendingConflict();
});

// ======================= B1 — resolve =======================

const RESOLVE_LOCATIONS = ['.k0d3r', '.k0d3r/backups', '.k0d3r/backups/0001', '.k0d3r/backups/0002', '.k0d3r/backups/0003', '.k0d3r/base', '.k0d3r/conflicts'];

for (const rel of RESOLVE_LOCATIONS) {
  for (const choice of ['--take-incoming', '--keep-local']) {
    test(`B1: resolve ${choice} recusa ${rel} como link simbólico, nomeando o caminho, sem gravar no projeto nem no destino`, () => {
      const { project } = withPendingConflict();
      const outside = plantLink(project, rel);
      const projectBefore = snapshot(project);
      const outsideBefore = snapshot(outside);
      const r = run(['resolve', 'AGENTS.md', choice, '--root', project, '--yes']);
      assertRefused(r, rel, project, projectBefore, outside, outsideBefore);
    });
  }
}

test('B1: controle — o resolve do mesmo projeto, sem link, funciona', () => {
  const { project } = withPendingConflict();
  const r = run(['resolve', 'AGENTS.md', '--take-incoming', '--root', project, '--yes']);
  assert.equal(r.status, 0, r.out);
});

// ======================= B1 — rollback =======================

// Rollback writes no new backup, so a link at the unused number 0003 is not in its path (the spec is silent there).
const ROLLBACK_LOCATIONS = RESOLVE_LOCATIONS.filter((rel) => rel !== '.k0d3r/backups/0003');

for (const rel of ROLLBACK_LOCATIONS) {
  test(`B1: rollback recusa ${rel} como link simbólico, nomeando o caminho, sem restaurar nada no projeto nem tocar o destino`, () => {
    const { project } = withPendingConflict();
    const outside = plantLink(project, rel);
    const projectBefore = snapshot(project);
    const outsideBefore = snapshot(outside);
    const r = run(['rollback', '--root', project, '--yes']);
    assertRefused(r, rel, project, projectBefore, outside, outsideBefore);
  });

  test(`B1: rollback --force recusa ${rel} como link simbólico, nomeando o caminho, sem gravar nada`, () => {
    const { project } = withPendingConflict();
    const outside = plantLink(project, rel);
    const projectBefore = snapshot(project);
    const outsideBefore = snapshot(outside);
    const r = run(['rollback', '--root', project, '--yes', '--force']);
    assertRefused(r, rel, project, projectBefore, outside, outsideBefore);
  });
}

test('B1: controle — o rollback do mesmo projeto, sem link, funciona', () => {
  const { project } = withPendingConflict();
  const r = run(['rollback', '--root', project, '--yes']);
  assert.equal(r.status, 0, r.out);
  assert.equal(readFileSync(abs(project, 'AGENTS.md'), 'utf8'), 'edição local\n');
});

// ======================= B2 — status recusa ler journals por um backups que é link =======================

for (const args of [['status'], ['status', '--json']]) {
  test(`B2: ${args.join(' ')} recusa ler journals por .k0d3r/backups que é link, nomeando o caminho, sem escrever`, () => {
    const { project } = installedProject();
    // An in-progress journal behind the link: reading it would report an interrupted operation.
    const journalFile = abs(project, '.k0d3r/backups/0001/journal.json');
    const journal = JSON.parse(readFileSync(journalFile, 'utf8'));
    writeFileSync(journalFile, JSON.stringify({ ...journal, state: 'in-progress' }, null, 2) + '\n');
    const outside = plantLink(project, '.k0d3r/backups');
    const projectBefore = snapshot(project);
    const outsideBefore = snapshot(outside);
    const r = run([...args, '--root', project]);
    assertRefused(r, '.k0d3r/backups', project, projectBefore, outside, outsideBefore);
  });
}

test('B2: controle — status sem link sai 0 e lê o journal interrompido', () => {
  const { project } = installedProject();
  const journalFile = abs(project, '.k0d3r/backups/0001/journal.json');
  const journal = JSON.parse(readFileSync(journalFile, 'utf8'));
  writeFileSync(journalFile, JSON.stringify({ ...journal, state: 'in-progress' }, null, 2) + '\n');
  const r = run(['status', '--json', '--root', project]);
  assert.equal(r.status, 0, r.out);
  assert.equal(JSON.parse(r.stdout.trim().split('\n').pop()).interrupted !== false, true, 'a operação interrompida aparece no status');
});
