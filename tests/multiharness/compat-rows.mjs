// Leitura crua de toolkit/compatibility.md e do README.md para os critérios 7 e 8 de
// docs/implemented/processo/k-toolkit-instalador.md. Cada campo é lido na própria coluna, achada pelo cabeçalho:
// "Context7 4.9.6" na evidência não é versão de harness, e "Contador do spike" na evidência não é marca spike.

export const RESULTS = ['passou', 'falhou', 'não testado'];
export const HARNESSES = ['Claude Code', 'OpenCode'];
export const TRIALS = ['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

const cells = (line) => line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
const isSeparator = (r) => r.every((c) => /^:?-{3,}:?$/.test(c));

// A primeira tabela do arquivo cujo cabeçalho tem "Ensaio" e "Resultado".
export function parseTable(markdown) {
  const lines = markdown.split('\n');
  const start = lines.findIndex((l) => {
    if (!l.trim().startsWith('|')) return false;
    const h = cells(l).map((c) => c.toLowerCase());
    return h.includes('ensaio') && h.includes('resultado');
  });
  if (start < 0) return { header: [], rows: [] };
  const header = cells(lines[start]).map((c) => c.toLowerCase());
  const rows = [];
  for (const l of lines.slice(start + 1)) {
    if (!l.trim().startsWith('|')) break;
    const r = cells(l);
    if (isSeparator(r)) continue;
    rows.push(Object.fromEntries(header.map((h, i) => [h, r[i] ?? ''])));
  }
  return { header, rows };
}

export const isSpike = (row) => /\bspike\b/i.test(row.resultado ?? '');

// Linhas sem a marca spike de um ensaio e de um harness.
export function realRows(rows, trial, harness) {
  return rows.filter((r) => new RegExp(`^${trial}\\b`).test(r.ensaio ?? '')
    && (r.harness ?? '').includes(harness) && !isSpike(r));
}

// Harness com linha sem spike para cada ensaio T1–T7 e cuja linha mais recente (a última na tabela) de cada um
// tem resultado "passou": uma repetição que passou supera a falha anterior, sem apagar a linha dela.
export function allPassed(rows, harness) {
  return TRIALS.every((t) => realRows(rows, t, harness).at(-1)?.resultado.startsWith('passou') ?? false);
}

// Frases do README que anunciam suporte a um harness: a frase cita o harness e uma forma de "suporte" (suporte,
// suporta, suportado, supported), sem negação nem estado parcial (não, sem, nenhum, limited, limitado,
// blocked, bloqueado). Linhas quebradas no meio da frase são juntadas; itens de lista, títulos e linhas de
// tabela são frases próprias.
export function supportClaims(markdown, harness) {
  const sentences = [];
  for (const block of markdown.split(/\n\s*\n/)) {
    const units = [];
    for (const line of block.split('\n')) {
      if (/^\s*([-*|#>]|\d+\.)/.test(line) || units.length === 0) units.push(line.trim());
      else units[units.length - 1] += ` ${line.trim()}`;
    }
    for (const u of units) sentences.push(...u.split(/(?<=[.!?;])\s+/));
  }
  const support = /\bsuport(e|es|a|am|ado|ados|ada|adas)\b|\bsupported\b/i;
  const negation = /(^|[^\p{L}])(não|sem|nenhum|nenhuma|limited|limitado|limitada|blocked|bloqueado|bloqueada)(?![\p{L}])/iu;
  return sentences.filter((s) => s.includes(harness) && support.test(s) && !negation.test(s));
}
