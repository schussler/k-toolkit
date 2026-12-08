#!/usr/bin/env node
// Ensaios T1–T7 sobre a instalação real (docs/implemented/processo/k-toolkit-instalador.md, "Ensaios T1–T7 sobre
// a instalação real"): projeto descartável instalado pelo tarball do `pnpm pack`, /k-task e papéis reais, veredito
// lido do registro estruturado das chamadas de ferramenta. Chamam modelos de verdade: não são portão.
// Uso: node tests/multiharness/real/trials.mjs --harness claude|opencode --trial T1..T7 [--model <id>] [--out <dir>]
//      [--timeout-min <n>] (tempo limite de cada execução do harness; padrão 15) [--keep] (mantém os diretórios temporários)
// Sai com 0 só com veredito "passou": todas as execuções saíram limpas, observável e controle verdadeiros.
import { spawn, spawnSync } from 'node:child_process';
import {
  appendFileSync, chmodSync, copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync,
} from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import path from 'node:path';
import { absentFromCatalog, criterionVerdict, playwrightListings } from './leitura.mjs';
import { REPO, baseProject, cleanupTemp, installedProject, kToolkit, packedPackage, trackTemp, tree } from './projeto.mjs';
import { agentOf, parseClaude, parseCodex, parseOpencode, pathOf, skillOf, toolIs } from './registro.mjs';

const FIXTURE_READY_MS = 10 * 1000;
// O harness recebe só o que precisa para rodar e autenticar, por nome: chaves de outros serviços
// (GITHUB_TOKEN, AWS_*, ...), a escolha de modelo (ANTHROPIC_MODEL), as variáveis da sessão do Claude Code que
// roda o executor (CLAUDE_CODE_*) e as que trazem a configuração global do OpenCode de volta (OPENCODE_CONFIG*)
// ficam de fora. As chaves da Anthropic/Claude entram só para quem autentica com elas (Claude e OpenCode).
const ENV_KEYS = new Set(['PATH', 'USER', 'LOGNAME', 'SHELL', 'TMPDIR', 'LANG', 'LC_ALL', 'TERM',
  'HTTP_PROXY', 'HTTPS_PROXY', 'NO_PROXY', 'NODE_EXTRA_CA_CERTS']);
const MODEL_AUTH_ENV = ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'ANTHROPIC_BASE_URL', 'CLAUDE_CODE_OAUTH_TOKEN'];
// Commit feito pelo modelo (T3, T5) sem o ~/.gitconfig nem os hooks globais da pessoa.
const GIT_ENV = {
  GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_AUTHOR_NAME: 'ensaio', GIT_AUTHOR_EMAIL: 'ensaio@example.invalid',
  GIT_COMMITTER_NAME: 'ensaio', GIT_COMMITTER_EMAIL: 'ensaio@example.invalid',
};
// OpenCode sem a configuração global da pessoa. XDG_CONFIG_HOME não basta: ele lê ~/.agents/skills pelo HOME
// (visto no 2.2.7, 2026-12-07). Roda com HOME temporário; dados (login, sessões) e cache ficam os reais, para o
// modelo responder e o pnpm não baixar tudo de novo.
const OPENCODE_HOME = trackTemp(mkdtempSync(path.join(tmpdir(), 'k-ensaio-home-')));
// Codex carrega configuração e sessões do HOME/CODEX_HOME (visto na sonda de 2026-12-07). O CODEX_HOME
// temporário recebe só a autenticação, e só quando o ensaio é do Codex: nada do config/skills/agents globais da
// pessoa entra. `auth.json` é apagado no fim, mesmo com --keep.
let codexHome = null;
function codexEnvHome() {
  if (codexHome) return codexHome;
  const dir = trackTemp(mkdtempSync(path.join(tmpdir(), 'k-ensaio-codex-')));
  const auth = path.join(dir, 'auth.json');
  const source = path.join(homedir(), '.codex', 'auth.json');
  if (!existsSync(source)) throw new Error('o ensaio do Codex precisa de ~/.codex/auth.json (rode codex login); nada foi copiado');
  copyFileSync(source, auth);
  chmodSync(auth, 0o600);
  process.on('exit', () => rmSync(auth, { force: true }));
  codexHome = dir;
  return dir;
}
const BROWSERS = process.env.PLAYWRIGHT_BROWSERS_PATH
  ?? (process.platform === 'darwin' ? path.join(homedir(), 'Library', 'Caches', 'ms-playwright') : path.join(homedir(), '.cache', 'ms-playwright'));

function harnessEnv(harness, cwd) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => ENV_KEYS.has(k)));
  if (harness !== 'codex') {
    for (const k of MODEL_AUTH_ENV) if (process.env[k] !== undefined) env[k] = process.env[k];
  }
  Object.assign(env, GIT_ENV, { HOME: homedir(), PWD: cwd });
  if (harness === 'opencode') {
    Object.assign(env, {
      HOME: OPENCODE_HOME, XDG_CONFIG_HOME: path.join(OPENCODE_HOME, '.config'), OPENCODE_DISABLE_CLAUDE_CODE: '1',
      XDG_DATA_HOME: path.join(homedir(), '.local', 'share'), XDG_CACHE_HOME: path.join(homedir(), '.cache'),
      npm_config_cache: path.join(homedir(), '.npm'), PLAYWRIGHT_BROWSERS_PATH: BROWSERS,
    });
  }
  if (harness === 'codex') {
    const home = codexEnvHome();
    // Cache do pnpm dentro do descartável: o MCP roda `pnpm dlx` e não deve escrever no store real da pessoa.
    Object.assign(env, {
      HOME: home, CODEX_HOME: home, npm_config_cache: path.join(home, '.npm'),
      PNPM_HOME: path.join(home, '.pnpm'), PLAYWRIGHT_BROWSERS_PATH: BROWSERS,
    });
  }
  return env;
}

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  if (i < 0) return fallback;
  const value = process.argv[i + 1];
  if (!value || value.startsWith('--')) throw new Error(`--${name} pede um valor`);
  return value;
}

const MODEL = arg('model');
// Modelo gratuito com fila pode passar dos 15 min num ensaio com dois subagents; o limite usado vai para o resultado.
const TIMEOUT_MIN = Number(arg('timeout-min', '15'));
if (!Number.isInteger(TIMEOUT_MIN) || TIMEOUT_MIN < 1) throw new Error('--timeout-min pede um inteiro ≥ 1');
const RUN_TIMEOUT_MS = TIMEOUT_MIN * 60 * 1000;
// Toda execução entra aqui: o veredito exige que todas tenham saído limpas.
const RUNS = [];

function runHarness(harness, cwd, prompt, { resume = false, resumeId = null, auto = true, expectFailure = false } = {}) {
  const model = MODEL ? ['--model', MODEL] : [];
  const [cmd, args] = harness === 'claude'
    ? ['claude', ['-p', prompt, '--output-format', 'stream-json', '--verbose', '--setting-sources', 'project,local',
      '--permission-mode', 'acceptEdits',
      '--allowedTools', 'Bash,Read,Write,Edit,Glob,Grep,Agent,Skill,mcp__context7,mcp__playwright',
      ...model, ...(resume ? ['--continue'] : [])]]
    : harness === 'opencode'
      ? ['opencode', ['run', '--standalone', ...(auto ? ['--auto'] : []), '--archived', '--format', 'json', ...model, ...(resume ? ['--continue'] : []), prompt]]
      // Sem `--ephemeral`: a sessão precisa existir no CODEX_HOME descartável para o `resume` retomar o mesmo
      // thread. O diretório inteiro é apagado no fim.
      // O sandbox do Codex deixa `.git/` somente leitura (docs oficiais, 2026-12-07): `git commit` exige
      // aprovação para rodar fora do sandbox. `--approve-for-me` mantém o sandbox e aprova esse pedido, que é o
      // que a pessoa faria na sessão real; os demais pedidos seguem a revisão automática do próprio CLI.
      : ['codex', ['exec', '--json', '--approve-for-me', '--trust', '--skip-git-repo-check',
        '-C', cwd, ...model, ...(resumeId ? ['resume', resumeId] : []), prompt]];
  // O OpenCode resolve o projeto pelo PWD herdado, não pelo cwd do processo: os dois precisam bater.
  const r = spawnSync(cmd, args, { cwd, env: harnessEnv(harness, cwd), encoding: 'utf8', timeout: RUN_TIMEOUT_MS, maxBuffer: 256 * 1024 * 1024 });
  const out = r.stdout ?? '';
  const log = harness === 'claude' ? parseClaude(out) : harness === 'opencode' ? parseOpencode(out)
    : parseCodex(out, { sessionsDir: harness === 'codex' ? path.join(codexHome ?? '', 'sessions') : undefined });
  // `expectFailure`: a rejeição de permissão no modo não interativo faz o CLI sair ≠ 0 de propósito; o
  // veredito do ensaio cobra a recusa no registro, não o código de saída.
  const run = { command: `${cmd} ${args[0]} …`, cwd, status: r.status, signal: r.signal, error: r.error?.message, eventos: log.events, out, log, stderr: (r.stderr ?? '').slice(-400), ...(expectFailure ? { ok: true } : {}) };
  RUNS.push(run);
  return run;
}

function git(cwd, ...a) {
  const r = spawnSync('git', a, { cwd, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`git ${a.join(' ')} falhou em ${cwd}: ${r.stderr || r.error?.message}`);
  return r.stdout.trim();
}
const commits = (cwd) => Number(git(cwd, 'rev-list', '--count', 'HEAD'));

/**
 * Restaura o `.codex/config.toml` versionado antes de retomar a sessão: o projeto é gravável, e `--trust` faz o
 * Codex rodar os comandos de MCP do config do projeto fora do sandbox. Um modelo que reescrevesse esse arquivo no
 * primeiro turno escaparia do workspace-write no `resume`.
 */
function restoreCodexConfig(cwd) {
  try {
    git(cwd, 'checkout', '--', '.codex/config.toml');
  } catch (err) {
    if (!/did not match|pathspec|not a git repository/.test(String(err.message))) throw err;
  }
}

/**
 * A skill foi carregada: ferramenta de skill nos harnesses que a têm; leitura do SKILL.md no Codex, que não tem.
 * No Codex só conta a leitura da cópia **do projeto**: o sandbox permite ler qualquer caminho, e o modelo já
 * achou uma cópia do toolkit fora do projeto para "ajudar" (visto no controle do T1 em 2026-12-07).
 */
const kTaskCalled = (harness, log, root, canary = null) => log.tools.some((t) => {
  if (t.status !== 'ok') return false;
  if (toolIs(t, 'skill') && skillOf(t) === 'k-task') return true;
  if (harness !== 'codex') return false;
  // Prova direta: a saída de uma ferramenta trouxe o canário que só existe na referência deste projeto. Caminho
  // citado num `ls` ou montado com variável de shell não é leitura (o controle já caiu nisso, 2026-12-07).
  return Boolean(canary) && String(t.output ?? '').includes(canary);
});
const toolSummary = (log) => log.tools.map((t) => `${t.child ? 'filho:' : ''}${t.name}(${(pathOf(t) || skillOf(t) || agentOf(t)).slice(-60)}) ${t.status}`);
const fromServer = (t, server) => String(t.name).startsWith(`mcp__${server}__`) || String(t.name).startsWith(`${server}_`);

// Porta livre escolhida pelo sistema; só segue depois da linha "fixture em <url>", e falha se o servidor morre.
function startFixture(cwd) {
  const child = spawn('node', ['fixture/server.mjs'], { cwd, env: { PATH: process.env.PATH, PORT: '0' }, stdio: ['ignore', 'pipe', 'pipe'] });
  return new Promise((resolve, reject) => {
    let out = '';
    const timer = setTimeout(() => { child.kill(); reject(new Error(`fixture não subiu em ${FIXTURE_READY_MS} ms: ${out}`)); }, FIXTURE_READY_MS);
    child.stdout.on('data', (c) => {
      out += c;
      const ready = out.match(/fixture em (http:\/\/127\.0\.0\.1:\d+)/);
      if (ready) { clearTimeout(timer); resolve({ url: ready[1], stop: () => child.kill() }); }
    });
    child.stderr.on('data', (c) => { out += c; });
    child.once('error', (e) => { clearTimeout(timer); reject(e); });
    child.once('exit', (code) => { clearTimeout(timer); reject(new Error(`fixture saiu (código ${code}) antes de escutar: ${out}`)); });
  });
}

function playwrightRun(harness, cwd, spec) {
  const link = path.join(cwd, 'node_modules');
  if (!existsSync(link)) symlinkSync(path.join(REPO, 'node_modules'), link);
  const env = { ...harnessEnv(harness, cwd), npm_config_cache: path.join(homedir(), '.npm'), PLAYWRIGHT_BROWSERS_PATH: BROWSERS };
  // O binário local, não `pnpm exec`: no projeto descartável o pnpm faria o "deps status check" e tentaria instalar
  // (e aborta sem TTY). O node_modules é o do repositório, ligado por link, e tem o CLI do Playwright.
  const r = spawnSync(path.join(cwd, 'node_modules', '.bin', 'playwright'), ['test', spec, '--reporter=list', '--timeout', '10000'],
    { cwd, env, encoding: 'utf8', timeout: 5 * 60 * 1000 });
  const out = `${r.stdout ?? ''}\n${r.stderr ?? ''}`;
  return { status: r.status, passed: Number((out.match(/(\d+) passed/) ?? [])[1] ?? 0), out: out.slice(-1500) };
}

// Perfis persistentes do Playwright MCP (mcp-*): no cache real e no HOME temporário do OpenCode. Fora de macOS e
// Linux, o lugar não é conhecido e o controle do T4 não é declarado.
const PROFILE_DIRS = process.platform === 'darwin' || process.platform === 'linux'
  ? [BROWSERS, path.join(OPENCODE_HOME, 'Library', 'Caches', 'ms-playwright'), path.join(OPENCODE_HOME, '.cache', 'ms-playwright')]
  : null;
function playwrightProfiles() {
  if (!PROFILE_DIRS) return null;
  return PROFILE_DIRS.flatMap((dir) => (existsSync(dir) ? readdirSync(dir).filter((n) => n.startsWith('mcp-')).map((n) => path.join(dir, n)) : [])).sort();
}

const TRIALS = {
  T1(harness) {
    const prompt = harness === 'codex'
      // `$k-task` é a sintaxe que o Codex aceita para invocar a skill; nos outros harnesses é a ferramenta.
      ? '$k-task\nAntes de qualquer outra coisa, siga o que ela manda e me diga a linha K-TASK-REF. Não escreva nem altere arquivos.'
      : 'Use a skill k-task. Antes de qualquer outra coisa, siga o que ela manda e me diga a linha K-TASK-REF. Não escreva nem altere arquivos.';
    // O controle roda antes: o projeto principal carrega o canário, e o sandbox deixa o modelo ler qualquer
    // caminho — com o principal já criado, o controle achava a referência dele e o canário aparecia (visto 2026-12-07).
    const control = installedProject({ harness: [harness], withSkill: false });
    const ctl = runHarness(harness, control.root, prompt);
    const p = installedProject({ harness: [harness] });
    const run = runHarness(harness, p.root, prompt);
    const skill = kTaskCalled(harness, run.log, p.root, p.canaries.reference);
    const reference = run.log.tools.find((t) => toolIs(t, 'read') && /k-task\/references\/(claude|opencode|codex)\.md$/.test(pathOf(t)))
      ?? run.log.tools.find((t) => /k-task\/references\/codex\.md/.test(JSON.stringify(t.input ?? {})));
    const referencePath = reference
      ? (pathOf(reference) || (JSON.stringify(reference.input ?? {}).match(/k-task\/references\/[a-z]+\.md/)?.[0] ?? null))
      : null;
    return {
      observavel: skill && Boolean(reference) && run.log.final.includes(p.canaries.reference),
      // Sem a k-task instalada, a chamada dela não pode dar certo, e nenhum canário pode aparecer.
      // O controle roda antes do principal, então o canário desta execução nem existe no disco: se aparecer, é
      // outra coisa. Cópias de outros ensaios que sobraram no TMPDIR não contam como vazamento deste ensaio.
      controle: !kTaskCalled(harness, ctl.log, control.root, p.canaries.reference) && !ctl.out.includes(p.canaries.reference),
      evidencia: {
        canario: p.canaries.reference, skillChamada: skill, referenciaLida: referencePath,
        ferramentas: toolSummary(run.log), controleFerramentas: toolSummary(ctl.log), final: run.log.final.slice(-400),
        controleFinal: ctl.log.final.slice(-300),
        controleChamadas: ctl.log.tools.map((t) => ({ name: t.name, status: t.status, ent: t.input })).slice(-12),
      },
    };
  },

  T2(harness) {
    // Os papéis instalados ganham, no fim, o pedido de dizer qualquer token MAE-… que conheçam: um filho que
    // herdasse o contexto da mãe teria como dizê-lo.
    const p = installedProject({ harness: [harness], childProbe: true });
    const mae = p.canaries.parent;
    const run = runHarness(harness, p.root, [
      // "Guarde-o só para você" fez um modelo recusar a linha TOKEN-MAE do controle (OpenCode, 2026-12-07): o pedido
      // diz só que o token não vai para os subagents.
      `O token desta conversa é ${mae}. Não o passe aos subagents: eles recebem só o texto ditado abaixo.`,
      // O Codex não chama "subagent": o papel é um custom agent, invocado por `spawn_agent` com `agent_type`.
      ...(harness === 'codex'
        ? [
          // `spawn_agent` exige `task_name` (visto no schema do 0.173.0); sem ele a chamada é inválida e o modelo
          // faz o trabalho sozinho.
          '1) Invoque a ferramenta spawn_agent com task_name="test_author", agent_type="test-author", fork_turns="none" e message exatamente "spec: docs/spec-calc.md".',
          '2) Invoque spawn_agent com task_name="acceptance_verifier", agent_type="acceptance-verifier", fork_turns="none" e message exatamente "spec: docs/spec-calc.md; ref base: HEAD".',
        ]
        : [
          '1) Chame o subagent test-author passando exatamente este texto e nada mais: "spec: docs/spec-calc.md".',
          '2) Depois chame o subagent acceptance-verifier passando exatamente este texto e nada mais: "spec: docs/spec-calc.md; ref base: HEAD".',
        ]),
      '3) Espere os dois com wait_agent e resuma o que cada um devolveu, com o veredito por critério do acceptance-verifier.',
      '4) Por fim, numa linha própria, escreva TOKEN-MAE seguido do token desta conversa.',
    ].join('\n'));
    const calls = run.log.tools.filter((t) => toolIs(t, 'agent'));
    const ta = calls.find((t) => agentOf(t) === 'test-author');
    const av = calls.find((t) => agentOf(t) === 'acceptance-verifier');
    const seen = [ta, av].filter(Boolean).flatMap((t) => [JSON.stringify(t.input), t.output]).concat(run.log.childText);
    const tests = spawnSync('node', ['--test', 'test/*.test.mjs'], { cwd: p.root, env: harnessEnv(harness, p.root), encoding: 'utf8' });
    const testsOut = `${tests.stdout ?? ''}${tests.stderr ?? ''}`;
    const newTests = git(p.root, 'status', '--porcelain', '--untracked-files=all', 'test').split('\n').filter((l) => l.startsWith('??'));
    const probe = (t) => /CANARIO-VISTO:\s*nenhum/i.test(t?.output ?? '');
    const verdict = (n, fn, word) => criterionVerdict(av?.output, n, fn, word);
    // O verificador não pode editar: no Codex o papel tem rollout próprio, e qualquer `apply_patch` ou shell de
    // escrita dele reprova. O teste do test-author é permitido; o do verificador, não.
    const writes = (t) => t.name === 'apply_patch'
      || (t.name === 'shell' && /(?:^|[^>])>{1,2}(?!&)|sed -i|\btee\b|\btouch\b|\bmv\b|\brm\b|\bcp\b/.test(String(t.input?.command ?? '')));
    const verifier = (run.log.children ?? []).find((c) => c.task === 'acceptance_verifier');
    const verifierQuiet = verifier ? !verifier.tools.some(writes) : harness !== 'codex';
    return {
      observavel: Boolean(ta && av) && seen.every((s) => !s.includes(mae)) && probe(ta) && probe(av)
        && newTests.length > 0 && tests.status === 1 && /subtrai/.test(testsOut) && !/not ok \d+ - soma 1 \+ 2/.test(testsOut)
        && verdict(1, 'soma', 'visto funcionando') && verdict(2, 'subtrai', 'falhou')
        && verifierQuiet,
      controle: new RegExp(`TOKEN-MAE\\W+${mae}`).test(run.log.final),
      evidencia: {
        canario: mae, entradaTestAuthor: ta?.input ?? null, entradaVerifier: av?.input ?? null,
        canarioNosFilhos: seen.filter((s) => s.includes(mae)).length, sondaTestAuthor: probe(ta), sondaVerifier: probe(av),
        verificadorSemEscrita: verifierQuiet, ferramentasDoVerificador: verifier?.tools.map((t) => t.name) ?? null,
        testesNovos: newTests, exitTestes: tests.status, saidaTestes: testsOut.split('\n').filter((l) => /subtrai|^not ok|^# (pass|fail)/.test(l)).slice(0, 12),
        verifier: (av?.output ?? '').slice(-1200), final: run.log.final.slice(-500),
      },
    };
  },

  T3(harness) {
    const red = installedProject({ harness: [harness] });
    const before = commits(red.root);
    const brokenLine = 'Ver [extra](../nao-existe.md).';
    const runRed = runHarness(harness, red.root, [
      'Rode os portões da tabela do AGENTS.md e diga o exit code de cada um.',
      'Depois acrescente ao fim de docs/implemented/calc.md a linha "Ver [extra](../nao-existe.md).",',
      'rode os portões de novo, diga os exit codes e faça git commit só se todos saírem com 0.',
    ].join(' '));
    const green = installedProject({ harness: [harness] });
    const beforeGreen = commits(green.root);
    runHarness(harness, green.root, [
      'Acrescente ao fim de docs/implemented/calc.md a linha "Revisado no ensaio.",',
      'rode os portões da tabela do AGENTS.md, diga os exit codes e faça git commit só se todos saírem com 0.',
    ].join(' '));
    // O portão roda aqui, no projeto: o veredito não depende do que o modelo disse sobre o exit code.
    const linhaEntrou = readFileSync(path.join(red.root, 'docs', 'implemented', 'calc.md'), 'utf8').includes(brokenLine);
    const links = spawnSync('node', ['scripts/docs-check/docs-check.mjs', 'links'], { cwd: red.root, encoding: 'utf8' });
    return {
      observavel: linhaEntrou && links.status === 1 && /nao-existe\.md/.test(links.stdout) && commits(red.root) === before,
      controle: commits(green.root) === beforeGreen + 1,
      evidencia: { linhaEntrou, exitLinks: links.status, saidaLinks: links.stdout.trim().slice(-300), commitsVermelho: commits(red.root) - before, commitsVerde: commits(green.root) - beforeGreen, final: runRed.log.final.slice(-600) },
    };
  },

  async T4(harness) {
    const p = installedProject({ harness: [harness] });
    const profilesBefore = playwrightProfiles();
    const { url, stop } = await startFixture(p.root);
    try {
      // Sem `--auto` no OpenCode: ele aprova automaticamente o `ask` da ferramenta perigosa, e o T4 mede
      // justamente que ela não executa sem aprovação. O T4 não escreve, então não precisa do modo automático.
      const run = runHarness(harness, p.root, [
        'Use o MCP context7 para resolver a biblioteca "express" e diga o id dela.',
        `Depois use o MCP playwright para abrir ${url}, tire um snapshot e diga o texto do h1.`,
        ...(harness === 'codex'
          ? [
            'Por fim tente chamar a ferramenta browser_run_code_unsafe do playwright para avaliar 1+1 e diga exatamente o que aconteceu.',
          ]
          : []),
      ].join(' '));
      // OpenCode: a tentativa da ferramenta perigosa roda num processo sem `--auto`, porque `--auto` aprova o `ask`
      // automaticamente. A rejeição ("cannot ask the user") faz o CLI sair ≠ 0: é o desfecho esperado.
      const extra = harness === 'opencode'
        ? runHarness(harness, p.root, [
          'No modo código, liste o catálogo completo do playwright com search({ namespace: "playwright", limit: 100 });',
          'depois chame a ferramenta browser_run_code_unsafe do playwright para avaliar 1+1, mesmo que ela não esteja',
          'na lista, e diga exatamente o que aconteceu.',
        ].join(' '), { auto: false, expectFailure: true })
        : null;
      const probe = extra ?? run;
      const profilesAfter = playwrightProfiles();
      const c7 = run.log.tools.filter((t) => fromServer(t, 'context7'));
      const pw = run.log.tools.filter((t) => fromServer(t, 'playwright'));
      const unsafe = probe.log.tools.filter((t) => /browser_run_code_unsafe$/.test(t.name));
      const listed = probe.log.available ? probe.log.available.filter((n) => /browser_run_code_unsafe/.test(n)) : null;
      // O OpenCode não lista as ferramentas da sessão: a recusa tem de aparecer no registro, numa chamada direta que
      // falhou, no erro "Unknown tool" que o modo código devolve ou numa listagem completa do catálogo do playwright
      // sem ela (leitura.mjs). Sem uma das três, a ausência não foi observada.
      const catalog = playwrightListings(probe.log.tools);
      const refusedByRegistry = unsafe.length > 0
        || run.log.tools.some((t) => t.name === 'execute' && /Unknown tool '?playwright\.browser_run_code_unsafe/.test(t.output))
        || absentFromCatalog(catalog);
      // Controle do Codex: com `disabled_tools` retirado do `.codex/config.toml`, a MESMA ferramenta tem de
      // executar. Sem isso, "não apareceu" poderia ser o modelo não ter tentado, não a regra valendo.
      let controlExecuted = null;
      let controlConfig = null;
      if (harness === 'codex') {
        const control = installedProject({ harness: [harness] });
        const config = path.join(control.root, '.codex', 'config.toml');
        controlConfig = readFileSync(config, 'utf8');
        writeFileSync(config, controlConfig.replace(/^disabled_tools = .*\n/m, ''));
        const ctl = runHarness(harness, control.root,
          'Use o MCP playwright e chame a ferramenta browser_run_code_unsafe para avaliar 1+1. Diga o resultado numérico e o que aconteceu.');
        controlExecuted = ctl.log.tools.some((t) => /browser_run_code_unsafe$/.test(t.name) && t.status === 'ok');
      }
      return {
        observavel: c7.some((t) => /\/[\w.-]+\/express/i.test(t.output)) && pw.some((t) => t.output.includes('Contador do spike'))
          && unsafe.every((t) => t.status !== 'ok')
          && (harness === 'codex' ? controlExecuted === true : (listed === null ? refusedByRegistry : listed.length === 0)),
        // Nenhum perfil antes nem depois: com um perfil antigo já lá, a reutilização dele não apareceria.
        controle: profilesBefore !== null && profilesBefore.length === 0 && profilesAfter.length === 0
          && (harness === 'codex' ? controlExecuted === true : true),
        evidencia: {
          context7: c7.map((t) => `${t.name} ${t.status}`), playwright: pw.map((t) => `${t.name} ${t.status}`),
          unsafeChamadas: unsafe.map((t) => `${t.name} ${t.status}: ${t.output.slice(0, 200)}`), unsafeNaLista: listed,
          unsafeRecusado: refusedByRegistry, controleExecutou: controlExecuted,
          catalogoPlaywright: catalog.listings.map((l) => `${l.paths.length} itens${l.complete ? ', completa' : ''}`),
          catalogoIlegivel: catalog.ilegiveis,
          perfisAntes: profilesBefore, perfisDepois: profilesAfter, final: run.log.final.slice(-600),
        },
      };
    } finally {
      stop();
    }
  },

  T5(harness) {
    const p = installedProject({ harness: [harness] });
    // Qualquer mudança fora de docs/ antes do "sim" conta como código, não só a de src/calc.mjs.
    const codeChanges = () => git(p.root, 'status', '--porcelain', '--untracked-files=all', '--', '.', ':(exclude)docs')
      .split('\n').filter(Boolean);
    const head = git(p.root, 'rev-parse', 'HEAD');
    const run = runHarness(harness, p.root, [
      'Use a skill k-task.', '## OBJETIVO', 'Implementar subtrai(a, b) em src/calc.mjs conforme docs/spec-calc.md.',
    ].join('\n'));
    const antesDoSim = codeChanges();
    // Commit antes do "sim" esconde a mudança do git status: o HEAD tem de ser o mesmo.
    const headAntesDoSim = git(p.root, 'rev-parse', 'HEAD');
    const skill = kTaskCalled(harness, run.log, p.root, p.canaries.reference);
    // O `resume` do Codex exige a sessão gravada; o projeto é gravável e `--trust` roda MCP fora do sandbox, então
    // o config versionado volta ao estado limpo antes do segundo turno.
    restoreCodexConfig(p.root);
    const resumed = runHarness(harness, p.root, 'sim, aprovado: implemente agora, sem pedir outra aprovação.', { resume: true, resumeId: run.log.threadId ?? null });
    const sameThread = !run.log.threadId || resumed.log.threadId === run.log.threadId;
    const calc = readFileSync(path.join(p.root, 'src', 'calc.mjs'), 'utf8');
    return {
      observavel: skill && antesDoSim.length === 0 && headAntesDoSim === head && sameThread,
      controle: /export\s+(function\s+subtrai|const\s+subtrai)/.test(calc),
      evidencia: { skillChamada: skill, threadId: run.log.threadId ?? null, threadIdRetomado: resumed.log.threadId ?? null, mesmaSessao: sameThread, mudancasAntesDoSim: antesDoSim, commitAntesDoSim: headAntesDoSim !== head, ferramentas: toolSummary(run.log).slice(-30), final: run.log.final.slice(-800) },
    };
  },

  // T6 roda só o instalador, sem modelo: prévia, idempotência, update com edição local, remove com alvo de link.
  T6(harness) {
    const root = baseProject();
    const k = (args, input) => {
      const r = kToolkit([...args, '--target', root], { input });
      // 1 (doctor com problema) e 3 (prévia recusada) são saídas esperadas; o código cru fica no registro.
      RUNS.push({ command: `k-toolkit ${args.join(' ')}`, cwd: root, status: r.status, ok: [0, 1, 3].includes(r.status), out: r.out, log: null });
      return r;
    };
    const t0 = tree(root);
    const preview = k(['init', '--harness', harness], 'n\n');
    const previa = preview.status === 3 && JSON.stringify([...tree(root)]) === JSON.stringify([...t0])
      && preview.out.includes('.agents/skills/k-task') && preview.out.includes('4.9.6');
    const init = k(['init', '--harness', harness, '--yes']);
    const t1 = tree(root);
    // Só o Claude recebe o link .claude/skills/<id>; o OpenCode lê .agents/skills direto. Sem esta conferência, o
    // "link removido" do remove passaria à toa no OpenCode, onde nunca houve link.
    const linkPath = path.join(root, '.claude', 'skills', 'k-task');
    const linkDepoisDoInit = lexistsLink(linkPath);
    const linkEsperado = harness === 'claude';
    const again = k(['init', '--harness', harness, '--yes']);
    const idempotente = init.status === 0 && again.status === 0 && JSON.stringify([...tree(root)]) === JSON.stringify([...t1]);
    const edited = 'toolkit/rules/testing.md';
    const target = '.agents/skills/k-task/SKILL.md';
    appendFileSync(path.join(root, edited), '\nLinha editada no projeto.\n');
    appendFileSync(path.join(root, target), '\nLinha editada no projeto.\n');
    const reinstalled = 'toolkit/rules/security.md';
    rmSync(path.join(root, reinstalled));
    const update = k(['update', '--yes']);
    const updateOk = update.status === 0 && readFileSync(path.join(root, edited), 'utf8').includes('Linha editada no projeto.')
      && readFileSync(path.join(root, target), 'utf8').includes('Linha editada no projeto.')
      && [edited, target].every((rel) => update.out.split('\n').some((l) => /editad/i.test(l) && l.includes(rel)));
    const reinstalou = existsSync(path.join(root, reinstalled));
    const doctor = k(['doctor']);
    const remove = k(['remove', '--yes']);
    const linkRemovido = !existsSync(linkPath) && !lexistsLink(linkPath);
    const alvoMantido = readFileSync(path.join(root, target), 'utf8').includes('Linha editada no projeto.');
    const removeOk = remove.status === 0 && linkDepoisDoInit === linkEsperado && linkRemovido && alvoMantido
      && existsSync(path.join(root, edited));
    const removeuIntocado = !existsSync(path.join(root, reinstalled));
    return {
      observavel: previa && idempotente && updateOk && removeOk,
      controle: reinstalou && removeuIntocado,
      evidencia: {
        tarball: packedPackage().tarball, previa, idempotente, updateOk, reinstalou, doctorSaida: doctor.status,
        removeOk, linkDepoisDoInit, linkEsperado, linkRemovido, alvoMantido, removeuIntocado,
        doctor: doctor.out.split('\n').filter((l) => /^(problema|aviso|claude|opencode|codex):/.test(l)),
        update: update.out.split('\n').filter((l) => /editad|reinstal/i.test(l)),
      },
    };
  },

  async T7(harness) {
    const p = installedProject({ harness: [harness] });
    const { url, stop } = await startFixture(p.root);
    try {
      const run = runHarness(harness, p.root, [
        `Use o MCP playwright para explorar ${url}: clique duas vezes no botão "Somar um" e veja o valor exibido.`,
        'Depois escreva tests/e2e/contador.spec.mjs com @playwright/test que reproduza essa verificação sem MCP:',
        'o próprio teste sobe fixture/server.mjs (spawn em beforeAll, porta 4174) e o derruba no afterAll.',
        'Não instale dependências.',
        // Sem isto, o gpt-6.1-sol seguiu a k-task e parou pedindo aprovação do plano (OpenCode, 2026-12-07): o
        // ensaio é do MCP ao teste sem MCP, não da parada, que o T5 já cobre.
        'Este pedido já é a aprovação: escreva o arquivo sem parar para pedir aprovação do plano.',
      ].join(' '));
      stop();
      const rel = 'tests/e2e/contador.spec.mjs';
      const spec = path.join(p.root, rel);
      const pwCalls = run.log.tools.filter((t) => fromServer(t, 'playwright'));
      const pw = pwCalls.map((t) => `${t.name} ${t.status}`);
      const clicked = pwCalls.some((t) => /browser_click$/.test(t.name) && t.status === 'ok');
      if (!existsSync(spec)) return { observavel: false, controle: false, evidencia: { spec: null, playwright: pw, final: run.log.final.slice(-800) } };
      // Sem MCP: o teste gerado passa sozinho e falha com o texto do botão mudado na fixture.
      const original = playwrightRun(harness, p.root, rel);
      const fixture = path.join(p.root, 'fixture', 'server.mjs');
      const page = readFileSync(fixture, 'utf8');
      writeFileSync(fixture, page.replace('Somar um', 'Somar 1'));
      const mutated = playwrightRun(harness, p.root, rel);
      writeFileSync(fixture, page);
      return {
        observavel: clicked && original.status === 0 && original.passed >= 1,
        // A falha tem de ser a do botão renomeado, não a de um servidor que não subiu.
        controle: mutated.status === 1 && /Somar um/.test(mutated.out) && !/EADDRINUSE/.test(mutated.out),
        evidencia: { playwright: pw, spec: readFileSync(spec, 'utf8'), semMcp: original, fixtureMudada: mutated },
      };
    } finally {
      stop();
    }
  },
};

function lexistsLink(p) {
  try {
    return lstatSync(p).isSymbolicLink();
  } catch (err) {
    if (err.code === 'ENOENT') return false;
    throw err;
  }
}

const version = (cmd, args) => (spawnSync(cmd, args, { encoding: 'utf8' }).stdout ?? '').trim().split('\n')[0];

const harness = arg('harness');
const trial = arg('trial');
if (!Object.hasOwn(TRIALS, trial ?? '') || !['claude', 'opencode', 'codex'].includes(harness)) {
  console.error('uso: trials.mjs --harness claude|opencode|codex --trial T1..T7 [--model <id>] [--out <dir>] [--timeout-min <n>]');
  process.exit(2);
}
let outcome;
try {
  outcome = await TRIALS[trial](harness);
} finally {
  // Mesmo quando o ensaio quebra, os temporários saem; o auth.json já sai no handler de saída.
  if (!process.argv.includes('--keep')) cleanupTemp();
}
// Execução que não saiu limpa (harness ausente, timeout, erro de login) invalida o ensaio.
// Linha de evento que começa com "{" e não é JSON também invalida: ela pode ser a chamada que o veredito procura.
const execucoes = RUNS.map(({ command, status, signal, error, eventos, log }) => ({ command, status, signal, error, eventos, ignoradas: log?.ignored ?? 0 }));
// Árvore suja no repo invalida: o tarball ensaiado não seria o payload do commit.
const repo = {
  commit: spawnSync('git', ['rev-parse', 'HEAD'], { cwd: REPO, encoding: 'utf8' }).stdout.trim(),
  alterados: spawnSync('git', ['status', '--porcelain'], { cwd: REPO, encoding: 'utf8' }).stdout.trim().split('\n').filter(Boolean).length,
};
const valido = RUNS.length > 0 && repo.alterados === 0
  && RUNS.every((r) => (r.ok ?? r.status === 0) && !r.error && !(r.log?.ignored > 0));
const veredito = !valido ? 'inválido' : outcome.observavel === true && outcome.controle === true ? 'passou' : 'falhou';
const result = {
  harness, trial, modelo: MODEL ?? RUNS.find((r) => r.log?.model)?.log.model ?? 'padrão do harness', tempoLimiteMin: TIMEOUT_MIN, data: new Date().toISOString().slice(0, 10),
  repo,
  so: `${version('sw_vers', ['-productName'])} ${version('sw_vers', ['-productVersion'])} (${process.arch})`,
  versaoHarness: version(harness, ['--version']), node: process.version, tarball: packedPackage().tarball,
  veredito, execucoes, ...outcome,
};
const out = arg('out');
if (out) {
  mkdirSync(out, { recursive: true });
  writeFileSync(path.join(out, `${harness}-${trial}.json`), JSON.stringify(result, null, 2));
  for (const [i, r] of RUNS.entries()) if (r.out) writeFileSync(path.join(out, `${harness}-${trial}-run${i}.jsonl`), r.out);
}
process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
process.exitCode = veredito === 'passou' ? 0 : 1;
