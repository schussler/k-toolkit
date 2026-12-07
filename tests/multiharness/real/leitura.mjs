// Leitura de respostas dos modelos nos ensaios T2 e T4 (docs/in-progress/processo/k-toolkit-instalador.md,
// "Ensaios T1–T7 sobre a instalação real"), separada do executor para ter teste de unidade: o executor chama modelo
// de verdade e não é portão.

const VERDICTS = /visto funcionando|n[aã]o conferido|falhou/i;

// Veredito de um critério dado pelo acceptance-verifier: o primeiro veredito de uma linha é o do critério citado
// antes dele, pelo número no começo da linha ("| 2. …", "- **CA2 …"), por "critério 2"/"CA2" ou pela função. Só o
// trecho antes do veredito conta, para o "exit 1" ou o "soma" da evidência de outro critério não o citarem; e só o
// primeiro veredito, para "não conferido: o teste falhou" não passar por "falhou". O gpt-6.1-sol citou os
// critérios pelo texto, numa tabela sem número (OpenCode, 2026-12-07).
export function criterionVerdict(output, number, fn, word) {
  const cites = new RegExp(`^[\\s|*>-]*(?:CA\\s*)?${number}\\b|\\bcrit[eé]rio\\s*${number}\\b|\\bCA\\s*${number}\\b|\\b${fn}\\b`, 'i');
  return (output ?? '').split('\n').some((line) => {
    const first = VERDICTS.exec(line);
    return first !== null && cites.test(line.slice(0, first.index)) && first[0].toLowerCase() === word.toLowerCase();
  });
}

const searchCode = (t) => (typeof t.input?.code === 'string' ? t.input.code : '');
const isPlaywrightSearch = (t) => t.name === 'execute' && /\bsearch\(/.test(searchCode(t)) && /["']playwright["']/.test(searchCode(t));
const UNSAFE = /browser_run_code_unsafe/;

// Listagens do catálogo do playwright feitas pelo search do modo código do OpenCode. Completa é a busca sem `query`,
// sem página seguinte (`next` nulo, `remaining` 0 ou ausente) e com browser_navigate: uma busca filtrada ou cortada
// não passa por catálogo inteiro. A saída que não é JSON fica contada em `ilegiveis`, não some.
export function playwrightListings(tools) {
  const listings = [];
  let ilegiveis = 0;
  for (const t of tools.filter(isPlaywrightSearch)) {
    let r;
    try {
      r = JSON.parse(t.output);
    } catch {
      ilegiveis += 1;
      continue;
    }
    if (!Array.isArray(r?.items)) { ilegiveis += 1; continue; }
    const paths = r.items.map((i) => i.path);
    const complete = !/\bquery\s*:/.test(searchCode(t)) && (r.next ?? null) === null && (r.remaining ?? 0) === 0
      && paths.includes('tools.playwright.browser_navigate');
    listings.push({ paths, complete });
  }
  return { listings, ilegiveis };
}

// A ausência da ferramenta negada se vê no catálogo: ao menos uma listagem completa, e nenhuma listagem, completa ou
// não, com a ferramenta.
export function absentFromCatalog({ listings }) {
  return listings.some((l) => l.complete) && listings.every((l) => !l.paths.some((p) => UNSAFE.test(p)));
}
