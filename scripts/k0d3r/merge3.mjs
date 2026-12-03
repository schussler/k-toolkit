// Merge de três vias por linhas (base B, local L, incoming N), sem dependências.
// Cada lado vira uma lista de trechos que substituem uma faixa da base; trechos de lados diferentes que se
// tocam ou se sobrepõem formam um conflito, a menos que os dois lados tenham produzido o mesmo texto.

/** Trechos em que `other` difere de `base`: [{ start, end, lines }], com `end` exclusivo (início == fim é inserção). */
function hunks(base, other) {
  const n = base.length;
  const m = other.length;
  // LCS por programação dinâmica; os arquivos do harness são pequenos.
  const lcs = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      lcs[i][j] = base[i] === other[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
  }
  const out = [];
  let i = 0;
  let j = 0;
  let open = null;
  const close = () => {
    if (open) out.push(open);
    open = null;
  };
  while (i < n || j < m) {
    if (i < n && j < m && base[i] === other[j]) {
      close();
      i++;
      j++;
    } else if (j < m && (i === n || lcs[i][j + 1] >= lcs[i + 1][j])) {
      open ??= { start: i, end: i, lines: [] };
      open.lines.push(other[j++]);
    } else {
      open ??= { start: i, end: i, lines: [] };
      i++;
      open.end = i;
    }
  }
  close();
  return out;
}

/** Aplica os trechos de um lado à faixa [from, to) da base. */
function applyRange(base, hs, from, to) {
  const out = [];
  let pos = from;
  for (const h of hs) {
    out.push(...base.slice(pos, h.start), ...h.lines);
    pos = h.end;
  }
  out.push(...base.slice(pos, to));
  return out;
}

const sameLines = (a, b) => a.length === b.length && a.every((l, i) => l === b[i]);

/**
 * Dois trechos de lados diferentes conflitam se as faixas se cruzam, se começam no mesmo ponto (inclusive duas
 * inserções no mesmo lugar) ou se uma inserção cai no meio da faixa do outro. Faixas que só se encostam não conflitam.
 */
function conflicts(a, b) {
  if (a.start === b.start) return true;
  if (a.start < b.end && b.start < a.end) return true;
  const insideOf = (ins, r) => ins.start === ins.end && r.start < ins.start && ins.start < r.end;
  return insideOf(a, b) || insideOf(b, a);
}

/**
 * @param {string[]} base @param {string[]} local @param {string[]} incoming
 * @returns {{ ok: boolean, lines: string[] }} com `ok` falso, `lines` traz as marcas de conflito.
 */
export function merge3(base, local, incoming) {
  // O '' final de um arquivo que termina em quebra de linha não é uma linha: sem tirá-lo, dois acréscimos ao fim do
  // arquivo ficariam separados por essa linha vazia e fundiriam sem conflito.
  if ([base, local, incoming].every((l) => l.length > 1 && l[l.length - 1] === '')) {
    const r = merge3(base.slice(0, -1), local.slice(0, -1), incoming.slice(0, -1));
    return { ok: r.ok, lines: [...r.lines, ''] };
  }
  const tagged = [
    ...hunks(base, local).map((h) => ({ ...h, side: 'local' })),
    ...hunks(base, incoming).map((h) => ({ ...h, side: 'incoming' })),
  ].sort((a, b) => a.start - b.start || a.end - b.end);

  const groups = [];
  for (const h of tagged) {
    const home = groups.findLast((g) => g.some((x) => x.side !== h.side && conflicts(x, h)));
    if (home) home.push(h);
    else groups.push([h]);
  }
  const spans = groups.map((g) => ({ g, start: Math.min(...g.map((h) => h.start)), end: Math.max(...g.map((h) => h.end)) }));
  spans.sort((a, b) => a.start - b.start || a.end - b.end);

  const out = [];
  let ok = true;
  let pos = 0;
  for (const { g, start, end } of spans) {
    out.push(...base.slice(pos, start));
    pos = end;
    const mine = g.filter((h) => h.side === 'local').sort((a, b) => a.start - b.start);
    const theirs = g.filter((h) => h.side === 'incoming').sort((a, b) => a.start - b.start);
    if (!mine.length || !theirs.length) {
      out.push(...applyRange(base, mine.length ? mine : theirs, start, end));
      continue;
    }
    const l = applyRange(base, mine, start, end);
    const n = applyRange(base, theirs, start, end);
    if (sameLines(l, n)) {
      out.push(...l);
      continue;
    }
    ok = false;
    out.push('<<<<<<< local', ...l, '||||||| base', ...base.slice(start, end), '=======', ...n, '>>>>>>> incoming');
  }
  out.push(...base.slice(pos));
  return { ok, lines: out };
}
