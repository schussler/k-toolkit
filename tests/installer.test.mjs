// Testes do instalador em diretórios temporários. Cada teste chama o binário como a pessoa chamaria.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync, lstatSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, readlinkSync, rmSync, statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve, sep } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const BIN = join(ROOT, 'bin', 'k-toolkit.mjs');
const PKG = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));

function project(t) {
  const dir = mkdtempSync(join(tmpdir(), 'k-toolkit-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function run(cwd, args, input = '') {
  const r = spawnSync(process.execPath, [BIN, ...args], { cwd, input, encoding: 'utf8' });
  return { code: r.status, out: r.stdout + r.stderr };
}

// Fotografia do diretório: caminho → conteúdo (arquivo) ou "-> alvo" (link).
function snapshot(dir) {
  const out = {};
  const walk = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const full = join(d, e.name);
      const rel = relative(dir, full).split(sep).join('/');
      if (e.isSymbolicLink()) out[rel] = `-> ${readlinkSync(full)}`;
      else if (e.isDirectory()) walk(full);
      else out[rel] = readFileSync(full, 'utf8');
    }
  };
  walk(dir);
  return out;
}

const manifest = (dir) => JSON.parse(readFileSync(join(dir, '.agents/k-toolkit/manifest.json'), 'utf8'));

test('init instala núcleo, agents, bloqueio e catálogo nos três harnesses', (t) => {
  const dir = project(t);
  const r = run(dir, ['init']);
  assert.equal(r.code, 0, r.out);
  for (const rel of [
    'AGENTS.md', 'CLAUDE.md', 'docs/README.md',
    '.agents/skills/k-discover/SKILL.md', '.agents/skills/k-task/SKILL.md',
    '.agents/skills/k-pr/SKILL.md', '.agents/skills/k-pr/LICENSE.upstream', '.agents/skills/k-retro/SKILL.md',
    '.claude/agents/test-author.md', '.claude/agents/acceptance-verifier.md',
    '.codex/agents/test-author.toml', '.codex/agents/acceptance-verifier.toml',
    '.opencode/agents/test-author.md', '.opencode/agents/acceptance-verifier.md',
    '.opencode/commands/k-task.md', '.opencode/commands/k-discover.md',
    '.claude/settings.json', '.codex/rules/k-toolkit.rules', '.opencode/opencode.jsonc',
    '.agents/k-toolkit/catalog.json', '.agents/k-toolkit/sugeriveis.md', '.agents/k-toolkit/manifest.json',
  ]) assert.ok(existsSync(join(dir, rel)), `falta ${rel}`);
  for (const id of ['k-discover', 'k-task', 'k-pr', 'k-retro']) {
    const link = join(dir, '.claude/skills', id);
    assert.ok(lstatSync(link).isSymbolicLink(), `${id} não é link`);
    assert.ok(statSync(join(link, 'SKILL.md')).isFile(), `link de ${id} não resolve`);
  }
  const settings = JSON.parse(readFileSync(join(dir, '.claude/settings.json'), 'utf8'));
  assert.ok(settings.permissions.deny.length > 0);
  assert.equal(settings.permissions.allow, undefined, 'o toolkit não instala regras allow');
  assert.ok(!JSON.stringify(settings).includes('hooks'), 'o toolkit não instala hooks');
  assert.match(readFileSync(join(dir, '.gitignore'), 'utf8'), /^\.env$/m);
  const sug = readFileSync(join(dir, '.agents/k-toolkit/sugeriveis.md'), 'utf8');
  assert.ok(sug.includes(`npx ${PKG.name}@${PKG.version} init --with <id>`), 'comando fixado na versão');
  assert.ok(sug.includes('| `security-reviewer` |') && !sug.includes('| `k-task` |'), 'só itens opcionais');
});

test('init seguido de remove deixa só docs/, AGENTS.md, CLAUDE.md e o que já existia', (t) => {
  const dir = project(t);
  writeFileSync(join(dir, 'package.json'), '{"name":"app"}\n');
  writeFileSync(join(dir, '.gitignore'), 'node_modules/\n');
  mkdirSync(join(dir, 'src'));
  writeFileSync(join(dir, 'src/index.js'), 'export {};\n');
  assert.equal(run(dir, ['init']).code, 0);
  const afterInit = snapshot(dir);
  const r = run(dir, ['remove', '--yes']);
  assert.equal(r.code, 0, r.out);
  const left = snapshot(dir);
  const keys = Object.keys(left).filter((k) => !k.startsWith('docs/')).sort();
  assert.deepEqual(keys, ['.gitignore', 'AGENTS.md', 'CLAUDE.md', 'package.json', 'src/index.js']);
  assert.equal(left['.gitignore'], 'node_modules/\n.env\n', 'a linha .env fica');
  for (const k of Object.keys(afterInit).filter((x) => x.startsWith('docs/') || x === 'AGENTS.md')) {
    assert.equal(left[k], afterInit[k], `${k} mudou com o remove`);
  }
  for (const d of ['.agents', '.claude', '.codex', '.opencode']) assert.ok(!existsSync(join(dir, d)), `${d} ficou`);
});

test('remove mostra a lista e não apaga nada sem confirmação', (t) => {
  const dir = project(t);
  run(dir, ['init']);
  const before = snapshot(dir);
  for (const input of ['n\n', '']) {
    const r = run(dir, ['remove'], input);
    assert.notEqual(r.code, 0);
    assert.match(r.out, /\.claude\/agents\/test-author\.md/);
    assert.match(r.out, /nada foi apagado/);
    assert.deepEqual(snapshot(dir), before);
  }
  assert.equal(run(dir, ['remove'], 's\n').code, 0);
  assert.ok(!existsSync(join(dir, '.agents')));
});

test('skill editada no projeto aparece como editada e é apagada pelo remove', (t) => {
  const dir = project(t);
  run(dir, ['init']);
  const skill = join(dir, '.agents/skills/k-task/SKILL.md');
  writeFileSync(skill, `${readFileSync(skill, 'utf8')}\nnota local\n`);
  const r = run(dir, ['remove', '--yes']);
  assert.match(r.out, /k-task\/SKILL\.md {2}\(editado no projeto\)/);
  assert.ok(!existsSync(skill));
});

test('init não sobrescreve AGENTS.md, CLAUDE.md nem docs/ do projeto', (t) => {
  const dir = project(t);
  writeFileSync(join(dir, 'AGENTS.md'), '# meu acordo\n');
  writeFileSync(join(dir, 'CLAUDE.md'), '# meu claude\n');
  mkdirSync(join(dir, 'docs'));
  writeFileSync(join(dir, 'docs/x.md'), 'x\n');
  assert.equal(run(dir, ['init']).code, 0);
  assert.equal(readFileSync(join(dir, 'AGENTS.md'), 'utf8'), '# meu acordo\n');
  assert.equal(readFileSync(join(dir, 'CLAUDE.md'), 'utf8'), '# meu claude\n');
  assert.deepEqual(readdirSync(join(dir, 'docs')), ['x.md']);
});

test('settings.json existente: só os deny são acrescentados, e o remove tira só eles', (t) => {
  const dir = project(t);
  mkdirSync(join(dir, '.claude'));
  const original = { permissions: { allow: ['Bash(ls *)'], deny: ['Bash(curl *)'] }, model: 'x' };
  writeFileSync(join(dir, '.claude/settings.json'), `${JSON.stringify(original, null, 2)}\n`);
  assert.equal(run(dir, ['init']).code, 0);
  const merged = JSON.parse(readFileSync(join(dir, '.claude/settings.json'), 'utf8'));
  assert.deepEqual(merged.permissions.allow, ['Bash(ls *)']);
  assert.equal(merged.permissions.deny[0], 'Bash(curl *)');
  assert.ok(merged.permissions.deny.length > 1);
  assert.equal(run(dir, ['remove', '--yes']).code, 0);
  assert.deepEqual(JSON.parse(readFileSync(join(dir, '.claude/settings.json'), 'utf8')), original);
});

test('config do OpenCode existente: não é tocada e o init avisa', (t) => {
  const dir = project(t);
  writeFileSync(join(dir, 'opencode.json'), '{}\n');
  const r = run(dir, ['init']);
  assert.equal(r.code, 0);
  assert.match(r.out, /AVISO: opencode\.json já existe; o bloqueio de comandos do OpenCode NÃO foi instalado/);
  assert.ok(!existsSync(join(dir, '.opencode/opencode.jsonc')));
  assert.equal(readFileSync(join(dir, 'opencode.json'), 'utf8'), '{}\n');
});

test('arquivo do projeto no caminho de um arquivo do toolkit: init não escreve nada', (t) => {
  const dir = project(t);
  mkdirSync(join(dir, '.claude/agents'), { recursive: true });
  writeFileSync(join(dir, '.claude/agents/test-author.md'), 'meu agent\n');
  const before = snapshot(dir);
  const r = run(dir, ['init']);
  assert.equal(r.code, 1);
  assert.match(r.out, /test-author\.md/);
  assert.deepEqual(snapshot(dir), before);
});

test('init --with instala o item e as dependências; o remove os tira', (t) => {
  const dir = project(t);
  run(dir, ['init']);
  const r = run(dir, ['init', '--with', 'k-ui-design']);
  assert.equal(r.code, 0, r.out);
  for (const id of ['k-ui-design', 'k-ui-review']) {
    assert.ok(existsSync(join(dir, '.agents/skills', id, 'SKILL.md')));
    assert.ok(lstatSync(join(dir, '.claude/skills', id)).isSymbolicLink());
  }
  assert.deepEqual(manifest(dir).opcionais, ['k-ui-review', 'k-ui-design']);
  assert.equal(run(dir, ['init', '--with', 'security-reviewer']).code, 0);
  for (const p of ['.claude/agents/security-reviewer.md', '.codex/agents/security-reviewer.toml',
    '.opencode/agents/security-reviewer.md']) assert.ok(existsSync(join(dir, p)));
  assert.equal(run(dir, ['remove', '--yes']).code, 0);
  assert.ok(!existsSync(join(dir, '.agents')) && !existsSync(join(dir, '.claude')));
});

test('init --with recusa id desconhecido e item que não é opcional, sem escrever nada', (t) => {
  const dir = project(t);
  for (const id of ['nao-existe', 'k-task', 'browser-qa']) {
    const r = run(dir, ['init', '--with', id]);
    assert.equal(r.code, 1, id);
    assert.deepEqual(readdirSync(dir), [], id);
  }
});

test('update troca o que não foi editado, mantém o editado e tira o que saiu do pacote', (t) => {
  const dir = project(t);
  run(dir, ['init']);
  const m = manifest(dir);
  // Simula uma instalação antiga: um arquivo com conteúdo velho, um editado e um que saiu do pacote.
  const old = join(dir, '.agents/skills/k-pr/SKILL.md');
  writeFileSync(old, 'versão antiga\n');
  m.arquivos['.agents/skills/k-pr/SKILL.md'] = sha('versão antiga\n');
  const edited = join(dir, '.agents/skills/k-task/SKILL.md');
  writeFileSync(edited, 'editado\n');
  writeFileSync(join(dir, '.agents/skills/k-retro/velho.md'), 'saiu\n');
  m.arquivos['.agents/skills/k-retro/velho.md'] = sha('saiu\n');
  writeFileSync(join(dir, '.agents/k-toolkit/manifest.json'), JSON.stringify(m));
  const r = run(dir, ['update']);
  assert.equal(r.code, 0, r.out);
  assert.equal(readFileSync(old, 'utf8'), readFileSync(join(ROOT, 'template/.agents/skills/k-pr/SKILL.md'), 'utf8'));
  assert.equal(readFileSync(edited, 'utf8'), 'editado\n');
  assert.match(r.out, /editado no projeto, mantido: \.agents\/skills\/k-task\/SKILL\.md/);
  assert.ok(!existsSync(join(dir, '.agents/skills/k-retro/velho.md')));
});

test('manifesto com caminho fora do projeto ou protegido é recusado', (t) => {
  for (const bad of ['../fora.txt', 'docs/README.md', 'AGENTS.md']) {
    const dir = project(t);
    run(dir, ['init']);
    const m = manifest(dir);
    m.arquivos[bad] = 'x';
    writeFileSync(join(dir, '.agents/k-toolkit/manifest.json'), JSON.stringify(m));
    const before = snapshot(dir);
    const r = run(dir, ['remove', '--yes']);
    assert.equal(r.code, 1, bad);
    assert.match(r.out, /manifesto/);
    assert.deepEqual(snapshot(dir), before, bad);
  }
});

test('os três harnesses recebem o mesmo corpo de cada agent', () => {
  const T = join(ROOT, 'template');
  for (const id of ['test-author', 'acceptance-verifier']) {
    const strip = (md) => md.replace(/^---\n[\s\S]*?\n---\n\n/, '');
    const claude = strip(readFileSync(join(T, '.claude/agents', `${id}.md`), 'utf8'));
    const opencode = strip(readFileSync(join(T, '.opencode/agents', `${id}.md`), 'utf8'));
    const codex = readFileSync(join(T, '.codex/agents', `${id}.toml`), 'utf8')
      .match(/developer_instructions = '''\n([\s\S]*?)'''/)[1];
    assert.equal(opencode, claude, `${id}: OpenCode diverge do Claude`);
    assert.equal(codex, claude, `${id}: Codex diverge do Claude`);
    assert.ok(!/^\s*bash:/m.test(readFileSync(join(T, '.opencode/agents', `${id}.md`), 'utf8')),
      `${id}: bash no OpenCode anula o bloqueio do projeto`);
  }
});

test('o pacote publicado leva bin/, template/ e catalog/, com os arquivos de ponto', (t) => {
  const out = project(t);
  const r = spawnSync('npm', ['pack', '--dry-run', '--json', '--pack-destination', out], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const files = JSON.parse(r.stdout)[0].files.map((f) => f.path);
  for (const p of ['bin/k-toolkit.mjs', 'template/.claude/settings.json', 'template/.codex/rules/k-toolkit.rules',
    'template/.opencode/opencode.jsonc', 'template/.agents/skills/k-task/SKILL.md', 'template/AGENTS.md',
    'catalog/catalog.json', 'catalog/security-reviewer/.codex/agents/security-reviewer.toml',
    'catalog/k-ui-design/.agents/skills/k-ui-design/SKILL.md']) assert.ok(files.includes(p), `falta ${p} no pacote`);
  assert.ok(!files.some((p) => p.startsWith('docs/') || p.startsWith('tests/')), 'docs/ e tests/ não vão no pacote');
});

function sha(text) {
  return createHash('sha256').update(text).digest('hex');
}
