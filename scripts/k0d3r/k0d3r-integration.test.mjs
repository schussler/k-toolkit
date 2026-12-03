// Tests for the k0d3r CLI, fatia D (critérios 27–30: integração com o repositório real).
// Run: node --test scripts/k0d3r/k0d3r-integration.test.mjs
// Written from the spec alone (docs/in-progress/processo/harness-mult-runtime-atualizavel.md, "Plano de build —
// fase 2"). The real repository is only ever READ: the end-to-end tests work on a throwaway copy of it, so
// `release` never rewrites the real harness/release.json.

import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { evaluate } from '../hooks/guard-shell.mjs';
import { SECTION_HEADING, cleanup, hasPlanLine, makeProject, read, readJson, run, sectionOf, snapshot, tmp } from './fixtures.mjs';

after(cleanup);

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const CONTRACT_CHECK = path.join(REPO, 'scripts/harness/harness-contract.mjs');
const RELEASE_CHECK_CMD = 'node scripts/k0d3r/k0d3r.mjs release --check';
const MINIMAL_CLAUDE_MD = '# CLAUDE.md\n\nProjeto minimo do teste de integracao\n';

// A copy of the real repository (without .git and without any installation state) used as the package.
function realPackageCopy() {
  const pkg = tmp('k0d3r-realpkg-');
  cpSync(REPO, pkg, {
    recursive: true,
    filter: (src) => {
      const rel = path.relative(REPO, src).split(path.sep)[0];
      return rel !== '.git' && rel !== '.k0d3r' && rel !== 'node_modules';
    },
  });
  return pkg;
}

function contractCheck(root, script = CONTRACT_CHECK) {
  const r = spawnSync(process.execPath, [script, 'check', '--root', root], { encoding: 'utf8', timeout: 60000 });
  return { status: r.status, out: r.stdout + r.stderr };
}

// Builds the end-to-end scenario once per test: the real repo copied, `release` run on the copy, `install` run
// in an empty project with a minimal CLAUDE.md. The asserts on each step are part of the scenario.
function installedFromRealPackage() {
  const pkg = realPackageCopy();
  const rel = run(['release', '--source', pkg]);
  assert.equal(rel.status, 0, 'release no pacote real falhou:\n' + rel.out);
  const root = makeProject({ 'CLAUDE.md': MINIMAL_CLAUDE_MD });
  const inst = run(['install', '--root', root, '--source', pkg, '--yes']);
  assert.equal(inst.status, 0, 'install do pacote real falhou:\n' + inst.out);
  return { pkg, root, inst };
}

const managedPaths = (pkg) => readJson(pkg, 'harness/release.json').files.map((f) => f.path);

// ===================== critério 29 — gate table and guard-shell (cheap, no scenario) =====================

function gateRows() {
  const md = readFileSync(path.join(REPO, 'CLAUDE.md'), 'utf8');
  const start = md.indexOf('## Portões de verificação');
  assert.notEqual(start, -1, 'seção "Portões de verificação" não encontrada no CLAUDE.md');
  const rest = md.slice(start + 1);
  const end = rest.search(/\n## /);
  const section = end === -1 ? rest : rest.slice(0, end);
  return section
    .split('\n')
    .filter((l) => l.startsWith('|') && !/^\|\s*-/.test(l) && !/^\|\s*Portão\s*\|/.test(l))
    .map((l) => l.split('|').slice(1, -1).map((c) => c.trim()))
    .map(([gate, command, when]) => ({ gate, command: command?.replace(/^`|`$/g, ''), when }));
}

test('c29: a tabela de portões do CLAUDE.md traz o comando `release --check` da CLI', () => {
  const row = gateRows().find((r) => r.command === RELEASE_CHECK_CMD);
  assert.ok(row, `nenhuma linha da tabela tem o comando \`${RELEASE_CHECK_CMD}\``);
  assert.ok(['na iteração', 'antes do commit'].includes(row.when), `coluna "Quando" inválida: ${row.when}`);
});

test('c29: guard-shell reconhece a CLI como portão pelo nome k0d3r: com pipe é bloqueado', () => {
  assert.equal(evaluate(`${RELEASE_CHECK_CMD} | tail`)?.id, 'verification-pipe');
  // o nome sozinho tem de valer, sem a palavra `check` nem `release`
  assert.equal(evaluate('node scripts/k0d3r/k0d3r.mjs status | head -5')?.id, 'verification-pipe');
  assert.equal(evaluate('node scripts/k0d3r/k0d3r.mjs update --dry-run 2>&1 | tail')?.id, 'verification-pipe');
});

test('c29: guard-shell — buscar o nome k0d3r não é portão e o idioma seguro passa', () => {
  assert.equal(evaluate('grep k0d3r CLAUDE.md | head'), null, 'read-only exception');
  const safe = `${RELEASE_CHECK_CMD} > "$TMPDIR/k.log" 2>&1; echo "EXIT: $?"; tail -20 "$TMPDIR/k.log"`;
  assert.equal(evaluate(safe), null);
});

test('c29: o comando `release --check`, como está na tabela, sai 0 no repositório real e não escreve', () => {
  const row = gateRows().find((r) => r.command === RELEASE_CHECK_CMD);
  assert.ok(row, 'portão ausente da tabela');
  assert.ok(existsSync(path.join(REPO, 'harness/release.json')), 'o repositório real precisa trazer harness/release.json');
  const before = readFileSync(path.join(REPO, 'harness/release.json'));
  const r = run(['release', '--check'], { cwd: REPO });
  assert.equal(r.status, 0, r.out);
  assert.deepEqual(readFileSync(path.join(REPO, 'harness/release.json')), before);
});

// ===================== critério 27 — o repositório real como pacote, fim a fim =====================

test('c27: install do repositório real (depois de release) num projeto com CLAUDE.md mínimo sai 0 e o check do contrato sai 0 no alvo', () => {
  const { root } = installedFromRealPackage();
  const viaRepoScript = contractCheck(root);
  assert.equal(viaRepoScript.status, 0, viaRepoScript.out);
  // a cópia instalada do próprio check também conforma, sem depender do repositório do template
  const installed = path.join(root, 'scripts/harness/harness-contract.mjs');
  assert.ok(existsSync(installed), 'o check do contrato faz parte do conjunto gerenciado e precisa ser instalado');
  const viaInstalled = contractCheck(root, installed);
  assert.equal(viaInstalled.status, 0, viaInstalled.out);
});

test('c27: o alvo recebe os dois adapters, o AGENTS.md e a skill, e o texto do projeto no CLAUDE.md fica intacto', () => {
  const { pkg, root } = installedFromRealPackage();
  for (const f of ['harness/core/contract.json', 'harness/adapters/claude.json', 'harness/adapters/codex.json', 'AGENTS.md', '.agents/skills/k0d3r-task/SKILL.md']) {
    assert.ok(existsSync(path.join(root, f)), `faltou instalar ${f}`);
    assert.equal(read(root, f), read(pkg, f), `${f} difere do pacote`);
  }
  const claude = read(root, 'CLAUDE.md');
  assert.ok(claude.startsWith(MINIMAL_CLAUDE_MD), 'o texto original do projeto foi alterado');
  assert.equal(sectionOf(claude), sectionOf(read(REPO, 'CLAUDE.md')), 'a seção instalada difere da do repositório real');
  assert.ok(claude.includes(SECTION_HEADING));
});

test('c27: o check do contrato no alvo fica vermelho se um arquivo de evidência instalado perde o texto (controle: o verde acima não é cego)', () => {
  const { root } = installedFromRealPackage();
  writeFileSync(path.join(root, 'AGENTS.md'), '# AGENTS sem nada do contrato\n');
  const r = contractCheck(root);
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /codex/);
});

// ===================== critério 28 — repetição, status e atualização para a versão seguinte =====================

test('c28: install e update repetidos no alvo são no-op: nenhum byte, nenhum mtime, nenhum backup novo', () => {
  const { pkg, root } = installedFromRealPackage();
  const before = snapshot(root);
  const again = run(['install', '--root', root, '--source', pkg, '--yes']);
  assert.equal(again.status, 0, again.out);
  assert.deepEqual(snapshot(root), before, 'install repetido alterou o projeto');
  const upd = run(['update', '--root', root, '--source', pkg, '--yes']);
  assert.equal(upd.status, 0, upd.out);
  assert.deepEqual(snapshot(root), before, 'update na mesma versão alterou o projeto');
  assert.equal(Object.keys(before).some((k) => k.startsWith('.k0d3r/backups/')), true, 'o install inicial deveria ter criado um backup');
  assert.equal(
    Object.keys(snapshot(root)).filter((k) => /^\.k0d3r\/backups\/[^/]+$/.test(k)).length,
    Object.keys(before).filter((k) => /^\.k0d3r\/backups\/[^/]+$/.test(k)).length,
    'houve backup novo sem nada a gravar',
  );
});

test('c28: status --json no alvo recém-instalado mostra todo caminho gerenciado como clean, sem escrever', () => {
  const { pkg, root } = installedFromRealPackage();
  const before = snapshot(root);
  const r = run(['status', '--json', '--root', root, '--source', pkg]);
  assert.equal(r.status, 0, r.out);
  const line = r.stdout.trim().split('\n').filter(Boolean).pop();
  const st = JSON.parse(line);
  assert.deepEqual(Object.keys(st.files).sort(), [...managedPaths(pkg)].sort());
  for (const [p, state] of Object.entries(st.files)) assert.equal(state, 'clean', p);
  assert.equal(st.interrupted, false);
  assert.equal(st.available?.compatible, true);
  assert.deepEqual(snapshot(root), before);
});

// The next package: a copy of the real one, version bumped by hand, one managed file with an extra line, `release` run.
function nextVersionPackage(pkg) {
  const next = tmp('k0d3r-nextpkg-');
  cpSync(pkg, next, { recursive: true });
  const relPath = path.join(next, 'harness/release.json');
  const manifest = JSON.parse(readFileSync(relPath, 'utf8'));
  manifest.version = '0.2.0';
  writeFileSync(relPath, JSON.stringify(manifest, null, 2) + '\n');
  writeFileSync(path.join(next, 'AGENTS.md'), read(next, 'AGENTS.md').replace(/\n*$/, '\n') + '\nLinha acrescentada pela versao 0.2.0.\n');
  const rel = run(['release', '--source', next]);
  assert.equal(rel.status, 0, rel.out);
  assert.equal(readJson(next, 'harness/release.json').version, '0.2.0', 'release não preservou a versão editada à mão');
  return next;
}

test('c28: update para o pacote seguinte atualiza só o que mudou e o check do contrato continua verde', () => {
  const { pkg, root } = installedFromRealPackage();
  const next = nextVersionPackage(pkg);
  const managed = managedPaths(next);
  const contentsBefore = Object.fromEntries(managed.map((p) => [p, read(root, p)]));

  const upd = run(['update', '--root', root, '--source', next, '--yes']);
  assert.equal(upd.status, 0, upd.out);
  assert.ok(hasPlanLine(upd.out, 'update', 'AGENTS.md'), 'AGENTS.md deveria ser `update`:\n' + upd.out);
  for (const p of managed.filter((m) => m !== 'AGENTS.md')) {
    assert.ok(hasPlanLine(upd.out, 'unchanged', p), `${p} deveria ser \`unchanged\`:\n${upd.out}`);
    assert.equal(read(root, p), contentsBefore[p], `${p} mudou sem o pacote ter mudado`);
  }
  assert.equal(read(root, 'AGENTS.md'), read(next, 'AGENTS.md'));
  assert.match(read(root, 'AGENTS.md'), /Linha acrescentada pela versao 0\.2\.0\./);
  assert.ok(read(root, 'CLAUDE.md').startsWith(MINIMAL_CLAUDE_MD));

  const inst = readJson(root, '.k0d3r/install.json');
  assert.equal(inst.package.version, '0.2.0');
  assert.equal(read(root, '.k0d3r/base/AGENTS.md'), read(next, 'AGENTS.md'));

  const chk = contractCheck(root);
  assert.equal(chk.status, 0, chk.out);
});

test('c28: depois do update para o pacote seguinte, status é tudo clean e um segundo update é no-op', () => {
  const { pkg, root } = installedFromRealPackage();
  const next = nextVersionPackage(pkg);
  assert.equal(run(['update', '--root', root, '--source', next, '--yes']).status, 0);
  const st = JSON.parse(run(['status', '--json', '--root', root, '--source', next]).stdout.trim().split('\n').pop());
  assert.equal(st.version, '0.2.0');
  for (const [p, state] of Object.entries(st.files)) assert.equal(state, 'clean', p);
  const before = snapshot(root);
  const again = run(['update', '--root', root, '--source', next, '--yes']);
  assert.equal(again.status, 0, again.out);
  assert.deepEqual(snapshot(root), before, 'segundo update alterou o projeto');
});

test('c28: update para o pacote seguinte com AGENTS.md editado localmente no mesmo trecho dá conflito (3) e deixa o arquivo local intacto', () => {
  const { pkg, root } = installedFromRealPackage();
  const next = nextVersionPackage(pkg);
  // a edição local cai na última linha do arquivo, a mesma região em que a versão seguinte acrescenta texto
  const local = read(root, 'AGENTS.md').replace(/\n*$/, '\n') + 'Edicao local do projeto.\n';
  writeFileSync(path.join(root, 'AGENTS.md'), local);
  const upd = run(['update', '--root', root, '--source', next, '--yes']);
  assert.equal(upd.status, 3, upd.out);
  assert.equal(read(root, 'AGENTS.md'), local, 'o arquivo local em conflito foi alterado');
  assert.ok(hasPlanLine(upd.out, 'conflict', 'AGENTS.md'), upd.out);
});

// ===================== critério 30 — os portões do repositório continuam verdes =====================

const gate = (cmd) => {
  const [bin, ...args] = cmd.split(/\s+/);
  const r = spawnSync(bin === 'node' ? process.execPath : bin, args, { cwd: REPO, encoding: 'utf8', timeout: 120000 });
  return { status: r.status, out: r.stdout + r.stderr };
};

for (const cmd of [
  'node scripts/docs-check/docs-check.mjs diff',
  'node scripts/docs-check/docs-check.mjs links',
  'node scripts/model-routing/model-routing.mjs check',
  'node scripts/harness/harness-contract.mjs check',
]) {
  test(`c30: ${cmd} sai 0 no repositório real`, () => {
    const r = gate(cmd);
    assert.equal(r.status, 0, r.out);
  });
}

test('c30: o check da fase 1 sai 0 no repositório real depois da fase 2 (core, adapters e CLAUDE.md coerentes)', () => {
  const r = contractCheck(REPO);
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /\S/, 'o check deveria imprimir a linha de resumo');
});
