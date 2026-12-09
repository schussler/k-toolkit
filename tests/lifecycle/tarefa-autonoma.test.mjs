// Fatia C de docs/in-progress/processo/k-toolkit-discover.md: tarefa-autonoma.md reconciliado (critérios 12 e 13).
// A estratégia da spec deixa a reconciliação para a leitura do acceptance-verifier; aqui fica só o piso que vale
// em qualquer leitura: a descoberta na seção 2, a linha do backlog fora, e o que não pode ser reescrito nem fundido.
// A base das linhas preservadas é um retrato em fixtures/tarefa-autonoma-base.json (tirado do commit anterior à
// fatia, campo `origem`), e não um `git show`, para não depender de o objeto existir num clone raso. O retrato
// guarda o sha256 de cada linha crua, e não o texto: uma cópia do texto sob tests/ cai na busca pelo comando
// antigo de tests/migracao/saidas.test.mjs. Para ver a linha que faltou: `git show <origem>`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const DOC = path.join(ROOT, 'docs', 'implemented', 'processo', 'tarefa-autonoma.md');
const BACKLOG = path.join(ROOT, 'docs', 'planned', 'backlog.md');
const BASE = JSON.parse(readFileSync(path.join(HERE, 'fixtures', 'tarefa-autonoma-base.json'), 'utf8'));

const BACKLOG_ITEM = '`tarefa-autonoma.md` ainda descreve partes do fluxo anterior';
const PARALLEL_SENTENCE = '**`acceptance-verifier`** — depois dos portões verdes, em paralelo com os reviewers.';

function docLines() {
  assert.ok(existsSync(DOC), 'docs/implemented/processo/tarefa-autonoma.md não existe');
  return readFileSync(DOC, 'utf8').split('\n');
}

/** As linhas de um título (`## ` ou `### `) até o próximo título do mesmo nível ou acima. */
function sectionLines(lines, heading) {
  const level = heading.match(/^#+/)[0].length;
  const start = lines.findIndex((l) => l === heading);
  if (start < 0) return null;
  const end = lines.findIndex((l, i) => i > start && new RegExp(`^#{1,${level}} `).test(l));
  return lines.slice(start + 1, end < 0 ? undefined : end);
}

const sha = (line) => createHash('sha256').update(line, 'utf8').digest('hex');

/**
 * Posição (base 1) da primeira linha da base, dada pelo sha256, que não aparece em `actual`, crua e na mesma
 * ordem; null se todas aparecem. Linhas novas no meio não contam: a spec proíbe reescrever e fundir, não somar.
 */
function firstMissingInOrder(expectedHashes, actual) {
  const actualHashes = actual.map(sha);
  let j = 0;
  for (const [i, hash] of expectedHashes.entries()) {
    while (j < actualHashes.length && actualHashes[j] !== hash) j += 1;
    if (j === actualHashes.length) return i + 1;
    j += 1;
  }
  return null;
}

// --- critério 12: o que tem de ser preservado ------------------------------------------------------

test('criterio 12: toda entrada da seção Decisões da base continua lá, crua e na mesma ordem', () => {
  const decisoes = sectionLines(docLines(), '## Decisões');
  assert.ok(decisoes, 'tarefa-autonoma.md sem a seção "## Decisões"');
  const missing = firstMissingInOrder(BASE.decisoes, decisoes);
  assert.equal(missing, null, `a ${missing}ª linha não vazia da seção Decisões de ${BASE.origem} foi reescrita, fundida ou apagada`);
});

test('criterio 12: toda linha de tabela da base continua lá, crua e na mesma ordem', () => {
  const rows = docLines().filter((l) => l.startsWith('|'));
  const missing = firstMissingInOrder(BASE.tabela, rows);
  assert.equal(missing, null, `a ${missing}ª linha de tabela de ${BASE.origem} foi reescrita, fundida ou apagada`);
});

test('criterio 12: a frase do acceptance-verifier em paralelo com os reviewers fica sem mudança', () => {
  assert.ok(docLines().includes(PARALLEL_SENTENCE), `frase ausente ou alterada: ${PARALLEL_SENTENCE}`);
});

// --- critério 12: a descoberta no fluxo da seção 2 -------------------------------------------------

test('criterio 12: a seção 2 (Fluxo da k-task) cita a descoberta como opcional', () => {
  const s2 = sectionLines(docLines(), '### 2. Fluxo da `k-task`');
  assert.ok(s2, 'tarefa-autonoma.md sem a seção "### 2. Fluxo da `k-task`"');
  // Parágrafo ou linha de tabela: as duas formas de pôr um passo no fluxo.
  const units = [
    ...s2.join('\n').split(/\n\s*\n/).map((p) => p.replace(/\s+/g, ' ')),
    ...s2.filter((l) => l.startsWith('|')),
  ];
  const hits = units.filter((u) => /k-discover|descoberta/i.test(u) && /opcional/i.test(u));
  assert.ok(hits.length >= 1, 'a seção 2 não cita a descoberta (k-discover) como opcional');
});

// --- critério 13: a linha do backlog sai ------------------------------------------------------------

test('criterio 13: a linha do tarefa-autonoma.md saiu do backlog, e o backlog continua com a tabela', () => {
  assert.ok(existsSync(BACKLOG), 'docs/planned/backlog.md não existe');
  const rows = readFileSync(BACKLOG, 'utf8').split('\n').filter((l) => l.startsWith('|'));
  assert.ok(rows.some((l) => /^\|\s*Item\s*\|/.test(l)), 'backlog sem o cabeçalho da tabela');
  const hits = rows.filter((l) => l.split('|')[1]?.trim() === BACKLOG_ITEM);
  assert.deepEqual(hits, [], 'a linha do tarefa-autonoma.md continua no backlog');
});
