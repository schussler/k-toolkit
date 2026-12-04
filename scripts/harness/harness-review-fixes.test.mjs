// Regression tests for the findings of the clean-context code review of phases 3 and 4 (written by the builder after
// the implementation). They run on a throwaway copy of the repository files they need.
// Run: node --test scripts/harness/harness-review-fixes.test.mjs

import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..', '..');
const roots = [];
after(() => roots.forEach((r) => rmSync(r, { recursive: true, force: true })));

function copyRepo() {
  const root = mkdtempSync(path.join(tmpdir(), 'harness-rf-'));
  roots.push(root);
  for (const rel of ['harness', '.claude/model-routing.json', 'README.md']) {
    mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    cpSync(path.join(REPO, rel), path.join(root, rel), { recursive: true });
  }
  for (const rel of ['AGENTS.md', 'CLAUDE.md', '.agents', '.codex', '.claude/commands', '.claude/rules']) {
    mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    cpSync(path.join(REPO, rel), path.join(root, rel), { recursive: true });
  }
  return root;
}

const node = (script, args) => {
  const r = spawnSync(process.execPath, [path.join(HERE, script), ...args], { encoding: 'utf8', timeout: 30000 });
  assert.doesNotMatch(r.stderr, /^\s+at .+:\d+:\d+\)?$/m, r.stderr);
  return { status: r.status, out: r.stdout + r.stderr };
};
const editJson = (root, rel, fn) => {
  const f = path.join(root, rel);
  const m = JSON.parse(readFileSync(f, 'utf8'));
  fn(m);
  writeFileSync(f, JSON.stringify(m, null, 2));
};

test('a cópia do repositório passa no check (controle)', () => {
  const r = node('harness-contract.mjs', ['check', '--root', copyRepo()]);
  assert.equal(r.status, 0, r.out);
});

test('evidência do adapter openbot com .. que sai de harness/openbot/ é recusada mesmo existindo', () => {
  for (const sneaky of ['harness/openbot/../../README.md', 'harness/openbot/./coordinator/SKILL.md']) {
    const root = copyRepo();
    editJson(root, 'harness/adapters/openbot.json', (m) => {
      m.coverage.invariants['no-main-push'].evidence = { file: sneaky, text: sneaky.endsWith('SKILL.md') ? 'nada' : '# ' };
    });
    const r = node('harness-contract.mjs', ['check', '--root', root]);
    assert.equal(r.status, 1, sneaky + '\n' + r.out);
    assert.ok(r.out.split('\n').some((l) => l.includes('openbot') && l.includes('no-main-push') && l.includes('fora de harness/openbot/')), r.out);
  }
});

test('instrução do bundle com .. é recusada nomeando o bot', () => {
  const root = copyRepo();
  editJson(root, 'harness/openbot/bundle.json', (m) => { m.bots[0].instructions = 'harness/openbot/../openbot/instructions/triage.md'; });
  const r = node('harness-contract.mjs', ['check', '--root', root]);
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /bots\.triage/);
});

test('routing-policy: runtime herdado de Object.prototype é uma violação, não uma quebra', () => {
  for (const runtime of ['constructor', 'toString', '__proto__']) {
    const root = copyRepo();
    editJson(root, 'harness/routing/policy.json', (m) => { m.profiles['claude-orchestrator'].runtime = runtime; });
    const r = node('routing-policy.mjs', ['check', '--root', root]);
    assert.equal(r.status, 1, runtime + '\n' + r.out);
    assert.match(r.out, /claude-orchestrator/);
  }
});

// Critério 9 da fase 3: as regras da skill do coordenador também têm trava no `check`, pelo bloco skillRules do adapter.
test('skillRules: o adapter openbot real traz as oito regras, e apagar uma frase da skill faz o check sair 1', () => {
  const adapter = JSON.parse(readFileSync(path.join(REPO, 'harness/adapters/openbot.json'), 'utf8'));
  assert.equal(Object.keys(adapter.skillRules).length, 8);
  const root = copyRepo();
  const f = path.join(root, 'harness/openbot/coordinator/SKILL.md');
  writeFileSync(f, readFileSync(f, 'utf8').replace('**Nunca apague** um bot', 'Evite apagar um bot'));
  const r = node('harness-contract.mjs', ['check', '--root', root]);
  assert.equal(r.status, 1, r.out);
  assert.ok(r.out.split('\n').some((l) => l.includes('openbot') && l.includes('never-delete')), r.out);
});

test('skillRules: regra faltando, a mais ou evidência fora de harness/openbot/ saem 1', () => {
  for (const [edit, needle] of [
    [(m) => { delete m.skillRules['no-secrets']; }, 'no-secrets'],
    [(m) => { m.skillRules.inventada = m.skillRules['no-secrets']; }, 'inventada'],
    [(m) => { m.skillRules['no-secrets'].evidence.file = 'README.md'; }, 'no-secrets'],
  ]) {
    const root = copyRepo();
    editJson(root, 'harness/adapters/openbot.json', edit);
    const r = node('harness-contract.mjs', ['check', '--root', root]);
    assert.equal(r.status, 1, needle + '\n' + r.out);
    assert.ok(r.out.split('\n').some((l) => l.includes('openbot') && l.includes(needle)), r.out);
  }
});

// --- Fatia D, D3: evidence em lista; fix-cycle-limit e plan-acceptance também na skill do Codex ---------------

const SKILL = '.agents/skills/k0d3r-task/SKILL.md';
const asList = (e) => (Array.isArray(e) ? e : [e]);

test('d3: o adapter codex real exige fix-cycle-limit e plan-acceptance no AGENTS.md e na skill', () => {
  const m = JSON.parse(readFileSync(path.join(REPO, 'harness/adapters/codex.json'), 'utf8'));
  for (const [group, id] of [['invariants', 'fix-cycle-limit'], ['approvals', 'plan-acceptance']]) {
    const files = asList(m.coverage[group][id].evidence).map((e) => e.file).sort();
    assert.deepEqual(files, ['AGENTS.md', SKILL].sort(), id);
  }
});

test('d3: apagar a linha do limite de três ciclos só da skill faz o check sair 1 nomeando a skill', () => {
  const root = copyRepo();
  const control = node('harness-contract.mjs', ['check', '--root', root]);
  assert.equal(control.status, 0, 'controle: a cópia deve passar antes da mutação\n' + control.out);
  const f = path.join(root, SKILL);
  const lines = readFileSync(f, 'utf8').split('\n');
  const kept = lines.filter((l) => !/^\*\*Limite:\*\*|^o erro com a evidência; não faça um quarto\./.test(l));
  assert.equal(lines.length - kept.length, 2, 'controle: as duas linhas do limite devem estar na skill');
  writeFileSync(f, kept.join('\n'));
  const r = node('harness-contract.mjs', ['check', '--root', root]);
  assert.equal(r.status, 1, r.out);
  assert.ok(r.out.split('\n').some((l) => l.includes('codex') && l.includes('fix-cycle-limit') && l.includes(SKILL)), r.out);
});

test('d3: a evidência em lista é conferida objeto a objeto (o segundo errado sai 1 nomeando o arquivo dele)', () => {
  const root = copyRepo();
  editJson(root, 'harness/adapters/claude.json', (m) => {
    const ev = m.coverage.invariants['no-main-push'].evidence;
    m.coverage.invariants['no-main-push'].evidence = [ev, { file: 'CLAUDE.md', text: 'frase que o CLAUDE.md não tem 9f3a' }];
  });
  const r = node('harness-contract.mjs', ['check', '--root', root]);
  assert.equal(r.status, 1, r.out);
  assert.ok(r.out.split('\n').some((l) => l.includes('claude') && l.includes('no-main-push') && l.includes('CLAUDE.md')), r.out);
});

test('d3: a evidência em lista com todos os objetos corretos passa', () => {
  const root = copyRepo();
  editJson(root, 'harness/adapters/claude.json', (m) => {
    const ev = m.coverage.invariants['no-main-push'].evidence;
    m.coverage.invariants['no-main-push'].evidence = [ev, { ...ev }];
  });
  const r = node('harness-contract.mjs', ['check', '--root', root]);
  assert.equal(r.status, 0, r.out);
});

// --- Fatia D, D4: todo plano para antes do Builder, em qualquer impacto --------------------------------------

const CONDITIONING = /`?medium`?\s+ou\s+`?high`?|infra,?\s+banco|autentica/i;

test('d4: o aceite do plano no AGENTS.md não condiciona a parada a medium, high, infra, banco ou autenticação', () => {
  const text = readFileSync(path.join(REPO, 'AGENTS.md'), 'utf8');
  const m = text.match(/- \*\*Aceite do plano:\*\*[\s\S]*?(?=\n- \*\*|\n## |$)/);
  assert.ok(m, 'bullet "Aceite do plano" não achado em AGENTS.md › Paradas de aprovação');
  assert.doesNotMatch(m[0], CONDITIONING);
  assert.match(m[0], /qualquer impacto/i);
});

test('d4: a Etapa 2 da skill do Codex não condiciona a parada a medium, high, infra, banco ou autenticação', () => {
  const text = readFileSync(path.join(REPO, SKILL), 'utf8');
  const m = text.match(/## Etapa 2[^\n]*\n[\s\S]*?(?=\n## |$)/);
  assert.ok(m, 'Etapa 2 não achada na skill');
  assert.doesNotMatch(m[0], CONDITIONING);
  assert.match(m[0], /qualquer impacto/i);
});
