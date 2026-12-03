// Regression tests for the findings of the clean-context code review of phase 2 (written by the builder, after the
// implementation; the spec-first tests are in the other k0d3r-*.test.mjs files). Run: node --test scripts/k0d3r/k0d3r-review-fixes.test.mjs

import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, lstatSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { SECTION_HEADING, sectionOf, cleanup, install, makePackage, makeProject, read, readJson, run, sha, writeRelease } from './fixtures.mjs';

after(cleanup);

const installed = () => {
  const pkg = makePackage();
  const project = makeProject();
  assert.equal(install(project, pkg).status, 0);
  return { pkg, project };
};

test('um backup sem journal.json (falha antes de gravar no projeto) não trava a CLI', () => {
  const { pkg, project } = installed();
  mkdirSync(path.join(project, '.k0d3r/backups/0009/files'), { recursive: true });
  const status = run(['status', '--json', '--root', project, '--source', pkg]);
  assert.equal(status.status, 0, status.out);
  assert.equal(JSON.parse(status.stdout).interrupted, false);
  const again = install(project, pkg);
  assert.equal(again.status, 0, again.out);
  // O rollback desfaz a operação real (o install), não a sobra.
  const rb = run(['rollback', '--root', project, '--yes']);
  assert.equal(rb.status, 0, rb.out);
});

test('rollback recusa um journal com caminho fora da raiz e não escreve fora dela', () => {
  const { project } = installed();
  const file = path.join(project, '.k0d3r/backups/0001/journal.json');
  const journal = JSON.parse(readFileSync(file, 'utf8'));
  journal.state = 'in-progress';
  journal.entries[0].path = '../evil.txt';
  journal.entries[0].before = null;
  writeFileSync(file, JSON.stringify(journal));
  const r = run(['rollback', '--root', project, '--yes', '--force']);
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /journal/);
  assert.ok(!existsSync(path.join(project, '..', 'evil.txt')));
});

test('release com o release.json anterior ilegível falha em vez de recomeçar a versão', () => {
  const pkg = makePackage({ version: '1.4.0', compatibleFrom: '1.0.0' });
  const file = path.join(pkg, 'harness/release.json');
  writeFileSync(file, '{ truncado');
  const r = run(['release', '--source', pkg]);
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /release\.json/);
  assert.equal(readFileSync(file, 'utf8'), '{ truncado');
});

test('manifesto de instalação com kind desconhecido ou base que não é sha256 é recusado', () => {
  for (const edit of [(e) => { e.kind = 'outro'; }, (e) => { e.base = 'não-é-hash'; }]) {
    const { pkg, project } = installed();
    const m = readJson(project, '.k0d3r/install.json');
    edit(m.files['AGENTS.md']);
    writeFileSync(path.join(project, '.k0d3r/install.json'), JSON.stringify(m));
    const r = run(['update', '--root', project, '--source', pkg, '--yes']);
    assert.equal(r.status, 1, r.out);
    assert.match(r.out, /install\.json/);
  }
});

test('um adapter do pacote que aponta evidência para .git/ ou .github/ não entra no conjunto gerenciado', () => {
  for (const evidence of ['.git/hooks/pre-commit', '.github/workflows/x.yml']) {
    const pkg = makePackage({ release: false });
    mkdirSync(path.dirname(path.join(pkg, evidence)), { recursive: true });
    writeFileSync(path.join(pkg, evidence), '#!/bin/sh\n');
    const f = path.join(pkg, 'harness/adapters/codex.json');
    const adapter = JSON.parse(readFileSync(f, 'utf8'));
    const first = adapter.coverage.artifacts.classification;
    first.evidence.file = evidence;
    writeFileSync(f, JSON.stringify(adapter, null, 2));
    const r = run(['release', '--source', pkg]);
    assert.equal(r.status, 1, evidence + '\n' + r.out);
    assert.match(r.out, /inseguro|seguro|caminho/i);
  }
});

// Segunda rodada de revisão (Factory Reviewer).

test('um link simbólico plantado com o nome do temporário não redireciona a gravação para fora da raiz', () => {
  const pkg = makePackage();
  const project = makeProject({ 'CLAUDE.md': '# Projeto\n\ntexto do projeto\n' });
  const outside = makeProject({ 'alvo.txt': 'fora da raiz\n' });
  const target = path.join(outside, 'alvo.txt');
  // O pid do processo filho é desconhecido: planta o nome antigo (`<arquivo>.k0d3r-tmp-<pid>`) para uma faixa de pids.
  for (let pid = process.pid + 1; pid < process.pid + 600; pid++) {
    for (const f of ['CLAUDE.md', 'AGENTS.md']) symlinkSync(target, path.join(project, `${f}.k0d3r-tmp-${pid}`));
  }
  const r = install(project, pkg);
  assert.equal(r.status, 0, r.out);
  assert.equal(readFileSync(target, 'utf8'), 'fora da raiz\n');
  for (const f of ['CLAUDE.md', 'AGENTS.md']) assert.ok(lstatSync(path.join(project, f)).isFile(), f);
});

test('rollback recusa um backup cuja cópia foi alterada e não grava nada no projeto', () => {
  const pkg = makePackage();
  const project = makeProject({ 'CLAUDE.md': '# Projeto\n\ntexto do projeto\n' });
  assert.equal(install(project, pkg).status, 0);
  const afterInstall = read(project, 'CLAUDE.md');
  writeFileSync(path.join(project, '.k0d3r/backups/0001/files/CLAUDE.md'), 'conteúdo corrompido\n');
  const r = run(['rollback', '--root', project, '--yes']);
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /não confere|journal/);
  assert.equal(read(project, 'CLAUDE.md'), afterInstall);
});

test('rollback recusa um backup sem a cópia de um arquivo', () => {
  const pkg = makePackage();
  const project = makeProject({ 'CLAUDE.md': '# Projeto\n\ntexto do projeto\n' });
  assert.equal(install(project, pkg).status, 0);
  writeFileSync(path.join(project, '.k0d3r/backups/0001/files/CLAUDE.md'), '');
  const r = run(['rollback', '--root', project, '--yes', '--force']);
  assert.equal(r.status, 1, r.out);
});

test('release.json adulterado: entrada repetida ou kind/heading diferentes do conjunto gerenciado são recusados', () => {
  // Entrada repetida.
  let pkg = makePackage();
  let file = path.join(pkg, 'harness/release.json');
  let rel = JSON.parse(readFileSync(file, 'utf8'));
  rel.files.push({ ...rel.files.find((f) => f.path === 'AGENTS.md') });
  writeFileSync(file, JSON.stringify(rel, null, 2));
  let r = run(['install', '--root', makeProject(), '--source', pkg, '--yes']);
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /mais de uma vez/);

  // AGENTS.md declarado como seção, com o sha da seção que o próprio arquivo tem.
  const agents = `# AGENTS\n\n${SECTION_HEADING}\n\ntexto da seção\n`;
  pkg = makePackage({ files: { 'AGENTS.md': agents } });
  file = path.join(pkg, 'harness/release.json');
  rel = JSON.parse(readFileSync(file, 'utf8'));
  const entry = rel.files.find((f) => f.path === 'AGENTS.md');
  entry.kind = 'section';
  entry.heading = SECTION_HEADING;
  entry.sha256 = sha(Buffer.from(sectionOf(agents), 'latin1'));
  writeFileSync(file, JSON.stringify(rel, null, 2));
  const project = makeProject();
  r = run(['install', '--root', project, '--source', pkg, '--yes']);
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /kind ou heading/);
  assert.ok(!existsSync(path.join(project, 'AGENTS.md')));
});
