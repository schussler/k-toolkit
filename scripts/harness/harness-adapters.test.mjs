// Tests for the real adapters (fatia 2: critérios 10–13). Run: node --test scripts/harness/harness-adapters.test.mjs
// Written from the spec alone (docs/implemented/processo/harness-mult-runtime-atualizavel.md). Unlike the
// fatia 1 tests, these look at the real repository, not at throwaway fixtures.

import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SCRIPT = path.join(REPO, 'scripts/harness/harness-contract.mjs');
const AGENTS_MD = path.join(REPO, 'AGENTS.md');
const SKILL = path.join(REPO, '.agents/skills/k0d3r-task/SKILL.md');
const MAX_AGENTS_BYTES = 32 * 1024;

const tmpRoots = [];
after(() => {
  for (const r of tmpRoots) rmSync(r, { recursive: true, force: true });
});

// A missing script makes node exit 1; a stack trace is an uncaught exception. Neither may pass as a refusal.
function check(args, cwd) {
  assert.ok(existsSync(SCRIPT), 'o script não existe: ' + SCRIPT);
  const r = spawnSync(process.execPath, [SCRIPT, 'check', ...args], { encoding: 'utf8', cwd, timeout: 30000 });
  assert.doesNotMatch(r.stderr, /^\s+at .+:\d+:\d+\)?$/m, 'o script quebrou:\n' + r.stderr);
  return { status: r.status, out: r.stdout + r.stderr };
}

const readJson = (rel) => {
  const p = path.join(REPO, rel);
  assert.ok(existsSync(p), 'não existe: ' + rel);
  return JSON.parse(readFileSync(p, 'utf8'));
};

function evidenceFiles(adapter) {
  const files = [];
  for (const [group, items] of Object.entries(adapter.coverage ?? {})) {
    for (const [id, item] of Object.entries(items)) {
      // `evidence` pode ser um objeto ou uma lista (fatia D das correções); cada arquivo é conferido.
      for (const ev of [item?.evidence].flat()) files.push({ group, id, file: ev?.file });
    }
  }
  return files;
}

// --- critério 13 (recusa de mistura entre adapters) -----------------------------------

test('13: toda evidência do adapter claude aponta para CLAUDE.md ou .claude/', () => {
  const claude = readJson('harness/adapters/claude.json');
  const list = evidenceFiles(claude);
  assert.ok(list.length > 0, 'o adapter claude não tem evidências');
  for (const { group, id, file } of list) {
    assert.equal(typeof file, 'string', `${group}/${id} sem evidence.file`);
    const norm = path.posix.normalize(file);
    assert.ok(norm === 'CLAUDE.md' || norm.startsWith('.claude/'), `${group}/${id} aponta para ${file}`);
    assert.ok(!norm.startsWith('..'), `${group}/${id} sai da raiz: ${file}`);
  }
});

test('13: toda evidência do adapter codex aponta para AGENTS.md, .agents/skills/ ou os arquivos de papel e hook de .codex/', () => {
  const codex = readJson('harness/adapters/codex.json');
  const list = evidenceFiles(codex);
  assert.ok(list.length > 0, 'o adapter codex não tem evidências');
  for (const { group, id, file } of list) {
    assert.equal(typeof file, 'string', `${group}/${id} sem evidence.file`);
    const norm = path.posix.normalize(file);
    // A spec de paridade do Codex (Fatias C e D) põe evidência em .codex/hooks.json e em .codex/agents/<papel>.toml, os
    // dois únicos caminhos de .codex/ que a CLI instala.
    const codexDir = norm === '.codex/hooks.json' || /^\.codex\/agents\/[^/]+\.toml$/.test(norm);
    assert.ok(norm === 'AGENTS.md' || norm.startsWith('.agents/skills/') || codexDir, `${group}/${id} aponta para ${file}`);
    assert.ok(!norm.startsWith('..'), `${group}/${id} sai da raiz: ${file}`);
  }
});

// --- critério 12 (preservação do comportamento Claude) --------------------------------

// Critério só da fase 1: roda quando K0D3R_BASE_REF aponta a base da fase. Sem ele, qualquer edição legítima
// posterior do .claude/ (adoção do ECC, roteamento) travaria o portão de teste antes do commit.
const PHASE1_BASE = process.env.K0D3R_BASE_REF;
test('12: o diff de .claude/ e CLAUDE.md contra a base só acrescenta linhas', { skip: PHASE1_BASE ? false : 'só com K0D3R_BASE_REF (critério da fase 1)' }, () => {
  const base = PHASE1_BASE;
  const r = spawnSync('git', ['diff', '--no-renames', '--numstat', base, '--', '.claude', 'CLAUDE.md'], { cwd: REPO, encoding: 'utf8' });
  assert.equal(r.status, 0, 'git diff falhou: ' + r.stderr);
  for (const line of r.stdout.split('\n').filter(Boolean)) {
    const [added, removed, file] = line.split('\t');
    assert.notEqual(added, '-', `arquivo binário alterado: ${file}`);
    assert.equal(removed, '0', `${file}: ${removed} linha(s) removida(s) ou reescrita(s)`);
  }
});

// --- critério 11 (AGENTS.md e skill do Codex) -----------------------------------------

test('11: AGENTS.md existe na raiz e tem até 32 KiB', () => {
  assert.ok(existsSync(AGENTS_MD), 'AGENTS.md não existe na raiz');
  assert.ok(statSync(AGENTS_MD).size <= MAX_AGENTS_BYTES, 'AGENTS.md passa de 32 KiB');
  assert.ok(statSync(AGENTS_MD).size > 0, 'AGENTS.md está vazio');
});

test('11: AGENTS.md menciona os cinco papéis', () => {
  assert.ok(existsSync(AGENTS_MD), 'AGENTS.md não existe na raiz');
  const text = readFileSync(AGENTS_MD, 'utf8').replace(/\s+/g, ' ').toLowerCase();
  const roles = {
    triage: /triagem (&|e|and) pm/,
    plan: /plano técnico/,
    builder: /builder \/ dev/,
    reviewer: /reviewer \/ qa/,
    ops: /ops (&|e|and) monitoramento/,
  };
  for (const [id, re] of Object.entries(roles)) assert.match(text, re, `papel ${id} não é mencionado`);
});

test('11: AGENTS.md menciona as paradas de aprovação e o limite de três ciclos', () => {
  assert.ok(existsSync(AGENTS_MD), 'AGENTS.md não existe na raiz');
  const text = readFileSync(AGENTS_MD, 'utf8').replace(/\s+/g, ' ').toLowerCase();
  assert.match(text, /aprova/, 'sem menção a aprovação');
  assert.match(text, /(três|3|tres) ciclos/, 'sem menção ao limite de três ciclos');
});

function frontmatter(text) {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---(\r?\n|$)/);
  assert.ok(m, 'a skill não começa com frontmatter');
  return m[1];
}

test('11: a skill do Codex existe com frontmatter name: k0d3r-task e description não vazia', () => {
  assert.ok(existsSync(SKILL), '.agents/skills/k0d3r-task/SKILL.md não existe');
  const fm = frontmatter(readFileSync(SKILL, 'utf8'));
  assert.match(fm, /^name:\s*["']?k0d3r-task["']?\s*$/m, 'name != k0d3r-task');
  const lines = fm.split(/\r?\n/);
  const i = lines.findIndex((l) => /^description:/.test(l));
  assert.ok(i >= 0, 'sem description');
  let value = lines[i].replace(/^description:\s*/, '').replace(/^[>|][+-]?\s*$/, '').replace(/^["']|["']$/g, '').trim();
  for (let j = i + 1; !value && j < lines.length && /^\s+\S/.test(lines[j]); j++) value = lines[j].trim();
  assert.ok(value.length > 0, 'description vazia');
});

// --- critério 10 (check no repositório real) ------------------------------------------

test('10: check sai 0 no repositório real, com --root e sem --root', () => {
  const withRoot = check(['--root', REPO]);
  assert.equal(withRoot.status, 0, withRoot.out);
  const without = check([], os_tmp());
  assert.equal(without.status, 0, without.out);
});

function os_tmp() {
  return tmpdir();
}

// Garante que o `check` lê mesmo os adapters reais: sem o AGENTS.md o adapter codex deixa de conformar.
function realCopy() {
  const root = mkdtempSync(path.join(tmpdir(), 'harness-real-'));
  tmpRoots.push(root);
  for (const rel of ['harness', 'AGENTS.md', '.agents', '.codex', 'CLAUDE.md', '.claude']) {
    if (existsSync(path.join(REPO, rel))) cpSync(path.join(REPO, rel), path.join(root, rel), { recursive: true });
  }
  return root;
}

test('10: a cópia do repositório real conforma (controle)', () => {
  const r = check(['--root', realCopy()]);
  assert.equal(r.status, 0, r.out);
});

test('10: sem o AGENTS.md, o check recusa e nomeia o adapter codex', () => {
  const root = realCopy();
  rmSync(path.join(root, 'AGENTS.md'), { force: true });
  const r = check(['--root', root]);
  assert.equal(r.status, 1, r.out);
  assert.ok(r.out.split('\n').some((l) => l.includes('codex') && l.includes('AGENTS.md')), r.out);
});

test('10: sem o CLAUDE.md, o check recusa e nomeia o adapter claude', () => {
  const root = realCopy();
  rmSync(path.join(root, 'CLAUDE.md'), { force: true });
  const r = check(['--root', root]);
  assert.equal(r.status, 1, r.out);
  assert.ok(r.out.split('\n').some((l) => l.includes('claude') && l.includes('CLAUDE.md')), r.out);
});
