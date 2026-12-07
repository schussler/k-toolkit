// Fatia 1a de docs/in-progress/processo/k-toolkit-spike.md: o toolkit não roteia modelo.
// Os termos removidos são montados em tempo de execução para este arquivo não se achar na própria busca.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const at = (...p) => path.join(ROOT, ...p);
const read = (...p) => readFileSync(at(...p), 'utf8');

const T_ROUTING = ['model', 'routing'].join('-');
const T_GUARD = ['routing', 'guard'].join('-');
const T_ADVISOR = ['advisor', 'Model'].join('');
const HISTORIC_MARK = 'removido em 2026-12';

function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    // .claude/worktrees/ guarda worktrees do Claude Code (cópias inteiras do repositório), fora do git.
    if (name === '.git' || name === 'node_modules' || full.endsWith(path.join('.claude', 'worktrees'))) continue;
    if (statSync(full).isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

function linesWith(files, terms, selfFile) {
  const hits = [];
  for (const f of files) {
    if (f === selfFile) continue;
    const text = readFileSync(f, 'utf8');
    text.split('\n').forEach((line, i) => {
      if (terms.some((t) => line.includes(t))) hits.push({ file: path.relative(ROOT, f), line: i + 1, text: line });
    });
  }
  return hits;
}

const SELF = fileURLToPath(import.meta.url);

test('criterio 1: os arquivos do roteamento não existem', () => {
  assert.equal(existsSync(at('.claude', `${T_ROUTING}.json`)), false);
  assert.equal(existsSync(at('.claude', 'rules', 'common', `${T_ROUTING}.md`)), false);
  assert.equal(existsSync(at('scripts', T_ROUTING)), false);
  assert.equal(existsSync(at('scripts', 'hooks', `${T_GUARD}.mjs`)), false);
  assert.equal(existsSync(at('scripts', 'hooks', `${T_GUARD}.test.mjs`)), false);
  assert.equal(existsSync(at('docs', 'implemented', 'processo', 'roteamento-de-modelos.md')), false);
});

test('criterio 1: nenhum hook está registrado para Agent|Task', () => {
  const settings = JSON.parse(read('.claude', 'settings.json'));
  const groups = Object.values(settings.hooks ?? {}).flat();
  const matchers = groups.map((g) => g.matcher ?? '');
  assert.deepEqual(matchers.filter((m) => /\b(Agent|Task)\b/.test(m)), []);
  const commands = groups.flatMap((g) => (g.hooks ?? []).map((h) => h.command ?? ''));
  assert.deepEqual(commands.filter((c) => c.includes(T_GUARD)), []);
});

test('criterio 1: há agents e nenhum tem model: ou effort: no frontmatter', () => {
  const dir = at('.claude', 'agents');
  const files = readdirSync(dir).filter((f) => f.endsWith('.md'));
  // O critério é a ausência de model:/effort:, não o número de agents (a spec 5 migra os agents).
  assert.ok(files.length >= 1, 'nenhum agent em .claude/agents');
  for (const f of files) {
    const text = readFileSync(path.join(dir, f), 'utf8');
    const m = text.match(/^---\n([\s\S]*?)\n---/);
    assert.ok(m, `${f} sem frontmatter`);
    const keys = m[1].split('\n').map((l) => l.match(/^([A-Za-z_-]+):/)?.[1]).filter(Boolean);
    assert.ok(keys.includes('name'), `${f} perdeu o name`);
    assert.ok(!keys.includes('model'), `${f} ainda tem model:`);
    assert.ok(!keys.includes('effort'), `${f} ainda tem effort:`);
  }
});

// Spec 3 (k-toolkit-task.md, fatia 3a): a tabela de portões mora no AGENTS.md; o CLAUDE.md fica mínimo.
test('criterio 1: nem o AGENTS.md nem o CLAUDE.md têm a linha de modelo e esforço', () => {
  assert.ok(existsSync(at('AGENTS.md')), 'AGENTS.md não existe');
  for (const f of ['AGENTS.md', 'CLAUDE.md']) {
    const text = read(f);
    assert.ok(!text.includes('Modelo e esforço dos agents'), f);
    assert.ok(!text.includes(T_ROUTING), f);
  }
});

test('criterio 1: VERIFY_GATES do guard-shell não cita o roteamento', () => {
  const src = read('scripts', 'hooks', 'guard-shell.mjs');
  const decl = src.match(/const VERIFY_GATES = \[([^\]]*)\]/);
  assert.ok(decl, 'VERIFY_GATES não encontrado');
  assert.ok(!decl[1].includes(T_ROUTING));
});

test('criterio 1: busca pelos termos removidos em .claude, .agents, scripts, tests, toolkit, AGENTS.md, CLAUDE.md e README.md não acha nada', () => {
  const files = [
    ...walk(at('.claude')), ...walk(at('.agents')), ...walk(at('scripts')), ...walk(at('tests')), ...walk(at('toolkit')),
    at('CLAUDE.md'), at('README.md'), ...(existsSync(at('AGENTS.md')) ? [at('AGENTS.md')] : []),
  ].filter((f) => f !== SELF);
  const hits = linesWith(files, [T_ROUTING, T_GUARD], SELF);
  assert.deepEqual(hits.map((h) => `${h.file}:${h.line}`), []);
});

test('criterio 1: em docs/implemented os termos removidos só aparecem em linhas marcadas "removido em 2026-12"', () => {
  const hits = linesWith(walk(at('docs', 'implemented')), [T_ROUTING, T_GUARD], SELF)
    .filter((h) => !h.text.includes(HISTORIC_MARK));
  assert.deepEqual(hits.map((h) => `${h.file}:${h.line}`), []);
});

test('criterio 2: o settings.json mantém advisorModel fable', () => {
  const settings = JSON.parse(read('.claude', 'settings.json'));
  assert.equal(settings[T_ADVISOR], 'fable');
});

test('criterio 2: nenhum script lê nem escreve a chave do conselheiro, salvo a cópia do valor pelo instalador', () => {
  // Exceção do próprio critério 2: o instalador da spec 4 só copia a chave como valor do adaptador Claude, numa
  // linha só; qualquer outra menção (ler, decidir, outro valor) continua proibida.
  const COPY = { file: path.join('scripts', 'install', 'payload.mjs'), text: `key(settings, ['${T_ADVISOR}'], 'fable')` };
  const hits = linesWith(walk(at('scripts')), [T_ADVISOR], SELF);
  const copies = hits.filter((h) => h.file === COPY.file && h.text.includes(COPY.text));
  assert.ok(copies.length <= 1, `o instalador menciona a chave mais de uma vez: ${copies.map((h) => h.line)}`);
  assert.deepEqual(hits.filter((h) => !copies.includes(h)).map((h) => `${h.file}:${h.line}`), []);
});

test('criterio 7: package.json da raiz declara o projeto e o comando de teste', () => {
  assert.ok(existsSync(at('package.json')), 'package.json ausente');
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.name, 'k-toolkit');
  assert.equal(pkg.private, true);
  assert.equal(pkg.type, 'module');
  assert.match(pkg.engines?.node ?? '', /22/);
  assert.match(pkg.scripts?.test ?? '', /node --test/);
  assert.match(pkg.scripts?.test ?? '', /scripts\/\*\*\/\*\.test\.mjs/);
  assert.match(pkg.scripts?.test ?? '', /tests\/\*\*\/\*\.test\.mjs/);
  assert.match(pkg.scripts?.e2e ?? '', /playwright test/);
});

test('criterio 7: a tabela de portões do AGENTS.md tem Teste, E2E e Auditoria com os comandos da spec', () => {
  assert.ok(existsSync(at('AGENTS.md')), 'AGENTS.md não existe');
  const rows = read('AGENTS.md').split('\n').filter((l) => l.startsWith('|'));
  const row = (name) => rows.find((l) => l.split('|')[1].trim() === name);
  assert.match(row('Teste') ?? '', /`npm test`/);
  assert.match(row('Teste') ?? '', /na iteração/);
  assert.match(row('E2E') ?? '', /`npm run e2e`/);
  assert.match(row('E2E') ?? '', /antes do commit/);
  assert.match(row('Auditoria de dependências') ?? '', /`npm audit --audit-level=high`/);
  assert.match(row('Auditoria de dependências') ?? '', /antes do commit/);
  for (const name of ['Lint', 'Typecheck', 'Build']) {
    assert.match(row(name) ?? '', /n\/a/, `${name} deveria ser n/a`);
  }
});

test('criterio 7: VERIFY_GATES ganha e2e e audit', () => {
  const decl = read('scripts', 'hooks', 'guard-shell.mjs').match(/const VERIFY_GATES = \[([^\]]*)\]/);
  assert.ok(decl);
  assert.match(decl[1], /'e2e'/);
  assert.match(decl[1], /'audit'/);
});

// "Segue presente" valia até a fase 5c (k-toolkit-migracao.md), que remove o comando antigo; enquanto ele existir,
// o resto da conferência vale.
const OLD_TASK = 'k0d3r' + '-task';
test(`criterio 7: /${OLD_TASK}, enquanto existir, sem a seção "Modelo da sessão" e sem link relativo quebrado`, () => {
  const file = at('.claude', 'commands', `${OLD_TASK}.md`);
  if (!existsSync(file)) return;
  const text = readFileSync(file, 'utf8');
  assert.ok(!/^#+\s*Modelo da sessão/m.test(text));
  const broken = [];
  for (const m of text.matchAll(/\]\(([^)#\s]+)(?:#[^)]*)?\)/g)) {
    const target = m[1];
    if (/^[a-z]+:/i.test(target)) continue;
    if (!existsSync(path.resolve(path.dirname(file), target))) broken.push(target);
  }
  assert.deepEqual(broken, []);
});

test('criterio 7: docs-check links sai com 0', () => {
  const r = spawnSync('node', [at('scripts', 'docs-check', 'docs-check.mjs'), 'links'], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
});
