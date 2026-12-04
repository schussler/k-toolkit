#!/usr/bin/env node
// Guard de PreToolUse do Codex para o shell: as mesmas quatro regras do `guard-shell` do Claude
// (scripts/harness/shell-rules.mjs), com a resposta que o Codex documenta.
// Lê o payload do hook em stdin (`tool_name` "Bash", `tool_input.command`). Comando liberado: saída 0 e stdout vazio.
// Comando barrado: saída 0 e, em stdout, `hookSpecificOutput.permissionDecision: "deny"` com a razão
// `[guard-shell:<id>] <mensagem>`. Payload ilegível, sem `tool_input.command`, com comando que não é texto, módulo de
// regras que não carrega ou regra que lança também nega (`[codex-guard] ...`): o guard nunca libera por erro. Só quando
// o Node nem chega a rodar este arquivo (Node ausente, caminho errado, tempo esgotado) quem barra é o
// `onFailure: "block"` de `.codex/hooks.json`.
// Só vê o shell: `apply_patch` e chamadas MCP escapam, como no `guard-shell`.
// Spec: docs/in-progress/processo/harness-codex-paridade.md (Fatia D).

import { readFileSync } from 'node:fs';

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

// Import dinâmico: um import estático quebrado sairia 1 antes do `main`, e a negação dependeria só do `onFailure`.
let evaluate = null;
let loadError = null;
try {
  ({ evaluate } = await import('./shell-rules.mjs'));
  if (typeof evaluate !== 'function') throw new TypeError('evaluate não é exportado');
} catch (error) {
  loadError = error;
}

/** O texto do comando, ou `{ reason }` quando o payload não permite verificar o que ia rodar. */
function readCommand(raw) {
  let payload;
  try {
    payload = JSON.parse(raw);
  } catch {
    return { reason: '[codex-guard] payload ilegível; comando bloqueado porque não pôde ser verificado' };
  }
  if (!isObject(payload) || !isObject(payload.tool_input)) {
    return { reason: '[codex-guard] payload sem tool_input; comando bloqueado porque não pôde ser verificado' };
  }
  const { command } = payload.tool_input;
  if (typeof command !== 'string' || command.trim() === '') {
    return { reason: '[codex-guard] payload sem tool_input.command em texto; comando bloqueado porque não pôde ser verificado' };
  }
  return { command };
}

function deny(reason) {
  return JSON.stringify({
    hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason },
  });
}

/** A linha de stdout do Codex para este payload, ou `null` quando o comando pode rodar. */
function decide(raw) {
  if (loadError) {
    return deny(`[codex-guard] não foi possível carregar scripts/harness/shell-rules.mjs (${loadError.code ?? loadError.name}); comando bloqueado`);
  }
  const { command, reason } = readCommand(raw);
  if (reason) return deny(reason);
  try {
    const violation = evaluate(command);
    return violation ? deny(`[guard-shell:${violation.id}] ${violation.message}`) : null;
  } catch (error) {
    return deny(`[codex-guard] falha ao avaliar o comando (${error.name}); comando bloqueado`);
  }
}

function main() {
  let raw;
  try {
    raw = readFileSync(0, 'utf8');
  } catch {
    process.stdout.write(`${deny('[codex-guard] stdin ilegível; comando bloqueado porque não pôde ser verificado')}\n`);
    return;
  }
  const answer = decide(raw);
  if (answer) process.stdout.write(`${answer}\n`);
}

main();
