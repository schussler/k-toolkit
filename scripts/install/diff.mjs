// Diferença por linha que o update mostra antes de perguntar o que fazer com um item editado (spec
// docs/implemented/processo/k-toolkit-instalador.md, "update"): `-` é o que está no projeto, `+` o do pacote.
import { show } from './fsutil.mjs';

const MAX_CELLS = 4_000_000;
const CONTEXT = 2;
const MAX_LINES = 80;

/** Linhas `- `, `+ ` e `  ` (contexto) da diferença entre `atual` e `pacote`, por maior subsequência comum. */
export function lineDiff(atual, pacote) {
  const a = atual.split('\n');
  const b = pacote.split('\n');
  if (a.length * b.length > MAX_CELLS) return [`(diferença grande demais para mostrar: ${a.length} × ${b.length} linhas)`];
  const lcs = Array.from({ length: a.length + 1 }, () => new Uint32Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i -= 1) {
    for (let j = b.length - 1; j >= 0; j -= 1) {
      lcs[i][j] = a[i] === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
  }
  const ops = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) ops.push(['  ', a[i++], j++]);
    else if (j < b.length && (i === a.length || lcs[i][j + 1] >= lcs[i + 1][j])) ops.push(['+ ', b[j++]]);
    else ops.push(['- ', a[i++]]);
  }
  return compress(ops);
}

/** Só as mudanças, com duas linhas de contexto, até um limite; o resto vira uma linha de resumo. */
function compress(ops) {
  const keep = new Set();
  ops.forEach(([op], k) => {
    if (op === '  ') return;
    for (let d = -CONTEXT; d <= CONTEXT; d += 1) keep.add(k + d);
  });
  const lines = [];
  let skipped = false;
  ops.forEach(([op, text], k) => {
    if (!keep.has(k)) {
      if (!skipped) lines.push('  …');
      skipped = true;
      return;
    }
    skipped = false;
    lines.push(`${op}${show(text)}`);
  });
  if (lines.length <= MAX_LINES) return lines;
  return [...lines.slice(0, MAX_LINES), `  … mais ${lines.length - MAX_LINES} linha(s)`];
}
