// Tests for the k0d3r CLI, fatia B (critérios 10–19: update, merge, status e resolve).
// Run: node --test scripts/k0d3r/k0d3r-update.test.mjs
// Written from the spec alone (docs/in-progress/processo/harness-mult-runtime-atualizavel.md, "Plano de build —
// fase 2"). The CLI is exercised only through its command line, on throwaway packages and projects. The installed
// state of each scenario is made with `install` (fatia A), and every scenario asserts that it succeeded, so a
// broken setup is reported as a setup failure and not as an update failure. Refusals come first.

import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import {
  MARK, PKG_CLAUDE_MD, SECTION_HEADING, cleanup, hasPlanLine, install, listAll, makePackage, makeProject, read, readJson,
  run, sectionOf, sha, snapshot, writeRelease, writeTree,
} from './fixtures.mjs';

after(cleanup);

const AGENTS_LINES = Array.from({ length: 10 }, (_, i) => `linha ${i + 1} do AGENTS`);
const AGENTS_V1 = AGENTS_LINES.join('\n') + '\n';
const setLine = (text, n, value) => text.split('\n').map((l, i) => (i === n - 1 ? value : l)).join('\n');

const update = (root, pkg, extra = []) => run(['update', '--root', root, '--source', pkg, '--yes', ...extra]);
const status = (root, extra = []) => run(['status', '--root', root, ...extra]);
const resolve = (root, rel, flag, extra = ['--yes']) => run(['resolve', rel, '--root', root, flag, ...extra]);
const installJson = (root) => readJson(root, '.k0d3r/install.json');
const abs = (root, rel) => path.join(root, rel);
const backups = (root) => (existsSync(abs(root, '.k0d3r/backups')) ? readdirSync(abs(root, '.k0d3r/backups')).sort() : []);

// A package of a given version: the sample files, `files` overriding or adding, `remove` taking files out of the
// package before the release manifest is written (so the release is consistent with the final package).
function makeVersion(version, { files = {}, remove = [], compatibleFrom } = {}) {
  const pkg = makePackage({ release: false, files: { 'AGENTS.md': AGENTS_V1, ...files } });
  for (const rel of remove) rmSync(abs(pkg, rel));
  writeRelease(pkg, { version, compatibleFrom });
  return pkg;
}

// A project with version 0.1.0 installed (its AGENTS.md has ten lines) and the package of the next version.
function scenario(next = {}, { project = {}, version = '0.2.0' } = {}) {
  const pkg1 = makeVersion('0.1.0');
  const root = makeProject(project);
  const first = install(root, pkg1);
  assert.equal(first.status, 0, 'preparação: install falhou\n' + first.out);
  const pkg2 = makeVersion(version, next);
  return { pkg1, pkg2, root };
}

// A scenario that ends with AGENTS.md in a pending local-edit conflict (and harness/notas.txt updated).
function conflictScenario() {
  const s = scenario({ files: { 'AGENTS.md': setLine(AGENTS_V1, 5, 'linha 5 DO PACOTE'), 'harness/notas.txt': 'notas v2\n' } });
  writeFileSync(abs(s.root, 'AGENTS.md'), setLine(AGENTS_V1, 5, 'linha 5 LOCAL'));
  const r = update(s.root, s.pkg2);
  assert.equal(r.status, 3, 'preparação: o update devia sair 3\n' + r.out);
  return { ...s, r };
}

// ======================= recusas e "nada é escrito" (critério 17 e integridade) =======================

test('c17: pacote mais antigo que o instalado → update sai 1 sem --allow-downgrade e não escreve nada', () => {
  const pkg2 = makeVersion('0.2.0', { files: { 'harness/notas.txt': 'v2\n' } });
  const root = makeProject();
  assert.equal(install(root, pkg2).status, 0);
  const pkg1 = makeVersion('0.1.0');
  const before = snapshot(root);
  const r = update(root, pkg1);
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /downgrade/i);
  assert.deepEqual(snapshot(root), before);
});

test('c17: com --allow-downgrade o update segue e leva a instalação para a versão menor', () => {
  const pkg2 = makeVersion('0.2.0', { files: { 'harness/notas.txt': 'v2\n' } });
  const root = makeProject();
  assert.equal(install(root, pkg2).status, 0);
  const pkg1 = makeVersion('0.1.0');
  const r = update(root, pkg1, ['--allow-downgrade']);
  assert.equal(r.status, 0, r.out);
  assert.equal(installJson(root).package.version, '0.1.0');
  assert.equal(read(root, 'harness/notas.txt'), 'notas do harness\n');
});

test('c17: instalação mais antiga que o compatibleFrom do pacote → update sai 1 ("atualize em etapas") sem escrever', () => {
  const { root } = scenario();
  const pkg3 = makeVersion('0.3.0', { compatibleFrom: '0.2.0', files: { 'harness/notas.txt': 'v3\n' } });
  const before = snapshot(root);
  const r = update(root, pkg3);
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /antiga demais/i);
  assert.deepEqual(snapshot(root), before);
});

test('c17: Node abaixo de requires.node do pacote → update sai 1 nomeando o Node e não escreve nada', () => {
  const { root, pkg2 } = scenario({ files: { 'harness/notas.txt': 'v2\n' } });
  const releasePath = abs(pkg2, 'harness/release.json');
  const rel = JSON.parse(readFileSync(releasePath, 'utf8'));
  rel.requires.node = '>=999';
  writeFileSync(releasePath, JSON.stringify(rel, null, 2) + '\n');
  const before = snapshot(root);
  const r = update(root, pkg2);
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /node/i);
  assert.deepEqual(snapshot(root), before);
});

test('integridade: arquivo do pacote alterado depois do release → update sai 1 nomeando o caminho, sem escrever', () => {
  const { root, pkg2 } = scenario({ files: { 'harness/notas.txt': 'v2\n' } });
  writeFileSync(abs(pkg2, 'AGENTS.md'), '# adulterado\n');
  const before = snapshot(root);
  const r = update(root, pkg2);
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /AGENTS\.md/);
  assert.deepEqual(snapshot(root), before);
});

test('alvo: um install.json com target diferente de local faz o update sair 1, sem escrever', () => {
  const { root, pkg2 } = scenario({ files: { 'harness/notas.txt': 'v2\n' } });
  const manifest = installJson(root);
  writeFileSync(abs(root, '.k0d3r/install.json'), JSON.stringify({ ...manifest, target: 'openbot' }, null, 2) + '\n');
  const before = snapshot(root);
  const r = update(root, pkg2);
  assert.equal(r.status, 1, r.out);
  assert.deepEqual(snapshot(root), before);
});

test('alvo: update --target openbot sai 2 (é a fase 3) sem escrever', () => {
  const { root, pkg2 } = scenario({ files: { 'harness/notas.txt': 'v2\n' } });
  const before = snapshot(root);
  const r = update(root, pkg2, ['--target', 'openbot']);
  assert.equal(r.status, 2, r.out);
  assert.deepEqual(snapshot(root), before);
});

test('caminho de destino que é link simbólico → update sai 1 antes de gravar', () => {
  const { root, pkg2 } = scenario({ files: { 'harness/notas.txt': 'v2\n', 'AGENTS.md': setLine(AGENTS_V1, 2, 'novo') } });
  const real = abs(root, 'AGENTS.real.md');
  writeFileSync(real, AGENTS_V1);
  rmSync(abs(root, 'AGENTS.md'));
  symlinkSync(real, abs(root, 'AGENTS.md'));
  const before = snapshot(root);
  const r = update(root, pkg2);
  assert.equal(r.status, 1, r.out);
  assert.deepEqual(snapshot(root), before);
});

test('confirmação: update sem --yes e sem terminal imprime o plano, não escreve e sai 2; --dry-run sai 0 sem escrever', () => {
  const { root, pkg2 } = scenario({ files: { 'AGENTS.md': setLine(AGENTS_V1, 2, 'novo'), 'harness/novo.txt': 'n\n' } });
  const before = snapshot(root);
  const noYes = run(['update', '--root', root, '--source', pkg2]);
  assert.equal(noYes.status, 2, noYes.out);
  assert.match(noYes.out, /--yes/);
  assert.ok(hasPlanLine(noYes.out, 'update', 'AGENTS.md'), noYes.out);
  assert.deepEqual(snapshot(root), before);
  const dry = run(['update', '--root', root, '--source', pkg2, '--dry-run']);
  assert.equal(dry.status, 0, dry.out);
  assert.ok(hasPlanLine(dry.out, 'create', 'harness/novo.txt'), dry.out);
  assert.deepEqual(snapshot(root), before);
});

// ======================= critério 10 — update sem edições locais =======================

test('c10: versão maior sem edições locais: update, create e remove; versão e bases atualizadas; segundo update é no-op', () => {
  const guiaV2 = 'guia v2\r\ncom CRLF e bytes crus\r\n';
  const { root, pkg2 } = scenario({
    files: {
      'AGENTS.md': setLine(AGENTS_V1, 2, 'linha 2 NOVA'),
      '.agents/skills/k0d3r-task/refs/guia.md': guiaV2,
      'harness/novo.txt': 'arquivo novo\n',
    },
    remove: ['harness/notas.txt'],
  });
  const oldBase = installJson(root).files['harness/core/contract.json'].base;

  const r = update(root, pkg2);
  assert.equal(r.status, 0, r.out);
  assert.ok(hasPlanLine(r.out, 'update', 'AGENTS.md'), r.out);
  assert.ok(hasPlanLine(r.out, 'update', '.agents/skills/k0d3r-task/refs/guia.md'), r.out);
  assert.ok(hasPlanLine(r.out, 'create', 'harness/novo.txt'), r.out);
  assert.ok(hasPlanLine(r.out, 'remove', 'harness/notas.txt'), r.out);
  assert.ok(hasPlanLine(r.out, 'unchanged', 'harness/core/contract.json'), r.out);

  assert.equal(read(root, 'AGENTS.md'), setLine(AGENTS_V1, 2, 'linha 2 NOVA'));
  assert.deepEqual(readFileSync(abs(root, '.agents/skills/k0d3r-task/refs/guia.md')), Buffer.from(guiaV2));
  assert.equal(read(root, 'harness/novo.txt'), 'arquivo novo\n');
  assert.equal(existsSync(abs(root, 'harness/notas.txt')), false);

  const manifest = installJson(root);
  assert.equal(manifest.package.version, '0.2.0');
  assert.equal(manifest.files['AGENTS.md'].base, sha(read(root, 'AGENTS.md')));
  assert.equal(manifest.files['harness/novo.txt'].base, sha('arquivo novo\n'));
  assert.equal(read(root, '.k0d3r/base/AGENTS.md'), read(root, 'AGENTS.md'));
  assert.equal(read(root, '.k0d3r/base/harness/novo.txt'), 'arquivo novo\n');
  assert.equal('harness/notas.txt' in manifest.files, false);
  assert.equal(existsSync(abs(root, '.k0d3r/base/harness/notas.txt')), false);
  assert.equal(manifest.files['harness/core/contract.json'].base, oldBase);
  assert.ok(manifest.files['AGENTS.md'].conflict === undefined);

  // O segundo update não grava nada (nem mtime) e não cria backup.
  const snap = snapshot(root);
  const backupsBefore = backups(root);
  const again = update(root, pkg2);
  assert.equal(again.status, 0, again.out);
  for (const rel of Object.keys(installJson(root).files)) assert.ok(hasPlanLine(again.out, 'unchanged', rel), `${rel}\n${again.out}`);
  assert.equal(/^\s*(update|create|merge|remove|adopt|conflict)\s/m.test(again.out), false, again.out);
  assert.deepEqual(snapshot(root), snap);
  assert.deepEqual(backups(root), backupsBefore);
});

// ======================= critério 11 — edição local preservada =======================

test('c11: edição local num arquivo que o pacote não mudou é preservada (keep) e a base não muda', () => {
  const { root, pkg2 } = scenario({ files: { 'AGENTS.md': setLine(AGENTS_V1, 2, 'linha 2 NOVA') } });
  writeFileSync(abs(root, 'harness/notas.txt'), 'edição local\n');
  const baseBefore = installJson(root).files['harness/notas.txt'].base;
  const baseFileBefore = read(root, '.k0d3r/base/harness/notas.txt');

  const r = update(root, pkg2);
  assert.equal(r.status, 0, r.out);
  assert.ok(hasPlanLine(r.out, 'keep', 'harness/notas.txt'), r.out);
  assert.equal(read(root, 'harness/notas.txt'), 'edição local\n');
  assert.equal(installJson(root).files['harness/notas.txt'].base, baseBefore);
  assert.equal(read(root, '.k0d3r/base/harness/notas.txt'), baseFileBefore);
  assert.equal(read(root, 'AGENTS.md'), setLine(AGENTS_V1, 2, 'linha 2 NOVA'));
});

// ======================= critério 12 — merge de três vias =======================

test('c12: edição local e do pacote em trechos diferentes → merge com as duas mudanças e base = conteúdo do pacote', () => {
  const pkgText = setLine(AGENTS_V1, 2, 'linha 2 DO PACOTE');
  const { root, pkg2 } = scenario({ files: { 'AGENTS.md': pkgText } });
  writeFileSync(abs(root, 'AGENTS.md'), setLine(AGENTS_V1, 9, 'linha 9 LOCAL'));

  const r = update(root, pkg2);
  assert.equal(r.status, 0, r.out);
  assert.ok(hasPlanLine(r.out, 'merge', 'AGENTS.md'), r.out);
  assert.equal(read(root, 'AGENTS.md'), setLine(setLine(AGENTS_V1, 2, 'linha 2 DO PACOTE'), 9, 'linha 9 LOCAL'));
  assert.equal(installJson(root).files['AGENTS.md'].base, sha(pkgText));
  assert.equal(read(root, '.k0d3r/base/AGENTS.md'), pkgText);
  assert.equal(installJson(root).files['AGENTS.md'].conflict, undefined);
  assert.equal(existsSync(abs(root, '.k0d3r/conflicts')) && readdirSync(abs(root, '.k0d3r/conflicts')).length > 0, false);
});

// ======================= critério 13 — conflito =======================

test('c13: edição local e do pacote na mesma região → conflict (local-edit), local intacto, .incoming e .merge, saída 3', () => {
  const pkgText = setLine(AGENTS_V1, 5, 'linha 5 DO PACOTE');
  const { root, r } = conflictScenario();
  assert.match(r.out, /conflict AGENTS\.md \(local-edit\)/);
  assert.equal(read(root, 'AGENTS.md'), setLine(AGENTS_V1, 5, 'linha 5 LOCAL'), 'o arquivo local não pode mudar');

  assert.equal(read(root, '.k0d3r/conflicts/AGENTS.md.incoming'), pkgText);
  const merged = read(root, '.k0d3r/conflicts/AGENTS.md.merge');
  for (const mark of ['<<<<<<<', '|||||||', '=======', '>>>>>>>']) assert.ok(merged.includes(mark), `falta a marca ${mark}`);
  assert.ok(merged.includes('linha 5 LOCAL') && merged.includes('linha 5 DO PACOTE'));

  const manifest = installJson(root);
  assert.equal(manifest.files['AGENTS.md'].conflict, true);
  assert.equal(manifest.files['AGENTS.md'].base, sha(AGENTS_V1), 'a base antiga é mantida');
  assert.equal(read(root, '.k0d3r/base/AGENTS.md'), AGENTS_V1);

  // O resto do plano foi aplicado.
  assert.equal(read(root, 'harness/notas.txt'), 'notas v2\n');
  assert.ok(hasPlanLine(r.out, 'update', 'harness/notas.txt'), r.out);
});

test('c13: rodar update de novo continua em 3; se a pessoa deixa o arquivo igual ao do pacote, o conflito se encerra', () => {
  const pkgText = setLine(AGENTS_V1, 5, 'linha 5 DO PACOTE');
  const { root, pkg2 } = conflictScenario();
  const again = update(root, pkg2);
  assert.equal(again.status, 3, again.out);
  assert.equal(installJson(root).files['AGENTS.md'].conflict, true);
  assert.equal(read(root, 'AGENTS.md'), setLine(AGENTS_V1, 5, 'linha 5 LOCAL'));

  writeFileSync(abs(root, 'AGENTS.md'), pkgText);
  const done = update(root, pkg2);
  assert.equal(done.status, 0, done.out);
  const manifest = installJson(root);
  assert.equal(manifest.files['AGENTS.md'].conflict, undefined);
  assert.equal(manifest.files['AGENTS.md'].base, sha(pkgText));
  assert.equal(read(root, 'AGENTS.md'), pkgText);
});

// ======================= critério 14 — apagado localmente =======================

test('c14: arquivo apagado localmente e pacote sem mudança nele → keep, não recria, status diz missing', () => {
  const { root, pkg2 } = scenario({ files: { 'harness/notas.txt': 'notas v2\n' } });
  rmSync(abs(root, 'AGENTS.md'));
  const r = update(root, pkg2);
  assert.equal(r.status, 0, r.out);
  assert.ok(hasPlanLine(r.out, 'keep', 'AGENTS.md'), r.out);
  assert.equal(existsSync(abs(root, 'AGENTS.md')), false);
  assert.equal(read(root, 'harness/notas.txt'), 'notas v2\n');
  const s = status(root);
  assert.equal(s.status, 0, s.out);
  assert.ok(hasPlanLine(s.out, 'missing', 'AGENTS.md'), s.out);
});

test('c14: arquivo apagado localmente e pacote mudou → conflict (deleted-locally), segue ausente, saída 3', () => {
  const pkgText = setLine(AGENTS_V1, 2, 'linha 2 NOVA');
  const { root, pkg2 } = scenario({ files: { 'AGENTS.md': pkgText } });
  rmSync(abs(root, 'AGENTS.md'));
  const r = update(root, pkg2);
  assert.equal(r.status, 3, r.out);
  assert.match(r.out, /conflict AGENTS\.md \(deleted-locally\)/);
  assert.equal(existsSync(abs(root, 'AGENTS.md')), false);
  assert.equal(read(root, '.k0d3r/conflicts/AGENTS.md.incoming'), pkgText);
  assert.equal(installJson(root).files['AGENTS.md'].conflict, true);
  const s = status(root);
  assert.ok(hasPlanLine(s.out, 'conflict', 'AGENTS.md'), s.out);
});

// ======================= critério 15 — saiu do pacote e foi editado =======================

test('c15: arquivo que saiu do pacote e foi editado localmente → keep, preservado e fora do manifesto', () => {
  const { root, pkg2 } = scenario({ remove: ['harness/notas.txt'], files: { 'harness/novo.txt': 'n\n' } });
  writeFileSync(abs(root, 'harness/notas.txt'), 'minhas notas\n');
  const r = update(root, pkg2);
  assert.equal(r.status, 0, r.out);
  assert.ok(hasPlanLine(r.out, 'keep', 'harness/notas.txt'), r.out);
  assert.equal(read(root, 'harness/notas.txt'), 'minhas notas\n');
  assert.equal('harness/notas.txt' in installJson(root).files, false);
  const s = status(root);
  assert.equal(s.out.includes('harness/notas.txt'), false, 'deixou de ser gerenciado: não aparece no status');
});

// ======================= critério 16 — seção do CLAUDE.md =======================

const NON_UTF8 = Buffer.from([0xff, 0xfe, 0x80, 0x0a]);
const TAIL = Buffer.from('\n## Meu final\n\ntexto do final do projeto\n');
const claudeV2 = (edit) => PKG_CLAUDE_MD.replace('Segunda linha da secao', edit);

// Install, then wrap the installed CLAUDE.md with bytes the CLI has no business reading or touching.
function claudeScenario({ localSectionEdit } = {}) {
  const s = scenario({ files: { 'CLAUDE.md': claudeV2('Segunda linha NOVA do pacote') } }, { project: { 'CLAUDE.md': `# Projeto\n\n${MARK.project}\n` } });
  let installed = readFileSync(abs(s.root, 'CLAUDE.md'));
  if (localSectionEdit) installed = Buffer.from(installed.toString('utf8').replace(...localSectionEdit));
  const local = Buffer.concat([NON_UTF8, installed, TAIL]);
  writeFileSync(abs(s.root, 'CLAUDE.md'), local);
  return { ...s, local };
}
const headingAt = (buf) => buf.indexOf(Buffer.from(SECTION_HEADING + '\n'));

test('c16: a seção do CLAUDE.md é atualizada e o resto do arquivo fica byte a byte igual (inclusive bytes não UTF-8)', () => {
  const { root, pkg2, local } = claudeScenario();
  const r = update(root, pkg2);
  assert.equal(r.status, 0, r.out);
  assert.ok(hasPlanLine(r.out, 'update', 'CLAUDE.md'), r.out);
  const after = readFileSync(abs(root, 'CLAUDE.md'));
  assert.deepEqual(after.subarray(0, headingAt(after)), local.subarray(0, headingAt(local)), 'o que vem antes da seção mudou');
  const tail = after.subarray(after.indexOf(Buffer.from('## Meu final')));
  assert.deepEqual(tail, TAIL.subarray(1), 'o que vem depois da seção mudou');
  assert.equal(sectionOf(after.toString('utf8')), sectionOf(claudeV2('Segunda linha NOVA do pacote')));
  assert.equal(installJson(root).files['CLAUDE.md'].base, sha(sectionOf(claudeV2('Segunda linha NOVA do pacote'))));
});

test('c16: edição local dentro da seção em trecho diferente → merge, com as duas mudanças e o resto intacto', () => {
  const { root, pkg2, local } = claudeScenario({ localSectionEdit: ['Terceira linha da secao', 'Terceira linha LOCAL'] });
  const r = update(root, pkg2);
  assert.equal(r.status, 0, r.out);
  assert.ok(hasPlanLine(r.out, 'merge', 'CLAUDE.md'), r.out);
  const after = readFileSync(abs(root, 'CLAUDE.md'));
  const section = sectionOf(after.toString('utf8'));
  assert.ok(section.includes('Segunda linha NOVA do pacote') && section.includes('Terceira linha LOCAL'), section);
  assert.deepEqual(after.subarray(0, headingAt(after)), local.subarray(0, headingAt(local)));
  assert.deepEqual(after.subarray(after.indexOf(Buffer.from('## Meu final'))), TAIL.subarray(1));
});

test('c16: edição local dentro da seção na mesma região → conflict (local-edit), CLAUDE.md intacto, saída 3', () => {
  const { root, pkg2 } = claudeScenario({ localSectionEdit: ['Segunda linha da secao', 'Segunda linha LOCAL'] });
  const written = readFileSync(abs(root, 'CLAUDE.md'));
  const r = update(root, pkg2);
  assert.equal(r.status, 3, r.out);
  assert.match(r.out, /conflict CLAUDE\.md \(local-edit\)/);
  assert.deepEqual(readFileSync(abs(root, 'CLAUDE.md')), written);
  assert.equal(read(root, '.k0d3r/conflicts/CLAUDE.md.incoming').trim(), sectionOf(claudeV2('Segunda linha NOVA do pacote')).trim());
  assert.equal(installJson(root).files['CLAUDE.md'].conflict, true);
});

test('c16: CLAUDE.md sem a seção é tratado como ausente: pacote sem mudança na seção → keep, arquivo intacto, status missing', () => {
  const { root, pkg2 } = scenario({ files: { 'harness/notas.txt': 'v2\n' } }, { project: { 'CLAUDE.md': '# Projeto\n' } });
  const own = Buffer.from(`# Projeto\n\n${MARK.project}\n`);
  writeFileSync(abs(root, 'CLAUDE.md'), own);
  const r = update(root, pkg2);
  assert.equal(r.status, 0, r.out);
  assert.ok(hasPlanLine(r.out, 'keep', 'CLAUDE.md'), r.out);
  assert.deepEqual(readFileSync(abs(root, 'CLAUDE.md')), own);
  assert.ok(hasPlanLine(status(root).out, 'missing', 'CLAUDE.md'));
});

test('c16: CLAUDE.md ausente e seção do pacote mudou → conflict (deleted-locally), sem criar o arquivo, saída 3', () => {
  const { root, pkg2 } = scenario({ files: { 'CLAUDE.md': claudeV2('Segunda linha NOVA do pacote') } });
  rmSync(abs(root, 'CLAUDE.md'));
  const r = update(root, pkg2);
  assert.equal(r.status, 3, r.out);
  assert.match(r.out, /conflict CLAUDE\.md \(deleted-locally\)/);
  assert.equal(existsSync(abs(root, 'CLAUDE.md')), false);
});

// ======================= critério 18 — resolve =======================

test('c18: resolve num caminho sem conflito sai 1 e não escreve', () => {
  const { root } = scenario();
  const before = snapshot(root);
  for (const flag of ['--take-incoming', '--keep-local']) {
    const r = resolve(root, 'AGENTS.md', flag);
    assert.equal(r.status, 1, r.out);
  }
  const unmanaged = resolve(root, 'nao/gerenciado.txt', '--keep-local');
  assert.equal(unmanaged.status, 1, unmanaged.out);
  assert.deepEqual(snapshot(root), before);
});

test('c18: resolve --take-incoming grava o conteúdo do pacote; marcador e arquivos de conflicts somem; base = N', () => {
  const pkgText = setLine(AGENTS_V1, 5, 'linha 5 DO PACOTE');
  const { root } = conflictScenario();
  const r = resolve(root, 'AGENTS.md', '--take-incoming');
  assert.equal(r.status, 0, r.out);
  assert.equal(read(root, 'AGENTS.md'), pkgText);
  const manifest = installJson(root);
  assert.equal(manifest.files['AGENTS.md'].conflict, undefined);
  assert.equal(manifest.files['AGENTS.md'].base, sha(pkgText));
  assert.equal(read(root, '.k0d3r/base/AGENTS.md'), pkgText);
  for (const ext of ['incoming', 'merge']) assert.equal(existsSync(abs(root, `.k0d3r/conflicts/AGENTS.md.${ext}`)), false);
  assert.ok(hasPlanLine(status(root).out, 'clean', 'AGENTS.md'));
});

test('c18: resolve --keep-local mantém o local; marcador e arquivos de conflicts somem; base = N e o arquivo fica modified', () => {
  const pkgText = setLine(AGENTS_V1, 5, 'linha 5 DO PACOTE');
  const { root } = conflictScenario();
  const r = resolve(root, 'AGENTS.md', '--keep-local');
  assert.equal(r.status, 0, r.out);
  assert.equal(read(root, 'AGENTS.md'), setLine(AGENTS_V1, 5, 'linha 5 LOCAL'));
  const manifest = installJson(root);
  assert.equal(manifest.files['AGENTS.md'].conflict, undefined);
  assert.equal(manifest.files['AGENTS.md'].base, sha(pkgText));
  assert.equal(read(root, '.k0d3r/base/AGENTS.md'), pkgText);
  for (const ext of ['incoming', 'merge']) assert.equal(existsSync(abs(root, `.k0d3r/conflicts/AGENTS.md.${ext}`)), false);
  assert.ok(hasPlanLine(status(root).out, 'modified', 'AGENTS.md'));
});

test('c18: resolve --take-incoming num conflito deleted-locally recria o arquivo com o conteúdo do pacote', () => {
  const pkgText = setLine(AGENTS_V1, 2, 'linha 2 NOVA');
  const { root, pkg2 } = scenario({ files: { 'AGENTS.md': pkgText } });
  rmSync(abs(root, 'AGENTS.md'));
  assert.equal(update(root, pkg2).status, 3);
  const r = resolve(root, 'AGENTS.md', '--take-incoming');
  assert.equal(r.status, 0, r.out);
  assert.equal(read(root, 'AGENTS.md'), pkgText);
  assert.equal(installJson(root).files['AGENTS.md'].conflict, undefined);
});

test('c18: resolve sem --yes e sem terminal sai 2 sem escrever; --dry-run sai 0 sem escrever', () => {
  const { root } = conflictScenario();
  const before = snapshot(root);
  const noYes = run(['resolve', 'AGENTS.md', '--root', root, '--take-incoming']);
  assert.equal(noYes.status, 2, noYes.out);
  assert.deepEqual(snapshot(root), before);
  const dry = run(['resolve', 'AGENTS.md', '--root', root, '--take-incoming', '--dry-run']);
  assert.equal(dry.status, 0, dry.out);
  assert.deepEqual(snapshot(root), before);
});

// ======================= critério 19 — status =======================

test('c19: status sem install.json sai 1 e não escreve; com install.json ilegível também sai 1', () => {
  const root = makeProject({ 'AGENTS.md': 'do projeto\n' });
  const before = snapshot(root);
  const r = status(root);
  assert.equal(r.status, 1, r.out);
  assert.equal(status(root, ['--json']).status, 1);
  assert.deepEqual(snapshot(root), before);

  writeTree(root, { '.k0d3r/install.json': '{ isto não é json' });
  const broken = snapshot(root);
  const r2 = status(root);
  assert.equal(r2.status, 1, r2.out);
  assert.equal(status(root, ['--json']).status, 1);
  assert.deepEqual(snapshot(root), broken);
});

test('c19: status numa instalação recém-feita: tudo clean, mostra a versão e não escreve (nem mtime)', () => {
  const { root } = scenario();
  const snap = snapshot(root);
  const r = status(root);
  assert.equal(r.status, 0, r.out);
  for (const rel of Object.keys(installJson(root).files)) assert.ok(hasPlanLine(r.out, 'clean', rel), `${rel}\n${r.out}`);
  assert.match(r.out, /0\.1\.0/);
  assert.deepEqual(snapshot(root), snap);
});

// clean / modified / missing / conflict numa mesma instalação (a saída é 0 mesmo assim).
function mixedStates() {
  const s = scenario({ files: { 'AGENTS.md': setLine(AGENTS_V1, 5, 'linha 5 DO PACOTE'), 'harness/novo.txt': 'novo\n' } });
  writeFileSync(abs(s.root, 'AGENTS.md'), setLine(AGENTS_V1, 5, 'linha 5 LOCAL'));
  writeFileSync(abs(s.root, 'harness/notas.txt'), 'editado\n');
  rmSync(abs(s.root, 'harness/core/contract.json'));
  assert.equal(update(s.root, s.pkg2).status, 3);
  return s;
}

test('c19: status lista clean, modified, missing e conflict, sai 0 e não escreve', () => {
  const { root } = mixedStates();
  const snap = snapshot(root);
  const r = status(root);
  assert.equal(r.status, 0, r.out);
  assert.ok(hasPlanLine(r.out, 'conflict', 'AGENTS.md'), r.out);
  assert.ok(hasPlanLine(r.out, 'modified', 'harness/notas.txt'), r.out);
  assert.ok(hasPlanLine(r.out, 'missing', 'harness/core/contract.json'), r.out);
  assert.ok(hasPlanLine(r.out, 'clean', 'harness/novo.txt'), r.out);
  assert.deepEqual(snapshot(root), snap);
});

test('c19: status --json é uma linha com installed, version, contractVersion, target, interrupted e files', () => {
  const { root } = mixedStates();
  const snap = snapshot(root);
  const r = status(root, ['--json']);
  assert.equal(r.status, 0, r.out);
  const lines = r.stdout.trim().split('\n');
  assert.equal(lines.length, 1, r.stdout);
  const j = JSON.parse(lines[0]);
  assert.equal(j.installed, true);
  assert.equal(j.version, installJson(root).package.version);
  assert.equal(j.contractVersion, 1);
  assert.equal(j.target, 'local');
  assert.equal(j.interrupted, false);
  assert.equal(j.files['AGENTS.md'], 'conflict');
  assert.equal(j.files['harness/notas.txt'], 'modified');
  assert.equal(j.files['harness/core/contract.json'], 'missing');
  assert.equal(j.files['harness/novo.txt'], 'clean');
  assert.deepEqual(Object.keys(j.files).sort(), Object.keys(installJson(root).files).sort());
  assert.deepEqual(snapshot(root), snap);
});

test('c19: status --json --source traz available com a versão do pacote e a regra de compatibilidade', () => {
  const { root, pkg2 } = scenario({ files: { 'harness/notas.txt': 'v2\n' } });
  const ok = JSON.parse(status(root, ['--json', '--source', pkg2]).stdout.trim());
  assert.deepEqual(ok.available, { version: '0.2.0', compatible: true });

  const pkgFar = makeVersion('0.3.0', { compatibleFrom: '0.2.0' });
  const snap = snapshot(root);
  const far = JSON.parse(status(root, ['--json', '--source', pkgFar]).stdout.trim());
  assert.deepEqual(far.available, { version: '0.3.0', compatible: false });
  assert.deepEqual(snapshot(root), snap);
});
