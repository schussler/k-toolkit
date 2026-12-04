// Casos de borda decididos na revisão da spec de paridade do Codex (docs/in-progress/processo/harness-codex-paridade.md):
// os guards falham fechado (módulo de regras que carrega mas não avalia) e o `codex-roles` não segue link simbólico nem
// aceita chave de papel fora da lista no modo parcial. Run: node --test scripts/harness/codex-hardening.test.mjs

import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..', '..');
const ROLES = ['test-author', 'acceptance-verifier'];

const roots = [];
after(() => { for (const r of roots) rmSync(r, { recursive: true, force: true }); });
const tmp = (prefix) => {
  const dir = mkdtempSync(path.join(tmpdir(), prefix));
  roots.push(dir);
  return dir;
};
const put = (root, rel, content) => {
  mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
  writeFileSync(path.join(root, rel), content);
};
const read = (root, rel) => readFileSync(path.join(root, rel), 'utf8');
const payload = (command) => JSON.stringify({ tool_name: 'Bash', tool_input: { command } });

// Árvore mínima com os dois guards e um `shell-rules.mjs` escolhido pelo teste.
function guardTree(rulesSource) {
  const root = tmp('guard-tree-');
  copyFileSync(path.join(REPO, 'scripts/hooks/guard-shell.mjs'), (mkdirSync(path.join(root, 'scripts/hooks'), { recursive: true }), path.join(root, 'scripts/hooks/guard-shell.mjs')));
  mkdirSync(path.join(root, 'scripts/harness'), { recursive: true });
  copyFileSync(path.join(REPO, 'scripts/harness/codex-guard.mjs'), path.join(root, 'scripts/harness/codex-guard.mjs'));
  if (rulesSource !== null) writeFileSync(path.join(root, 'scripts/harness/shell-rules.mjs'), rulesSource);
  return root;
}
const runNode = (root, script, input) => spawnSync(process.execPath, [path.join(root, script)], { input, encoding: 'utf8', timeout: 20000 });

const BROKEN_RULES = {
  'sem o evaluate exportado': 'export const stripQuoted = (s) => s;\nexport const extractCommand = () => "x";\n',
  'com um evaluate que lança': 'export const stripQuoted = (s) => s;\nexport const extractCommand = () => "x";\nexport const evaluate = () => { throw new Error("boom"); };\n',
};

for (const [label, source] of Object.entries(BROKEN_RULES)) {
  test(`guard-shell ${label} sai 2 e não libera o comando`, () => {
    const r = runNode(guardTree(source), 'scripts/hooks/guard-shell.mjs', payload('ls'));
    assert.equal(r.status, 2, `stdout=${r.stdout} stderr=${r.stderr}`);
    assert.match(r.stderr, /\[guard-shell\]/);
  });

  test(`codex-guard ${label} nega em vez de liberar`, () => {
    const r = runNode(guardTree(source), 'scripts/harness/codex-guard.mjs', payload('ls'));
    assert.equal(r.status, 0, r.stderr);
    const out = JSON.parse(r.stdout);
    assert.equal(out.hookSpecificOutput.permissionDecision, 'deny');
    assert.match(out.hookSpecificOutput.permissionDecisionReason, /\[codex-guard\]/);
  });
}

test('codex-guard sem o shell-rules.mjs nega em vez de sair 1 sem resposta', () => {
  const r = runNode(guardTree(null), 'scripts/harness/codex-guard.mjs', payload('ls'));
  assert.equal(r.status, 0, r.stderr);
  assert.equal(JSON.parse(r.stdout).hookSpecificOutput.permissionDecision, 'deny');
});

// --- codex-roles -------------------------------------------------------------------------------------

function rolesRoot({ agents = true } = {}) {
  const root = tmp('codex-hard-');
  for (const f of ['harness/routing/policy.json', 'harness/core/contract.json', '.claude/model-routing.json']) put(root, f, read(REPO, f));
  for (const r of ROLES) {
    if (agents) put(root, `.claude/agents/${r}.md`, read(REPO, `.claude/agents/${r}.md`));
    put(root, `.codex/agents/${r}.toml`, read(REPO, `.codex/agents/${r}.toml`));
  }
  return root;
}
const roles = (root, command) => {
  const r = spawnSync(process.execPath, [path.join(REPO, 'scripts/harness/codex-roles.mjs'), command], { cwd: root, encoding: 'utf8', timeout: 20000 });
  assert.doesNotMatch(r.stderr, /^\s+at .+:\d+:\d+\)?$/m, r.stderr);
  return { status: r.status, out: r.stdout + r.stderr };
};

test('codex-roles apply recusa um .codex/agents que é link simbólico e não grava fora da raiz', () => {
  const root = rolesRoot();
  const outside = tmp('codex-outside-');
  rmSync(path.join(root, '.codex/agents'), { recursive: true });
  symlinkSync(outside, path.join(root, '.codex/agents'), 'dir');
  const r = roles(root, 'apply');
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /link simbólico/);
  assert.equal(existsSync(path.join(outside, 'test-author.toml')), false, 'gravou através do link');
});

test('codex-roles check recusa um .codex que é link simbólico', () => {
  const root = rolesRoot();
  const outside = tmp('codex-outside-');
  mkdirSync(path.join(outside, 'agents'));
  for (const r of ROLES) writeFileSync(path.join(outside, 'agents', `${r}.toml`), read(root, `.codex/agents/${r}.toml`));
  rmSync(path.join(root, '.codex'), { recursive: true });
  symlinkSync(outside, path.join(root, '.codex'), 'dir');
  assert.equal(roles(root, 'check').status, 1);
});

for (const [label, extra] of [
  ['sandbox_mode', 'sandbox_mode = "danger-full-access"\n'],
  ['model entre aspas', '"model" = "gpt-x"\n'],
  ['model com ponto na chave', 'model.x = "gpt-x"\n'],
]) {
  test(`codex-roles check sem .claude/agents/ recusa a chave extra (${label})`, () => {
    const root = rolesRoot({ agents: false });
    const f = '.codex/agents/test-author.toml';
    const toml = read(root, f);
    put(root, f, toml.replace("developer_instructions = '''", `${extra}developer_instructions = '''`));
    const r = roles(root, 'check');
    assert.equal(r.status, 1, r.out);
    assert.match(r.out, /test-author\.toml/);
  });
}

test('codex-roles check sem .claude/agents/ não toma uma chave dentro do corpo por chave do papel', () => {
  const root = rolesRoot({ agents: false });
  const f = '.codex/agents/test-author.toml';
  put(root, f, read(root, f).replace('\n# Verificador', '\n# Verificador').replace("developer_instructions = '''\n", "developer_instructions = '''\nsandbox_mode = \"x\"\nmodel = \"y\"\n"));
  assert.equal(roles(root, 'check').status, 0, 'o texto do corpo não é chave de nível superior');
});

test('codex-roles recusa uma description em bloco YAML ou entre aspas, sem gerar texto errado', () => {
  for (const value of ['>', '|', '"entre aspas"']) {
    const root = rolesRoot();
    const f = '.claude/agents/test-author.md';
    put(root, f, read(root, f).replace(/^description:.*$/m, `description: ${value}`));
    const r = roles(root, 'apply');
    assert.equal(r.status, 1, `${value}: ${r.out}`);
    assert.match(r.out, /description/);
  }
});

test('codex-roles check acumula o problema de cada papel em vez de parar no primeiro', () => {
  const root = rolesRoot();
  for (const r of ROLES) put(root, `.claude/agents/${r}.md`, read(root, `.claude/agents/${r}.md`).replace(/^description:.*$/m, 'description: >'));
  const out = roles(root, 'check');
  assert.equal(out.status, 1);
  for (const r of ROLES) assert.ok(out.out.includes(`${r}.md`), `falta o problema de ${r}:\n${out.out}`);
});
