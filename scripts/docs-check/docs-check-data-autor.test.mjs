// Testes do `docs-check diff` sem depender do dia (spec docs/in-progress/processo/k-toolkit-revisores-e-portoes.md,
// seção "`docs-check diff` sem depender do dia", critério 12). Tudo passa pela linha de comando, com o `TZ` no
// ambiente do processo filho, sobre repositórios git descartáveis com datas de autor e de commit explícitas.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'docs-check.mjs');
const GIT_ENV = { GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null' };

// UTC-12 e UTC+14: no mesmo instante, os dois fusos estão sempre em dias de calendário diferentes.
const TZ_BEHIND = 'Etc/GMT+12';
const TZ_AHEAD = 'Pacific/Kiritimati';

/** A data de calendário (YYYY-MM-DD) de um instante num fuso, calculada sem o módulo testado. */
function dateIn(timeZone, instant = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(instant);
}

function addDays(ymd, n) {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function repo() {
  const root = mkdtempSync(path.join(tmpdir(), 'docs-check-autor-'));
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
  /** Commit com data de autor e de commit completas (ISO 8601 com offset). */
  const commit = (msg, authorDate, committerDate = authorDate) => {
    run(['add', '-A']);
    run(['commit', '-q', '-m', msg], { GIT_AUTHOR_DATE: authorDate, GIT_COMMITTER_DATE: committerDate });
  };
  /** A data de autor, como o git a grava, do último commit: confere que a fixture montou o que o teste diz. */
  const authorDay = () => run(['log', '-1', '--format=%as']).trim();
  const commitDay = () => run(['log', '-1', '--format=%cs']).trim();
  return { root, run, write, commit, authorDay, commitDay };
}

const doc = (fm, body) => `---\n${fm}\n---\n# Doc\n\n${body}\n`;

/** Roda `docs-check diff` pela CLI num fuso; nunca lança, para o teste ler status e saída. */
function diffCli(root, tz) {
  const r = spawnSync(process.execPath, [SCRIPT, 'diff'], {
    cwd: root,
    encoding: 'utf8',
    timeout: 30000,
    env: { ...process.env, ...GIT_ENV, ...(tz ? { TZ: tz } : {}) },
  });
  return { status: r.status, stdout: r.stdout, stderr: r.stderr };
}

/** Exige que o portão rodou até o fim (exit 0 ou 1 com a linha de cabeçalho), e não quebrou. */
function assertRan(res, label) {
  assert.ok(res.status === 0 || res.status === 1, `${label}: exit ${res.status}, stderr=${res.stderr}`);
  assert.match(res.stdout, /^docs-check diff \(base /m, `${label}: sem cabeçalho do diff; stdout=${res.stdout}`);
}

const lineOf = (state, docPath, by) =>
  new RegExp(`^- \\[${state}\\] ${docPath.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')} ← ${by.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}$`, 'm');

function assertResolved(res, docPath, by, label) {
  assertRan(res, label);
  assert.match(res.stdout, lineOf('resolvido', docPath, by), `${label}: esperava resolvido; stdout=${res.stdout}`);
}

function assertUnresolved(res, docPath, by, label) {
  assertRan(res, label);
  assert.equal(res.status, 1, `${label}: doc sem resolver tem de dar exit 1; stdout=${res.stdout}`);
  assert.match(res.stdout, lineOf('SEM RESOLVER', docPath, by), `${label}: esperava SEM RESOLVER; stdout=${res.stdout}`);
}

/** Base em `main` com o código e o doc; a branch `feat` sai dela. */
function baseRepo(files, baseDate = '2026-09-01T12:00:00+00:00') {
  const r = repo();
  for (const [rel, text] of Object.entries(files)) r.write(rel, text);
  r.commit('base', baseDate);
  r.run(['switch', '-q', '-c', 'feat']);
  return r;
}

// --- Commits já feitos: a resposta não depende do dia nem do fuso -----------------------------------

test('diff: com a branch sem working tree alterado, a saída é a mesma num fuso em que já é o dia seguinte', () => {
  // Hoje em UTC-12; em UTC+14 já é o dia seguinte (ou o outro).
  const today = dateIn(TZ_BEHIND);
  assert.notEqual(dateIn(TZ_AHEAD), today, 'controle: os dois fusos estão em dias diferentes');
  const r = baseRepo({
    'src/old.js': 'v1\n',
    'src/next.js': 'v1\n',
    // Conferido no dia do commit do passado que mudou o código ligado: resolvido em qualquer fuso.
    // (Regra da igualdade, decisão de 2026-12-08: conferido-em igual à data de autor de referência.)
    'docs/implemented/hoje-passado.md': doc('conferido-em: 2026-10-05', 'Cobre `src/old.js`.'),
    // Conferido hoje (em UTC-12); o código ligado mudou num commit cuja data de autor já é amanhã: sem resolver
    // em qualquer fuso, inclusive naquele em que o conferido-em é "hoje".
    'docs/implemented/hoje-amanha.md': doc(`conferido-em: ${today}`, 'Cobre `src/next.js`.'),
  });
  r.write('src/old.js', 'v2\n');
  r.commit('código antigo', '2026-10-05T12:00:00+00:00');
  r.write('src/next.js', 'v2\n');
  r.commit('código de amanhã', `${addDays(today, 1)}T01:00:00+14:00`);
  assert.equal(r.authorDay(), addDays(today, 1), 'fixture: a data de autor gravada é o dia seguinte');
  assert.equal(r.run(['status', '--porcelain']).trim(), '', 'fixture: working tree limpo');

  const behind = diffCli(r.root, TZ_BEHIND);
  const ahead = diffCli(r.root, TZ_AHEAD);
  const local = diffCli(r.root, undefined);

  for (const [label, res] of [[TZ_BEHIND, behind], [TZ_AHEAD, ahead], ['fuso da máquina', local]]) {
    assertResolved(res, 'docs/implemented/hoje-passado.md', 'src/old.js', label);
    assertUnresolved(res, 'docs/implemented/hoje-amanha.md', 'src/next.js', label);
  }
  assert.equal(ahead.stdout, behind.stdout, 'a saída não pode mudar com o fuso');
  assert.equal(ahead.status, behind.status);
  assert.equal(local.stdout, behind.stdout);
  assert.equal(local.status, behind.status);
});

test('diff: conferido-em igual à data de autor do último commit que tocou o código ligado resolve, sem o doc no diff', () => {
  const r = baseRepo({
    'src/a.js': 'v1\n',
    'docs/implemented/x.md': doc('conferido-em: 2026-10-05', 'Cobre `src/a.js`.'),
  });
  r.write('src/a.js', 'v2\n');
  r.commit('código', '2026-10-05T12:00:00+00:00');
  for (const tz of [TZ_BEHIND, TZ_AHEAD]) {
    const res = diffCli(r.root, tz);
    assertResolved(res, 'docs/implemented/x.md', 'src/a.js', tz);
    assert.equal(res.status, 0, `${tz}: ${res.stdout}`);
  }
});

// Regra da igualdade (decisão de 2026-12-08): uma data posterior herdada da base não é conferência desta branch.
test('diff: conferido-em posterior à data de autor, herdado da base, não resolve; mudado no diff, resolve', () => {
  const r = baseRepo({
    'src/a.js': 'v1\n',
    'docs/implemented/x.md': doc('conferido-em: 2026-10-07', 'Cobre `src/a.js`.'),
  });
  r.write('src/a.js', 'v2\n');
  r.commit('código', '2026-10-05T12:00:00+00:00');
  assertUnresolved(diffCli(r.root, 'UTC'), 'docs/implemented/x.md', 'src/a.js', 'posterior herdado');
  r.write('docs/implemented/x.md', doc('conferido-em: 2026-10-09', 'Cobre `src/a.js`.'));
  r.commit('confere o doc', '2026-10-09T12:00:00+00:00');
  const res = diffCli(r.root, 'UTC');
  assertResolved(res, 'docs/implemented/x.md', 'src/a.js', 'data mudada no diff');
  assert.equal(res.status, 0);
});

test('diff: auditoria na base depois do commit da branch não resolve o doc depois do merge da base', () => {
  const r = baseRepo({
    'src/a.js': 'v1\n',
    'docs/implemented/x.md': doc('conferido-em: 2026-10-01', 'Cobre `src/a.js`.'),
  });
  r.write('src/a.js', 'v2\n');
  r.commit('feat muda a.js', '2026-10-03T12:00:00+00:00');
  r.run(['switch', '-q', 'main']);
  r.write('docs/implemented/x.md', doc('conferido-em: 2026-10-10', 'Cobre `src/a.js`.'));
  r.commit('auditoria na main', '2026-10-10T12:00:00+00:00');
  r.run(['switch', '-q', 'feat']);
  r.run(['merge', '-q', '--no-edit', 'main'], { GIT_AUTHOR_DATE: '2026-10-11T12:00:00+00:00', GIT_COMMITTER_DATE: '2026-10-11T12:00:00+00:00' });
  assertUnresolved(diffCli(r.root, 'UTC'), 'docs/implemented/x.md', 'src/a.js', 'auditoria na base');
});

test('diff: conferido-em anterior à data de autor do último commit que tocou o código ligado continua sem resolver', () => {
  const r = baseRepo({
    'src/a.js': 'v1\n',
    'docs/implemented/x.md': doc('conferido-em: 2026-10-04', 'Cobre `src/a.js`.'),
  });
  r.write('src/a.js', 'v2\n');
  r.commit('código', '2026-10-05T12:00:00+00:00');
  for (const tz of [TZ_BEHIND, TZ_AHEAD]) assertUnresolved(diffCli(r.root, tz), 'docs/implemented/x.md', 'src/a.js', tz);
});

test('diff: vale o último commit da branch que tocou o código ligado, não o primeiro', () => {
  const r = baseRepo({
    'src/a.js': 'v1\n',
    'docs/implemented/entre.md': doc('conferido-em: 2026-10-05', 'Cobre `src/a.js`.'),
    'docs/implemented/depois.md': doc('conferido-em: 2026-10-07', 'Também cobre `src/a.js`.'),
  });
  r.write('src/a.js', 'v2\n');
  r.commit('primeiro', '2026-10-03T12:00:00+00:00');
  r.write('src/a.js', 'v3\n');
  r.commit('último', '2026-10-07T12:00:00+00:00');
  const res = diffCli(r.root, 'UTC');
  assertUnresolved(res, 'docs/implemented/entre.md', 'src/a.js', 'conferido entre os dois commits');
  assertResolved(res, 'docs/implemented/depois.md', 'src/a.js', 'conferido no dia do último commit');
});

test('diff: um commit posterior que toca só código não ligado ao doc não move a data de referência', () => {
  const r = baseRepo({
    'src/a.js': 'v1\n',
    'src/other.js': 'v1\n',
    'docs/implemented/x.md': doc('conferido-em: 2026-10-05', 'Cobre `src/a.js`.'),
  });
  r.write('src/a.js', 'v2\n');
  r.commit('código ligado', '2026-10-05T12:00:00+00:00');
  r.write('src/other.js', 'v2\n');
  r.commit('código não ligado', '2026-10-20T12:00:00+00:00');
  const res = diffCli(r.root, 'UTC');
  assertResolved(res, 'docs/implemented/x.md', 'src/a.js', 'UTC');
  assert.equal(res.status, 0, res.stdout);
});

test('diff: commits da base, antes do merge-base, não contam para a data de referência', () => {
  // O commit da base tem data de autor posterior ao conferido-em; só os da branch contam.
  const r = baseRepo(
    {
      'src/a.js': 'v1\n',
      'docs/implemented/x.md': doc('conferido-em: 2026-10-05', 'Cobre `src/a.js`.'),
    },
    '2026-10-20T12:00:00+00:00',
  );
  r.write('src/a.js', 'v2\n');
  r.commit('código na branch', '2026-10-05T12:00:00+00:00', '2026-10-21T12:00:00+00:00');
  const res = diffCli(r.root, 'UTC');
  assertResolved(res, 'docs/implemented/x.md', 'src/a.js', 'UTC');
  assert.equal(res.status, 0, res.stdout);
});

test('diff: vale a data de autor, não a de commit (autor no dia do conferido-em, commit depois: resolvido)', () => {
  const r = baseRepo({
    'src/a.js': 'v1\n',
    'docs/implemented/x.md': doc('conferido-em: 2026-10-03', 'Cobre `src/a.js`.'),
  });
  r.write('src/a.js', 'v2\n');
  r.commit('rebaseado', '2026-10-03T12:00:00+00:00', '2026-10-10T12:00:00+00:00');
  assert.equal(r.authorDay(), '2026-10-03', 'fixture: data de autor');
  assert.equal(r.commitDay(), '2026-10-10', 'fixture: data de commit');
  const res = diffCli(r.root, 'UTC');
  assertResolved(res, 'docs/implemented/x.md', 'src/a.js', 'UTC');
  assert.equal(res.status, 0, res.stdout);
});

test('diff: vale a data de autor, não a de commit (autor depois do conferido-em, commit antes: sem resolver)', () => {
  const r = baseRepo({
    'src/a.js': 'v1\n',
    'docs/implemented/x.md': doc('conferido-em: 2026-10-05', 'Cobre `src/a.js`.'),
  });
  r.write('src/a.js', 'v2\n');
  r.commit('autor depois', '2026-10-07T12:00:00+00:00', '2026-10-04T12:00:00+00:00');
  assertUnresolved(diffCli(r.root, 'UTC'), 'docs/implemented/x.md', 'src/a.js', 'UTC');
});

test('diff: a data de autor é o dia gravado no commit, não convertido para o fuso do runner', () => {
  // 22h em -03:00 já é o dia seguinte em UTC: o caso da spec (runner em UTC, autor no Brasil).
  const r = baseRepo({
    'src/a.js': 'v1\n',
    'docs/implemented/x.md': doc('conferido-em: 2026-10-05', 'Cobre `src/a.js`.'),
  });
  r.write('src/a.js', 'v2\n');
  r.commit('à noite no Brasil', '2026-10-05T22:00:00-03:00');
  assert.equal(r.authorDay(), '2026-10-05', 'fixture: %as do commit');
  for (const tz of ['UTC', TZ_AHEAD, 'America/Sao_Paulo']) {
    const res = diffCli(r.root, tz);
    assertResolved(res, 'docs/implemented/x.md', 'src/a.js', tz);
    assert.equal(res.status, 0, `${tz}: ${res.stdout}`);
  }
});

// --- Working tree: a data de referência é hoje, no fuso local ----------------------------------------

const TZ_WT = 'America/Sao_Paulo';

test('diff: arquivo ligado alterado só no working tree, com conferido-em de hoje, resolve', () => {
  const today = dateIn(TZ_WT);
  const r = baseRepo({
    'src/a.js': 'v1\n',
    'docs/implemented/x.md': doc(`conferido-em: ${today}`, 'Cobre `src/a.js`.'),
  });
  r.write('src/a.js', 'v2\n');
  const res = diffCli(r.root, TZ_WT);
  assertResolved(res, 'docs/implemented/x.md', 'src/a.js', TZ_WT);
  assert.equal(res.status, 0, res.stdout);
});

test('diff: arquivo ligado alterado só no working tree, com conferido-em anterior a hoje, continua sem resolver', () => {
  const r = baseRepo({
    'src/a.js': 'v1\n',
    'docs/implemented/x.md': doc(`conferido-em: ${addDays(dateIn(TZ_WT), -1)}`, 'Cobre `src/a.js`.'),
  });
  r.write('src/a.js', 'v2\n');
  assertUnresolved(diffCli(r.root, TZ_WT), 'docs/implemented/x.md', 'src/a.js', TZ_WT);
});

test('diff: arquivo ligado novo e não rastreado, com conferido-em de hoje, resolve; com data anterior, não', () => {
  const today = dateIn(TZ_WT);
  const r = baseRepo({
    'src/a.js': 'v1\n',
    'docs/implemented/hoje.md': doc(`conferido-em: ${today}`, 'Cobre `src/novo.js`.'),
    'docs/implemented/ontem.md': doc(`conferido-em: ${addDays(today, -1)}`, 'Também cobre `src/novo.js`.'),
  });
  r.write('src/novo.js', 'novo\n');
  const res = diffCli(r.root, TZ_WT);
  assertResolved(res, 'docs/implemented/hoje.md', 'src/novo.js', 'conferido hoje');
  assertUnresolved(res, 'docs/implemented/ontem.md', 'src/novo.js', 'conferido ontem');
});

test('diff: doc ligado a um arquivo commitado e a outro alterado só no working tree usa hoje como referência', () => {
  const today = dateIn(TZ_WT);
  const r = baseRepo({
    'src/a.js': 'v1\n',
    'src/b.js': 'v1\n',
    // Igual à data de autor do commit de a.js: resolveria se b.js não estivesse alterado no working tree.
    'docs/implemented/data-do-commit.md': doc('codigo:\n  - src/a.js\n  - src/b.js\nconferido-em: 2026-10-05', 'Sem caminho no texto.'),
    'docs/implemented/hoje.md': doc(`codigo:\n  - src/a.js\n  - src/b.js\nconferido-em: ${today}`, 'Sem caminho no texto.'),
  });
  r.write('src/a.js', 'v2\n');
  r.commit('código', '2026-10-05T12:00:00+00:00');
  r.write('src/b.js', 'v2\n');
  const res = diffCli(r.root, TZ_WT);
  assertUnresolved(res, 'docs/implemented/data-do-commit.md', 'src/a.js, src/b.js', 'conferido na data do commit');
  assertResolved(res, 'docs/implemented/hoje.md', 'src/a.js, src/b.js', 'conferido hoje');
});

// --- Achados da revisão da fatia F (testes da sessão, vistos falhando antes da correção) -------------

test('diff: renomear e depois reescrever não deixa o doc do caminho antigo resolvido com data velha', () => {
  const r = baseRepo({
    'src/a.js': 'linha 1\nlinha 2\nlinha 3\n',
    'docs/implemented/velho.md': doc('conferido-em: 2020-01-01', 'Cobre `src/a.js`.'),
  });
  r.run(['mv', 'src/a.js', 'src/b.js']);
  r.commit('renomeia', '2026-10-05T12:00:00+00:00');
  r.write('src/b.js', 'outro conteúdo inteiro\nsem nada em comum\n');
  r.commit('reescreve', '2026-10-06T12:00:00+00:00');
  assertUnresolved(diffCli(r.root), 'docs/implemented/velho.md', 'src/a.js', 'renomear + reescrever');
});

test('diff: mudança feita só num commit de merge conta para a data de referência', () => {
  const r = baseRepo({
    'src/a.js': 'v1\n',
    'docs/implemented/velho.md': doc('conferido-em: 2020-01-01', 'Cobre `src/a.js`.'),
  });
  r.write('src/outro.js', 'x\n');
  r.commit('lado da feat', '2026-10-05T12:00:00+00:00');
  r.run(['switch', '-q', '-c', 'lado', 'main']);
  r.write('src/lado.js', 'y\n');
  r.commit('lado', '2026-10-05T12:00:00+00:00');
  r.run(['switch', '-q', 'feat']);
  r.run(['merge', '-q', '--no-commit', '--no-ff', 'lado']);
  r.write('src/a.js', 'mudado no merge\n');
  r.run(['add', '-A']);
  r.run(['commit', '-q', '-m', 'merge'], { GIT_AUTHOR_DATE: '2026-10-07T12:00:00+00:00', GIT_COMMITTER_DATE: '2026-10-07T12:00:00+00:00' });
  assertUnresolved(diffCli(r.root), 'docs/implemented/velho.md', 'src/a.js', 'merge');
});

test('diff: conferido-em que não é data (placeholder do template) não resolve', () => {
  const r = baseRepo({
    'src/a.js': 'v1\n',
    'docs/implemented/placeholder.md': doc('conferido-em: AAAA-MM-DD', 'Cobre `src/a.js`.'),
  });
  r.write('src/a.js', 'v2\n');
  r.commit('código', '2026-10-05T12:00:00+00:00');
  assertUnresolved(diffCli(r.root), 'docs/implemented/placeholder.md', 'src/a.js', 'placeholder');
});

test('diff: arquivo cujo caminho começa com @ não é lido como data', () => {
  const r = baseRepo({
    '@types/x.d.ts': 'v1\n',
    'src/a.js': 'v1\n',
    'docs/implemented/arroba.md': doc('conferido-em: 2026-10-05', 'Cobre `src/a.js`.'),
  });
  r.write('@types/x.d.ts', 'v2\n');
  r.write('src/a.js', 'v2\n');
  r.commit('código', '2026-10-05T12:00:00+00:00');
  assertResolved(diffCli(r.root), 'docs/implemented/arroba.md', 'src/a.js', 'caminho com @');
});

test('diff: merge da base que toca o mesmo arquivo não muda a data de referência da branch', () => {
  const r = baseRepo({
    'src/a.js': 'linha 1\nlinha 2\nlinha 3\nlinha 4\nlinha 5\n',
    'docs/implemented/x.md': doc('conferido-em: 2026-10-03', 'Cobre `src/a.js`.'),
  });
  r.write('src/a.js', 'linha 1 feat\nlinha 2\nlinha 3\nlinha 4\nlinha 5\n');
  r.commit('feat muda a.js', '2026-10-03T12:00:00+00:00');
  r.run(['switch', '-q', 'main']);
  r.write('src/a.js', 'linha 1\nlinha 2\nlinha 3\nlinha 4\nlinha 5 main\n');
  r.commit('main muda a.js', '2026-10-10T12:00:00+00:00');
  r.run(['switch', '-q', 'feat']);
  r.run(['merge', '-q', '--no-edit', 'main'], { GIT_AUTHOR_DATE: '2026-10-11T12:00:00+00:00', GIT_COMMITTER_DATE: '2026-10-11T12:00:00+00:00' });
  assertResolved(diffCli(r.root), 'docs/implemented/x.md', 'src/a.js', 'merge da base');
});

test('diff: renomeação pura liga o doc que cita o caminho antigo', () => {
  const r = baseRepo({
    'src/a.js': 'v1\n',
    'docs/implemented/velho.md': doc('conferido-em: 2020-01-01', 'Cobre `src/a.js`.'),
  });
  r.run(['mv', 'src/a.js', 'src/b.js']);
  r.commit('renomeia', '2026-10-05T12:00:00+00:00');
  assertUnresolved(diffCli(r.root), 'docs/implemented/velho.md', 'src/a.js', 'renomeação pura');
});

test('diff: a resolução de conflito num merge da base conta para a data de referência', () => {
  const r = baseRepo({
    'src/a.js': 'linha\n',
    'docs/implemented/x.md': doc('conferido-em: 2026-10-05', 'Cobre `src/a.js`.'),
  });
  r.write('src/a.js', 'linha feat\n');
  r.commit('feat muda a.js', '2026-10-03T12:00:00+00:00');
  r.run(['switch', '-q', 'main']);
  r.write('src/a.js', 'linha main\n');
  r.commit('main muda a.js', '2026-10-04T12:00:00+00:00');
  r.run(['switch', '-q', 'feat']);
  const merged = spawnSync('git', ['-C', r.root, 'merge', '-q', 'main'], { encoding: 'utf8', env: { ...process.env, ...GIT_ENV } });
  assert.notEqual(merged.status, 0, 'fixture: o merge tem de dar conflito');
  r.write('src/a.js', 'linha resolvida à mão\n');
  r.run(['add', '-A']);
  r.run(['commit', '-q', '--no-edit'], { GIT_AUTHOR_DATE: '2026-10-11T12:00:00+00:00', GIT_COMMITTER_DATE: '2026-10-11T12:00:00+00:00' });
  assertUnresolved(diffCli(r.root), 'docs/implemented/x.md', 'src/a.js', 'conflito resolvido no merge');
});
