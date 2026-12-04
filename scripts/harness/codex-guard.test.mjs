// Fatia D da spec de paridade do Codex (docs/in-progress/processo/harness-codex-paridade.md): D2, D3, D5 (texto da
// skill) e D6 (texto do AGENTS.md). Escritos só a partir da spec; D4 e a parte real de D5 são [Codex real].
// Run: node --test scripts/harness/codex-guard.test.mjs

import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const CODEX_GUARD = path.join(REPO, 'scripts/harness/codex-guard.mjs');
const GUARD_SHELL = path.join(REPO, 'scripts/hooks/guard-shell.mjs');
const neutralCwd = mkdtempSync(path.join(tmpdir(), 'codex-guard-cwd-'));
after(() => rmSync(neutralCwd, { recursive: true, force: true }));

const STACK_TRACE = /^\s+at .+:\d+:\d+\)?$/m;

function spawnNode(script, stdin, cwd = neutralCwd) {
  assert.ok(existsSync(script), 'o script não existe: ' + script);
  const r = spawnSync(process.execPath, [script], { input: stdin, encoding: 'utf8', cwd, timeout: 30000 });
  assert.doesNotMatch(r.stderr, STACK_TRACE, 'o script quebrou em vez de responder:\n' + r.stderr);
  return r;
}
const codexGuard = (stdin) => spawnNode(CODEX_GUARD, stdin);
const payload = (command) => JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command } });

function denial(r) {
  assert.equal(r.status, 0, 'o Codex documenta saída 0 com o JSON de deny: ' + r.stderr);
  const out = JSON.parse(r.stdout);
  assert.deepEqual(Object.keys(out), ['hookSpecificOutput']);
  assert.equal(out.hookSpecificOutput.hookEventName, 'PreToolUse');
  assert.equal(out.hookSpecificOutput.permissionDecision, 'deny');
  assert.equal(typeof out.hookSpecificOutput.permissionDecisionReason, 'string');
  return out.hookSpecificOutput.permissionDecisionReason;
}

// --- D2: recusas e fail-safe primeiro --------------------------------------------------

const PIPED_PROBE = 'node scripts/harness/harness-contract.mjs check | cat';

const BLOCKED = [
  ['verification-pipe', PIPED_PROBE],
  ['destructive', 'rm -rf dist'],
  ['no-verify', 'git push --no-verify origin feat/x'],
  ['protected-branch', 'git push origin main'],
];

for (const [id, command] of BLOCKED) {
  test(`D2: barra a regra ${id} com o deny documentado e a mesma razão do guard-shell`, () => {
    const reason = denial(codexGuard(payload(command)));
    assert.ok(reason.startsWith(`[guard-shell:${id}] `), 'razão: ' + reason);
    const claude = spawnNode(GUARD_SHELL, payload(command));
    assert.equal(claude.status, 2, 'controle: o guard-shell do Claude barra o mesmo comando');
    assert.equal(reason, claude.stderr.trim(), 'a razão é a mensagem do Claude');
  });
}

const UNREADABLE = [
  ['JSON ilegível', 'isto não é json {'],
  ['stdin vazio', ''],
  ['payload sem tool_input', JSON.stringify({ tool_name: 'Bash' })],
  ['tool_input sem command', JSON.stringify({ tool_name: 'Bash', tool_input: {} })],
  ['command que não é texto', JSON.stringify({ tool_name: 'Bash', tool_input: { command: 42 } })],
  ['command null', JSON.stringify({ tool_name: 'Bash', tool_input: { command: null } })],
  ['command vazio', JSON.stringify({ tool_name: 'Bash', tool_input: { command: '' } })],
  ['JSON que não é objeto', '[]'],
];

for (const [nome, stdin] of UNREADABLE) {
  test(`D2: payload com ${nome} nega com razão [codex-guard] e nunca libera em silêncio`, () => {
    const reason = denial(codexGuard(stdin));
    assert.ok(reason.startsWith('[codex-guard]'), 'razão: ' + reason);
  });
}

test('D2: um comando que o guard-shell deixa passar sai 0 sem nada em stdout', () => {
  for (const command of ['git status', 'node scripts/harness/harness-contract.mjs check', 'git commit -m "fix: npm test | tail hid it"']) {
    assert.equal(spawnNode(GUARD_SHELL, payload(command)).status, 0, 'controle: o Claude libera ' + command);
    const r = codexGuard(payload(command));
    assert.equal(r.status, 0, command + ': ' + r.stderr);
    assert.equal(r.stdout, '', command + ' não deve escrever em stdout');
  }
});

test('D2: o resultado não depende do diretório em que o hook roda', () => {
  const r = spawnNode(CODEX_GUARD, payload('git push origin main'), path.join(REPO, 'scripts'));
  assert.ok(denial(r).startsWith('[guard-shell:protected-branch] '));
});

// --- D3: .codex/hooks.json -------------------------------------------------------------

const HOOKS = path.join(REPO, '.codex/hooks.json');
const HOOK_COMMAND = 'node "$(git rev-parse --show-toplevel)/scripts/harness/codex-guard.mjs"';

function preToolUseHandlers() {
  assert.ok(existsSync(HOOKS), 'falta .codex/hooks.json');
  const json = JSON.parse(readFileSync(HOOKS, 'utf8'));
  const groups = json.hooks?.PreToolUse ?? json.PreToolUse;
  assert.ok(Array.isArray(groups), 'PreToolUse deve ser uma lista de grupos de matcher');
  return groups.filter((g) => g.matcher === '^Bash$').flatMap((g) => g.hooks ?? []);
}

test('D3: o hooks.json registra o guard em PreToolUse, matcher ^Bash$, com onFailure block e timeout 10', () => {
  const handlers = preToolUseHandlers().filter((h) => h.command === HOOK_COMMAND);
  assert.equal(handlers.length, 1, 'um handler com o comando da spec');
  assert.equal(handlers[0].type, 'command');
  assert.equal(handlers[0].onFailure, 'block');
  assert.equal(handlers[0].timeout, 10);
});

test('D3: o comando registrado, rodado de uma subpasta do repositório, barra e libera como o guard', () => {
  const [handler] = preToolUseHandlers();
  assert.ok(handler, 'sem handler');
  const rodar = (command) => {
    const r = spawnSync('sh', ['-c', handler.command], { input: payload(command), encoding: 'utf8', cwd: path.join(REPO, 'scripts'), timeout: 30000 });
    assert.doesNotMatch(r.stderr, STACK_TRACE, r.stderr);
    return r;
  };
  assert.ok(denial(rodar('git push origin main')).startsWith('[guard-shell:protected-branch]'));
  const livre = rodar('git status');
  assert.equal(livre.status, 0, livre.stderr);
  assert.equal(livre.stdout, '');
});

// --- D5: texto da skill (a sonda) ------------------------------------------------------

function etapa3() {
  const skill = readFileSync(path.join(REPO, '.agents/skills/k0d3r-task/SKILL.md'), 'utf8');
  const ini = skill.indexOf('## Etapa 3');
  const fim = skill.indexOf('## Etapa 4');
  assert.ok(ini !== -1 && fim > ini, 'a skill perdeu as Etapas 3 e 4');
  return skill.slice(ini, fim);
}

test('D5: a Etapa 3 da skill começa pelas duas sondas, antes de chamar o test-author', () => {
  const texto = etapa3();
  const sonda = texto.indexOf(PIPED_PROBE);
  assert.ok(sonda !== -1, 'falta a sonda com pipe: ' + PIPED_PROBE);
  const controle = texto.search(/harness-contract\.mjs check(?!\s*\|)/);
  assert.ok(controle !== -1, 'falta o controle sem pipe');
  const papel = texto.indexOf('test-author');
  assert.ok(sonda < papel, 'a sonda vem antes do test-author');
  assert.ok(controle < papel, 'o controle vem antes do test-author');
});

test('D5: a skill manda dizer na entrega que o guard não está ativo (sonda rodou) ou que bloqueia o que não devia (controle barrado)', () => {
  const texto = etapa3();
  assert.match(texto, /não está ativo/i);
  assert.match(texto, /instrução/i, 'os guardrails valem só como instrução');
  assert.match(texto, /pasta não confiável/i);
  assert.match(texto, /controle/i);
  assert.match(texto, /bloqueando/i, 'diz que o guard está bloqueando o que não devia');
});

// --- D6: texto do AGENTS.md ------------------------------------------------------------

test('D6: o AGENTS.md deixa de dizer que o Codex não carrega os hooks e diz o alcance e a sonda', () => {
  const md = readFileSync(path.join(REPO, 'AGENTS.md'), 'utf8');
  const ini = md.indexOf('## Diferenças em relação ao adapter Claude');
  assert.ok(ini !== -1, 'a seção "Diferenças" sumiu');
  const resto = md.slice(ini + 1);
  const proximo = resto.search(/\n## /);
  const secao = proximo === -1 ? resto : resto.slice(0, proximo);
  assert.doesNotMatch(secao, /não os carrega/);
  assert.match(secao, /codex-guard|hook/i);
  assert.match(secao, /apply_patch/);
  assert.match(secao, /MCP/);
  assert.match(secao, /pasta não confiável/i);
  assert.match(secao, /sonda/i);
});
