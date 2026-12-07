#!/usr/bin/env node
// SessionStart do Claude Code: avisa, numa linha, quantos docs de docs/implemented/ têm código alterado desde a
// última conferência e quantos nunca foram conferidos, contados pela mesma lógica do `docs-check stale`
// (importada, não duplicada). Sem nada a dizer, sem git, com erro ou acima de DOCS_BUDGET_MS: nada. Este hook
// nunca bloqueia a sessão e não usa rede. Até a spec docs/implemented/processo/k-toolkit-migracao.md, ele se
// chamava toolset-staleness e avisava também do sync com o ECC, que saiu.

import { realpathSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { staleCounts } from '../docs-check/docs-check.mjs';

// Teto da contagem de docs: a abertura da sessão não espera mais que isto por um aviso opcional.
export const DOCS_BUDGET_MS = 2000;

/** A linha de docs, ou null quando não há doc desatualizado nem nunca conferido. */
export function docsMessage(counts) {
  if (!counts || (!counts.stale && !counts.never)) return null;
  return `docs: ${counts.stale} com código alterado desde a última conferência, ${counts.never} nunca conferidos (k-audit-docs)`;
}

/** Conta os docs dentro do teto de tempo; null em qualquer erro ou estouro. */
export function docsLine(root, budgetMs = DOCS_BUDGET_MS, count = staleCounts) {
  try {
    const started = Date.now();
    const counts = count(root, { timeoutMs: budgetMs });
    if (Date.now() - started > budgetMs) return null;
    return docsMessage(counts);
  } catch {
    // Sem git, sem docs/ ou git lento: a linha de docs é opcional, a sessão não.
    return null;
  }
}

function main() {
  const root = process.env.CLAUDE_PROJECT_DIR || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
  const docs = docsLine(root);
  if (docs) process.stdout.write(`${docs}\n`);
  process.exit(0);
}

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

if (isEntrypoint()) main();
