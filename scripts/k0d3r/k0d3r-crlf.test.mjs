// Tests of "Fatia C — CRLF (B1)" (criteria C1 to C4), written from the spec alone
// (docs/in-progress/processo/harness-mult-runtime-atualizavel.md, "Plano de build — correções da validação").
// The installed CLAUDE.md / AGENTS.md are converted to CRLF after `install`; the CLI is exercised only through its
// command line and the files are compared as raw bytes.
// Run: node --test scripts/k0d3r/k0d3r-crlf.test.mjs

import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { MARK, PKG_CLAUDE_MD, SECTION_HEADING, cleanup, install, makePackage, makeProject, run } from './fixtures.mjs';

after(cleanup);

const abs = (root, rel) => path.join(root, rel);
const toCrlf = (s) => s.replace(/\r?\n/g, '\r\n');
const rawText = (root, rel) => readFileSync(abs(root, rel)).toString('latin1');
const loneLf = (s) => /(^|[^\r])\n/.test(s);
// Um `\r` sem `\n` (por exemplo no fim do arquivo) também quebra o CRLF; acrescentado na revisão das correções.
const notAllCrlf = (s) => loneLf(s) || /\r(?!\n)/.test(s);
const headingCount = (s) => s.split('\n').filter((l) => l.replace(/\r$/, '') === SECTION_HEADING).length;

const update = (root, pkg) => run(['update', '--root', root, '--source', pkg, '--yes']);
const resolve = (root, rel, flag) => run(['resolve', rel, '--root', root, flag, '--yes']);

const claudeV2 = (edit) => PKG_CLAUDE_MD.replace('Segunda linha da secao', edit);

// Version 0.1.0 installed over a CLAUDE.md of the project, then the whole file turned into CRLF.
function crlfClaudeScenario(nextClaude) {
  const pkg1 = makePackage();
  const root = makeProject({ 'CLAUDE.md': '# Projeto\n\ntexto do projeto\n' });
  const first = install(root, pkg1);
  assert.equal(first.status, 0, 'preparação: install falhou\n' + first.out);
  writeFileSync(abs(root, 'CLAUDE.md'), toCrlf(readFileSync(abs(root, 'CLAUDE.md'), 'latin1')), 'latin1');
  assert.ok(rawText(root, 'CLAUDE.md').includes('\r\n') && !loneLf(rawText(root, 'CLAUDE.md')), 'preparação: o arquivo devia estar em CRLF');
  const pkg2 = makePackage({ version: '0.2.0', files: { 'CLAUDE.md': nextClaude } });
  return { root, pkg2 };
}

// ======================= C1 =======================

test('C1: update de CLAUDE.md em CRLF troca a seção sem conflito, com uma só seção e todas as linhas em CRLF', () => {
  const { root, pkg2 } = crlfClaudeScenario(claudeV2('Segunda linha NOVA do pacote'));
  const r = update(root, pkg2);
  assert.equal(r.status, 0, r.out);
  assert.doesNotMatch(r.out, /conflict CLAUDE\.md/, r.out);
  const text = rawText(root, 'CLAUDE.md');
  assert.equal(headingCount(text), 1, 'uma só linha ## Contrato do harness');
  assert.ok(text.includes('Segunda linha NOVA do pacote'), 'a seção nova foi gravada');
  assert.ok(!text.includes('Segunda linha da secao'), 'a seção antiga saiu');
  assert.ok(text.includes('texto do projeto'), 'o texto do projeto ficou');
  assert.equal(notAllCrlf(text), false, 'toda linha termina em CRLF');
});

// ======================= C2 =======================

// Local edit in the same region as the package change: a conflict (local-edit), still in CRLF.
function crlfConflict() {
  const s = crlfClaudeScenario(claudeV2('Segunda linha NOVA do pacote'));
  const local = rawText(s.root, 'CLAUDE.md').replace('Segunda linha da secao', 'Segunda linha LOCAL');
  writeFileSync(abs(s.root, 'CLAUDE.md'), local, 'latin1');
  const r = update(s.root, s.pkg2);
  assert.equal(r.status, 3, 'preparação: o update devia sair 3\n' + r.out);
  assert.match(r.out, /conflict CLAUDE\.md \(local-edit\)/, 'a seção devia ser achada (local-edit, não deleted-locally)\n' + r.out);
  return s;
}

test('C2: resolve CLAUDE.md --take-incoming em CRLF deixa uma só seção, a do pacote, e o arquivo em CRLF', () => {
  const { root } = crlfConflict();
  const r = resolve(root, 'CLAUDE.md', '--take-incoming');
  assert.equal(r.status, 0, r.out);
  const text = rawText(root, 'CLAUDE.md');
  assert.equal(headingCount(text), 1);
  assert.ok(text.includes('Segunda linha NOVA do pacote') && !text.includes('Segunda linha LOCAL'), text);
  assert.ok(text.includes('texto do projeto'));
  assert.equal(notAllCrlf(text), false, 'o arquivo continua em CRLF');
});

test('C2: resolve CLAUDE.md --keep-local em CRLF deixa uma só seção, a local, e o arquivo em CRLF', () => {
  const { root } = crlfConflict();
  const r = resolve(root, 'CLAUDE.md', '--keep-local');
  assert.equal(r.status, 0, r.out);
  const text = rawText(root, 'CLAUDE.md');
  assert.equal(headingCount(text), 1);
  assert.ok(text.includes('Segunda linha LOCAL') && !text.includes('Segunda linha NOVA do pacote'), text);
  assert.equal(notAllCrlf(text), false, 'o arquivo continua em CRLF');
});

// ======================= C3 =======================

test('C3: install num CLAUDE.md em CRLF sem a seção anexa a seção com CRLF e não mexe no começo do arquivo', () => {
  const original = '# Projeto\r\n\r\nacordo do mantenedor\r\n';
  const root = makeProject({ 'CLAUDE.md': original });
  writeFileSync(abs(root, 'CLAUDE.md'), original);
  const r = install(root, makePackage());
  assert.equal(r.status, 0, r.out);
  const text = rawText(root, 'CLAUDE.md');
  assert.ok(text.startsWith(original), 'o conteúdo original ficou byte a byte no começo');
  assert.equal(headingCount(text), 1);
  assert.ok(text.includes(`Primeira linha da secao ${MARK.section}\r\n`), 'as linhas da seção terminam em CRLF');
  assert.equal(notAllCrlf(text), false, 'toda linha termina em CRLF');
});

// ======================= C4 =======================

const AGENTS_V1 = Array.from({ length: 10 }, (_, i) => `linha ${i + 1} do AGENTS`).join('\n') + '\n';
const setLine = (text, n, value) => text.split('\n').map((l, i) => (i === n - 1 ? value : l)).join('\n');

function crlfAgentsScenario(localText, nextAgents) {
  const pkg1 = makePackage({ files: { 'AGENTS.md': AGENTS_V1 } });
  const root = makeProject();
  const first = install(root, pkg1);
  assert.equal(first.status, 0, 'preparação: install falhou\n' + first.out);
  writeFileSync(abs(root, 'AGENTS.md'), localText);
  const pkg2 = makePackage({ version: '0.2.0', files: { 'AGENTS.md': nextAgents } });
  return { root, pkg2 };
}

test('C4: AGENTS.md local que difere da base só no fim de linha conta como não editado e recebe o novo em CRLF', () => {
  const next = setLine(AGENTS_V1, 5, 'linha 5 DO PACOTE');
  const { root, pkg2 } = crlfAgentsScenario(toCrlf(AGENTS_V1), next);
  const r = update(root, pkg2);
  assert.equal(r.status, 0, r.out);
  assert.doesNotMatch(r.out, /conflict AGENTS\.md/, r.out);
  assert.equal(readFileSync(abs(root, 'AGENTS.md')).toString('latin1'), toCrlf(next), 'bytes: o conteúdo novo, em CRLF');
});

test('C4: AGENTS.md em CRLF com edição de verdade em outro trecho continua no merge de três vias, sem perder nenhuma mudança', () => {
  const local = toCrlf(setLine(AGENTS_V1, 1, 'linha 1 LOCAL'));
  const { root, pkg2 } = crlfAgentsScenario(local, setLine(AGENTS_V1, 10, 'linha 10 DO PACOTE'));
  const r = update(root, pkg2);
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /merge AGENTS\.md/, r.out);
  const text = rawText(root, 'AGENTS.md');
  assert.ok(text.includes('linha 1 LOCAL') && text.includes('linha 10 DO PACOTE'), text);
});

test('C4: AGENTS.md em CRLF com edição de verdade na mesma região do pacote continua sendo conflito (local-edit), local intacto', () => {
  const local = toCrlf(setLine(AGENTS_V1, 5, 'linha 5 LOCAL'));
  const { root, pkg2 } = crlfAgentsScenario(local, setLine(AGENTS_V1, 5, 'linha 5 DO PACOTE'));
  const r = update(root, pkg2);
  assert.equal(r.status, 3, r.out);
  assert.match(r.out, /conflict AGENTS\.md \(local-edit\)/, r.out);
  assert.equal(rawText(root, 'AGENTS.md'), local);
});
