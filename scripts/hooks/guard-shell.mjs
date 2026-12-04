#!/usr/bin/env node
// PreToolUse guard do Claude Code para o shell.
//
// Lê o payload do hook em stdin e bloqueia (exit 2) os casos que causam dano ou falso verde. As regras (portão com
// pipe, destrutivo, `--no-verify`, branch protegida) ficam em `scripts/harness/shell-rules.mjs`, que o `codex-guard`
// do Codex também usa.
//
// Sem Node no PATH, o comando registrado em `.claude/settings.json` sai com 2 e uma mensagem: o hook nunca libera em
// silêncio. O mesmo vale se o `shell-rules.mjs` não carregar: um import estático quebrado sairia 1, que o Claude Code
// trata como erro que não bloqueia, e o guard falharia aberto.

import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Os dois lados passam pelo caminho real: chamado por um caminho com link simbólico (um worktree, `/tmp` no
// macOS), `import.meta.url` já vem resolvido e `process.argv[1]` não, e a comparação crua saía com 0 sem rodar.
function isEntrypoint() {
  if (!process.argv[1]) return false;
  let self;
  try {
    self = realpathSync(fileURLToPath(import.meta.url));
  } catch {
    // O próprio arquivo ilegível: roda, porque não rodar é o lado que deixa um portão verde ou um hook aberto.
    return true;
  }
  try {
    return realpathSync(process.argv[1]) === self;
  } catch {
    // A linha de comando não aponta para um arquivo (`node -e`, `node -`, um glob no `--test`): quem rodou como
    // programa foi outro, e este módulo só foi importado.
    return false;
  }
}

let shared;
try {
  shared = await import('../harness/shell-rules.mjs');
  // Um pacote atualizado pode trocar o módulo sem trocar este arquivo: sem as funções, é falha de carga, não liberação.
  for (const name of ['stripQuoted', 'extractCommand', 'evaluate']) {
    if (typeof shared[name] !== 'function') throw new TypeError(`${name} não é exportado`);
  }
} catch (error) {
  if (!isEntrypoint()) throw error;
  process.stderr.write(`[guard-shell] não foi possível carregar scripts/harness/shell-rules.mjs (${error.code ?? error.name}); comando bloqueado\n`);
  process.exit(2);
}

export const { stripQuoted, extractCommand, evaluate } = shared;

function main() {
  let payload;
  try {
    payload = JSON.parse(readFileSync(0, 'utf8') || '{}');
  } catch {
    // Payload ilegível não deve derrubar a sessão: passa, mas deixa o motivo no stderr.
    process.stderr.write('[guard-shell] payload ilegível; comando não verificado\n');
    process.exit(0);
  }
  let violation;
  try {
    violation = evaluate(extractCommand(payload));
  } catch (error) {
    // Exceção numa regra sairia 1, que o Claude Code não trata como bloqueio.
    process.stderr.write(`[guard-shell] falha ao avaliar o comando (${error.name}); comando bloqueado\n`);
    process.exit(2);
  }
  if (!violation) process.exit(0);
  process.stderr.write(`[guard-shell:${violation.id}] ${violation.message}\n`);
  process.exit(2);
}

if (isEntrypoint()) main();
