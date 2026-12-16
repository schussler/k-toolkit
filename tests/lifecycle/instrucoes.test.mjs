// Critério 5 da fatia 3a de docs/implemented/processo/k-toolkit-task.md: AGENTS.md como instrução comum,
// CLAUDE.md mínimo que importa @AGENTS.md e as regras de toolkit/rules/, e o template de AGENTS.md com os
// placeholders. Lê os arquivos crus; a seção `## Stack` passa pelo extractStackSection (abaixo), que
// decide se a stack está preenchida.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Veio do relatório do sync com o ECC, que saiu na spec docs/implemented/processo/k-toolkit-migracao.md; só
// este teste o usa.
/**
 * The project's stack as written in the `## Stack` section of AGENTS.md, with everything that is not
 * stack content removed: blockquotes (notes and triggers), HTML comments, `<placeholder>` spans,
 * lines left with only a label, and the `Label:` prefix of each line.
 * Returns '' when the section is missing or holds only placeholders.
 */
function extractStackSection(claudeMd) {
  if (typeof claudeMd !== 'string') return '';
  const src = claudeMd.replace(/\r\n/g, '\n').replace(/<!--[\s\S]*?-->/g, '');
  const m = src.match(/^## Stack[^\n]*\n([\s\S]*?)(?=^## |(?![\s\S]))/m);
  if (!m) return '';
  return m[1]
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('>'))
    .map((line) => line.replace(/^[-*]\s+/, '').replace(/<[^>]*>/g, '').trim())
    // A line left with only a label ("Linguagens:") was a placeholder.
    .filter((line) => line && !/^[^:]*:$/.test(line))
    // The label names the slot, not the stack: "Testes: go test" contributes "go test".
    .map((line) => line.replace(/^[^:]{1,40}:\s*/, ''))
    .join('\n')
    .trim();
}

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const at = (...p) => path.join(ROOT, ...p);

const MOVED_RULES = [
  'code-review', 'coding-style', 'development-workflow', 'docs-writing', 'feature-lifecycle',
  'git-workflow', 'patterns', 'security', 'testing', 'verification',
];
const CLAUDE_ONLY_RULES = ['agents', 'hooks', 'performance'];
// Linha de CLAUDE.md com pelo menos este tamanho, igual a uma do AGENTS.md, é regra repetida.
const MIN_REPEATED_LINE = 30;

/** O arquivo cru, garantindo que existe e não está vazio (uma negativa sobre arquivo ausente não vale). */
function readRequired(...p) {
  const file = at(...p);
  assert.ok(existsSync(file), `${p.join('/')} não existe`);
  const text = readFileSync(file, 'utf8');
  assert.ok(text.trim().length > 0, `${p.join('/')} vazio`);
  return text.replace(/\r\n/g, '\n');
}

const section = (text, heading) =>
  text.match(new RegExp(`^## ${heading}[^\\n]*\\n([\\s\\S]*?)(?=^## |(?![\\s\\S]))`, 'm'))?.[1] ?? null;

const tableRows = (text) => text.split('\n').filter((l) => l.startsWith('|'));
const rowNamed = (rows, name) => rows.find((l) => l.split('|')[1]?.trim() === name);

// --- caminhos de exceção ---------------------------------------------------------------------------

test('criterio 5: AGENTS.md não importa nada com @ (o OpenCode não processa import)', () => {
  const lines = readRequired('AGENTS.md').split('\n').filter((l) => /^@\S/.test(l.trim()));
  assert.deepEqual(lines, []);
});

test('criterio 5: AGENTS.md não traz o que é só do Claude (conselheiro)', () => {
  const text = readRequired('AGENTS.md');
  assert.doesNotMatch(text, /conselheiro|advisor/i);
});

test('criterio 5: CLAUDE.md não repete regra do AGENTS.md (nenhuma linha substancial igual)', () => {
  const agents = new Set(readRequired('AGENTS.md').split('\n').map((l) => l.trim()));
  const repeated = readRequired('CLAUDE.md').split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length >= MIN_REPEATED_LINE && agents.has(l));
  assert.deepEqual(repeated, []);
});

test('criterio 5: CLAUDE.md não tem Stack, Portões de verificação, Convenções nem tabela de portões', () => {
  const text = readRequired('CLAUDE.md');
  for (const h of ['Stack', 'Portões de verificação', 'Convenções', 'Projeto em um parágrafo']) {
    assert.doesNotMatch(text, new RegExp(`^## ${h}`, 'm'), `CLAUDE.md ainda tem ## ${h}`);
  }
  assert.equal(rowNamed(tableRows(text), 'Teste'), undefined, 'CLAUDE.md ainda tem a linha Teste da tabela de portões');
});

test('criterio 5: as dez regras comuns saem de .claude/rules/common e só agents, hooks e performance ficam', () => {
  const left = readdirSync(at('.claude', 'rules', 'common')).filter((f) => f.endsWith('.md')).map((f) => f.replace(/\.md$/, ''));
  assert.deepEqual([...left].sort(), [...CLAUDE_ONLY_RULES].sort());
});

test('criterio 5: nas regras movidas, linha que fala de stack, portões ou acordo de trabalho não cita CLAUDE.md', () => {
  const hits = [];
  for (const r of MOVED_RULES) {
    const file = at('toolkit', 'rules', `${r}.md`);
    if (!existsSync(file)) {
      hits.push(`toolkit/rules/${r}.md ausente`);
      continue;
    }
    readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
      if (/CLAUDE\.md/.test(line) && /stack|port[õo]|tabela|como trabalhar|acordo/i.test(line)) {
        hits.push(`toolkit/rules/${r}.md:${i + 1}: ${line.trim()}`);
      }
    });
  }
  assert.deepEqual(hits, []);
});

// --- AGENTS.md -------------------------------------------------------------------------------------

test('criterio 5: AGENTS.md tem a seção Stack preenchida com Node.js, node:test e Playwright', () => {
  const text = readRequired('AGENTS.md');
  assert.notEqual(extractStackSection(text), '', '## Stack vazia ou só com placeholders');
  // Os termos no texto cru da seção: o extractStackSection corta o rótulo até o primeiro ":".
  const raw = section(text, 'Stack') ?? '';
  for (const term of [/Node(\.js)?/, /node:test/, /Playwright/]) assert.match(raw, term);
});

test('criterio 5: AGENTS.md tem a tabela de portões com Teste, E2E, Auditoria, docs-check e Catálogo', () => {
  const text = readRequired('AGENTS.md');
  const gates = section(text, 'Portões de verificação');
  assert.ok(gates, 'AGENTS.md sem ## Portões de verificação');
  const rows = tableRows(gates);
  assert.match(rowNamed(rows, 'Teste') ?? '', /`pnpm test`/);
  assert.match(rowNamed(rows, 'E2E') ?? '', /`pnpm run e2e`/);
  assert.match(rowNamed(rows, 'Auditoria de dependências') ?? '', /`pnpm audit --audit-level=high`/);
  assert.match(rowNamed(rows, 'Catálogo') ?? '', /`node scripts\/catalog\/catalog-check\.mjs`/);
  assert.ok(rows.some((l) => l.includes('docs-check.mjs diff')), 'sem a linha do docs-check diff');
  assert.ok(rows.some((l) => l.includes('docs-check.mjs links')), 'sem a linha do docs-check links');
});

test('criterio 5: AGENTS.md tem Convenções com o idioma deste repositório (inglês no código, português nos docs)', () => {
  const conv = section(readRequired('AGENTS.md'), 'Convenções');
  assert.ok(conv, 'AGENTS.md sem ## Convenções');
  const idioma = conv.split(/\n(?=- )/).find((item) => /Idioma/.test(item));
  assert.ok(idioma, 'Convenções sem o item de idioma');
  assert.doesNotMatch(idioma, /<[^>]+>/, 'o idioma ainda é placeholder');
  assert.match(idioma, /ingl[êe]s/i);
  assert.match(idioma, /portugu[êe]s/i);
});

test('criterio 5: AGENTS.md descreve este repositório (K Toolkit) no parágrafo do projeto, sem placeholder', () => {
  const para = section(readRequired('AGENTS.md'), 'Projeto em um parágrafo');
  assert.ok(para, 'AGENTS.md sem ## Projeto em um parágrafo');
  assert.match(para, /K Toolkit/);
  assert.doesNotMatch(para, /<[^>]+>/, 'o parágrafo do projeto ainda é placeholder');
});

// --- CLAUDE.md -------------------------------------------------------------------------------------

test('criterio 5: CLAUDE.md importa @AGENTS.md numa linha própria', () => {
  assert.match(readRequired('CLAUDE.md'), /^@AGENTS\.md\s*$/m);
  readRequired('AGENTS.md');
});

test('Claude e OpenCode iniciam com segurança e verificação e a tarefa referencia todas as demais regras', () => {
  const initial = ['toolkit/rules/security.md', 'toolkit/rules/verification.md'];
  const imports = readRequired('CLAUDE.md').split('\n').filter(line => line.startsWith('@toolkit/'));
  assert.deepEqual(imports, initial.map(file => '@' + file));
  const config = readRequired('.opencode', 'opencode.jsonc').split('\n').slice(1).join('\n');
  assert.deepEqual(JSON.parse(config).instructions, initial);
  const task = readRequired('.agents', 'skills', 'k-task', 'SKILL.md');
  for (const rule of MOVED_RULES) {
    readRequired('toolkit', 'rules', rule + '.md');
    if (rule !== 'security') assert.ok(task.includes(rule + '.md'), rule);
  }
});

test('criterio 5: CLAUDE.md não importa de toolkit/rules/ as regras que são só do Claude', () => {
  const text = readRequired('CLAUDE.md');
  assert.match(text, /^@toolkit\/rules\/[\w-]+\.md\s*$/m, 'CLAUDE.md não importa nenhuma regra de toolkit/rules/');
  const wrong = CLAUDE_ONLY_RULES.filter((r) => text.includes(`toolkit/rules/${r}.md`));
  assert.deepEqual(wrong, []);
  const missing = CLAUDE_ONLY_RULES.filter((r) => !existsSync(at('.claude', 'rules', 'common', `${r}.md`)));
  assert.deepEqual(missing, [], 'regra só do Claude saiu de .claude/rules/common');
});

test('criterio 5: as regras movidas que falam de stack, portões ou acordo de trabalho citam o AGENTS.md', () => {
  const missing = ['feature-lifecycle', 'verification', 'git-workflow']
    .filter((r) => !existsSync(at('toolkit', 'rules', `${r}.md`)) || !readFileSync(at('toolkit', 'rules', `${r}.md`), 'utf8').includes('AGENTS.md'));
  assert.deepEqual(missing, []);
});

// --- toolkit/templates/AGENTS.md -------------------------------------------------------------------

test('criterio 5: toolkit/templates/AGENTS.md guarda os placeholders (stack vazia, parágrafo e idioma por preencher)', () => {
  const text = readRequired('toolkit', 'templates', 'AGENTS.md');
  assert.ok(section(text, 'Stack') !== null, 'template sem ## Stack');
  assert.equal(extractStackSection(text), '', 'a ## Stack do template não está só com placeholders');
  const para = section(text, 'Projeto em um parágrafo');
  assert.ok(para, 'template sem ## Projeto em um parágrafo');
  assert.match(para, /<[^>]+>/, 'o parágrafo do projeto do template não é placeholder');
  assert.doesNotMatch(para, /K Toolkit:/, 'o template descreve o próprio toolkit');
  const conv = section(text, 'Convenções');
  assert.ok(conv, 'template sem ## Convenções');
  assert.match(conv.split(/\n(?=- )/).find((item) => /Idioma/.test(item)) ?? '', /<[^>]+>/, 'o idioma do template não é placeholder');
});

test('criterio 5: toolkit/templates/AGENTS.md tem a tabela de portões para o projeto preencher', () => {
  const gates = section(readRequired('toolkit', 'templates', 'AGENTS.md'), 'Portões de verificação');
  assert.ok(gates, 'template sem ## Portões de verificação');
  assert.ok(tableRows(gates).length >= 3, 'template sem tabela de portões');
});
