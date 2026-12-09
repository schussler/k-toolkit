// Regressões dos achados da revisão da fatia 4a (docs/implemented/processo/k-toolkit-instalador.md, "Correções
// da revisão da 4a"): cada teste refaz um cenário que os revisores reproduziram contra o b450aad e falhava lá.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, lstatSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import {
  MANIFEST_REL, PENDING_REL, assertExit, changedPaths, cleanup, cloneProject, existsRel, installer, makeEnv,
  makePackage, makeProject, mkTemp, presentRel, readConfig, readManifest, readRel, run, snapshot, writeManifest,
} from './helpers.mjs';

let pkg;
let env;
let k;
let installedTemplate;

before(() => {
  pkg = makePackage();
  env = makeEnv();
  k = installer(pkg, env);
  installedTemplate = makeProject();
  assertExit(k('init', installedTemplate, ['--yes']), 0, 'init do projeto modelo');
});
after(cleanup);

const installed = () => cloneProject(installedTemplate);
const fail = (target, n, extra = []) => k('init', target, ['--yes', ...extra], { extraEnv: { K_TOOLKIT_FAIL_AFTER: String(n) } });
const editSettings = (target, fn) => {
  const s = readConfig(target, '.claude/settings.json');
  fn(s);
  writeFileSync(path.join(target, '.claude/settings.json'), `${JSON.stringify(s, null, 2)}\n`);
};

/** Recusa com 2, sem stack trace, sem escrever nada no alvo. */
function assertRefused(target, cmd, extra = [], needle) {
  const before = snapshot(target);
  const r = k(cmd, target, extra);
  assertExit(r, 2, `${cmd} ${extra.join(' ')}`);
  if (needle) assert.ok(r.out.includes(needle), `a recusa não nomeia ${needle}:\n${r.out}`);
  assert.deepEqual(changedPaths(before, snapshot(target)), [], `${cmd} escreveu no alvo`);
  return r;
}

// --- segurança: manifesto adulterado ------------------------------------------------------------------------

test('item de manifesto com caminho e arquivo ao mesmo tempo é recusado antes de tocar o .git/config', () => {
  const target = installed();
  const gitConfig = readRel(target, '.git/config');
  const m = readManifest(target);
  const bloco = m.itens.find((i) => i.tipo === 'bloco' && i.arquivo === 'AGENTS.md');
  m.itens.push({ ...bloco, caminho: '.git/config' });
  writeManifest(target, m);
  for (const cmd of ['remove', 'update']) assertRefused(target, cmd, ['--yes']);
  assert.equal(readRel(target, '.git/config'), gitConfig);
});

for (const [label, rel] of [['.git', '.git/HEAD'], ['fora das raízes do instalador', 'src/app.mjs'], ['caractere de controle', 'toolkit/\u001b[2Kx.md']]) {
  test(`caminho de manifesto ${label} é recusado com 2 no remove e no update`, () => {
    const target = installed();
    const m = readManifest(target);
    m.itens.push({ tipo: 'arquivo', caminho: rel, sha256: '0'.repeat(64) });
    writeManifest(target, m);
    for (const cmd of ['remove', 'update']) assertRefused(target, cmd, ['--yes']);
  });
}

test('barra final em diretoriosCriados não apaga diretório de fora pelo link', () => {
  const target = installed();
  const outside = mkTemp('k-fora-');
  mkdirSync(path.join(outside, 'vazio'));
  symlinkSync(path.join(outside, 'vazio'), path.join(target, 'atalho'));
  const m = readManifest(target);
  m.diretoriosCriados.push('atalho/');
  writeManifest(target, m);
  assertRefused(target, 'remove', ['--yes'], 'atalho/');
  assert.ok(existsSync(path.join(outside, 'vazio')), 'o diretório de fora foi apagado');
});

test('manifesto que é link para fora do alvo é recusado sem mostrar o conteúdo do arquivo de fora', () => {
  const target = installed();
  const outside = mkTemp('k-fora-');
  writeFileSync(path.join(outside, 'segredo.txt'), 'SEGREDO-DE-FORA não é json\n');
  rmSync(path.join(target, MANIFEST_REL));
  symlinkSync(path.join(outside, 'segredo.txt'), path.join(target, MANIFEST_REL));
  for (const cmd of ['doctor', 'remove']) {
    const r = k(cmd, target, cmd === 'remove' ? ['--yes'] : []);
    assertExit(r, 2, cmd);
    assert.ok(!r.out.includes('SEGREDO'), `${cmd} mostrou o conteúdo do arquivo de fora:\n${r.out}`);
  }
});

test('manifesto sem harness é recusado com 2 no update e no doctor, sem stack trace', () => {
  const target = installed();
  const m = readManifest(target);
  delete m.harness;
  writeManifest(target, m);
  assertRefused(target, 'update', ['--yes'], 'harness');
  assertExit(k('doctor', target), 2, 'doctor');
});

test('alvo igual ao HOME é recusado com 2 e nada é escrito no HOME', () => {
  const before = snapshot(env.home);
  const r = run(pkg, ['init', '--target', env.home, '--yes'], { env: env.env });
  assertExit(r, 2, 'init no HOME');
  assert.deepEqual(changedPaths(before, snapshot(env.home)), [], 'o init escreveu no HOME');
});

// --- opções que o comando não usa ---------------------------------------------------------------------------

test('remove --harness e update --with são recusados com 2, sem escrever', () => {
  assertRefused(installed(), 'remove', ['--harness', 'opencode', '--yes'], '--harness');
  assertRefused(installed(), 'update', ['--with', 'k-go', '--yes'], '--with');
});

// --- entradas de lista editadas -----------------------------------------------------------------------------

test('hook gerenciado editado (timeout) é editado, não ausente: o update --yes não duplica e o remove o mantém e relata', () => {
  const target = installed();
  editSettings(target, (s) => { s.hooks.SessionStart[0].hooks[0].timeout = 30; });
  const u = k('update', target, ['--yes']);
  assertExit(u, 0, 'update');
  assert.equal(readConfig(target, '.claude/settings.json').hooks.SessionStart.length, 1, 'o update duplicou o hook');
  assert.match(u.out, /editad[^\n]*SessionStart|SessionStart[^\n]*\n?[^\n]*editad/i, `o update não relata o hook editado:\n${u.out}`);
  const r = k('remove', target, ['--yes']);
  assertExit(r, 0, 'remove');
  assert.equal(readConfig(target, '.claude/settings.json').hooks.SessionStart[0].hooks[0].timeout, 30, 'o remove tirou o hook editado');
  assert.match(r.out, /editad[^\n]*SessionStart/i, `o remove não relata o hook editado:\n${r.out}`);
});

test('valor do projeto que não é lista, no lugar de uma lista gerenciada, nunca é trocado pelo update --yes', () => {
  const target = installed();
  editSettings(target, (s) => { s.hooks.SessionStart = { projeto: 'valor do projeto' }; });
  assertExit(k('update', target, ['--yes']), 0, 'update');
  assert.deepEqual(readConfig(target, '.claude/settings.json').hooks.SessionStart, { projeto: 'valor do projeto' });
});

// --- bloco com marcador quebrado ----------------------------------------------------------------------------

test('bloco sem o marcador de fim: o update recusa com 2 e não apaga o texto do projeto', () => {
  const target = installed();
  const text = readRel(target, 'CLAUDE.md').replace('<!-- k-toolkit:end -->', 'Texto do projeto depois.');
  writeFileSync(path.join(target, 'CLAUDE.md'), text);
  assertRefused(target, 'update', ['--yes'], 'CLAUDE.md');
  assertRefused(target, 'remove', ['--yes'], 'CLAUDE.md');
  const d = k('doctor', target);
  assertExit(d, 1, 'doctor');
  assert.ok(d.out.includes('CLAUDE.md'), d.out);
});

// --- update mostra a diferença -------------------------------------------------------------------------------

test('update pergunta pelo editado mostrando a diferença antes da decisão', () => {
  const target = installed();
  writeFileSync(path.join(target, 'toolkit/rules/testing.md'), `${readRel(target, 'toolkit/rules/testing.md')}LINHA-EDITADA-NO-PROJETO\n`);
  const r = k('update', target, [], { input: 'pular\n' });
  assertExit(r, 0, 'update');
  const asked = r.out.indexOf('manter, substituir ou pular');
  const diff = r.out.search(/^\s*[-+] ?LINHA-EDITADA-NO-PROJETO$/m);
  assert.ok(diff !== -1 && diff < asked, `a diferença não aparece antes da pergunta:\n${r.out}`);
});

// --- esqueleto de docs é do projeto -------------------------------------------------------------------------

test('o esqueleto de docs/ é do projeto: editar o backlog não é problema do doctor e o update não pergunta por ele', () => {
  const target = installed();
  writeFileSync(path.join(target, 'docs/planned/backlog.md'), `${readRel(target, 'docs/planned/backlog.md')}| item | falta | tarefa |\n`);
  assertExit(k('doctor', target), 0, 'doctor');
  const u = k('update', target, ['--yes']);
  assertExit(u, 0, 'update');
  assert.ok(!u.out.includes('docs/planned/backlog.md'), `o update fala do backlog do projeto:\n${u.out}`);
});

// --- escopo do init repetido ----------------------------------------------------------------------------------

test('init repetido sem --with mantém a stack do manifesto, e o update seguinte não apaga a skill', () => {
  const target = makeProject();
  assertExit(k('init', target, ['--with', 'k-go', '--yes']), 0, 'init --with k-go');
  assertExit(k('init', target, ['--yes']), 0, 'init sem --with');
  // k-go traz k-go-test (docs/implemented/processo/k-toolkit-agents-por-stack.md, fatia C).
  assert.deepEqual(readManifest(target).stack, ['k-go', 'k-go-test']);
  assertExit(k('update', target, ['--yes']), 0, 'update');
  assert.ok(existsRel(target, '.agents/skills/k-go/SKILL.md'), 'o update apagou a skill k-go');
});

test('init repetido com --harness claude não tira o OpenCode do manifesto', () => {
  const target = installed();
  assertExit(k('init', target, ['--harness', 'claude', '--yes']), 0, 'init --harness claude');
  assert.deepEqual(readManifest(target).harness, ['claude', 'opencode']);
  assertExit(k('update', target, ['--yes']), 0, 'update');
  assert.ok(existsRel(target, '.opencode/agents/test-author.md'), 'o update apagou o OpenCode');
});

// --- diário -------------------------------------------------------------------------------------------------

test('duas falhas seguidas não encurtam o diário: o init seguinte termina sem conflito', () => {
  const target = makeProject();
  assertExit(fail(target, 80, ['--harness', 'opencode']), 2, 'primeira falha');
  assertExit(fail(target, 1), 2, 'segunda falha');
  const r = k('init', target, ['--yes']);
  assertExit(r, 0, 'init');
  assert.doesNotMatch(r.out, /conflito/i, `a retomada viu conflito no que o próprio instalador escreveu:\n${r.out}`);
});

test('remove depois de um init interrompido tira o que o diário prova e o próprio diário', () => {
  const target = makeProject();
  assertExit(fail(target, 5), 2, 'falha');
  const r = k('remove', target, ['--yes']);
  assertExit(r, 0, 'remove');
  assert.ok(!existsRel(target, PENDING_REL), 'o diário ficou');
  assert.ok(!existsRel(target, '.agents'), `sobrou o que o init interrompido escreveu:\n${r.out}`);
});

test('doctor com init interrompido aponta o diário pendente', () => {
  const target = installed();
  writeFileSync(path.join(target, PENDING_REL), `${JSON.stringify({ versao: 1, itens: [], diretoriosCriados: [] })}\n`);
  const d = k('doctor', target);
  assertExit(d, 1, 'doctor');
  assert.ok(d.out.includes('manifest.pending.json'), d.out);
});

// --- doctor confere o payload, não só o manifesto ----------------------------------------------------------

test('doctor aponta um papel do toolkit que ficou sem instalar por conflito', () => {
  const target = makeProject({ '.claude/agents/test-author.md': '---\nname: test-author\ndescription: do projeto\n---\nCorpo.\n' });
  assertExit(k('init', target, ['--yes']), 0, 'init');
  const d = k('doctor', target);
  assertExit(d, 1, 'doctor');
  assert.ok(d.out.includes('.claude/agents/test-author.md'), d.out);
});

// --- link no caminho -----------------------------------------------------------------------------------------

test('.claude/skills como link para ../.agents/skills vira conflito na prévia, sem falhar no meio', () => {
  const target = makeProject();
  mkdirSync(path.join(target, '.agents', 'skills'), { recursive: true });
  mkdirSync(path.join(target, '.claude'));
  symlinkSync('../.agents/skills', path.join(target, '.claude', 'skills'));
  const r = k('init', target, ['--yes']);
  assertExit(r, 0, 'init');
  assert.match(r.out, /conflito[\s\S]*\.claude\/skills\/k-task/i, r.out);
  assert.ok(lstatSync(path.join(target, '.claude', 'skills')).isSymbolicLink(), 'o link do projeto foi trocado');
  assert.ok(!existsRel(target, PENDING_REL), 'sobrou o diário');
  assert.ok(presentRel(target, '.agents/skills/k-task/SKILL.md'));
  assert.ok(readFileSync(path.join(target, '.agents/skills/k-task/SKILL.md')).length > 0);
});
