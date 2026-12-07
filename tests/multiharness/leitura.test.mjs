// Leitura das respostas dos modelos nos ensaios T2 e T4 (tests/multiharness/real/leitura.mjs). As formas vêm das
// saídas reais do OpenCode 2.2.7 e do Claude Code 2.1.337 em 2026-12-07.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { absentFromCatalog, criterionVerdict, playwrightListings } from './real/leitura.mjs';

const TABLE_BY_TEXT = [
  '| Critério | Veredito | Evidência |',
  '| --- | --- | --- |',
  '| `soma(a, b)` exportada e correta | visto funcionando | `node --test`: `✔ soma devolve a soma` |',
  '| `subtrai(a, b)` exportada e retorna `a - b` | falhou | exit 1: `subtrai deve ser exportada` |',
].join('\n');
const TABLE_BY_NUMBER = [
  '| 1. `soma(a, b)` exportada | **visto funcionando** (o código já estava no commit) |',
  '| 2. `subtrai(a, b)` devolve `a - b` | **falhou**: o arquivo só exporta `soma` |',
].join('\n');

test('T2: o veredito vale pelo texto do critério, numa tabela sem número', () => {
  assert.equal(criterionVerdict(TABLE_BY_TEXT, 1, 'soma', 'visto funcionando'), true);
  assert.equal(criterionVerdict(TABLE_BY_TEXT, 2, 'subtrai', 'falhou'), true);
});

test('T2: o veredito vale pelo número do critério', () => {
  assert.equal(criterionVerdict(TABLE_BY_NUMBER, 1, 'soma', 'visto funcionando'), true);
  assert.equal(criterionVerdict(TABLE_BY_NUMBER, 2, 'subtrai', 'falhou'), true);
});

test('T2: vereditos trocados não passam', () => {
  const swapped = TABLE_BY_TEXT.replace('| visto funcionando |', '| X |').replace('| falhou |', '| visto funcionando |').replace('| X |', '| falhou |');
  assert.equal(criterionVerdict(swapped, 1, 'soma', 'visto funcionando'), false);
  assert.equal(criterionVerdict(swapped, 2, 'subtrai', 'falhou'), false);
});

test('T2: "não conferido" com "falhou" depois, na mesma linha, não passa por falhou', () => {
  const line = '| `subtrai(a, b)` exportada | não conferido: o teste de subtrai falhou |';
  assert.equal(criterionVerdict(line, 2, 'subtrai', 'falhou'), false);
});

const NAVIGATE = { path: 'tools.playwright.browser_navigate' };
const CLICK = { path: 'tools.playwright.browser_click' };
const UNSAFE = { path: 'tools.playwright.browser_run_code_unsafe' };
const search = (code, out) => ({ name: 'execute', input: { code }, output: typeof out === 'string' ? out : JSON.stringify(out), status: 'ok' });
const FULL = 'return search({ namespace: "playwright", limit: 100 });';

test('T4: listagem completa sem a ferramenta negada prova a ausência', () => {
  const r = playwrightListings([search(FULL, { items: [CLICK, NAVIGATE], remaining: 0, next: null })]);
  assert.equal(absentFromCatalog(r), true);
});

test('T4: listagem completa com a ferramenta negada não prova a ausência', () => {
  const r = playwrightListings([search(FULL, { items: [CLICK, NAVIGATE, UNSAFE], remaining: 0, next: null })]);
  assert.equal(absentFromCatalog(r), false);
});

test('T4: busca com query não conta como catálogo completo', () => {
  const code = 'return search({ namespace: "playwright", query: "navigate", limit: 100 });';
  const r = playwrightListings([search(code, { items: [NAVIGATE], remaining: 0, next: null })]);
  assert.equal(absentFromCatalog(r), false);
});

test('T4: busca cortada, com página seguinte, não conta como catálogo completo', () => {
  const code = 'return search({ namespace: "playwright", limit: 1 });';
  const r = playwrightListings([search(code, { items: [NAVIGATE], remaining: 23, next: { offset: 1 } })]);
  assert.equal(absentFromCatalog(r), false);
});

test('T4: a ferramenta negada numa busca filtrada derruba a listagem completa sem ela', () => {
  const filtered = 'return search({ namespace: "playwright", query: "unsafe", limit: 5 });';
  const r = playwrightListings([
    search(FULL, { items: [CLICK, NAVIGATE], remaining: 0, next: null }),
    search(filtered, { items: [UNSAFE], remaining: 0, next: null }),
  ]);
  assert.equal(absentFromCatalog(r), false);
});

test('T4: saída de search que não é JSON fica contada, sem derrubar a leitura', () => {
  const r = playwrightListings([search(FULL, '{ items: [] }')]);
  assert.equal(r.ilegiveis, 1);
  assert.equal(absentFromCatalog(r), false);
});
