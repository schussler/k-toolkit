// Tests of "Fatia A — caminhos que a CLI aceita (S1, S2, S3)" (criteria A1-A4), written from the spec alone
// (docs/in-progress/processo/harness-mult-runtime-atualizavel.md, "Plano de build — correções da validação").
// The attacks are planted in throwaway directories; case tests (.GIT) assert the refusal by exit code, by the
// message and by the absence of the file, so they do not depend on the file system telling cases apart.
// Run: node --test scripts/k0d3r/k0d3r-allowed-paths.test.mjs

import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { cleanup, install, listAll, makePackage, makeProject, readJson, run, sha, snapshot, writeRelease } from './fixtures.mjs';

after(cleanup);

const abs = (root, rel) => path.join(root, rel);
const put = (root, rel, content) => {
  mkdirSync(path.dirname(abs(root, rel)), { recursive: true });
  writeFileSync(abs(root, rel), content);
};

const installed = () => {
  const pkg = makePackage();
  const project = makeProject({ 'CLAUDE.md': '# Projeto\n\ntexto do projeto\n' });
  const r = install(project, pkg);
  assert.equal(r.status, 0, 'o install de controle tem de funcionar: ' + r.out);
  return { pkg, project };
};

// ======================= A1 — evidência de adapter fora das raízes permitidas =======================

const BAD_EVIDENCE = [
  '.git/x',
  '.GIT/x',
  'sub/.git/x',
  '.K0D3R/x',
  '.claude/settings.local.json',
  'src/x',
  // A segment .git/.k0d3r is refused in any position, even under an allowed root.
  'harness/.git/x',
  'harness/.k0d3r/x',
  '.agents/skills/k0d3r-task/.git/x',
];

// A package whose codex adapter points one evidence at `evidence` (the file exists in the package).
function packageWithEvidence(evidence, { release }) {
  const pkg = makePackage({ release: false });
  put(pkg, evidence, 'conteudo plantado\n');
  const f = abs(pkg, 'harness/adapters/codex.json');
  const adapter = JSON.parse(readFileSync(f, 'utf8'));
  adapter.coverage.artifacts.classification.evidence.file = evidence;
  writeFileSync(f, JSON.stringify(adapter, null, 2) + '\n');
  if (release) writeRelease(pkg);
  return pkg;
}

for (const evidence of BAD_EVIDENCE) {
  test(`A1: release recusa evidência de adapter em ${evidence}, nomeando o caminho`, () => {
    const pkg = packageWithEvidence(evidence, { release: false });
    const r = run(['release', '--source', pkg]);
    assert.equal(r.status, 1, r.out);
    assert.ok(r.out.includes(evidence), 'a mensagem nomeia o caminho: ' + r.out);
    assert.ok(!existsSync(abs(pkg, 'harness/release.json')), 'a recusa não grava o release.json');
  });

  test(`A1: install recusa um pacote com evidência em ${evidence}, nomeando o caminho e sem criar nada no projeto`, () => {
    const pkg = packageWithEvidence(evidence, { release: true });
    const project = makeProject();
    const before = snapshot(project);
    const r = run(['install', '--root', project, '--source', pkg, '--yes']);
    assert.equal(r.status, 1, r.out);
    assert.ok(r.out.includes(evidence), 'a mensagem nomeia o caminho: ' + r.out);
    assert.deepEqual(snapshot(project), before, 'nenhum arquivo é criado no projeto');
  });
}

// ======================= A2 — entrada do install.json fora das raízes =======================

const BAD_MANIFEST_ENTRIES = ['src.txt', '.GIT/HEAD', '.claude/settings.json'];

// An installed project whose install.json also lists `rel` as a managed file, and where `rel` exists with content,
// so that an "remove" (or any write) on it would be visible.
function plantedManifest(rel) {
  const { pkg, project } = installed();
  const content = `arquivo do projeto ${rel}\n`;
  put(project, rel, content);
  const m = readJson(project, '.k0d3r/install.json');
  m.files[rel] = { kind: 'file', base: sha(Buffer.from(content)) };
  writeFileSync(abs(project, '.k0d3r/install.json'), JSON.stringify(m, null, 2) + '\n');
  return { pkg, project, content };
}

for (const rel of BAD_MANIFEST_ENTRIES) {
  const commands = (pkg, project) => [
    ['update', '--root', project, '--source', pkg, '--yes'],
    ['status', '--root', project, '--source', pkg],
    ['resolve', 'AGENTS.md', '--keep-local', '--root', project, '--yes'],
    ['rollback', '--root', project, '--yes'],
  ];
  for (const idx of [0, 1, 2, 3]) {
    const names = ['update', 'status', 'resolve', 'rollback'];
    test(`A2: ${names[idx]} recusa um install.json com a entrada ${rel}, nomeando o caminho, sem apagar nem criar nada`, () => {
      const { pkg, project, content } = plantedManifest(rel);
      const before = snapshot(project);
      const r = run(commands(pkg, project)[idx]);
      assert.equal(r.status, 1, r.out);
      assert.ok(r.out.includes(rel), 'a mensagem nomeia o caminho: ' + r.out);
      assert.equal(readFileSync(abs(project, rel), 'utf8'), content, 'o arquivo do projeto continua igual');
      assert.deepEqual(snapshot(project), before, 'nada no projeto é apagado, criado ou alterado');
    });
  }
}

// ======================= A3 — entrada do journal fora das raízes ou do estado permitido =======================

const BAD_JOURNAL_ENTRIES = [
  '.claude/settings.local.json',
  '.GIT/info/x',
  '.k0d3r/qualquer',
  '.k0d3r/base/src/x',
  '.k0d3r/backups/0001/journal.json.x',
];

// An installed project whose last backup becomes an interrupted operation with one more entry at `rel`
// (the file did not exist before; a copy of "its old content" sits in the backup, as a real entry would have).
function plantedJournal(rel) {
  const { project } = installed();
  const file = abs(project, '.k0d3r/backups/0001/journal.json');
  const journal = JSON.parse(readFileSync(file, 'utf8'));
  const content = `conteudo plantado em ${rel}\n`;
  journal.state = 'in-progress';
  journal.entries.push({ path: rel, before: sha(Buffer.from(content)), after: null });
  writeFileSync(file, JSON.stringify(journal, null, 2) + '\n');
  put(project, `.k0d3r/backups/0001/files/${rel}`, content);
  return { project };
}

for (const rel of BAD_JOURNAL_ENTRIES) {
  for (const extra of [[], ['--force']]) {
    test(`A3: rollback ${extra.join(' ')} recusa um journal com a entrada ${rel}, nomeando o caminho e sem gravar nada`.replace('  ', ' '), () => {
      const { project } = plantedJournal(rel);
      const before = snapshot(project);
      const r = run(['rollback', '--root', project, '--yes', ...extra]);
      assert.equal(r.status, 1, r.out);
      assert.ok(r.out.includes(rel), 'a mensagem nomeia o caminho: ' + r.out);
      assert.deepEqual(snapshot(project), before, 'nada é gravado');
      assert.ok(!existsSync(abs(project, rel)) || rel.startsWith('.k0d3r/backups/'), 'o caminho plantado não foi criado no projeto');
    });
  }
}

test('A3: controle — o mesmo journal interrompido, sem a entrada plantada, é desfeito pelo rollback', () => {
  const { project } = installed();
  const file = abs(project, '.k0d3r/backups/0001/journal.json');
  const journal = JSON.parse(readFileSync(file, 'utf8'));
  journal.state = 'in-progress';
  writeFileSync(file, JSON.stringify(journal, null, 2) + '\n');
  const r = run(['rollback', '--root', project, '--yes']);
  assert.equal(r.status, 0, r.out);
  assert.ok(!existsSync(abs(project, 'AGENTS.md')), 'o install foi desfeito');
});

// ======================= A4 — os caminhos legítimos continuam funcionando =======================

test('A4: o ciclo install, update com conflito, resolve e rollback segue funcionando com os caminhos legítimos', () => {
  const { pkg, project } = installed();
  // Uma edição local e uma mudança do pacote na mesma região geram conflito: o estado em .k0d3r/conflicts/ é legítimo.
  put(project, 'AGENTS.md', 'edição local\n');
  const next = makePackage({
    version: '0.2.0',
    files: { 'AGENTS.md': '# AGENTS\n\nmudança do pacote\n', '.claude/rules/common/git-workflow.md': '# git v2\n' },
  });
  const up = run(['update', '--root', project, '--source', next, '--yes']);
  assert.equal(up.status, 3, up.out);
  assert.equal(readFileSync(abs(project, '.claude/rules/common/git-workflow.md'), 'utf8'), '# git v2\n');
  assert.ok(listAll(project).some((p) => p.startsWith('.k0d3r/conflicts/AGENTS.md')), 'os arquivos do conflito existem');
  const res = run(['resolve', 'AGENTS.md', '--take-incoming', '--root', project, '--yes']);
  assert.equal(res.status, 0, res.out);
  assert.equal(readFileSync(abs(project, 'AGENTS.md'), 'utf8'), '# AGENTS\n\nmudança do pacote\n');
  const rb = run(['rollback', '--root', project, '--yes']);
  assert.equal(rb.status, 0, rb.out);
  assert.equal(readFileSync(abs(project, 'AGENTS.md'), 'utf8'), 'edição local\n');
  void pkg;
});
