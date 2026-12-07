// Critério 4 de docs/in-progress/processo/k-toolkit-scaffolder.md (fatia C) e a seção "Erros" dela: a checagem
// de atualização do `init` contra o checkout git do toolkit. O contrato observado é o da spec: o comando
// pergunta quantos commits faltam; `git pull --ff-only` só depois do "sim"; `pnpm install --frozen-lockfile`
// só quando o lockfile muda; depois de atualizar o comando se reexecuta (o processo em execução é o código
// velho). Os controles: igual e à frente não perguntam nem alteram, "não" não altera, worktree sujo recusa o
// pull, `git fetch` falhando avisa e o init segue, pacote sem git pula a checagem, e `--no-update`, `--yes` e
// entrada não interativa pulam com aviso.
//
// A pergunta só existe com entrada interativa (a spec manda pular sem TTY), então os testes que a observam
// rodam sob pseudo-terminal; os que tratam do caminho não interativo usam pipe, de propósito.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import path from 'node:path';
import {
  MANIFEST_REL, STACK_TRACE, assertExit, cleanup, existsRel, makePackage, makeProject, mkTemp, readRel, writeRel,
} from './helpers.mjs';
import {
  REEXEC_MARK, advanceUpstream, assertBehind, changeLockfile, commitAll, git, head, makeCheckout,
  makeCheckoutEnv, markReexec, newRule, originHead, runPlain, runPty, status,
} from './atualizacao-fixtures.mjs';

after(cleanup);

const lines = (out) => out.split(/\r?\n/);
/** Alguma linha casa com todos os padrões (a mensagem que a spec pede pode ter qualquer redação). */
const hasLine = (out, ...patterns) => lines(out).some((line) => patterns.every((p) => p.test(line)));

// Aviso de "ficou sem verificar" (--no-update, --yes, sem TTY e pacote sem git) e a falha do fetch.
const SKIPPED = [/atualiza|verifica|checagem|checa/i, /n[ãa]o|sem|pulad|dispens|ignorad|indispon|imposs/i];
const FETCH_FAILED = [/git|fetch|atualiza/i, /falh|erro|n[ãa]o|imposs|indispon|sem/i];
const DIRTY_REFUSED = [/suj|altera[çc]|modifica|worktree|n[ãa]o commitad/i];

const pulled = (env) => env.gitCalls().some((line) => /\bpull\b/.test(line));
const fetched = (env) => env.gitCalls().some((line) => /\bfetch\b/.test(line));
const installs = (env) => env.pnpmCalls().filter((line) => /\binstall\b/.test(line));

/** A saída não pode ser um defeito do instalador disfarçado de recusa. */
function assertNotCrash(r, label) {
  assert.notEqual(r.status, null, `${label}: o processo não terminou (${r.error?.code ?? r.error})`);
  assert.doesNotMatch(r.out, STACK_TRACE, `${label}: a saída tem stack trace\n${r.out}`);
  assert.doesNotMatch(r.out, /erro interno/i, `${label}: o instalador quebrou em vez de recusar\n${r.out}`);
}

// --- igual e à frente -------------------------------------------------------------------------------------

test('criterio 4: checkout igual ao upstream não pergunta nem altera, e o init instala', () => {
  const { pkg, origin } = makeCheckout();
  const env = makeCheckoutEnv();
  const target = makeProject();
  const before = head(pkg);
  assert.equal(before, originHead(origin), 'fixture: o checkout devia estar igual ao upstream');

  // Uma resposta só: se a checagem perguntasse algo, ela consumiria o "s" e a confirmação da prévia ficaria
  // sem resposta (o processo não terminaria e o timeout do fixture denunciaria). Instalar com uma resposta é
  // a prova de que não houve pergunta.
  const r = runPty(pkg, ['init', target], { env: env.env, answers: ['s'] });

  assertExit(r, 0, 'init com o checkout atualizado');
  assert.equal(head(pkg), before, 'o checkout mudou sem haver atualização');
  assert.equal(status(pkg), '', 'o init deixou o checkout sujo');
  assert.ok(fetched(env), `não rodou o git fetch da checagem:\n${env.gitCalls().join('\n')}`);
  assert.ok(!pulled(env), `rodou git pull sem estar atrás:\n${env.gitCalls().join('\n')}`);
  assert.ok(existsRel(target, MANIFEST_REL), 'o init não instalou o toolkit');
});

test('criterio 4: checkout à frente do upstream não pergunta nem altera, e o init instala', () => {
  const { pkg } = makeCheckout();
  const env = makeCheckoutEnv();
  const target = makeProject();
  writeRel(pkg, 'toolkit/rules/commit-local-da-sonda.md', '# Regra do commit local\n');
  const local = commitAll(pkg, 'commit local que o upstream não tem');

  const r = runPty(pkg, ['init', target], { env: env.env, answers: ['s'] });

  assertExit(r, 0, 'init com o checkout à frente');
  assert.equal(head(pkg), local, 'o checkout mudou sem haver atualização para trazer');
  assert.equal(status(pkg), '', 'o init deixou o checkout sujo');
  assert.ok(fetched(env), `não rodou o git fetch da checagem:\n${env.gitCalls().join('\n')}`);
  assert.ok(!pulled(env), `rodou git pull com o checkout à frente:\n${env.gitCalls().join('\n')}`);
  assert.ok(existsRel(target, MANIFEST_REL), 'o init não instalou o toolkit');
});

// --- atrás: "sim" -----------------------------------------------------------------------------------------

test('criterio 4: estando atrás, pergunta os commits e, com "sim", faz pull --ff-only, roda pnpm install --frozen-lockfile quando o lock muda e se reexecuta', () => {
  const { pkg, origin } = makeCheckout();
  const env = makeCheckoutEnv();
  const target = makeProject();
  advanceUpstream({ origin }, 'regra nova no upstream', newRule('atualizacao-da-sonda.md'));
  advanceUpstream({ origin }, 'lock novo no upstream', changeLockfile);
  const tip = advanceUpstream({ origin }, 'marca de reexecução no CLI', markReexec);
  assertBehind(pkg, origin);

  // "s" para a pergunta de atualização e "s" para a confirmação da prévia, depois da reexecução.
  const r = runPty(pkg, ['init', target], { env: env.env, answers: ['s', 's'] });

  assertExit(r, 0, 'init aceitando a atualização');
  assert.ok(hasLine(r.out, /\b3\b/, /commit/i), `a pergunta não mostrou os 3 commits:\n${r.out}`);
  assert.equal(head(pkg), tip, 'o checkout não chegou ao commit do upstream depois do pull');

  const pulls = env.gitCalls().filter((line) => /\bpull\b/.test(line));
  assert.equal(pulls.length, 1, `esperava um git pull; o log tem:\n${env.gitCalls().join('\n')}`);
  assert.match(pulls[0], /--ff-only/, `o pull não foi --ff-only:\n${pulls[0]}`);

  const installed = installs(env);
  assert.equal(installed.length, 1, `esperava um pnpm install porque o lock mudou; o log tem:\n${env.pnpmCalls().join('\n')}`);
  assert.match(installed[0], /--frozen-lockfile/, `o install não foi --frozen-lockfile:\n${installed[0]}`);
  assert.ok(installed[0].includes(pkg), `o pnpm install não rodou no checkout:\n${installed[0]}`);

  assert.ok(r.out.includes(REEXEC_MARK), `o comando não se reexecutou depois de atualizar (só o código antigo rodou):\n${r.out}`);
  assert.ok(existsRel(target, 'toolkit/rules/atualizacao-da-sonda.md'), 'o init não aplicou o payload do commit novo');
});

test('criterio 4: com "sim" e o lockfile inalterado, o pull acontece e pnpm install não roda', () => {
  const { pkg, origin } = makeCheckout();
  const env = makeCheckoutEnv();
  const target = makeProject();
  const tip = advanceUpstream({ origin }, 'regra nova sem tocar no lock', newRule('sem-lock-da-sonda.md'));
  assertBehind(pkg, origin);

  const r = runPty(pkg, ['init', target], { env: env.env, answers: ['s', 's'] });

  assertExit(r, 0, 'init aceitando a atualização');
  assert.equal(head(pkg), tip, 'o checkout não chegou ao commit do upstream depois do pull');
  assert.deepEqual(installs(env), [], `rodou pnpm install sem o lockfile mudar:\n${env.pnpmCalls().join('\n')}`);
  assert.ok(existsRel(target, 'toolkit/rules/sem-lock-da-sonda.md'), 'o init não aplicou o payload do commit novo');
});

// --- atrás: "não" e worktree sujo -------------------------------------------------------------------------

test('criterio 4: responder "não" pergunta mas não altera o checkout nem roda pull ou pnpm install', () => {
  const { pkg, origin } = makeCheckout();
  const env = makeCheckoutEnv();
  const target = makeProject();
  advanceUpstream({ origin }, 'regra que o "não" não traz', newRule('recusada-da-sonda.md'));
  assertBehind(pkg, origin);
  const before = head(pkg);

  // A spec não diz se o "não" aborta ou segue com a versão atual: o teste cobra só o que ela manda — a
  // pergunta aparece e o checkout não muda.
  const r = runPty(pkg, ['init', target], { env: env.env, answers: ['n', 's'] });

  assertNotCrash(r, 'init recusando a atualização');
  assert.ok(hasLine(r.out, /\b1\b/, /commit/i), `não mostrou o 1 commit pendente:\n${r.out}`);
  assert.equal(head(pkg), before, 'o "não" mexeu no checkout');
  assert.equal(status(pkg), '', 'o "não" deixou o checkout sujo');
  assert.ok(!pulled(env), `rodou git pull depois do "não":\n${env.gitCalls().join('\n')}`);
  assert.deepEqual(installs(env), [], `rodou pnpm install depois do "não":\n${env.pnpmCalls().join('\n')}`);
});

test('criterio 4: worktree sujo recusa o pull, preserva a edição local e explica o motivo', () => {
  const { pkg, origin } = makeCheckout();
  const env = makeCheckoutEnv();
  const target = makeProject();
  // O commit novo mexe num arquivo diferente do que a pessoa editou: um `git pull --ff-only` puro teria êxito,
  // então só um guarda de worktree sujo impede a atualização.
  advanceUpstream({ origin }, 'regra nova que não toca a edição local', newRule('nao-toca-a-edicao-local.md'));
  const rel = 'toolkit/rules/testing.md';
  const edited = `${readRel(pkg, rel)}\n\nEdição local ainda não commitada da sonda.\n`;
  writeRel(pkg, rel, edited);
  const before = head(pkg);
  assert.notEqual(status(pkg), '', 'fixture: o worktree devia estar sujo');

  const r = runPty(pkg, ['init', target], { env: env.env, answers: ['s', 's'] });

  assertNotCrash(r, 'init com worktree sujo');
  assert.ok(hasLine(r.out, ...DIRTY_REFUSED), `não explicou a recusa pelo worktree sujo:\n${r.out}`);
  assert.equal(head(pkg), before, 'o pull aconteceu com o worktree sujo');
  assert.equal(readRel(pkg, rel), edited, 'a edição local foi perdida ou alterada');
  assert.ok(status(pkg).includes(rel), `o worktree sujo deixou de estar como estava:\n${status(pkg)}`);
  assert.ok(!pulled(env), `tentou o git pull com o worktree sujo:\n${env.gitCalls().join('\n')}`);
  assert.deepEqual(installs(env), [], `rodou pnpm install com o worktree sujo:\n${env.pnpmCalls().join('\n')}`);
});

// --- falhas do próprio checador ---------------------------------------------------------------------------

test('criterio 4: git fetch falhando avisa e o init segue e instala', () => {
  const { pkg } = makeCheckout();
  const env = makeCheckoutEnv();
  const target = makeProject();
  // Origin que não existe: o fetch falha de verdade, sem rede e sem depender da máquina.
  git(pkg, ['remote', 'set-url', 'origin', path.join(mkTemp('k-origin-'), 'nao-existe.git')]);
  const before = head(pkg);

  // Uma resposta só: a falha do fetch não pode virar uma pergunta de atualização.
  const r = runPty(pkg, ['init', target], { env: env.env, answers: ['s'] });

  assertExit(r, 0, 'init com o fetch falhando');
  assert.ok(fetched(env), 'não tentou o git fetch (o teste queria uma falha de fetch)');
  assert.ok(hasLine(r.out, ...FETCH_FAILED), `não avisou da falha do fetch:\n${r.out}`);
  assert.ok(existsRel(target, MANIFEST_REL), 'o init não seguiu depois da falha do fetch');
  assert.equal(head(pkg), before, 'o checkout mudou sem conseguir checar');
});

test('criterio 4: pacote sem git pula a checagem, diz isso em uma linha e o init instala', () => {
  const pkg = makePackageWithoutGit();
  const env = makeCheckoutEnv();
  const target = makeProject();

  const r = runPty(pkg, ['init', target], { env: env.env, answers: ['s'] });

  assertExit(r, 0, 'init a partir de um pacote sem git');
  assert.ok(!fetched(env), `fez git fetch num pacote que não é checkout:\n${env.gitCalls().join('\n')}`);
  assert.ok(hasLine(r.out, ...SKIPPED), `não disse em uma linha que a checagem foi pulada:\n${r.out}`);
  assert.ok(existsRel(target, MANIFEST_REL), 'o init não instalou o toolkit');
});

// --- --no-update, --yes e entrada não interativa ----------------------------------------------------------

test('criterio 4: --no-update pula a checagem sem fetch e avisa que ficou sem verificar', () => {
  const { pkg, origin } = makeCheckout();
  const env = makeCheckoutEnv();
  const target = makeProject();
  advanceUpstream({ origin }, 'regra que o --no-update não traz', newRule('ignorada-pelo-no-update.md'));
  assertBehind(pkg, origin);
  const before = head(pkg);

  const r = runPty(pkg, ['init', target, '--no-update'], { env: env.env, answers: ['s'] });

  assertExit(r, 0, 'init --no-update');
  assert.equal(head(pkg), before, 'o --no-update atualizou o checkout');
  assert.ok(!fetched(env), `com --no-update ainda rodou git fetch:\n${env.gitCalls().join('\n')}`);
  assert.ok(hasLine(r.out, ...SKIPPED), `não avisou que ficou sem verificar:\n${r.out}`);
  assert.ok(existsRel(target, MANIFEST_REL), 'o init --no-update não instalou');
});

test('criterio 4: --yes pula a checagem sem fetch e avisa, sem esperar resposta da atualização', () => {
  const { pkg, origin } = makeCheckout();
  const env = makeCheckoutEnv();
  const target = makeProject();
  advanceUpstream({ origin }, 'regra que o --yes não traz', newRule('ignorada-pelo-yes.md'));
  assertBehind(pkg, origin);
  const before = head(pkg);

  // Entrada fechada: se o --yes respondesse à pergunta em vez de pular a checagem, o comando esperaria.
  const r = runPlain(pkg, ['init', target, '--yes'], { env: env.env, input: '' });

  assertExit(r, 0, 'init --yes com o checkout atrás');
  assert.equal(head(pkg), before, 'o --yes atualizou o checkout');
  assert.ok(!fetched(env), `com --yes ainda rodou git fetch:\n${env.gitCalls().join('\n')}`);
  assert.ok(hasLine(r.out, ...SKIPPED), `não avisou que ficou sem verificar:\n${r.out}`);
  assert.ok(existsRel(target, MANIFEST_REL), 'o init --yes não instalou');
});

test('criterio 4: entrada não interativa pula a checagem sem fetch e avisa', () => {
  const { pkg, origin } = makeCheckout();
  const env = makeCheckoutEnv();
  const target = makeProject();
  advanceUpstream({ origin }, 'regra que a entrada por pipe não traz', newRule('ignorada-sem-tty.md'));
  assertBehind(pkg, origin);
  const before = head(pkg);

  // `input` do spawnSync é um pipe, não um TTY: é o caso "entrada não interativa" da spec.
  const r = runPlain(pkg, ['init', target], { env: env.env, input: 's\n' });

  assertExit(r, 0, 'init com entrada por pipe');
  assert.equal(head(pkg), before, 'a entrada não interativa atualizou o checkout');
  assert.ok(!fetched(env), `sem TTY ainda rodou git fetch:\n${env.gitCalls().join('\n')}`);
  assert.ok(hasLine(r.out, ...SKIPPED), `não avisou que ficou sem verificar:\n${r.out}`);
  assert.ok(existsRel(target, MANIFEST_REL), 'o init não instalou');
});

// --- "Erros": falha do pull e pnpm ausente ----------------------------------------------------------------

test('criterio 4: falha do git pull depois do "sim" avisa, não instala o lock e deixa o checkout como estava', () => {
  const { pkg, origin } = makeCheckout();
  const env = makeCheckoutEnv({ failPull: true });
  const target = makeProject();
  advanceUpstream({ origin }, 'lock novo com o pull falhando', changeLockfile);
  assertBehind(pkg, origin);
  const before = head(pkg);

  const r = runPty(pkg, ['init', target], { env: env.env, answers: ['s', 's'] });

  assertNotCrash(r, 'init com o pull falhando');
  assert.ok(hasLine(r.out, /pull|git|atualiza/i, /falh|erro|n[ãa]o|imposs|indispon/i),
    `não explicou a falha do pull:\n${r.out}`);
  assert.equal(head(pkg), before, 'o checkout mudou apesar da falha do pull');
  assert.equal(status(pkg), '', 'o pull falho deixou o checkout sujo');
  assert.deepEqual(installs(env), [], `rodou pnpm install depois do pull falhar:\n${env.pnpmCalls().join('\n')}`);
});

test('criterio 4: pnpm ausente depois do pull produz mensagem explícita, nunca stack trace', () => {
  const { pkg, origin } = makeCheckout();
  const env = makeCheckoutEnv({ pnpm: false });
  const target = makeProject();
  advanceUpstream({ origin }, 'lock novo com o pnpm faltando', changeLockfile);
  assertBehind(pkg, origin);

  const r = runPty(pkg, ['init', target], { env: env.env, answers: ['s', 's'] });

  assertNotCrash(r, 'init com pnpm ausente');
  // A mensagem tem de nomear o pnpm; a linha de requisitos da prévia não serve, então o padrão exige a palavra
  // de falha junto (a prévia fala de "pnpm exec playwright install chromium").
  assert.ok(hasLine(r.out, /pnpm/i, /ausente|n[ãa]o encontr|falh|erro|imposs|indispon|ENOENT|n[ãa]o foi/i),
    `não explicou que o pnpm faltou:\n${r.out}`);
});

/** Pacote copiado do repositório sem `.git`: é a instalação por tarball do ponto de vista do instalador. */
function makePackageWithoutGit() {
  const pkg = makePackage();
  assert.ok(!existsSync(path.join(pkg, '.git')), 'fixture: o pacote não devia ser checkout git');
  return pkg;
}
