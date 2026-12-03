// Tests for the k0d3r CLI, fatia A (critérios 1–9: release e instalação).
// Run: node --test scripts/k0d3r/k0d3r-release-install.test.mjs
// Written from the spec alone (docs/in-progress/processo/harness-mult-runtime-atualizavel.md, "Plano de build —
// fase 2"). The CLI is exercised only through its command line, on throwaway packages and projects.
// Refusals and the "nothing is written" proofs come first.

import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import {
  MANAGED_ALL, MANAGED_FILES, MARK, PKG_SECTION, SECTION_HEADING, cleanup, expectedRelease, hasPlanLine, install,
  listAll, makePackage, makeProject, packageFiles, read, readJson, run, sectionOf, sha, snapshot, tmp,
} from './fixtures.mjs';

after(cleanup);

const PAST = new Date('2020-01-01T00:00:00Z');
const touchAllIntoThePast = (dir) => {
  for (const rel of listAll(dir)) {
    try {
      utimesSync(path.join(dir, rel), PAST, PAST);
    } catch {
      /* directories and links are not part of the comparison */
    }
  }
};
const fileMtimes = (dir) =>
  Object.fromEntries(Object.entries(snapshot(dir)).filter(([, v]) => v.type === 'file').map(([k, v]) => [k, v.mtimeMs]));

const canonical = (v) =>
  Array.isArray(v) ? v.map(canonical)
    : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canonical(v[k])]))
      : v;

// ======================= critério 3 — integridade e caminhos (recusas primeiro) =======================

test('c3: arquivo do pacote alterado depois do release → install sai 1, nomeia o caminho e não escreve nada', () => {
  const pkg = makePackage();
  writeFileSync(path.join(pkg, 'AGENTS.md'), '# adulterado\n');
  const root = makeProject();
  const r = install(root, pkg);
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /AGENTS\.md/);
  assert.deepEqual(listAll(root), []);
});

test('c3: arquivo gerenciado acrescentado ao pacote depois do release → install sai 1 nomeando-o, sem escrever', () => {
  const pkg = makePackage();
  writeFileSync(path.join(pkg, 'harness/novo.txt'), 'novo\n');
  const root = makeProject();
  const r = install(root, pkg);
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /harness\/novo\.txt/);
  assert.deepEqual(listAll(root), []);
});

test('c3: arquivo listado no release e ausente do pacote → install sai 1 nomeando-o, sem escrever', () => {
  const pkg = makePackage();
  rmSyncFile(path.join(pkg, 'harness/notas.txt'));
  const root = makeProject();
  const r = install(root, pkg);
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /harness\/notas\.txt/);
  assert.deepEqual(listAll(root), []);
});

test('c3: seção do CLAUDE.md do pacote alterada depois do release → install sai 1 nomeando CLAUDE.md, sem escrever', () => {
  const pkg = makePackage();
  writeFileSync(path.join(pkg, 'CLAUDE.md'), packageFiles()['CLAUDE.md'].replace('Segunda linha', 'Linha trocada'));
  const root = makeProject();
  const r = install(root, pkg);
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /CLAUDE\.md/);
  assert.deepEqual(listAll(root), []);
});

test('c3: pacote sem harness/release.json → install sai 1 e não escreve', () => {
  const pkg = makePackage({ release: false });
  const root = makeProject();
  const r = install(root, pkg);
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /release\.json/);
  assert.deepEqual(listAll(root), []);
});

// Each path points to a file that exists with the right sha256, so only the path rule can refuse it.
for (const kind of ['..', 'absoluto', '.k0d3r/']) {
  test(`c3: caminho ${kind} no manifesto de release → install sai 1 nomeando o caminho, sem escrever nem sair do projeto`, () => {
    const outside = tmp('k0d3r-outside-');
    const pkg = makePackage();
    let bad;
    if (kind === '..') {
      writeFileSync(path.join(path.dirname(pkg), 'fora-do-pacote.txt'), 'x\n');
      bad = '../fora-do-pacote.txt';
    } else if (kind === 'absoluto') {
      writeFileSync(path.join(outside, 'abs.txt'), 'x\n');
      bad = path.join(outside, 'abs.txt');
    } else {
      bad = '.k0d3r/estado.json';
    }
    const rel = readJson(pkg, 'harness/release.json');
    rel.files.push({ path: bad, kind: 'file', sha256: sha(Buffer.from('x\n')) });
    if (kind === '.k0d3r/') rel.files.at(-1).sha256 = sha(Buffer.from('{}\n'));
    writeFileSync(path.join(pkg, 'harness/release.json'), JSON.stringify(rel, null, 2) + '\n');
    const root = makeProject();
    const before = listAll(outside);
    const r = install(root, pkg);
    assert.equal(r.status, 1, r.out);
    assert.ok(r.out.includes(bad), 'a saída não nomeia ' + bad + ':\n' + r.out);
    assert.deepEqual(listAll(root), []);
    assert.deepEqual(listAll(outside), before);
  });
}

test('c3: caminho com ".." no meio do manifesto de release → install sai 1 nomeando o caminho, sem escrever', () => {
  const pkg = makePackage();
  const bad = 'harness/../AGENTS.md';
  const rel = readJson(pkg, 'harness/release.json');
  rel.files.push({ path: bad, kind: 'file', sha256: sha(packageFilesBytes('AGENTS.md')) });
  writeFileSync(path.join(pkg, 'harness/release.json'), JSON.stringify(rel, null, 2) + '\n');
  const root = makeProject();
  const r = install(root, pkg);
  assert.equal(r.status, 1, r.out);
  assert.ok(r.out.includes(bad), r.out);
  assert.deepEqual(listAll(root), []);
});

// ======================= critério 9 — segurança e escopo (recusas primeiro) =======================

test('c9: --target openbot sai 2 apontando a fase 3, sem escrever', () => {
  const pkg = makePackage();
  const root = makeProject();
  const r = run(['install', '--root', root, '--source', pkg, '--target', 'openbot', '--yes']);
  assert.equal(r.status, 2, r.out);
  assert.match(r.out, /openbot/i);
  assert.match(r.out, /fase 3/i);
  assert.deepEqual(listAll(root), []);
});

test('c9: install.json com target diferente de local → install sai 1 e não escreve', () => {
  const pkg = makePackage();
  const root = makeProject();
  assert.equal(install(root, pkg).status, 0);
  const manifest = readJson(root, '.k0d3r/install.json');
  manifest.target = 'openbot';
  writeFileSync(path.join(root, '.k0d3r/install.json'), JSON.stringify(manifest, null, 2) + '\n');
  const before = snapshot(root);
  const r = install(root, pkg);
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /openbot|target/i);
  assert.deepEqual(snapshot(root), before);
});

test('c9: diretório pai de um destino que é link simbólico → install sai 1 nomeando o caminho, sem gravar nada', () => {
  const pkg = makePackage();
  const outside = tmp('k0d3r-outside-');
  const root = makeProject();
  symlinkSync(outside, path.join(root, 'harness'));
  const before = snapshot(root);
  const r = install(root, pkg);
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /harness/);
  assert.deepEqual(listAll(outside), []);
  assert.deepEqual(snapshot(root), before);
});

test('c9: destino que é link simbólico para fora do projeto → install sai 1, o alvo do link fica intacto e nada é gravado', () => {
  const pkg = makePackage();
  const outside = tmp('k0d3r-outside-');
  writeFileSync(path.join(outside, 'alvo.md'), 'ORIGINAL\n');
  const root = makeProject();
  symlinkSync(path.join(outside, 'alvo.md'), path.join(root, 'AGENTS.md'));
  const before = snapshot(root);
  const r = install(root, pkg);
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /AGENTS\.md/);
  assert.equal(read(outside, 'alvo.md'), 'ORIGINAL\n');
  assert.deepEqual(snapshot(root), before);
});

// ======================= critério 7 — dry-run e confirmação =======================

test('c7: sem --yes e sem terminal, install imprime o plano, não escreve e sai 2', () => {
  const pkg = makePackage();
  const root = makeProject();
  const r = run(['install', '--root', root, '--source', pkg]);
  assert.equal(r.status, 2, r.out);
  assert.match(r.out, /--yes/);
  for (const f of MANAGED_ALL) assert.ok(hasPlanLine(r.out, 'create', f), `plano sem "create ${f}":\n${r.out}`);
  assert.deepEqual(listAll(root), []);
});

test('c7: --dry-run imprime as linhas "create …", não escreve nada (nem .k0d3r/) e sai 0', () => {
  const pkg = makePackage();
  const root = makeProject();
  const r = run(['install', '--root', root, '--source', pkg, '--dry-run']);
  assert.equal(r.status, 0, r.out);
  for (const f of MANAGED_ALL) assert.ok(hasPlanLine(r.out, 'create', f), `plano sem "create ${f}":\n${r.out}`);
  assert.deepEqual(listAll(root), []);
  assert.equal(existsSync(path.join(root, '.k0d3r')), false);
});

// ======================= critério 8 — arquivo existente e diferente =======================

test('c8: AGENTS.md do projeto diferente do pacote não é sobrescrito: conflict (existing-file), .incoming, resto instalado, saída 3', () => {
  const pkg = makePackage();
  const mine = '# AGENTS do projeto\n\nregras proprias\n';
  const root = makeProject({ 'AGENTS.md': mine });
  const r = install(root, pkg);
  assert.equal(r.status, 3, r.out);
  assert.ok(hasPlanLine(r.out, 'conflict', 'AGENTS.md'), r.out);
  assert.match(r.out, /existing-file/);
  assert.equal(read(root, 'AGENTS.md'), mine, 'o arquivo local foi alterado');
  assert.equal(read(root, '.k0d3r/conflicts/AGENTS.md.incoming'), read(pkg, 'AGENTS.md'));
  for (const f of MANAGED_FILES.filter((x) => x !== 'AGENTS.md')) assert.equal(read(root, f), read(pkg, f), f);
  assert.equal(readJson(root, '.k0d3r/install.json').files['AGENTS.md'].conflict, true);
  assert.equal(readJson(root, '.k0d3r/install.json').files['harness/notas.txt'].conflict, undefined);
});

test('c8: seção do CLAUDE.md do projeto presente e diferente do pacote → conflict (existing-file), CLAUDE.md intacto, saída 3', () => {
  const pkg = makePackage();
  const mine = `# CLAUDE.md\n\n${SECTION_HEADING}\n\nminha versao da secao\n\n## Outro\n\nfim\n`;
  const root = makeProject({ 'CLAUDE.md': mine });
  const r = install(root, pkg);
  assert.equal(r.status, 3, r.out);
  assert.ok(hasPlanLine(r.out, 'conflict', 'CLAUDE.md'), r.out);
  assert.match(r.out, /existing-file/);
  assert.equal(read(root, 'CLAUDE.md'), mine);
  assert.equal(read(root, '.k0d3r/conflicts/CLAUDE.md.incoming').trimEnd(), PKG_SECTION.trimEnd());
  assert.equal(readJson(root, '.k0d3r/install.json').files['CLAUDE.md'].conflict, true);
});

// ======================= critério 4 — install num projeto vazio =======================

test('c4: install num projeto vazio cria todo o conjunto com o conteúdo do pacote e sai 0', () => {
  const pkg = makePackage();
  const root = makeProject();
  const r = install(root, pkg);
  assert.equal(r.status, 0, r.out);
  for (const f of MANAGED_FILES) assert.equal(read(root, f), read(pkg, f), 'conteúdo diferente em ' + f);
});

test('c4: nada fora do conjunto gerenciado é copiado do pacote (README, outros commands, .k0d3r do pacote)', () => {
  const pkg = makePackage();
  const root = makeProject();
  assert.equal(install(root, pkg).status, 0);
  const files = listAll(root).filter((p) => !p.startsWith('.k0d3r/') && p !== '.k0d3r');
  for (const p of ['README.md', '.claude/commands/outro.md', 'docs/x.md', 'scripts/outro.mjs', 'harness/release.json']) {
    assert.ok(!files.includes(p), p + ' não deveria ter sido instalado');
  }
  assert.equal(existsSync(path.join(root, '.k0d3r/estado.json')), false);
  const stray = Object.entries(snapshot(root))
    .filter(([p, v]) => v.type === 'file' && !p.startsWith('.k0d3r/') && !MANAGED_ALL.includes(p))
    .map(([p]) => p);
  assert.deepEqual(stray, []);
});

test('c4: o CLAUDE.md criado tem só "# CLAUDE.md" e a seção do pacote', () => {
  const pkg = makePackage();
  const root = makeProject();
  assert.equal(install(root, pkg).status, 0);
  const nonBlank = (s) => s.split('\n').filter((l) => l.trim() !== '');
  assert.deepEqual(nonBlank(read(root, 'CLAUDE.md')), ['# CLAUDE.md', ...nonBlank(PKG_SECTION)]);
  assert.ok(read(root, 'CLAUDE.md').startsWith('# CLAUDE.md\n'));
  assert.ok(!read(root, 'CLAUDE.md').includes(MARK.project), 'texto do projeto do pacote vazou para o alvo');
});

test('c4: install.json no formato da spec, com chaves ordenadas, sem caminho absoluto, timestamp nem conteúdo', () => {
  const pkg = makePackage();
  const root = makeProject();
  assert.equal(install(root, pkg).status, 0);
  const text = read(root, '.k0d3r/install.json');
  const m = JSON.parse(text);
  const rel = readJson(pkg, 'harness/release.json');
  assert.equal(m.manifestVersion, 1);
  assert.equal(m.target, 'local');
  assert.deepEqual(m.package, { name: 'k0d3r-harness', version: '0.1.0', contractVersion: 1 });
  assert.deepEqual(m.adapters, ['claude', 'codex']);
  assert.deepEqual(Object.keys(m.files).sort(), MANAGED_ALL);
  for (const e of rel.files) {
    assert.equal(m.files[e.path].kind, e.kind, e.path);
    assert.equal(m.files[e.path].base, e.sha256, 'base de ' + e.path);
    assert.equal(m.files[e.path].conflict, undefined, e.path);
  }
  assert.equal(text.trimEnd(), JSON.stringify(canonical(m), null, 2), 'chaves fora de ordem ou indentação diferente de 2 espaços');
  assert.ok(!text.includes(root) && !text.includes(pkg), 'caminho absoluto no install.json');
  assert.doesNotMatch(text, /\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/, 'timestamp no install.json');
  for (const k of Object.values(MARK)) assert.ok(!text.includes(k), 'conteúdo de arquivo no install.json: ' + k);
});

test('c4: .k0d3r/base/<path> guarda a base de cada item e bate com o sha256 registrado', () => {
  const pkg = makePackage();
  const root = makeProject();
  assert.equal(install(root, pkg).status, 0);
  const m = readJson(root, '.k0d3r/install.json');
  for (const [p, e] of Object.entries(m.files)) {
    const f = path.join('.k0d3r/base', p);
    assert.ok(existsSync(path.join(root, f)), 'falta ' + f);
    const content = read(root, f);
    if (e.kind === 'file') assert.equal(sha(Buffer.from(content)), e.base, p);
    else assert.equal(sha(Buffer.from(sectionOf(content) ?? content)), e.base, p);
  }
});

test('c4: .k0d3r/.gitignore ignora backups/ e conflicts/ e não ignora install.json nem base/', () => {
  const pkg = makePackage();
  const root = makeProject();
  assert.equal(install(root, pkg).status, 0);
  const lines = read(root, '.k0d3r/.gitignore').split('\n').map((l) => l.trim()).filter(Boolean);
  assert.ok(lines.some((l) => /^\/?backups\/?$/.test(l)), lines.join('|'));
  assert.ok(lines.some((l) => /^\/?conflicts\/?$/.test(l)), lines.join('|'));
  assert.ok(!lines.some((l) => /install\.json|base|^\*+$/.test(l)), lines.join('|'));
});

test('c4: sem --root, o projeto-alvo é o diretório atual', () => {
  const pkg = makePackage();
  const root = makeProject();
  const r = run(['install', '--source', pkg, '--yes'], { cwd: root });
  assert.equal(r.status, 0, r.out);
  assert.equal(read(root, 'AGENTS.md'), read(pkg, 'AGENTS.md'));
});

// ======================= critério 5 — CLAUDE.md do projeto =======================

test('c5: CLAUDE.md com texto do projeto recebe a seção ao fim e o resto fica byte a byte igual', () => {
  const pkg = makePackage();
  const mine = `# CLAUDE.md\n\nRegras do projeto ${MARK.project}\r\ncom CRLF e acentuação: ação\n\n## Meu bloco\n\ntexto\n`;
  const root = makeProject({ 'CLAUDE.md': mine });
  const r = install(root, pkg);
  assert.equal(r.status, 0, r.out);
  assert.ok(hasPlanLine(r.out, 'create', 'CLAUDE.md') || hasPlanLine(r.out, 'update', 'CLAUDE.md') || hasPlanLine(r.out, 'merge', 'CLAUDE.md'), r.out);
  const after = read(root, 'CLAUDE.md');
  assert.ok(after.startsWith(mine), 'o texto do projeto foi alterado');
  assert.ok(after.slice(mine.length).includes(PKG_SECTION.trimEnd()), 'a seção não foi anexada ao fim');
  assert.equal(after.split(SECTION_HEADING).length, 2, 'a seção aparece mais de uma vez');
  assert.equal(readJson(root, '.k0d3r/install.json').files['CLAUDE.md'].base, sha(Buffer.from(PKG_SECTION)));
});

test('c5: seção já presente e igual à do pacote → adopt, CLAUDE.md não é gravado (bytes e mtime iguais)', () => {
  const pkg = makePackage();
  const mine = `# CLAUDE.md\n\nantes ${MARK.project}\n\n${PKG_SECTION}\n## Depois\n\ntexto depois\n`;
  const root = makeProject({ 'CLAUDE.md': mine });
  utimesSync(path.join(root, 'CLAUDE.md'), PAST, PAST);
  const before = snapshot(root)['CLAUDE.md'];
  const r = install(root, pkg);
  assert.equal(r.status, 0, r.out);
  assert.ok(hasPlanLine(r.out, 'adopt', 'CLAUDE.md'), r.out);
  assert.deepEqual(snapshot(root)['CLAUDE.md'], before);
  assert.equal(readJson(root, '.k0d3r/install.json').files['CLAUDE.md'].base, sha(Buffer.from(PKG_SECTION)));
});

// ======================= critério 6 — idempotência =======================

test('c6: segundo install na mesma versão sai 0, não altera arquivo nem mtime, não cria backup e diz que não há nada a fazer', () => {
  const pkg = makePackage();
  const root = makeProject({ 'CLAUDE.md': `# CLAUDE.md\n\n${MARK.project}\n` });
  assert.equal(install(root, pkg).status, 0);
  touchAllIntoThePast(root);
  const before = snapshot(root);
  const r = install(root, pkg);
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /nada a fazer/i);
  // O primeiro install tem o seu backup (critério 20): o segundo não cria outro, e nada mais muda.
  assert.deepEqual(snapshot(root), before);
});

test('c6: segundo install sem --yes (nada a gravar) também sai 0, sem pedir confirmação', () => {
  const pkg = makePackage();
  const root = makeProject();
  assert.equal(install(root, pkg).status, 0);
  const r = run(['install', '--root', root, '--source', pkg]);
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /nada a fazer/i);
});

// ======================= critério 9 — a saída não mostra conteúdo =======================

test('c9: a saída de install, de --dry-run e de conflito não imprime o conteúdo dos arquivos', () => {
  const pkg = makePackage();
  const runs = [
    run(['install', '--root', makeProject(), '--source', pkg, '--dry-run']),
    install(makeProject(), pkg),
    install(makeProject({ 'AGENTS.md': `meu ${MARK.project}\n` }), pkg),
  ];
  for (const r of runs) {
    for (const k of Object.values(MARK)) assert.ok(!r.out.includes(k), 'a saída imprimiu conteúdo: ' + k + '\n' + r.out);
    assert.ok(!r.out.includes('Instrucoes do Codex'));
  }
});

// ======================= critério 1 — release =======================

test('c1: release num pacote sem release.json o cria com versão 0.1.0, files ordenado, sha256 corretos, seção e adapters', () => {
  const pkg = makePackage({ release: false });
  const r = run(['release', '--source', pkg]);
  assert.equal(r.status, 0, r.out);
  const text = read(pkg, 'harness/release.json');
  const rel = JSON.parse(text);
  const exp = expectedRelease(pkg);
  assert.equal(rel.name, 'k0d3r-harness');
  assert.equal(rel.version, '0.1.0');
  assert.equal(rel.compatibleFrom, '0.1.0');
  assert.equal(rel.contractVersion, 1);
  assert.deepEqual(rel.requires, { node: '>=20' });
  assert.deepEqual(rel.adapters, ['claude', 'codex']);
  assert.deepEqual(rel.files.map((f) => f.path), exp.files.map((f) => f.path), 'conjunto gerenciado ou ordem diferentes');
  assert.deepEqual(rel.files.map((f) => f.path), [...rel.files.map((f) => f.path)].sort());
  for (const f of rel.files) {
    const e = exp.files.find((x) => x.path === f.path);
    assert.equal(f.kind, e.kind, f.path);
    assert.equal(f.sha256, e.sha256, 'sha256 de ' + f.path);
  }
  const claude = rel.files.find((f) => f.path === 'CLAUDE.md');
  assert.equal(claude.kind, 'section');
  assert.equal(claude.heading, SECTION_HEADING);
  assert.equal(claude.sha256, sha(Buffer.from(PKG_SECTION)));
  assert.equal(text, JSON.stringify(rel, null, 2) + '\n', 'formato: JSON com 2 espaços e quebra de linha final');
});

test('c1: o conjunto gerenciado traz os entry/evidence dos adapters, sem repetição, e deixa de fora release.json e .k0d3r', () => {
  const pkg = makePackage({ release: false });
  assert.equal(run(['release', '--source', pkg]).status, 0);
  const paths = readJson(pkg, 'harness/release.json').files.map((f) => f.path);
  assert.equal(new Set(paths).size, paths.length);
  for (const p of ['.claude/commands/k0d3r-task.md', '.claude/rules/common/git-workflow.md', '.agents/skills/k0d3r-task/SKILL.md', 'AGENTS.md', 'CLAUDE.md']) {
    assert.ok(paths.includes(p), 'falta ' + p);
  }
  for (const p of ['harness/release.json', '.k0d3r/estado.json', 'README.md', '.claude/commands/outro.md', 'docs/x.md']) {
    assert.ok(!paths.includes(p), 'não deveria constar: ' + p);
  }
});

test('c1: rodar release de novo não muda nem um byte', () => {
  const pkg = makePackage({ release: false });
  assert.equal(run(['release', '--source', pkg]).status, 0);
  const first = read(pkg, 'harness/release.json');
  assert.equal(run(['release', '--source', pkg]).status, 0);
  assert.equal(read(pkg, 'harness/release.json'), first);
});

test('c1: com version e compatibleFrom editadas à mão, release as preserva e recalcula o resto', () => {
  const pkg = makePackage({ release: false });
  assert.equal(run(['release', '--source', pkg]).status, 0);
  const rel = readJson(pkg, 'harness/release.json');
  rel.version = '0.2.5';
  rel.compatibleFrom = '0.2.0';
  writeFileSync(path.join(pkg, 'harness/release.json'), JSON.stringify(rel, null, 2) + '\n');
  writeFileSync(path.join(pkg, 'AGENTS.md'), '# AGENTS novo\n');
  assert.equal(run(['release', '--source', pkg]).status, 0);
  const after = readJson(pkg, 'harness/release.json');
  assert.equal(after.version, '0.2.5');
  assert.equal(after.compatibleFrom, '0.2.0');
  assert.equal(after.files.find((f) => f.path === 'AGENTS.md').sha256, sha(Buffer.from('# AGENTS novo\n')));
});

test('c1: a seção do CLAUDE.md é a única parte lida — texto do projeto fora dela não muda o sha256', () => {
  const pkg = makePackage({ release: false });
  assert.equal(run(['release', '--source', pkg]).status, 0);
  const first = readJson(pkg, 'harness/release.json');
  writeFileSync(path.join(pkg, 'CLAUDE.md'), packageFiles()['CLAUDE.md'].replace('resto do arquivo', 'RESTO ALTERADO'));
  assert.equal(run(['release', '--source', pkg]).status, 0);
  assert.deepEqual(readJson(pkg, 'harness/release.json'), first);
});

// ======================= critério 2 — release --check =======================

test('c2: release --check num pacote em dia sai 0 e não escreve', () => {
  const pkg = makePackage({ release: false });
  assert.equal(run(['release', '--source', pkg]).status, 0);
  touchAllIntoThePast(pkg);
  const before = snapshot(pkg);
  const r = run(['release', '--check', '--source', pkg]);
  assert.equal(r.status, 0, r.out);
  assert.deepEqual(snapshot(pkg), before);
});

test('c2: release --check com arquivo editado sai 1 nomeando o caminho e não escreve', () => {
  const pkg = makePackage();
  writeFileSync(path.join(pkg, 'harness/notas.txt'), 'editado\n');
  const before = snapshot(pkg);
  const r = run(['release', '--check', '--source', pkg]);
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /harness\/notas\.txt/);
  assert.deepEqual(snapshot(pkg), before);
});

test('c2: release --check com arquivo gerenciado acrescentado sai 1 nomeando o caminho', () => {
  const pkg = makePackage();
  writeFileSync(path.join(pkg, 'harness/novo.txt'), 'novo\n');
  const before = snapshot(pkg);
  const r = run(['release', '--check', '--source', pkg]);
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /harness\/novo\.txt/);
  assert.deepEqual(snapshot(pkg), before);
});

test('c2: release --check com arquivo gerenciado removido sai 1 nomeando o caminho', () => {
  const pkg = makePackage();
  rmSyncFile(path.join(pkg, 'harness/notas.txt'));
  const before = snapshot(pkg);
  const r = run(['release', '--check', '--source', pkg]);
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /harness\/notas\.txt/);
  assert.deepEqual(snapshot(pkg), before);
});

test('c2: release --check sem harness/release.json sai 1 nomeando o arquivo e não o cria', () => {
  const pkg = makePackage({ release: false });
  const r = run(['release', '--check', '--source', pkg]);
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /release\.json/);
  assert.equal(existsSync(path.join(pkg, 'harness/release.json')), false);
});

test('c2: release --check com a seção do CLAUDE.md editada sai 1 nomeando CLAUDE.md', () => {
  const pkg = makePackage();
  writeFileSync(path.join(pkg, 'CLAUDE.md'), packageFiles()['CLAUDE.md'].replace('Segunda linha', 'Linha trocada'));
  const r = run(['release', '--check', '--source', pkg]);
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /CLAUDE\.md/);
});

test('c2: release --check ignora edição do CLAUDE.md fora da seção (sai 0)', () => {
  const pkg = makePackage();
  writeFileSync(path.join(pkg, 'CLAUDE.md'), packageFiles()['CLAUDE.md'].replace('resto do arquivo', 'RESTO ALTERADO'));
  const r = run(['release', '--check', '--source', pkg]);
  assert.equal(r.status, 0, r.out);
});

// --- helpers local to this file ---------------------------------------------------------

function rmSyncFile(p) {
  rmSync(p, { force: true });
}
function packageFilesBytes(rel) {
  return Buffer.from(packageFiles()[rel]);
}
