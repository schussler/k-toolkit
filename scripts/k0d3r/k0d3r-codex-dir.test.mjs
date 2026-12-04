// Tests of "Fatia A — instalação de .codex/" (criteria A1-A4), written from the spec alone
// (docs/in-progress/processo/harness-codex-paridade.md). Refusals come first.
// A refusal is told apart from a crash: run() rejects a stack trace, and each refusal test also checks the message
// names the path and that nothing was written.
// Run: node --test scripts/k0d3r/k0d3r-codex-dir.test.mjs

import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanup, hasPlanLine, install, makePackage, makeProject, readJson, run, sha, snapshot, writeRelease } from './fixtures.mjs';

after(cleanup);

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const abs = (root, rel) => path.join(root, rel);
const put = (root, rel, content) => {
  mkdirSync(path.dirname(abs(root, rel)), { recursive: true });
  writeFileSync(abs(root, rel), content);
};

const HOOKS = '.codex/hooks.json';
const ROLE = '.codex/agents/test-author.toml';
const HOOKS_BODY = '{"hooks":{"PreToolUse":[]}}\n';
const ROLE_BODY = 'name = "test-author"\r\ndescription = "x"\ndeveloper_instructions = "y"\n';

// A package whose codex adapter points its two evidences at the given files (created in the package).
function packageWithCodexEvidence(first, second, { release = true } = {}) {
  const pkg = makePackage({ release: false });
  for (const rel of [first, second]) {
    const content = rel === HOOKS ? HOOKS_BODY : rel === ROLE ? ROLE_BODY : 'conteudo plantado\n';
    put(pkg, rel, content);
  }
  const f = abs(pkg, 'harness/adapters/codex.json');
  const adapter = JSON.parse(readFileSync(f, 'utf8'));
  adapter.coverage.artifacts.classification.evidence.file = first;
  adapter.coverage.approvals['plan-acceptance'].evidence.file = second;
  writeFileSync(f, JSON.stringify(adapter, null, 2) + '\n');
  if (release) writeRelease(pkg);
  return pkg;
}

// ======================= A1 — recusas =======================

const BAD = [
  '.codex/config.toml',
  '.codex/agents/x.sh',
  '.codex/rules/x',
  '.CODEX/config.toml',
  '.codex/agents/.git/x',
  '.codex/agents/../config.toml',
  '.codex/hooks.json.bak',
  '.codex/agents/.k0d3r/x.toml',
];

for (const evidence of BAD) {
  test(`A1: release recusa evidência do adapter Codex em ${evidence}, nomeando o caminho e sem gravar o release.json`, () => {
    const pkg = packageWithCodexEvidence(evidence, 'AGENTS.md', { release: false });
    const r = run(['release', '--source', pkg]);
    assert.equal(r.status, 1, r.out);
    assert.ok(r.out.includes(evidence), 'a mensagem nomeia o caminho: ' + r.out);
    assert.ok(!existsSync(abs(pkg, 'harness/release.json')), 'a recusa não grava o release.json');
  });

  test(`A1: install recusa um pacote com evidência em ${evidence}, nomeando o caminho e sem criar nada`, () => {
    const pkg = packageWithCodexEvidence(evidence, 'AGENTS.md', { release: true });
    const project = makeProject();
    const before = snapshot(project);
    const r = run(['install', '--root', project, '--source', pkg, '--yes']);
    assert.equal(r.status, 1, r.out);
    assert.ok(r.out.includes(evidence), 'a mensagem nomeia o caminho: ' + r.out);
    assert.deepEqual(snapshot(project), before, 'nenhum arquivo é criado no projeto');
  });
}

// ======================= A2 — manifesto e journal =======================

const CONFIG = '.codex/config.toml';

function installedProject() {
  const pkg = makePackage();
  const project = makeProject({ 'CLAUDE.md': '# Projeto\n' });
  const r = install(project, pkg);
  assert.equal(r.status, 0, 'o install de controle tem de funcionar: ' + r.out);
  return { pkg, project };
}

const COMMANDS = {
  update: (pkg, project) => ['update', '--root', project, '--source', pkg, '--yes'],
  status: (pkg, project) => ['status', '--root', project, '--source', pkg],
  resolve: (pkg, project) => ['resolve', 'AGENTS.md', '--keep-local', '--root', project, '--yes'],
  rollback: (pkg, project) => ['rollback', '--root', project, '--yes'],
};

for (const [name, args] of Object.entries(COMMANDS)) {
  test(`A2: ${name} recusa um install.json com a entrada ${CONFIG}, nomeando o caminho e sem tocar no arquivo`, () => {
    const { pkg, project } = installedProject();
    const content = 'model = "x"\r\n[a]\n';
    put(project, CONFIG, content);
    const m = readJson(project, '.k0d3r/install.json');
    m.files[CONFIG] = { kind: 'file', base: sha(Buffer.from(content)) };
    writeFileSync(abs(project, '.k0d3r/install.json'), JSON.stringify(m, null, 2) + '\n');
    const before = snapshot(project);
    const r = run(args(pkg, project));
    assert.equal(r.status, 1, r.out);
    assert.ok(r.out.includes(CONFIG), 'a mensagem nomeia o caminho: ' + r.out);
    assert.deepEqual(snapshot(project), before, 'nada é apagado, criado ou alterado');
  });
}

for (const extra of [[], ['--force']]) {
  test(`A2: rollback ${extra.join(' ')} recusa um journal com a entrada ${CONFIG}, nomeando o caminho e sem gravar nada`.replace('  ', ' '), () => {
    const { project } = installedProject();
    const file = abs(project, '.k0d3r/backups/0001/journal.json');
    const journal = JSON.parse(readFileSync(file, 'utf8'));
    const planted = 'conteudo plantado\n';
    journal.state = 'in-progress';
    journal.entries.push({ path: CONFIG, before: sha(Buffer.from(planted)), after: null });
    writeFileSync(file, JSON.stringify(journal, null, 2) + '\n');
    put(project, `.k0d3r/backups/0001/files/${CONFIG}`, planted);
    const before = snapshot(project);
    const r = run(['rollback', '--root', project, '--yes', ...extra]);
    assert.equal(r.status, 1, r.out);
    assert.ok(r.out.includes(CONFIG), 'a mensagem nomeia o caminho: ' + r.out);
    assert.deepEqual(snapshot(project), before, 'nada é gravado');
    assert.ok(!existsSync(abs(project, CONFIG)), 'o caminho plantado não foi criado no projeto');
  });
}

// ======================= A1 — sucesso (depois das recusas) =======================

test('A1: release e install com evidência em .codex/hooks.json e .codex/agents/<nome>.toml saem 0 e gravam os arquivos, byte a byte', () => {
  const pkg = packageWithCodexEvidence(HOOKS, ROLE, { release: false });
  const rel = run(['release', '--source', pkg]);
  assert.equal(rel.status, 0, rel.out);
  const release = readJson(pkg, 'harness/release.json');
  const paths = release.files.map((f) => f.path);
  assert.ok(paths.includes(HOOKS) && paths.includes(ROLE), 'o release lista os dois: ' + paths.join(', '));
  const project = makeProject();
  const r = install(project, pkg);
  assert.equal(r.status, 0, r.out);
  assert.deepEqual(readFileSync(abs(project, HOOKS)), readFileSync(abs(pkg, HOOKS)));
  assert.deepEqual(readFileSync(abs(project, ROLE)), readFileSync(abs(pkg, ROLE)), 'CRLF e bytes crus preservados');
});

// ======================= A3 — o que é do projeto fica =======================

const CONFIG_BYTES = Buffer.from('model = "meu-modelo"\r\n# comentario\n[sandbox]\nmode = "x"\n\xff\n', 'latin1');

test('A3: um .codex/config.toml do projeto fica byte a byte igual depois de install, update e rollback', () => {
  const pkg = packageWithCodexEvidence(HOOKS, ROLE);
  const project = makeProject();
  put(project, CONFIG, CONFIG_BYTES);
  const same = () => assert.deepEqual(readFileSync(abs(project, CONFIG)), CONFIG_BYTES);
  const r1 = install(project, pkg);
  assert.equal(r1.status, 0, r1.out);
  assert.ok(existsSync(abs(project, HOOKS)), 'o hooks.json foi instalado');
  same();
  const next = packageWithCodexEvidence(HOOKS, ROLE, { release: false });
  put(next, HOOKS, '{"hooks":{"PreToolUse":[{"v":2}]}}\n');
  writeRelease(next, { version: '0.2.0' });
  const r2 = run(['update', '--root', project, '--source', next, '--yes']);
  assert.equal(r2.status, 0, r2.out);
  assert.equal(readFileSync(abs(project, HOOKS), 'utf8'), '{"hooks":{"PreToolUse":[{"v":2}]}}\n', 'o update aplicou o novo hooks.json');
  same();
  const r3 = run(['rollback', '--root', project, '--yes']);
  assert.equal(r3.status, 0, r3.out);
  assert.equal(readFileSync(abs(project, HOOKS), 'utf8'), HOOKS_BODY, 'o rollback desfez o update');
  same();
});

test('A3: um .codex/hooks.json do projeto diferente do pacote vira conflict (existing-file) e não é sobrescrito', () => {
  const pkg = packageWithCodexEvidence(HOOKS, ROLE);
  const mine = '{"hooks":{"meu":true}}\n';
  const project = makeProject();
  put(project, HOOKS, mine);
  const r = install(project, pkg);
  assert.equal(r.status, 3, r.out);
  assert.ok(hasPlanLine(r.out, 'conflict', HOOKS), r.out);
  assert.match(r.out, /existing-file/);
  assert.equal(readFileSync(abs(project, HOOKS), 'utf8'), mine, 'o arquivo do projeto foi alterado');
  assert.equal(readFileSync(abs(project, `.k0d3r/conflicts/${HOOKS}.incoming`), 'utf8'), HOOKS_BODY);
  assert.equal(readFileSync(abs(project, ROLE), 'utf8'), ROLE_BODY, 'o resto foi instalado');
});

// ======================= A4 — o que valia continua valendo =======================
// "Os testes da CLI passam sem alteração" é o próprio portão de teste: os outros k0d3r-*.test.mjs.

test('A4: release --check e harness-contract check saem 0 no repositório real', () => {
  const rel = run(['release', '--check'], { cwd: REPO });
  assert.equal(rel.status, 0, rel.out);
  const c = spawnSync(process.execPath, [path.join(REPO, 'scripts/harness/harness-contract.mjs'), 'check'], { cwd: REPO, encoding: 'utf8' });
  assert.equal(c.status, 0, c.stdout + c.stderr);
});
