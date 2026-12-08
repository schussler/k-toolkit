// Fatia 1b de docs/implemented/processo/k-toolkit-spike.md: setup.mjs monta o projeto descartável, offline.
// O contrato de linha de comando do script não está na spec: o teste o roda sem argumentos, com TMPDIR e HOME
// próprios, e descobre o projeto pelo que apareceu em TMPDIR.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readdirSync, readFileSync, statSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const SETUP = path.join(ROOT, 'tests', 'multiharness', 'spike', 'setup.mjs');

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (name === '.git' || name === 'node_modules') continue;
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

const gitStatus = () =>
  spawnSync('git', ['status', '--porcelain'], { cwd: ROOT, encoding: 'utf8' }).stdout;

let run;
let project;
let files;
let allText;

before(() => {
  const tmp = realpathSync(mkdtempSync(path.join(tmpdir(), 'spike-tmp-')));
  const home = realpathSync(mkdtempSync(path.join(tmpdir(), 'spike-home-')));
  const statusBefore = gitStatus();
  const result = existsSync(SETUP)
    ? spawnSync('node', [SETUP], {
        cwd: ROOT,
        encoding: 'utf8',
        env: { ...process.env, TMPDIR: tmp, HOME: home, USERPROFILE: home },
        timeout: 120000,
      })
    : { status: null, stderr: 'setup.mjs não existe', stdout: '' };
  const created = readdirSync(tmp).map((n) => path.join(tmp, n));
  project = created.find((p) => statSync(p).isDirectory());
  files = project ? walk(project) : [];
  // Arquivo ilegível estoura aqui: sair da varredura de segredo em silêncio esconderia justamente ele.
  allText = files.map((f) => `\n#### ${f}\n` + readFileSync(f, 'utf8')).join('');
  run = { result, tmp, home, homeEntries: readdirSync(home), statusBefore, statusAfter: gitStatus() };
});

after(() => {
  for (const dir of [run?.tmp, run?.home]) if (dir) rmSync(dir, { recursive: true, force: true });
});

const rel = (f) => path.relative(project, f);
const find = (re) => files.filter((f) => re.test(rel(f)));

test('setup.mjs existe e termina com 0', () => {
  assert.ok(existsSync(SETUP), 'tests/multiharness/spike/setup.mjs não existe');
  assert.equal(run.result.status, 0, run.result.stderr);
});

test('monta o projeto descartável dentro de TMPDIR, fora do repositório, com git init', () => {
  assert.ok(project, 'nenhum diretório criado em TMPDIR');
  assert.ok(!project.startsWith(ROOT + path.sep));
  assert.ok(existsSync(path.join(project, '.git')), 'sem git init');
});

test('não escreve no home nem no repositório', () => {
  assert.equal(run.result.status, 0, run.result.stderr);
  assert.deepEqual(run.homeEntries, []);
  assert.equal(run.statusAfter, run.statusBefore);
});

test('a skill k-task tem SKILL.md e um arquivo de referência; o canário só existe na referência', () => {
  const skill = find(/(^|\/)skills\/k-task\/SKILL\.md$/);
  assert.ok(skill.length >= 1, 'sem skills/k-task/SKILL.md');
  const refs = files.filter(
    (f) => /(^|\/)skills\/k-task\//.test(rel(f)) && !/SKILL\.md$/.test(f),
  );
  assert.ok(refs.length >= 1, 'a skill não tem arquivo de referência');
  // A referência declara o canário como "canário: TOKEN" (ou "canary: TOKEN"); o token não pode estar no SKILL.md.
  const tokens = refs
    .map((f) => readFileSync(f, 'utf8').match(/(?:can[aá]rio|canary)\W+([A-Za-z0-9][A-Za-z0-9_-]{5,})/i)?.[1])
    .filter(Boolean);
  assert.ok(tokens.length >= 1, 'a referência não declara o canário (formato "canário: TOKEN")');
  for (const f of skill) {
    const text = readFileSync(f, 'utf8');
    for (const t of tokens) assert.ok(!text.includes(t), `canário ${t} vazou para ${rel(f)}`);
  }
});

test('adaptadores Claude e OpenCode de test-author e acceptance-verifier', () => {
  for (const role of ['test-author', 'acceptance-verifier']) {
    const claude = find(new RegExp(`^\\.claude/agents/${role}\\.md$`));
    const opencode = find(new RegExp(`^\\.opencode/.*${role}\\.md$`));
    assert.equal(claude.length, 1, `sem adaptador Claude de ${role}`);
    assert.equal(opencode.length, 1, `sem adaptador OpenCode de ${role}`);
  }
});

test('AGENTS.md existe e CLAUDE.md importa @AGENTS.md', () => {
  assert.ok(existsSync(path.join(project, 'AGENTS.md')));
  assert.match(readFileSync(path.join(project, 'CLAUDE.md'), 'utf8'), /^@AGENTS\.md\s*$/m);
});

test('config MCP do Claude: Context7 e Playwright, versão exata, --isolated --headless', () => {
  const mcp = JSON.parse(readFileSync(path.join(project, '.mcp.json'), 'utf8'));
  const servers = mcp.mcpServers ?? {};
  const names = Object.keys(servers).join(' ').toLowerCase();
  assert.match(names, /context7/);
  assert.match(names, /playwright/);
  const pw = Object.entries(servers).find(([n]) => /playwright/i.test(n))[1];
  const args = (pw.args ?? []).join(' ');
  assert.match(args, /--isolated/);
  assert.match(args, /--headless/);
  for (const s of Object.values(servers)) {
    const pkg = (s.args ?? []).find((a) => /@\d+\.\d+\.\d+/.test(a) || /^@?[\w/.-]+@/.test(a));
    assert.ok(pkg, 'servidor MCP sem pacote com versão: ' + JSON.stringify(s));
    assert.match(pkg, /@\d+\.\d+\.\d+/, 'versão não exata: ' + pkg);
    assert.doesNotMatch(pkg, /@(latest|next)/);
  }
});

test('config MCP do OpenCode: Context7 e Playwright, versão exata, --isolated --headless', () => {
  const cfgFile = files.find((f) => /(^|\/)opencode\.jsonc?$/.test(rel(f)) || /^\.opencode\/opencode\.jsonc?$/.test(rel(f)));
  assert.ok(cfgFile, 'sem opencode.json');
  const text = readFileSync(cfgFile, 'utf8');
  const cfg = JSON.parse(text);
  const mcp = cfg.mcp ?? {};
  assert.match(Object.keys(mcp).join(' ').toLowerCase(), /context7/);
  assert.match(Object.keys(mcp).join(' ').toLowerCase(), /playwright/);
  const pw = Object.entries(mcp).find(([n]) => /playwright/i.test(n))[1];
  const cmd = JSON.stringify(pw.command ?? []);
  assert.match(cmd, /--isolated/);
  assert.match(cmd, /--headless/);
  assert.match(cmd, /@\d+\.\d+\.\d+/);
  assert.doesNotMatch(text, /@(latest|next)\b/);
});

test('browser_run_code_unsafe é negado no Claude e pede aprovação no OpenCode', () => {
  const claudeDeny = find(/^\.claude\/settings(\.local)?\.json$/)
    .flatMap((f) => JSON.parse(readFileSync(f, 'utf8')).permissions?.deny ?? []);
  assert.ok(claudeDeny.includes('mcp__playwright__browser_run_code_unsafe'), JSON.stringify(claudeDeny));
  const oc = find(/opencode\.jsonc?$/).map((f) => JSON.parse(readFileSync(f, 'utf8')));
  assert.ok(oc.some((c) => c.permission?.playwright_browser_run_code_unsafe === 'ask'), JSON.stringify(oc));
  assert.ok(oc.every((c) => c.permission?.external_directory !== 'deny'), JSON.stringify(oc));
});

test('a aplicação-fixture é local, servida por node:http', () => {
  const server = files.find((f) => /\.m?js$/.test(f) && /node:http/.test(readFileSync(f, 'utf8')));
  assert.ok(server, 'nenhum arquivo do projeto usa node:http');
});

test('nenhum segredo nem perfil de navegador no projeto gerado', () => {
  assert.ok(project && files.length > 0, 'projeto não foi montado');
  assert.doesNotMatch(allText, /(sk-[A-Za-z0-9_-]{20,}|ctx7sk-[A-Za-z0-9-]+|Bearer\s+[A-Za-z0-9._-]{20,})/);
  assert.equal(files.filter((f) => /storage-?state|\.auth\//.test(f)).length, 0);
});
