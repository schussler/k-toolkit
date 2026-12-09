// Testes do `docs-check diff` para o doc movido entre pastas de estado, o erro do git ao ler a base e a data
// esperada (docs/implemented/processo/verificacao-de-docs.md, modo `diff`; entregue com docs/implemented/processo/k-toolkit-discover.md). Tudo passa pela linha
// de comando, sobre repositórios git descartáveis com datas de autor e de commit explícitas.

import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'docs-check.mjs');
const GIT_ENV = { GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null' };
const TZ = 'America/Sao_Paulo';

/** A data de calendário (YYYY-MM-DD) de agora num fuso, calculada sem o módulo testado. */
function dateIn(timeZone, instant = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(instant);
}

// Os repositórios descartáveis saem no fim do arquivo, para a rodada não deixar nada para a próxima.
const roots = [];
after(() => { for (const root of roots) rmSync(root, { recursive: true, force: true }); });

function repo() {
  const root = mkdtempSync(path.join(tmpdir(), 'docs-check-movido-'));
  roots.push(root);
  const run = (args, env = {}) =>
    execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', env: { ...process.env, ...GIT_ENV, ...env } });
  run(['init', '-q', '-b', 'main']);
  run(['config', 'user.email', 'test@example.com']);
  run(['config', 'user.name', 'Test']);
  run(['config', 'commit.gpgsign', 'false']);
  const write = (rel, text) => {
    mkdirSync(path.join(root, path.dirname(rel)), { recursive: true });
    writeFileSync(path.join(root, rel), text);
  };
  const commit = (msg, date) => {
    run(['add', '-A']);
    run(['commit', '-q', '-m', msg], { GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date });
  };
  /** `git mv`, criando antes a pasta de destino (o git não a cria). */
  const move = (from, to) => {
    mkdirSync(path.join(root, path.dirname(to)), { recursive: true });
    run(['mv', from, to]);
  };
  return { root, run, write, commit, move };
}

/** Base em `main` com os arquivos dados; a branch `feat` sai dela. */
function baseRepo(files, baseDate = '2026-09-01T12:00:00+00:00') {
  const r = repo();
  for (const [rel, text] of Object.entries(files)) r.write(rel, text);
  r.commit('base', baseDate);
  r.run(['switch', '-q', '-c', 'feat']);
  return r;
}

// Corpo longo: trocar só a linha do `conferido-em` mantém a similaridade alta e o git detecta a renomeação.
const filler = (tag) => Array.from({ length: 24 }, (_, i) => `Parágrafo ${i + 1} ${tag}, sem caminho de código.`).join('\n');
const doc = (fm, body) => `---\n${fm}\n---\n# Doc\n\n${body}\n`;
const longDoc = (conferido, cites = 'scripts/a.mjs', tag = 'do texto original') =>
  doc(`conferido-em: ${conferido}`, `Cobre \`${cites}\`.\n\n${filler(tag)}`);

function diffCli(root, tz = TZ) {
  const r = spawnSync(process.execPath, [SCRIPT, 'diff'], {
    cwd: root,
    encoding: 'utf8',
    timeout: 30000,
    env: { ...process.env, ...GIT_ENV, TZ: tz },
  });
  return { status: r.status, stdout: r.stdout, stderr: r.stderr };
}

/** O que o git vê entre a base e o working tree, com detecção de renomeação: confere o que a fixture montou. */
function nameStatus(r) {
  return r.run(['diff', '--name-status', '-M', 'main']).trim().split('\n').filter(Boolean).map((l) => l.split('\t'));
}

function assertRan(res, label) {
  assert.ok(res.status === 0 || res.status === 1, `${label}: exit ${res.status}, stderr=${res.stderr}`);
  assert.match(res.stdout, /^docs-check diff \(base /m, `${label}: sem cabeçalho do diff; stdout=${res.stdout}`);
}

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
const lineOf = (state, docPath, by) => new RegExp(`^- \\[${state}\\] ${esc(docPath)} ← ${esc(by)}$`, 'm');

function assertResolved(res, docPath, by, label) {
  assertRan(res, label);
  assert.match(res.stdout, lineOf('resolvido', docPath, by), `${label}: esperava resolvido; stdout=${res.stdout}`);
}

function assertUnresolved(res, docPath, by, label) {
  assertRan(res, label);
  assert.equal(res.status, 1, `${label}: doc sem resolver tem de dar exit 1; stdout=${res.stdout}`);
  assert.match(res.stdout, lineOf('SEM RESOLVER', docPath, by), `${label}: esperava SEM RESOLVER; stdout=${res.stdout}`);
}

/** A linha logo depois da linha `- [SEM RESOLVER] doc ← by`. */
function lineAfter(stdout, docPath, by) {
  const lines = stdout.split('\n');
  const i = lines.findIndex((l) => lineOf('SEM RESOLVER', docPath, by).test(l));
  assert.notEqual(i, -1, `sem a linha SEM RESOLVER de ${docPath}; stdout=${stdout}`);
  return lines[i + 1] ?? '';
}

function assertExpectedDate(res, docPath, by, date, label) {
  const next = lineAfter(res.stdout, docPath, by);
  assert.ok(next.includes(`esperado conferido-em ${date}`), `${label}: linha seguinte "${next}"; stdout=${res.stdout}`);
}

// --- Doc movido: o texto da base do doc movido vem do caminho de origem --------------------------------

test('diff: doc movido com git mv de implemented/ para in-progress/, código ligado mudado e conferido-em intocado, sai SEM RESOLVER', () => {
  const r = baseRepo({
    'scripts/a.mjs': 'v1\n',
    'docs/implemented/p/d.md': longDoc('2020-01-01'),
  });
  r.move('docs/implemented/p/d.md', 'docs/in-progress/p/d.md');
  r.write('scripts/a.mjs', 'v2\n');
  r.commit('move e muda o código', '2026-10-05T12:00:00+00:00');
  const ns = nameStatus(r);
  assert.ok(ns.some(([s, from, to]) => s.startsWith('R') && from === 'docs/implemented/p/d.md' && to === 'docs/in-progress/p/d.md'),
    `fixture: o git detecta a renomeação; ${JSON.stringify(ns)}`);
  assertUnresolved(diffCli(r.root), 'docs/in-progress/p/d.md', 'scripts/a.mjs', 'doc movido');
});

test('diff: doc movido com git mv ainda sem commit, e código ligado mudado no working tree, sai SEM RESOLVER', () => {
  const r = baseRepo({
    'scripts/a.mjs': 'v1\n',
    'docs/implemented/p/d.md': longDoc('2020-01-01'),
  });
  r.move('docs/implemented/p/d.md', 'docs/in-progress/p/d.md');
  r.write('scripts/a.mjs', 'v2\n');
  assertUnresolved(diffCli(r.root), 'docs/in-progress/p/d.md', 'scripts/a.mjs', 'git mv no working tree');
});

test('diff: doc movido com git mv e conferido-em mudado na branch, para data diferente da de referência, sai resolvido', () => {
  const r = baseRepo({
    'scripts/a.mjs': 'v1\n',
    'docs/implemented/p/d.md': longDoc('2020-01-01'),
  });
  r.move('docs/implemented/p/d.md', 'docs/in-progress/p/d.md');
  r.write('scripts/a.mjs', 'v2\n');
  r.commit('move e muda o código', '2026-10-05T12:00:00+00:00');
  r.write('docs/in-progress/p/d.md', longDoc('2026-10-09'));
  r.commit('confere o doc', '2026-10-09T12:00:00+00:00');
  const ns = nameStatus(r);
  assert.ok(ns.some(([s, from, to]) => s.startsWith('R') && from === 'docs/implemented/p/d.md' && to === 'docs/in-progress/p/d.md'),
    `fixture: o git ainda detecta a renomeação com o conferido-em mudado; ${JSON.stringify(ns)}`);
  const res = diffCli(r.root);
  assertResolved(res, 'docs/in-progress/p/d.md', 'scripts/a.mjs', 'conferido-em mudado');
  assert.equal(res.status, 0, res.stdout);
});

test('diff: renomeação detectada para outro caminho relativo lê a base pelo caminho de origem', () => {
  const r = baseRepo({
    'scripts/a.mjs': 'v1\n',
    'docs/implemented/velho/antigo.md': longDoc('2020-01-01'),
  });
  r.move('docs/implemented/velho/antigo.md', 'docs/in-progress/novo/d.md');
  r.write('scripts/a.mjs', 'v2\n');
  r.commit('move para outra área e nome', '2026-10-05T12:00:00+00:00');
  const ns = nameStatus(r);
  assert.ok(ns.some(([s, from, to]) => s.startsWith('R') && from === 'docs/implemented/velho/antigo.md' && to === 'docs/in-progress/novo/d.md'),
    `fixture: renomeação detectada; ${JSON.stringify(ns)}`);
  assertUnresolved(diffCli(r.root), 'docs/in-progress/novo/d.md', 'scripts/a.mjs', 'outro caminho relativo');
});

test('diff: com renomeação detectada, vale o caminho de origem mesmo existindo na base o mesmo caminho relativo em outra pasta de estado', () => {
  const r = baseRepo({
    'scripts/a.mjs': 'v1\n',
    // Mesmo caminho relativo (p/d.md) do destino, com outro conferido-em: ler por ele resolveria o doc.
    'docs/planned/p/d.md': doc('conferido-em: 2020-02-02', `Outro doc, de outro assunto.\n\n${filler('de outro doc planejado')}`),
    'docs/implemented/q/e.md': longDoc('2020-01-01'),
  });
  r.move('docs/implemented/q/e.md', 'docs/in-progress/p/d.md');
  r.write('scripts/a.mjs', 'v2\n');
  r.commit('move', '2026-10-05T12:00:00+00:00');
  const ns = nameStatus(r);
  assert.ok(ns.some(([s, from, to]) => s.startsWith('R') && from === 'docs/implemented/q/e.md' && to === 'docs/in-progress/p/d.md'),
    `fixture: renomeação detectada de q/e.md; ${JSON.stringify(ns)}`);
  assert.ok(existsSync(path.join(r.root, 'docs/planned/p/d.md')), 'fixture: o homônimo de planned/ continua lá');
  assertUnresolved(diffCli(r.root), 'docs/in-progress/p/d.md', 'scripts/a.mjs', 'renomeação antes do homônimo');
});

test('diff: doc movido e reescrito a ponto de o git não detectar a renomeação é lido da base pelo mesmo caminho relativo em outra pasta de estado', () => {
  const r = baseRepo({
    'scripts/a.mjs': 'v1\n',
    'docs/implemented/p/d.md': longDoc('2020-01-01'),
  });
  r.run(['rm', '-q', 'docs/implemented/p/d.md']);
  r.write('docs/in-progress/p/d.md', longDoc('2020-01-01', 'scripts/a.mjs', 'reescrito do zero, outra redação inteira'));
  r.write('scripts/a.mjs', 'v2\n');
  r.commit('move e reescreve', '2026-10-05T12:00:00+00:00');
  const ns = nameStatus(r);
  assert.ok(!ns.some(([s]) => s.startsWith('R')), `fixture: o git não detecta renomeação; ${JSON.stringify(ns)}`);
  assert.ok(ns.some(([s, p]) => s === 'D' && p === 'docs/implemented/p/d.md'), `fixture: D do caminho antigo; ${JSON.stringify(ns)}`);
  assert.ok(ns.some(([s, p]) => s === 'A' && p === 'docs/in-progress/p/d.md'), `fixture: A do caminho novo; ${JSON.stringify(ns)}`);
  assertUnresolved(diffCli(r.root), 'docs/in-progress/p/d.md', 'scripts/a.mjs', 'fallback pela pasta de estado');
});

test('diff: doc movido e reescrito sem renomeação detectada, com conferido-em mudado, sai resolvido', () => {
  const r = baseRepo({
    'scripts/a.mjs': 'v1\n',
    'docs/implemented/p/d.md': longDoc('2020-01-01'),
  });
  r.run(['rm', '-q', 'docs/implemented/p/d.md']);
  r.write('docs/in-progress/p/d.md', longDoc('2026-10-09', 'scripts/a.mjs', 'reescrito do zero, outra redação inteira'));
  r.write('scripts/a.mjs', 'v2\n');
  r.commit('move e reescreve', '2026-10-05T12:00:00+00:00');
  assert.ok(!nameStatus(r).some(([s]) => s.startsWith('R')), 'fixture: o git não detecta renomeação');
  const res = diffCli(r.root);
  assertResolved(res, 'docs/in-progress/p/d.md', 'scripts/a.mjs', 'fallback com conferido-em mudado');
  assert.equal(res.status, 0, res.stdout);
});

test('diff: doc novo, ausente da base em qualquer pasta de estado, com conferido-em, continua resolvido', () => {
  const r = baseRepo({ 'scripts/a.mjs': 'v1\n' });
  r.write('docs/in-progress/p/d.md', longDoc('2026-10-09'));
  r.write('scripts/a.mjs', 'v2\n');
  r.commit('doc novo e código', '2026-10-05T12:00:00+00:00');
  const res = diffCli(r.root);
  assertResolved(res, 'docs/in-progress/p/d.md', 'scripts/a.mjs', 'doc novo');
  assert.equal(res.status, 0, res.stdout);
});

// --- Erro do git não vira "doc novo" ------------------------------------------------------

test('diff: falha do git ao ler o texto da base de um doc que existe nela sai com exit 2 e a mensagem do git, em vez de resolver', () => {
  const r = baseRepo({
    'scripts/a.mjs': 'v1\n',
    'docs/implemented/x.md': longDoc('2020-01-01'),
  });
  // O doc muda na branch sem mexer no conferido-em: lido como novo, sairia resolvido.
  r.write('docs/implemented/x.md', longDoc('2020-01-01', 'scripts/a.mjs', 'editado na branch'));
  r.write('scripts/a.mjs', 'v2\n');
  r.commit('edita o doc e o código', '2026-10-05T12:00:00+00:00');

  const control = diffCli(r.root);
  assertUnresolved(control, 'docs/implemented/x.md', 'scripts/a.mjs', 'controle, objeto íntegro');

  const ref = r.run(['merge-base', 'main', 'HEAD']).trim();
  const blob = r.run(['rev-parse', `${ref}:docs/implemented/x.md`]).trim();
  const loose = path.join(r.root, '.git', 'objects', blob.slice(0, 2), blob.slice(2));
  assert.ok(existsSync(loose), 'fixture: o blob da base é um objeto solto');
  renameSync(loose, `${loose}.sumido`);

  // Fixture: só a leitura do texto da base falha; os outros comandos do diff continuam funcionando.
  const show = spawnSync('git', ['-C', r.root, 'show', `${ref}:docs/implemented/x.md`], { encoding: 'utf8', env: { ...process.env, ...GIT_ENV } });
  assert.notEqual(show.status, 0, 'fixture: git show do doc na base falha');
  r.run(['diff', '--name-only', '--no-renames', ref]);
  r.run(['diff', '--name-status', '-M', ref]);
  r.run(['log', '--format=%x01%as', '--name-only', '--no-renames', '--diff-merges=remerge', `${ref}..HEAD`]);
  r.run(['ls-files', '--cached', '--others', '--exclude-standard']);

  const res = diffCli(r.root);
  assert.equal(res.status, 2, `erro do git tem de dar exit 2; stdout=${res.stdout}; stderr=${res.stderr}`);
  assert.match(res.stderr, /(fatal|error):/, `stderr traz a mensagem do git; stderr=${res.stderr}`);
  assert.ok(res.stderr.includes('docs/implemented/x.md') || res.stderr.includes(blob),
    `a mensagem aponta o doc ou o objeto; stderr=${res.stderr}`);
  assert.doesNotMatch(res.stdout, lineOf('resolvido', 'docs/implemented/x.md', 'scripts/a.mjs'), `não resolve o doc; stdout=${res.stdout}`);
});

// --- Data esperada e o aviso de hoje -----------------------------------------------------

test('diff: cada doc SEM RESOLVER ganha, na linha seguinte, o esperado conferido-em com a data de autor de referência', () => {
  const r = baseRepo({
    'scripts/a.mjs': 'v1\n',
    'scripts/b.mjs': 'v1\n',
    'docs/implemented/a.md': longDoc('2020-01-01', 'scripts/a.mjs'),
    'docs/implemented/b.md': longDoc('2020-01-01', 'scripts/b.mjs'),
  });
  r.write('scripts/a.mjs', 'v2\n');
  r.commit('a', '2026-10-05T12:00:00+00:00');
  r.write('scripts/b.mjs', 'v2\n');
  r.commit('b', '2026-10-08T12:00:00+00:00');
  const res = diffCli(r.root);
  assertUnresolved(res, 'docs/implemented/a.md', 'scripts/a.mjs', 'a');
  assertUnresolved(res, 'docs/implemented/b.md', 'scripts/b.mjs', 'b');
  assertExpectedDate(res, 'docs/implemented/a.md', 'scripts/a.mjs', '2026-10-05', 'a');
  assertExpectedDate(res, 'docs/implemented/b.md', 'scripts/b.mjs', '2026-10-08', 'b');
});

test('diff: a data esperada é a maior data de autor entre os arquivos ligados alterados', () => {
  const r = baseRepo({
    'scripts/a.mjs': 'v1\n',
    'scripts/b.mjs': 'v1\n',
    'docs/implemented/x.md': doc('codigo:\n  - scripts/a.mjs\n  - scripts/b.mjs\nconferido-em: 2020-01-01', 'Sem caminho no texto.'),
  });
  r.write('scripts/b.mjs', 'v2\n');
  r.commit('b', '2026-10-07T12:00:00+00:00');
  r.write('scripts/a.mjs', 'v2\n');
  r.commit('a', '2026-10-03T12:00:00+00:00');
  const res = diffCli(r.root);
  assertUnresolved(res, 'docs/implemented/x.md', 'scripts/a.mjs, scripts/b.mjs', 'dois arquivos');
  assertExpectedDate(res, 'docs/implemented/x.md', 'scripts/a.mjs, scripts/b.mjs', '2026-10-07', 'dois arquivos');
});

test('diff: arquivo ligado alterado no working tree dá hoje, no fuso local, como data esperada', () => {
  const r = baseRepo({
    'scripts/a.mjs': 'v1\n',
    'docs/implemented/x.md': longDoc('2020-01-01'),
  });
  r.write('scripts/a.mjs', 'v2\n');
  const res = diffCli(r.root, TZ);
  assertUnresolved(res, 'docs/implemented/x.md', 'scripts/a.mjs', 'working tree');
  assertExpectedDate(res, 'docs/implemented/x.md', 'scripts/a.mjs', dateIn(TZ), 'working tree');
});

/** As linhas da saída que não são linha de doc (`- [`) nem a linha da data esperada. */
const extraLines = (stdout) => stdout.split('\n').filter((l) => !l.startsWith('- [') && !l.includes('esperado conferido-em'));

test('diff: arquivos ligados sem data de autor no log, que caíram em hoje fora do working tree, são avisados com quantos e quais', () => {
  const r = baseRepo({
    'src/a.js': 'v1\n',
    'src/b.js': 'v1\n',
    'docs/implemented/x.md': doc('codigo:\n  - src/a.js\n  - src/b.js\nconferido-em: 2020-01-01', 'Sem caminho no texto.'),
  });
  r.run(['switch', '-q', '-c', 'l1', 'main']);
  r.write('src/l1.txt', '1\n');
  r.commit('l1', '2026-10-01T12:00:00+00:00');
  r.run(['switch', '-q', '-c', 'l2', 'main']);
  r.write('src/l2.txt', '2\n');
  r.commit('l2', '2026-10-01T12:00:00+00:00');
  r.run(['switch', '-q', 'feat']);
  // Edição à mão dentro de um merge octopus: o git pula o remerge e o arquivo fica sem data de autor no log.
  r.run(['merge', '-q', '--no-commit', '--no-ff', 'l1', 'l2']);
  r.write('src/a.js', 'mudado no octopus\n');
  r.write('src/b.js', 'mudado no octopus\n');
  r.commit('octopus', '2026-10-02T12:00:00+00:00');

  const ref = r.run(['merge-base', 'main', 'HEAD']).trim();
  assert.equal(r.run(['rev-list', '--parents', '-n', '1', 'HEAD']).trim().split(' ').length, 4, 'fixture: merge com três pais');
  const changed = r.run(['diff', '--name-only', '--no-renames', ref]).split('\n');
  assert.ok(changed.includes('src/a.js') && changed.includes('src/b.js'), `fixture: a.js e b.js no diff; ${changed}`);
  const log = r.run(['log', '--format=%x01%as', '--name-only', '--no-renames', '--diff-merges=remerge', `${ref}..HEAD`]).split('\n');
  assert.ok(!log.includes('src/a.js') && !log.includes('src/b.js'), `fixture: a.js e b.js fora do log; ${log}`);
  assert.equal(r.run(['status', '--porcelain']).trim(), '', 'fixture: working tree limpo');

  const res = diffCli(r.root, TZ);
  assertUnresolved(res, 'docs/implemented/x.md', 'src/a.js, src/b.js', 'octopus');
  assertExpectedDate(res, 'docs/implemented/x.md', 'src/a.js, src/b.js', dateIn(TZ), 'octopus');
  const extra = extraLines(res.stdout).join('\n');
  assert.ok(extra.includes('src/a.js') && extra.includes('src/b.js'), `o aviso diz quais caíram em hoje; stdout=${res.stdout}`);
  // O cabeçalho deste cenário tem só 4, 1 e 1: um 2 isolado vem do aviso.
  assert.match(extra, /(^|[^\d-])2([^\d-]|$)/, `o aviso diz quantos (2); stdout=${res.stdout}`);
});

test('diff: arquivo ligado alterado só no working tree cai em hoje sem gerar o aviso', () => {
  const r = baseRepo({
    'src/a.js': 'v1\n',
    'docs/implemented/x.md': doc('conferido-em: 2020-01-01', 'Cobre `src/a.js`.'),
  });
  r.write('src/a.js', 'v2\n');
  const res = diffCli(r.root, TZ);
  assertUnresolved(res, 'docs/implemented/x.md', 'src/a.js', 'working tree');
  assert.ok(!extraLines(res.stdout).join('\n').includes('src/a.js'), `sem aviso para o working tree; stdout=${res.stdout}`);
});

// --- Casos de borda decididos na implementação (revisão, 2026-12-09) ----------------------------------

test('diff: sem renomeação detectada e com homônimos em duas pastas de estado na base, vale o que saiu do working tree', () => {
  const r = baseRepo({
    'scripts/a.mjs': 'v1\n',
    'docs/implemented/p/d.md': longDoc('2020-01-01'),
    'docs/planned/p/d.md': longDoc('2020-02-02', 'scripts/a.mjs', 'versão planejada'),
  });
  r.run(['rm', '-q', 'docs/planned/p/d.md']);
  r.write('docs/in-progress/p/d.md', longDoc('2020-02-02', 'scripts/a.mjs', 'reescrito do zero, outra redação inteira'));
  r.write('scripts/a.mjs', 'v2\n');
  r.commit('move de planned e reescreve', '2026-10-05T12:00:00+00:00');
  assert.ok(!nameStatus(r).some(([s, p]) => s.startsWith('R') && p.endsWith('in-progress/p/d.md')), 'fixture: o git não detecta a renomeação');
  assertUnresolved(diffCli(r.root), 'docs/in-progress/p/d.md', 'scripts/a.mjs', 'homônimo: vale o de planned/, que saiu');
});

test('diff: doc ausente da base resolvido só pelo conferido-em, com um doc da base sumido sem par, gera aviso com os dois', () => {
  // Um `mv` comum para outro nome, ainda sem `git add`: o git não pareia, e só o aviso mostra o caso.
  const r = baseRepo({ 'scripts/a.mjs': 'v1\n', 'docs/implemented/p/d.md': longDoc('2020-01-01') });
  r.write('scripts/a.mjs', 'v2\n');
  r.commit('código', '2026-10-05T12:00:00+00:00');
  mkdirSync(path.join(r.root, 'docs/in-progress/q'), { recursive: true });
  renameSync(path.join(r.root, 'docs/implemented/p/d.md'), path.join(r.root, 'docs/in-progress/q/e.md'));
  const res = diffCli(r.root);
  assertResolved(res, 'docs/in-progress/q/e.md', 'scripts/a.mjs', 'mv sem par');
  const aviso = res.stdout.split('\n').find((l) => l.startsWith('Aviso:') && l.includes('ausente'));
  assert.ok(aviso && aviso.includes('docs/in-progress/q/e.md') && aviso.includes('docs/implemented/p/d.md'), `aviso com os dois; stdout=${res.stdout}`);
});

test('diff: doc novo sem nenhum doc da base sumido não gera o aviso de ausente', () => {
  const r = baseRepo({ 'scripts/a.mjs': 'v1\n', 'docs/implemented/p/d.md': longDoc('2020-01-01', 'scripts/b.mjs') });
  r.write('docs/in-progress/p/novo.md', longDoc('2020-01-01'));
  r.write('scripts/a.mjs', 'v2\n');
  r.commit('doc novo', '2026-10-05T12:00:00+00:00');
  const res = diffCli(r.root);
  assertResolved(res, 'docs/in-progress/p/novo.md', 'scripts/a.mjs', 'doc novo');
  assert.ok(!res.stdout.includes('ausente(s) da base'), `sem aviso para doc só novo; stdout=${res.stdout}`);
});
