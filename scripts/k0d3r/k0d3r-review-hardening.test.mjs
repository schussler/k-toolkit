// Testes da revisão das correções (security-reviewer e code-reviewer, 2026-12-03), escritos pela sessão depois do
// código existente e provados vermelhos contra ele (verification.md, regra 6). Cada caso tem o controle: o mesmo
// cenário sem o defeito plantado funciona.
// Spec: docs/in-progress/processo/harness-mult-runtime-atualizavel.md, "Registro da execução das correções".
// Run: node --test scripts/k0d3r/k0d3r-review-hardening.test.mjs

import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, symlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { cleanup, install, makePackage, makeProject, readJson, run, sha, snapshot, tmp } from './fixtures.mjs';

after(cleanup);

const abs = (root, rel) => path.join(root, rel);
const put = (root, rel, text) => {
  mkdirSync(path.dirname(abs(root, rel)), { recursive: true });
  writeFileSync(abs(root, rel), text);
};
const rollback = (root, pkg, extra = []) => run(['rollback', '--root', root, '--source', pkg, '--yes', ...extra]);
const empty = (dir) => readdirSync(dir).length === 0;

function plantJournal(root, id, journal, files = {}) {
  put(root, `.k0d3r/backups/${id}/journal.json`, JSON.stringify(journal));
  for (const [rel, text] of Object.entries(files)) put(root, `.k0d3r/backups/${id}/files/${rel}`, text);
}

// --- links simbólicos abaixo dos diretórios do estado -----------------------------------------------------

test('backups/9999 plantado e backups/10000/files como link: install recusa e nada sai da raiz', () => {
  const pkg = makePackage();
  const project = makeProject({ 'CLAUDE.md': '# Projeto\n\nSEGREDO-DO-PROJETO\n' });
  const outside = tmp('k0d3r-out-');
  mkdirSync(abs(project, '.k0d3r/backups/9999'), { recursive: true });
  mkdirSync(abs(project, '.k0d3r/backups/10000'), { recursive: true });
  symlinkSync(outside, abs(project, '.k0d3r/backups/10000/files'));
  const r = install(project, pkg);
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /link simbólico: \.k0d3r\/backups\/10000\/files/);
  assert.ok(empty(outside), 'nada foi gravado no destino do link');
});

test('controle: com backups/9999 e 10000 vazios, o install grava num id novo e o rollback acha esse journal', () => {
  const pkg = makePackage();
  const project = makeProject({ 'CLAUDE.md': '# Projeto\n' });
  mkdirSync(abs(project, '.k0d3r/backups/9999'), { recursive: true });
  mkdirSync(abs(project, '.k0d3r/backups/10000'), { recursive: true });
  const r = install(project, pkg);
  assert.equal(r.status, 0, r.out);
  assert.ok(existsSync(abs(project, '.k0d3r/backups/10001/journal.json')), 'o backup novo não reaproveita um diretório existente');
  const rb = rollback(project, pkg, ['--dry-run']);
  assert.equal(rb.status, 0, rb.out);
  assert.match(rb.out, /backup 10001/, 'a ordem dos ids é numérica: 10001 vem depois de 9999');
});

test('rollback --force com backups/<id>/discarded como link: recusa e nada sai da raiz', () => {
  const pkg = makePackage();
  const project = makeProject({ 'AGENTS.md': 'agents do usuário\n' });
  const outside = tmp('k0d3r-out-');
  plantJournal(project, '0001', { id: '0001', operation: 'install', from: null, to: '0.1.0', state: 'complete', entries: [{ path: 'AGENTS.md', before: null, after: sha('outra coisa\n') }] });
  symlinkSync(outside, abs(project, '.k0d3r/backups/0001/discarded'));
  const r = rollback(project, pkg, ['--force']);
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /link simbólico: \.k0d3r\/backups\/0001\/discarded/);
  assert.ok(empty(outside), 'nada foi gravado no destino do link');
  assert.equal(readFileSync(abs(project, 'AGENTS.md'), 'utf8'), 'agents do usuário\n');
});

test('rollback com backups/<id>/files como link: recusa ler a cópia de fora', () => {
  const pkg = makePackage();
  const project = makeProject({});
  const outside = tmp('k0d3r-out-');
  writeFileSync(path.join(outside, 'AGENTS.md'), 'conteúdo de fora\n');
  plantJournal(project, '0001', { id: '0001', operation: 'install', from: null, to: '0.1.0', state: 'in-progress', entries: [{ path: 'AGENTS.md', before: sha('conteúdo de fora\n'), after: null }] });
  symlinkSync(outside, abs(project, '.k0d3r/backups/0001/files'));
  const r = rollback(project, pkg);
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /link simbólico: \.k0d3r\/backups\/0001\/files/);
  assert.ok(!existsSync(abs(project, 'AGENTS.md')), 'nada de fora foi restaurado no projeto');
});

test('update com .k0d3r/base/harness como link: recusa e não leva texto de fora para o merge', () => {
  const pkg = makePackage();
  const project = makeProject({ 'CLAUDE.md': '# Projeto\n' });
  assert.equal(install(project, pkg).status, 0);
  writeFileSync(abs(project, 'harness/notas.txt'), 'edição local\n');
  const outside = path.join(tmp('k0d3r-out-'), 'alvo');
  renameSync(abs(project, '.k0d3r/base/harness'), outside);
  writeFileSync(path.join(outside, 'notas.txt'), 'LINHA-SECRETA-DE-FORA\n');
  symlinkSync(outside, abs(project, '.k0d3r/base/harness'));
  const before = snapshot(project);
  const next = makePackage({ version: '0.2.0', files: { 'harness/notas.txt': 'notas v2 do pacote\n' } });
  const r = run(['update', '--root', project, '--source', next, '--yes']);
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /link simbólico: \.k0d3r\/base\/harness/);
  assert.deepEqual(snapshot(project), before, 'nada muda no projeto');
});

// --- manifesto com caixa diferente ------------------------------------------------------------------------

function installedWithManifest(mutate) {
  const pkg = makePackage();
  const project = makeProject({ 'CLAUDE.md': '# Projeto\n\nTEXTO DO USUÁRIO\n' });
  assert.equal(install(project, pkg).status, 0);
  const m = readJson(project, '.k0d3r/install.json');
  mutate(m, readFileSync(abs(project, 'CLAUDE.md')));
  writeFileSync(abs(project, '.k0d3r/install.json'), JSON.stringify(m, null, 2));
  return project;
}

test('manifesto com a chave claude.md (outra caixa) não apaga o CLAUDE.md no update', () => {
  const project = installedWithManifest((m, cur) => { m.files['claude.md'] = { kind: 'file', base: sha(cur) }; });
  const next = makePackage({ version: '0.2.0', files: { 'harness/notas.txt': 'v2\n' } });
  const r = run(['update', '--root', project, '--source', next, '--yes']);
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /claude\.md/);
  assert.ok(existsSync(abs(project, 'CLAUDE.md')), 'o CLAUDE.md continua lá');
});

test('manifesto com CLAUDE.md como kind file é recusado', () => {
  const project = installedWithManifest((m, cur) => { m.files['CLAUDE.md'] = { kind: 'file', base: sha(cur) }; });
  const r = run(['status', '--root', project]);
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /CLAUDE\.md/);
});

test('manifesto com duas chaves que só diferem na caixa é recusado', () => {
  const project = installedWithManifest((m) => { m.files['HARNESS/notas.txt'] = { ...m.files['harness/notas.txt'] }; });
  const r = run(['status', '--root', project]);
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /HARNESS\/notas\.txt/);
});

test('controle: o manifesto do install, intacto, passa no status', () => {
  const project = installedWithManifest(() => {});
  const r = run(['status', '--root', project]);
  assert.equal(r.status, 0, r.out);
});

// --- rollback com manifesto ilegível ----------------------------------------------------------------------

test('rollback --force desfaz o install mesmo com o install.json ilegível', () => {
  const pkg = makePackage();
  const project = makeProject({ 'CLAUDE.md': '# Projeto\n' });
  assert.equal(install(project, pkg).status, 0);
  writeFileSync(abs(project, '.k0d3r/install.json'), '{ quebrado');
  const r = rollback(project, pkg, ['--force']);
  assert.equal(r.status, 0, r.out);
  assert.ok(!existsSync(abs(project, '.k0d3r/install.json')), 'o install foi desfeito');
  assert.equal(readFileSync(abs(project, 'CLAUDE.md'), 'utf8'), '# Projeto\n');
});

test('rollback continua recusando um install.json com caminho fora do conjunto gerenciado', () => {
  const project = installedWithManifest((m) => { m.files['src.txt'] = { kind: 'file' }; });
  const r = rollback(project, makePackage());
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /src\.txt/);
});

// --- campos do journal que vão para o terminal ------------------------------------------------------------

test('journal com operação ou versão fora do formato é recusado e não manda escape ao terminal', () => {
  for (const bad of [{ operation: 'install\u001b[2J' }, { from: '0.1.0\u001b]0;x\u0007' }, { to: 'nao-semver' }]) {
    const project = makeProject({});
    plantJournal(project, '0001', { id: '0001', operation: 'install', from: null, to: '0.1.0', state: 'in-progress', entries: [{ path: 'AGENTS.md', before: null, after: null }], ...bad });
    const r = rollback(project, makePackage());
    assert.equal(r.status, 1, `${JSON.stringify(bad)}: ${r.out}`);
    assert.ok(!r.out.includes('\u001b'), `${JSON.stringify(bad)}: a saída leva um escape de terminal`);
  }
});

test('controle: journal bem formado de install interrompido é desfeito', () => {
  const project = makeProject({});
  plantJournal(project, '0001', { id: '0001', operation: 'install', from: null, to: '0.1.0', state: 'in-progress', entries: [{ path: 'AGENTS.md', before: null, after: sha('x\n') }] });
  put(project, 'AGENTS.md', 'x\n');
  const r = rollback(project, makePackage());
  assert.equal(r.status, 0, r.out);
  assert.ok(!existsSync(abs(project, 'AGENTS.md')));
});

// --- segunda revisão de segurança (2026-12-03) ------------------------------------------------------------

test('diretório plantado com id enorme não esconde o backup novo nem a operação interrompida', () => {
  const pkg = makePackage();
  const project = makeProject({ 'CLAUDE.md': '# Projeto\n' });
  mkdirSync(abs(project, '.k0d3r/backups/1000000000000000000000'), { recursive: true });
  const crash = run(['install', '--root', project, '--source', pkg, '--yes'], { env: { K0D3R_CRASH_AFTER_WRITES: '2' } });
  assert.notEqual(crash.status, 0, crash.out);
  const st = run(['status', '--root', project, '--source', pkg, '--json']);
  const install2 = install(project, pkg);
  assert.equal(install2.status, 1, 'a operação interrompida é vista: ' + install2.out);
  assert.match(install2.out, /interrompida/);
  assert.ok(existsSync(abs(project, '.k0d3r/backups/0001/journal.json')), 'o backup usa o id seguinte aos ids válidos: ' + st.out);
});

test('diretório plantado no teto dos ids: o install recusa sem gravar', () => {
  const pkg = makePackage();
  const project = makeProject({ 'CLAUDE.md': '# Projeto\n' });
  mkdirSync(abs(project, '.k0d3r/backups/999999999'), { recursive: true });
  const before = snapshot(project);
  const r = install(project, pkg);
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /id de backup livre/);
  assert.deepEqual(snapshot(project), before);
});

test('caminho com caractere de controle no journal é recusado e a saída não leva escape', () => {
  const project = makeProject({ 'CLAUDE.md': '# Projeto\n' });
  const cur = readFileSync(abs(project, 'CLAUDE.md'));
  plantJournal(project, '0001', {
    id: '0001', operation: 'install', from: null, to: '0.1.0', state: 'in-progress',
    entries: [{ path: 'CLAUDE.md', before: null, after: sha(cur) }, { path: 'harness/zz\u001b[1A\u001b[2K\r  restore harness/notas.txt', before: null, after: null }],
  });
  const r = rollback(project, makePackage());
  assert.equal(r.status, 1, r.out);
  assert.ok(!r.out.includes('\u001b'), 'a saída leva um escape de terminal');
  assert.ok(existsSync(abs(project, 'CLAUDE.md')), 'o CLAUDE.md continua lá');
});

test('campos do manifesto que vão para o terminal: alvo com escape não chega cru, contractVersion precisa ser inteiro', () => {
  const withTarget = installedWithManifest((m) => { m.target = 'local\u001b[2J'; });
  const r1 = run(['status', '--root', withTarget]);
  assert.equal(r1.status, 1, r1.out);
  assert.ok(!r1.out.includes('\u001b'), 'a saída leva um escape de terminal');
  const withContract = installedWithManifest((m) => { m.package.contractVersion = '1\u001b[2J'; });
  const r2 = run(['status', '--root', withContract]);
  assert.equal(r2.status, 1, r2.out);
  assert.ok(!r2.out.includes('\u001b'));
});

test('diretório gerenciado trocado por link: status e update recusam e não copiam conteúdo de fora', () => {
  const pkg = makePackage();
  const project = makeProject({ 'CLAUDE.md': '# Projeto\n' });
  assert.equal(install(project, pkg).status, 0);
  const outside = path.join(tmp('k0d3r-out-'), 'alvo');
  renameSync(abs(project, 'harness'), outside);
  writeFileSync(path.join(outside, 'notas.txt'), 'SEGREDO-CANARIO-FORA\n');
  symlinkSync(outside, abs(project, 'harness'));
  const st = run(['status', '--root', project]);
  assert.equal(st.status, 1, st.out);
  assert.match(st.out, /link simbólico: harness/);
  const next = makePackage({ version: '0.2.0', files: { 'harness/notas.txt': 'notas v2 do pacote\n' } });
  const up = run(['update', '--root', project, '--source', next, '--yes']);
  assert.equal(up.status, 1, up.out);
  assert.ok(!existsSync(abs(project, '.k0d3r/conflicts/harness/notas.txt.merge')), 'nada de fora foi copiado para conflicts/');
});

test('manifesto com chave em outra forma Unicode de um caminho do pacote não apaga o arquivo', () => {
  const nfd = 'harness/café.txt';
  const nfc = 'harness/café.txt';
  const pkg = makePackage({ files: { [nfd]: 'café\n' } });
  const project = makeProject({ 'CLAUDE.md': '# Projeto\n' });
  assert.equal(install(project, pkg).status, 0);
  const m = readJson(project, '.k0d3r/install.json');
  m.files[nfc] = { kind: 'file', base: sha('café\n') };
  writeFileSync(abs(project, '.k0d3r/install.json'), JSON.stringify(m, null, 2));
  const next = makePackage({ version: '0.2.0', files: { [nfd]: 'café v2\n' } });
  const r = run(['update', '--root', project, '--source', next, '--yes']);
  assert.equal(r.status, 1, r.out);
  assert.ok(existsSync(abs(project, nfd)), 'o arquivo do pacote continua lá');
});
