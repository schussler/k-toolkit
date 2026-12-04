// Tests da Fatia B de docs/in-progress/processo/harness-codex-paridade.md (B1-B3): o bloco `roles` de
// harness/routing/policy.json. Run: node --test scripts/harness/routing-policy-roles.test.mjs
// A spec não fixa a forma de cada entrada de `roles` (texto com o nome do perfil, ou objeto com um campo que o
// carrega), então os testes leem a forma da política real e a preservam ao mutar. Recusas vêm antes dos sucessos.

import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = path.join(HERE, 'routing-policy.mjs');
const REPO = path.resolve(HERE, '..', '..');
const POLICY = 'harness/routing/policy.json';
const SUPPORT = ['.claude/model-routing.json', 'harness/core/contract.json'];
const ROLES = ['test-author', 'acceptance-verifier'];
const CODEX_EFFORTS = ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max', 'ultra', 'persistent'];

const roots = [];
after(() => { for (const r of roots) rmSync(r, { recursive: true, force: true }); });

function run(args) {
  assert.ok(existsSync(SCRIPT), 'o script não existe: ' + SCRIPT);
  const r = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8', timeout: 20000 });
  // Uma exceção não tratada também sai 1 e leria como recusa.
  assert.doesNotMatch(r.stderr, /^\s+at .+:\d+:\d+\)?$/m, 'o script quebrou em vez de responder:\n' + r.stderr);
  return { status: r.status, stdout: r.stdout, out: r.stdout + r.stderr };
}

const realPolicy = () => JSON.parse(readFileSync(path.join(REPO, POLICY), 'utf8'));

// Falha com mensagem clara enquanto o bloco não existe, em vez de montar fixtures sobre nada.
function realPolicyWithRoles() {
  const p = realPolicy();
  assert.ok(p.roles && typeof p.roles === 'object' && !Array.isArray(p.roles), 'a política real não tem o bloco `roles`');
  for (const r of ROLES) assert.ok(r in p.roles, 'roles não traz ' + r);
  return p;
}

// Nome do perfil que uma entrada de `roles` referencia, qualquer que seja a forma da entrada.
function profileOf(policy, role) {
  const entry = policy.roles[role];
  if (typeof entry === 'string') return entry;
  const key = Object.keys(entry).find((k) => typeof entry[k] === 'string' && entry[k] in policy.profiles);
  assert.ok(key, 'a entrada de roles.' + role + ' não referencia um perfil existente');
  return entry[key];
}
function pointRole(policy, role, profileName) {
  const entry = policy.roles[role];
  if (typeof entry === 'string') { policy.roles[role] = profileName; return; }
  const key = Object.keys(entry).find((k) => typeof entry[k] === 'string' && entry[k] in policy.profiles);
  entry[key] = profileName;
}

function fixture(mutate) {
  const policy = realPolicyWithRoles();
  mutate?.(policy);
  const root = mkdtempSync(path.join(tmpdir(), 'routing-roles-'));
  roots.push(root);
  const put = (rel, content) => { mkdirSync(path.dirname(path.join(root, rel)), { recursive: true }); writeFileSync(path.join(root, rel), content); };
  put(POLICY, JSON.stringify(policy, null, 2) + '\n');
  for (const f of SUPPORT) put(f, readFileSync(path.join(REPO, f), 'utf8'));
  return root;
}

const check = (root) => run(['check', '--root', root]);

// Recusa de verdade (exit 1) com uma linha que traz o papel (ou o perfil que o papel usa).
function refuses(mutate, role, ...alsoAccept) {
  const r = check(fixture(mutate));
  assert.equal(r.status, 1, 'esperava saída 1, veio ' + r.status + '\n' + r.out);
  const names = [role, ...alsoAccept];
  assert.ok(r.out.split('\n').some((l) => names.some((n) => l.includes(n))), 'nenhuma linha nomeia ' + JSON.stringify(names) + ':\n' + r.out);
}

// --- B2: recusas ----------------------------------------------------------------------------------

for (const role of ROLES) {
  test(`B2: ${role} apontando para um perfil que não existe sai 1 nomeando o papel`, () => {
    refuses((p) => pointRole(p, role, 'perfil-que-nao-existe'), role, 'perfil-que-nao-existe');
  });

  test(`B2: ${role} apontando para um perfil de outro runtime (Claude) sai 1 nomeando o papel`, () => {
    refuses((p) => pointRole(p, role, 'claude-orchestrator'), role, 'claude-orchestrator');
  });

  test(`B2: ${role} com perfil cujo effort não é do Codex sai 1`, () => {
    let used;
    refuses((p) => { used = 'codex-effort-ruim'; p.profiles[used] = { ...p.profiles[profileOf(p, role)], effort: 'altissimo' }; pointRole(p, role, used); }, role, 'codex-effort-ruim');
  });

  test(`B2: ${role} com perfil cujo effort é null sai 1 (o papel precisa fixar o esforço)`, () => {
    refuses((p) => { p.profiles['codex-sem-effort'] = { ...p.profiles[profileOf(p, role)], effort: null }; pointRole(p, role, 'codex-sem-effort'); }, role, 'codex-sem-effort');
  });
}

// Caso de borda decidido na implementação (e registrado na spec): o papel herda o modelo da sessão, então um perfil
// de papel com `model` fixo é recusado, e `roles` que não é um objeto também.
for (const role of ROLES) {
  test(`B2: ${role} com perfil que fixa o model sai 1 (o papel herda o modelo da sessão)`, () => {
    refuses((p) => { p.profiles['codex-modelo-fixo'] = { ...p.profiles[profileOf(p, role)], model: 'gpt-x' }; pointRole(p, role, 'codex-modelo-fixo'); }, role, 'codex-modelo-fixo');
  });
}

test('B2: roles que não é um objeto sai 1 nomeando roles', () => {
  refuses((p) => { p.roles = ['test-author']; }, 'roles');
});

// --- B1: a política real ---------------------------------------------------------------------------

test('B1: a política real tem roles para test-author e acceptance-verifier, ligados a perfis Codex com effort do Codex e model null', () => {
  const p = realPolicyWithRoles();
  for (const role of ROLES) {
    const profile = p.profiles[profileOf(p, role)];
    assert.equal(profile.runtime, 'codex', role + ' deve usar perfil Codex');
    assert.ok(CODEX_EFFORTS.includes(profile.effort), role + ': effort ' + JSON.stringify(profile.effort));
    assert.equal(profile.model, null, role + ': model deve ser null');
  }
});

test('B1: valores iniciais da spec, test-author medium e acceptance-verifier high', () => {
  const p = realPolicyWithRoles();
  assert.equal(p.profiles[profileOf(p, 'test-author')].effort, 'medium');
  assert.equal(p.profiles[profileOf(p, 'acceptance-verifier')].effort, 'high');
});

test('B1: routing-policy check na política real sai 0', () => {
  realPolicyWithRoles();
  const r = run(['check']);
  assert.equal(r.status, 0, r.out);
  assert.equal(check(REPO).status, 0);
});

test('B1: uma cópia válida da política real com roles é aceita (controle das recusas)', () => {
  const r = check(fixture());
  assert.equal(r.status, 0, r.out);
});

// --- B3: resolve não muda ---------------------------------------------------------------------------

test('B3: resolve escolhe o mesmo perfil por classe com e sem o bloco roles', () => {
  const withRoles = fixture();
  const without = fixture((p) => { delete p.roles; });
  for (const cls of ['low', 'medium', 'high']) {
    for (const avail of ['claude-code', 'codex', 'claude-code,codex']) {
      const a = run(['resolve', '--class', cls, '--available', avail, '--json', '--root', withRoles]);
      const b = run(['resolve', '--class', cls, '--available', avail, '--json', '--root', without]);
      assert.equal(a.status, b.status, `${cls}/${avail}: status`);
      assert.equal(a.stdout, b.stdout, `${cls}/${avail}: saída`);
    }
  }
});

test('B3: na política real cada classe continua resolvendo para o primary declarado', () => {
  const p = realPolicyWithRoles();
  for (const cls of ['low', 'medium', 'high']) {
    const r = run(['resolve', '--class', cls, '--available', 'claude-code,codex', '--json']);
    assert.equal(r.status, 0, r.out);
    assert.equal(JSON.parse(r.stdout.trim()).selected, p.classes[cls].primary);
  }
});
