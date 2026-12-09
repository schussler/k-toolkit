// Fatia P1 de docs/implemented/processo/k-toolkit-portoes-rapidos.md (regras e dia zero): critérios 1, 2, 3 e 6.
// O critério 5 (toolkit/stack/ fora do diff das fases) não é um teste daqui: depende de uma ref base que a spec
// não nomeia e de um histórico que o checkout raso do CI não tem; fica para a conferência do diff.
//
// Cada arquivo é lido no idioma dele: testing.md em inglês (vem do ECC), verification.md, test-author.md e os
// textos do dia zero em português.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const at = (...p) => path.join(ROOT, ...p);
const readRaw = (f) => readFileSync(f, 'utf8');
const readText = (f) => readRaw(f).replace(/\r\n/g, '\n');
// Os docs quebram a prosa por volta da coluna 115: uma expressão pode cruzar a linha.
const flat = (text) => text.replace(/\s+/g, ' ').trim();

const TESTING = at('toolkit', 'rules', 'testing.md');
const VERIFICATION = at('toolkit', 'rules', 'verification.md');
const TEST_AUTHOR = at('toolkit', 'agents', 'test-author.md');
const AGENTS_TEMPLATE = at('toolkit', 'templates', 'AGENTS.md');
const LIFECYCLE = at('toolkit', 'rules', 'feature-lifecycle.md');
const ROOT_AGENTS = at('AGENTS.md');

/** Corpo da seção cujo título casa `headingRe`, até o próximo título de nível igual ou maior. */
function section(file, headingRe, level) {
  const lines = readText(file).split('\n');
  const start = lines.findIndex((l) => headingRe.test(l));
  assert.ok(start >= 0, `${path.relative(ROOT, file)}: seção ${headingRe} ausente`);
  const stop = new RegExp(`^#{1,${level}} `);
  const end = lines.findIndex((l, i) => i > start && stop.test(l));
  return lines.slice(start + 1, end < 0 ? undefined : end).join('\n');
}

/** Corpo do arquivo sem o frontmatter YAML. */
function body(file) {
  const text = readText(file);
  const m = text.match(/^---\n[\s\S]*?\n---\n/);
  return m ? text.slice(m[0].length) : text;
}

/** O blockquote do gatilho da `## Stack` no template do AGENTS.md. */
function gatilho() {
  const lines = readText(AGENTS_TEMPLATE).split('\n');
  const start = lines.findIndex((l) => /^>\s*\*\*Gatilho:?\*\*/.test(l));
  assert.ok(start >= 0, 'toolkit/templates/AGENTS.md: blockquote "Gatilho" ausente');
  const out = [];
  for (let i = start; i < lines.length && lines[i].startsWith('>'); i++) out.push(lines[i].replace(/^>\s?/, ''));
  return out.join('\n');
}

/**
 * Parágrafos e itens de lista, cada um numa linha só. Um bloco é a unidade em que uma regra e o porquê dela
 * têm de aparecer juntos: o arquivo inteiro casaria palavras de regras diferentes.
 */
function blocks(text) {
  return text
    .split(/\n\s*\n/)
    .flatMap((para) => para.split(/\n(?=\s*(?:[-*]|\d+\.)\s)/))
    .map(flat)
    .filter(Boolean);
}

const blocksMatching = (text, re) => blocks(text).filter((b) => re.test(b));

// --- critério 1: testing.md, seção Isolation, em inglês ------------------------------------------------

const isolation = () => section(TESTING, /^## Isolation\s*$/, 2);

const EN = {
  ownDb: /\b(?:each|every|per)[- ](?:test[- ])?file\b[^.]*\bdatabase|\bdatabase\b[^.]*\b(?:each|every|per)[- ](?:test[- ])?file\b|per-file database|own (?:logical )?database/i,
  templateDb: /\btemplate\b/i,
  migrationsOnce: /\bmigrations?\b[^.]*\bonce\b|\bonce\b[^.]*\bmigrations?\b/i,
  globalLock: /\block\b/i,
  serverPerFile: /\b(?:server|container|instance)s?\b[^.]*\b(?:each|every|per)[- ](?:test[- ])?file\b|per-file (?:server|container|instance)/i,
  dbWhy: /\bqueue|\bseriali[sz]|one at a time|in line\b/i,
  noClockWait: /wall[- ]clock|\bsleep|fixed (?:wait|delay)|real time/i,
  clockAlternative: /(?:fake|controlled|mock\w*|virtual|injected) (?:clock|time|timer)|configurable (?:interval|delay|timeout)/i,
  clockWhy: /\bflak|intermittent|unstable|nondetermin/i,
};

test('criterio 1: testing.md (Isolation) é escrito em inglês, sem o texto da regra em português', () => {
  const hit = flat(isolation()).match(/\b(?:banco|rel[óo]gio|migra[çc][õo]es|arquivo de teste|espera)\b/i);
  assert.equal(hit, null, `trecho em português na seção Isolation: "${hit?.[0]}"`);
});

test('criterio 1: testing.md (Isolation) manda um banco próprio por arquivo de teste, criado de um banco modelo', () => {
  const text = flat(isolation());
  assert.match(text, EN.ownDb, 'não diz que cada arquivo de teste usa um banco próprio');
  assert.match(text, EN.templateDb, 'não cita o banco modelo (template)');
  assert.match(text, EN.migrationsOnce, 'não diz que as migrações são aplicadas uma vez');
});

test('criterio 1: testing.md (Isolation) proíbe a trava global sobre banco compartilhado e o servidor por arquivo', () => {
  const text = flat(isolation());
  assert.match(text, EN.globalLock, 'não proíbe a trava global');
  assert.match(text, EN.serverPerFile, 'não proíbe um servidor de banco por arquivo');
});

test('criterio 1: testing.md (Isolation) traz o porquê da regra do banco junto dela', () => {
  const withRule = blocksMatching(isolation(), EN.templateDb);
  assert.ok(withRule.length > 0, 'nenhum bloco da seção Isolation traz a regra do banco modelo');
  assert.ok(withRule.some((b) => EN.dbWhy.test(b)), 'o bloco da regra do banco não diz o porquê (a fila da trava)');
});

test('criterio 1: testing.md (Isolation) proíbe esperar tempo de relógio e dá a alternativa', () => {
  const text = flat(isolation());
  assert.match(text, EN.noClockWait, 'não fala da espera de relógio');
  assert.match(text, EN.clockAlternative, 'não dá o relógio controlado ou o intervalo configurável');
});

test('criterio 1: testing.md (Isolation) traz o porquê da regra do relógio junto dela', () => {
  const withRule = blocksMatching(isolation(), EN.noClockWait);
  assert.ok(withRule.length > 0, 'nenhum bloco da seção Isolation traz a regra do relógio');
  assert.ok(withRule.some((b) => EN.clockWhy.test(b)), 'o bloco da regra do relógio não diz o porquê (instabilidade)');
});

test('criterio 1: testing.md mantém a regra de isolamento da máquina que já existia', () => {
  assert.match(flat(isolation()), /headless or in their own window/, 'a regra anterior da seção Isolation sumiu');
});

// --- critério 1: test-author.md, corpo do agente, em português ------------------------------------------

const PT = {
  ownDb: /banco (?:l[óo]gico )?(?:pr[óo]prio|por arquivo|de cada arquivo)|banco l[óo]gico/i,
  templateDb: /banco modelo|\bTEMPLATE\b/i,
  migrationsOnce: /migra[çc][õo]es[^.]*uma vez|uma vez[^.]*migra[çc][õo]es/i,
  globalLock: /\btrava\b/i,
  serverPerFile: /(?:servidor|cont[êe]iner|container)[^.]*por arquivo/i,
  dbWhy: /\bfila\b|seriali[zs]/i,
  noClockWait: /rel[óo]gio/i,
  clockAlternative: /rel[óo]gio controlado|intervalo configur[áa]vel/i,
  clockWhy: /inst[áa]ve|intermitente|flaky/i,
};

const testAuthor = () => body(TEST_AUTHOR);

test('criterio 1: test-author.md manda um banco lógico próprio por arquivo, criado de um banco modelo', () => {
  const text = flat(testAuthor());
  assert.match(text, PT.ownDb, 'não diz que cada arquivo usa um banco lógico próprio');
  assert.match(text, PT.templateDb, 'não cita o banco modelo');
  assert.match(text, PT.migrationsOnce, 'não diz que as migrações são aplicadas uma vez');
});

test('criterio 1: test-author.md proíbe a trava global e o servidor de banco por arquivo', () => {
  const text = flat(testAuthor());
  assert.match(text, PT.globalLock, 'não proíbe a trava global');
  assert.match(text, PT.serverPerFile, 'não proíbe um servidor de banco por arquivo');
});

test('criterio 1: test-author.md traz o porquê da regra do banco junto dela', () => {
  const withRule = blocksMatching(testAuthor(), PT.templateDb);
  assert.ok(withRule.length > 0, 'nenhum bloco do agente traz a regra do banco modelo');
  assert.ok(withRule.some((b) => PT.dbWhy.test(b)), 'o bloco da regra do banco não diz o porquê (a fila da trava)');
});

test('criterio 1: test-author.md proíbe esperar tempo de relógio e dá a alternativa', () => {
  const text = flat(testAuthor());
  assert.match(text, PT.noClockWait, 'não fala da espera de relógio');
  assert.match(text, PT.clockAlternative, 'não dá o relógio controlado ou o intervalo configurável');
});

test('criterio 1: test-author.md traz o porquê da regra do relógio junto dela', () => {
  const withRule = blocksMatching(testAuthor(), PT.noClockWait);
  assert.ok(withRule.length > 0, 'nenhum bloco do agente traz a regra do relógio');
  assert.ok(withRule.some((b) => PT.clockWhy.test(b)), 'o bloco da regra do relógio não diz o porquê (instabilidade)');
});

// --- critério 2: dia zero pede a medição; a tabela nasce dizendo onde registrar a duração ---------------

const MEASURE = /\bmed(?:e|ir|i[çc][ãa]o|ida|indo)\b|dura[çc][ãa]o/i;

const DIA_ZERO = [
  ['template do AGENTS.md, gatilho da ## Stack', () => gatilho()],
  ['feature-lifecycle, seção "0. Dia zero"', () => section(LIFECYCLE, /^## 0\. Dia zero\s*$/, 2)],
];

for (const [name, text] of DIA_ZERO) {
  test(`criterio 2: ${name} pede o script de medição \`gates-time\``, () => {
    assert.match(flat(text()), /gates-time/, 'não cita o script gates-time');
  });

  test(`criterio 2: ${name} pede a medição dos portões`, () => {
    assert.match(flat(text()), MEASURE, 'não pede medir a duração dos portões');
  });
}

test('criterio 2: a tabela de portões do template diz, na coluna Observação, onde registrar a duração', () => {
  const portoes = section(AGENTS_TEMPLATE, /^## Portões de verificação\s*$/, 2);
  const hits = blocks(portoes).filter((b) => /Observa[çc][ãa]o/.test(b) && /dura[çc][ãa]o/i.test(b));
  assert.ok(hits.length > 0, 'nenhum trecho da seção liga a coluna Observação à duração medida');
});

test('criterio 2: a tabela do template mantém as quatro colunas, Observação incluída', () => {
  assert.ok(
    readRaw(AGENTS_TEMPLATE).includes('| Portão | Comando | Quando | Observação |'),
    'o cabeçalho da tabela de portões mudou',
  );
});

// --- critério 3: verification.md, orçamento, instável e carga da máquina --------------------------------

const verification = () => readText(VERIFICATION);

test('criterio 3: verification.md põe o limite de 3 min no portão "na iteração"', () => {
  const hits = blocksMatching(verification(), /\b3\s*min/);
  assert.ok(hits.length > 0, 'não cita o limite de 3 min');
  assert.ok(hits.some((b) => /na itera[çc][ãa]o/.test(b)), 'o limite de 3 min não está ligado ao portão "na iteração"');
});

test('criterio 3: verification.md manda o portão que estoura os 3 min para o backlog, com a medição', () => {
  const hits = blocksMatching(verification(), /\b3\s*min/);
  assert.ok(hits.some((b) => /backlog/i.test(b)), 'o estouro dos 3 min não vira item do backlog');
  assert.ok(hits.some((b) => MEASURE.test(b)), 'o item do backlog não leva a medição');
});

const instavel = () => blocksMatching(verification(), /inst[áa]ve|quarentena/i).join(' ');

test('criterio 3: verification.md traz a regra do instável', () => {
  assert.match(instavel(), /inst[áa]ve/i, 'não há regra do teste instável');
});

test('criterio 3: no instável, repete só a suíte que falhou', () => {
  assert.match(instavel(), /su[íi]te/i, 'a regra do instável não fala da suíte');
  assert.match(instavel(), /\b(?:s[óo]|apenas|somente)\b[^.]*su[íi]te|su[íi]te que falhou/i, 'não limita a repetição à suíte que falhou');
});

test('criterio 3: no instável, a evidência vai no commit e uma linha vai no backlog', () => {
  const text = instavel();
  assert.match(text, /evid[êe]ncia/i, 'não pede a evidência');
  assert.match(text, /\bcommit\b/i, 'não põe a evidência no commit');
  assert.match(text, /backlog/i, 'não abre linha no backlog');
});

test('criterio 3: duas instabilidades na mesma suíte viram tarefa', () => {
  const text = instavel();
  assert.match(text, /\bduas\b|\b2\b/i, 'não fala das duas instabilidades');
  assert.match(text, /\btarefa\b/i, 'não diz que viram tarefa');
});

test('criterio 3: a quarentena é explícita, com dono e prazo', () => {
  const text = instavel();
  assert.match(text, /quarentena/i, 'não fala da quarentena');
  assert.match(text, /\bdono\b/i, 'a quarentena não tem dono');
  assert.match(text, /\bprazo\b/i, 'a quarentena não tem prazo');
});

test('criterio 3: verification.md diz a CPU e a memória recomendadas para o Docker local', () => {
  const docker = blocksMatching(verification(), /Docker/).join(' ');
  assert.match(docker, /Docker/, 'não fala do Docker local');
  assert.match(docker, /\bCPUs?\b/, 'não diz a CPU recomendada');
  assert.match(docker, /mem[óo]ria|\bGB\b/i, 'não diz a memória recomendada');
});

test('criterio 3: verification.md manda conferir outros contêineres de pé antes de culpar o código', () => {
  const hits = blocksMatching(verification(), /cont[êe]iner|container/i);
  assert.ok(hits.length > 0, 'não fala de contêineres');
  assert.ok(hits.some((b) => /outros?|de p[ée]|rodando|ativos?/i.test(b)), 'não manda conferir os outros contêineres');
  assert.ok(hits.some((b) => /c[óo]digo/i.test(b)), 'não diz que é antes de culpar o código');
});

// --- critério 6: a cadência continua "antes de qualquer commit, todos" ---------------------------------

// Trechos crus de hoje: a P1 edita estes arquivos em outros lugares, então a comparação é do trecho, não do
// arquivo, e sem normalizar espaço nem quebra de linha.
const CADENCE_TEXTS = [
  [VERIFICATION, '**Na iteração, só os rápidos; antes do commit, todos.** A coluna "Quando" da tabela separa os portões que\n'
    + 'rodam a cada ajuste ("na iteração") dos que demoram e rodam só antes do commit ("antes do commit"). Ela não\n'
    + 'muda a regra acima: o comando que commita roda todos os portões, os dois grupos.'],
  [AGENTS_TEMPLATE, '- **Quando rodar.** Enquanto itera, só os portões "na iteração"; antes de qualquer commit, **todos**.'],
  [AGENTS_TEMPLATE, '- **Commit só com todos os portões verdes**, condicionado ao código de saída de cada um.'],
  [ROOT_AGENTS, '- **Quando rodar.** Enquanto itera numa mudança, rode só os portões "na iteração", que são rápidos. Antes de\n'
    + '  qualquer commit, rode **todos**, os "antes do commit" também.'],
];

for (const [file, snippet] of CADENCE_TEXTS) {
  test(`criterio 6: ${path.relative(ROOT, file)} mantém, byte a byte, a regra de cadência "${snippet.slice(0, 40)}..."`, () => {
    assert.ok(readRaw(file).includes(snippet), 'o texto da regra de cadência mudou');
  });
}

/** Valores da coluna Quando da tabela de portões. */
function quandoValues(file) {
  const portoes = section(file, /^## Portões de verificação\s*$/, 2);
  const rows = portoes.split('\n').filter((l) => /^\|/.test(l)).map((l) => l.split('|').slice(1, -1).map((c) => c.trim()));
  const header = rows[0];
  const col = header.indexOf('Quando');
  assert.ok(col >= 0, `${path.relative(ROOT, file)}: tabela sem a coluna Quando`);
  return rows.slice(2).map((r) => r[col]).filter(Boolean);
}

for (const file of [AGENTS_TEMPLATE, ROOT_AGENTS]) {
  test(`criterio 6: a coluna Quando de ${path.relative(ROOT, file)} só tem "na iteração" e "antes do commit"`, () => {
    const extra = quandoValues(file).filter((v) => v !== 'na iteração' && v !== 'antes do commit');
    assert.deepEqual(extra, []);
  });
}

test('criterio 6: nenhuma regra nem o template cria o nível "antes da entrega" nem os três níveis', () => {
  const files = [VERIFICATION, TESTING, LIFECYCLE, AGENTS_TEMPLATE, ROOT_AGENTS, TEST_AUTHOR];
  const hits = files
    .map((f) => [path.relative(ROOT, f), flat(readText(f)).match(/"antes da entrega"|três níveis/i)?.[0]])
    .filter(([, m]) => m);
  assert.deepEqual(hits, []);
});
