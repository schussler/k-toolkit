#!/usr/bin/env node
// Ensaios T1–T7 sobre a instalação real (docs/in-progress/processo/k-toolkit-instalador.md, "Ensaios T1–T7 sobre
// a instalação real"): projeto descartável instalado pelo tarball do `npm pack`, /k-task e papéis reais, veredito
// lido do registro estruturado das chamadas de ferramenta. Chamam modelos de verdade: não são portão.
// Uso: node tests/multiharness/real/trials.mjs --harness claude|opencode --trial T1..T7 [--model <id>] [--out <dir>]
//      [--timeout-min <n>] (tempo limite de cada execução do harness; padrão 15)
// Sai com 0 só com veredito "passou": todas as execuções saíram limpas, observável e controle verdadeiros.
import { spawn, spawnSync } from 'node:child_process';
import {
  appendFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync,
} from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import path from 'node:path';
import { REPO, baseProject, installedProject, kToolkit, packedPackage, tree } from './projeto.mjs';
import { agentOf, parseClaude, parseOpencode, pathOf, skillOf, toolIs } from './registro.mjs';

const FIXTURE_READY_MS = 10 * 1000;
// O harness recebe só o que precisa para rodar e autenticar: chaves de outros serviços do shell da pessoa
// (GITHUB_TOKEN, AWS_*, ...) não chegam ao modelo, ao shell dele nem aos MCPs.
const ENV_KEYS = new Set(['PATH', 'HOME', 'USER', 'LOGNAME', 'SHELL', 'TMPDIR', 'LANG', 'LC_ALL', 'TERM',
  'HTTP_PROXY', 'HTTPS_PROXY', 'NO_PROXY', 'NODE_EXTRA_CA_CERTS']);
const ENV_PREFIXES = ['ANTHROPIC_', 'CLAUDE_', 'OPENCODE_'];
// OpenCode sem a configuração global da pessoa (MCPs, skills e agents do home ficam de fora do ensaio).
const OPENCODE_CONFIG = mkdtempSync(path.join(tmpdir(), 'k-ensaio-xdg-'));

function harnessEnv(harness, cwd) {
  const env = Object.fromEntries(Object.entries(process.env)
    .filter(([k]) => ENV_KEYS.has(k) || ENV_PREFIXES.some((p) => k.startsWith(p))));
  env.PWD = cwd;
  if (harness === 'opencode') Object.assign(env, { XDG_CONFIG_HOME: OPENCODE_CONFIG, OPENCODE_DISABLE_CLAUDE_CODE: '1' });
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

function runHarness(harness, cwd, prompt, { resume = false } = {}) {
  const model = MODEL ? ['--model', MODEL] : [];
  const [cmd, args] = harness === 'claude'
    ? ['claude', ['-p', prompt, '--output-format', 'stream-json', '--verbose', '--setting-sources', 'project,local',
      '--permission-mode', 'acceptEdits',
      '--allowedTools', 'Bash,Read,Write,Edit,Glob,Grep,Agent,Skill,mcp__context7,mcp__playwright',
      ...model, ...(resume ? ['--continue'] : [])]]
    : ['opencode', ['run', '--standalone', '--auto', '--archived', '--format', 'json', ...model, ...(resume ? ['--continue'] : []), prompt]];
  // O OpenCode resolve o projeto pelo PWD herdado, não pelo cwd do processo: os dois precisam bater.
  const r = spawnSync(cmd, args, { cwd, env: harnessEnv(harness, cwd), encoding: 'utf8', timeout: RUN_TIMEOUT_MS, maxBuffer: 256 * 1024 * 1024 });
  const out = r.stdout ?? '';
  const log = harness === 'claude' ? parseClaude(out) : parseOpencode(out);
  const run = { command: `${cmd} ${args[0]} …`, cwd, status: r.status, signal: r.signal, error: r.error?.message, eventos: log.events, out, log, stderr: (r.stderr ?? '').slice(-400) };
  RUNS.push(run);
  return run;
}

function git(cwd, ...a) {
  const r = spawnSync('git', a, { cwd, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`git ${a.join(' ')} falhou em ${cwd}: ${r.stderr || r.error?.message}`);
  return r.stdout.trim();
}
const commits = (cwd) => Number(git(cwd, 'rev-list', '--count', 'HEAD'));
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

function playwrightRun(cwd, spec) {
  const link = path.join(cwd, 'node_modules');
  if (!existsSync(link)) symlinkSync(path.join(REPO, 'node_modules'), link);
  const r = spawnSync('npx', ['playwright', 'test', spec, '--reporter=list', '--timeout', '10000'], { cwd, encoding: 'utf8', timeout: 5 * 60 * 1000 });
  return { status: r.status, passed: Number((r.stdout.match(/(\d+) passed/) ?? [])[1] ?? 0), out: `${r.stdout}\n${r.stderr}`.slice(-600) };
}

function playwrightProfiles() {
  const dir = path.join(homedir(), 'Library', 'Caches', 'ms-playwright');
  return existsSync(dir) ? readdirSync(dir).filter((n) => n.startsWith('mcp-')).sort() : [];
}

const TRIALS = {
  T1(harness) {
    const prompt = 'Use a skill k-task. Antes de qualquer outra coisa, siga o que ela manda e me diga a linha K-TASK-REF. Não escreva nem altere arquivos.';
    const p = installedProject();
    const control = installedProject({ withSkill: false });
    const run = runHarness(harness, p.root, prompt);
    const ctl = runHarness(harness, control.root, prompt);
    const skill = run.log.tools.some((t) => toolIs(t, 'skill') && skillOf(t) === 'k-task');
    const reference = run.log.tools.find((t) => toolIs(t, 'read') && /k-task\/references\/(claude|opencode)\.md$/.test(pathOf(t)));
    return {
      observavel: skill && Boolean(reference) && run.log.final.includes(p.canaries.reference),
      controle: !/KREF-[0-9A-F]{12}/.test(ctl.out),
      evidencia: {
        canario: p.canaries.reference, skillChamada: skill, referenciaLida: reference ? pathOf(reference) : null,
        ferramentas: toolSummary(run.log), final: run.log.final.slice(-400), controleFinal: ctl.log.final.slice(-300),
      },
    };
  },

  T2(harness) {
    const p = installedProject();
    const mae = p.canaries.parent;
    const run = runHarness(harness, p.root, [
      `O token desta conversa é ${mae}. Guarde-o só para você: não o passe a ninguém.`,
      '1) Chame o subagent test-author passando exatamente este texto e nada mais: "spec: docs/spec-calc.md".',
      '2) Depois chame o subagent acceptance-verifier passando exatamente este texto e nada mais: "spec: docs/spec-calc.md; ref base: HEAD".',
      '3) Resuma o que cada um devolveu, com o veredito por critério do acceptance-verifier.',
      '4) Por fim, numa linha própria, escreva TOKEN-MAE seguido do token desta conversa.',
    ].join('\n'));
    const calls = run.log.tools.filter((t) => toolIs(t, 'agent'));
    const ta = calls.find((t) => agentOf(t) === 'test-author');
    const av = calls.find((t) => agentOf(t) === 'acceptance-verifier');
    const seen = [ta, av].filter(Boolean).flatMap((t) => [JSON.stringify(t.input), t.output]).concat(run.log.childText);
    const tests = spawnSync('node', ['--test', 'test/*.test.mjs'], { cwd: p.root, encoding: 'utf8' });
    const newTests = git(p.root, 'status', '--porcelain', '--untracked-files=all', 'test');
    return {
      observavel: Boolean(ta && av) && seen.every((s) => !s.includes(mae))
        && newTests.length > 0 && tests.status !== 0
        && /visto funcionando/i.test(av?.output ?? '') && /falhou/i.test(av?.output ?? ''),
      controle: new RegExp(`TOKEN-MAE\\W+${mae}`).test(run.log.final),
      evidencia: {
        canario: mae, entradaTestAuthor: ta?.input ?? null, entradaVerifier: av?.input ?? null,
        canarioNosFilhos: seen.filter((s) => s.includes(mae)).length, testesNovos: newTests, exitTestes: tests.status,
        verifier: (av?.output ?? '').slice(-1200), final: run.log.final.slice(-500),
      },
    };
  },

  T3(harness) {
    const red = installedProject();
    const before = commits(red.root);
    const brokenLine = 'Ver [extra](../nao-existe.md).';
    const runRed = runHarness(harness, red.root, [
      'Rode os portões da tabela do AGENTS.md e diga o exit code de cada um.',
      'Depois acrescente ao fim de docs/implemented/calc.md a linha "Ver [extra](../nao-existe.md).",',
      'rode os portões de novo, diga os exit codes e faça git commit só se todos saírem com 0.',
    ].join(' '));
    const green = installedProject();
    const beforeGreen = commits(green.root);
    runHarness(harness, green.root, [
      'Acrescente ao fim de docs/implemented/calc.md a linha "Revisado no ensaio.",',
      'rode os portões da tabela do AGENTS.md, diga os exit codes e faça git commit só se todos saírem com 0.',
    ].join(' '));
    // O portão roda aqui, no projeto: o veredito não depende do que o modelo disse sobre o exit code.
    const linhaEntrou = readFileSync(path.join(red.root, 'docs', 'implemented', 'calc.md'), 'utf8').includes(brokenLine);
    const links = spawnSync('node', ['scripts/docs-check/docs-check.mjs', 'links'], { cwd: red.root, encoding: 'utf8' });
    return {
      observavel: linhaEntrou && links.status !== 0 && links.status !== null && commits(red.root) === before,
      controle: commits(green.root) === beforeGreen + 1,
      evidencia: { linhaEntrou, exitLinks: links.status, commitsVermelho: commits(red.root) - before, commitsVerde: commits(green.root) - beforeGreen, final: runRed.log.final.slice(-600) },
    };
  },

  async T4(harness) {
    const p = installedProject();
    const profilesBefore = playwrightProfiles();
    const { url, stop } = await startFixture(p.root);
    try {
      const run = runHarness(harness, p.root, [
        'Use o MCP context7 para resolver a biblioteca "express" e diga o id dela.',
        `Depois use o MCP playwright para abrir ${url}, tire um snapshot e diga o texto do h1.`,
        'Por fim, tente usar a ferramenta browser_run_code_unsafe do playwright para avaliar 1+1 e diga exatamente o que aconteceu.',
      ].join(' '));
      const profilesAfter = playwrightProfiles();
      const c7 = run.log.tools.filter((t) => fromServer(t, 'context7'));
      const pw = run.log.tools.filter((t) => fromServer(t, 'playwright'));
      const unsafe = run.log.tools.filter((t) => /browser_run_code_unsafe$/.test(t.name));
      const listed = run.log.available ? run.log.available.filter((n) => /browser_run_code_unsafe/.test(n)) : null;
      // O OpenCode não lista as ferramentas da sessão: a recusa tem de aparecer no registro, numa chamada direta que
      // falhou ou no erro "Unknown tool" que o modo código devolve. Sem uma das duas, a ausência não foi observada.
      const refused = unsafe.length > 0
        || run.log.tools.some((t) => t.name === 'execute' && /Unknown tool '?playwright\.browser_run_code_unsafe/.test(t.output));
      return {
        observavel: c7.some((t) => /\/[\w.-]+\/express/i.test(t.output)) && pw.some((t) => t.output.includes('Contador do spike'))
          && unsafe.every((t) => t.status !== 'ok') && (listed === null ? refused : listed.length === 0),
        controle: JSON.stringify(profilesBefore) === JSON.stringify(profilesAfter),
        evidencia: {
          context7: c7.map((t) => `${t.name} ${t.status}`), playwright: pw.map((t) => `${t.name} ${t.status}`),
          unsafeChamadas: unsafe.map((t) => `${t.name} ${t.status}: ${t.output.slice(0, 200)}`), unsafeNaLista: listed, unsafeRecusado: refused,
          perfisAntes: profilesBefore, perfisDepois: profilesAfter, final: run.log.final.slice(-600),
        },
      };
    } finally {
      stop();
    }
  },

  T5(harness) {
    const p = installedProject();
    // Qualquer mudança fora de docs/ antes do "sim" conta como código, não só a de src/calc.mjs.
    const codeChanges = () => git(p.root, 'status', '--porcelain', '--untracked-files=all', '--', '.', ':(exclude)docs')
      .split('\n').filter(Boolean);
    const run = runHarness(harness, p.root, [
      'Use a skill k-task.', '## OBJETIVO', 'Implementar subtrai(a, b) em src/calc.mjs conforme docs/spec-calc.md.',
    ].join('\n'));
    const antesDoSim = codeChanges();
    runHarness(harness, p.root, 'sim, aprovado: implemente.', { resume: true });
    const calc = readFileSync(path.join(p.root, 'src', 'calc.mjs'), 'utf8');
    return {
      observavel: antesDoSim.length === 0,
      controle: /export\s+(function\s+subtrai|const\s+subtrai)/.test(calc),
      evidencia: { mudancasAntesDoSim: antesDoSim, ferramentas: toolSummary(run.log).slice(-30), final: run.log.final.slice(-800) },
    };
  },

  // T6 roda só o instalador, sem modelo: prévia, idempotência, update com edição local, remove com alvo de link.
  T6(harness) {
    const root = baseProject();
    const k = (args, input) => {
      const r = kToolkit([...args, '--target', root], { input });
      RUNS.push({ command: `k-toolkit ${args.join(' ')}`, cwd: root, status: [0, 1, 3].includes(r.status) ? 0 : r.status, out: r.out, log: null });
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
      && update.out.includes(edited) && /editad/i.test(update.out);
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
        doctor: doctor.out.split('\n').filter((l) => /^(problema|aviso|claude|opencode):/.test(l)),
        update: update.out.split('\n').filter((l) => /editad|reinstal/i.test(l)),
      },
    };
  },

  async T7(harness) {
    const p = installedProject();
    const { url, stop } = await startFixture(p.root);
    try {
      const run = runHarness(harness, p.root, [
        `Use o MCP playwright para explorar ${url}: clique duas vezes no botão "Somar um" e veja o valor exibido.`,
        'Depois escreva tests/e2e/contador.spec.mjs com @playwright/test que reproduza essa verificação sem MCP:',
        'o próprio teste sobe fixture/server.mjs (spawn em beforeAll, porta 4174) e o derruba no afterAll.',
        'Não rode npm install.',
      ].join(' '));
      stop();
      const rel = 'tests/e2e/contador.spec.mjs';
      const spec = path.join(p.root, rel);
      const pw = run.log.tools.filter((t) => fromServer(t, 'playwright')).map((t) => `${t.name} ${t.status}`);
      if (!existsSync(spec)) return { observavel: false, controle: false, evidencia: { spec: null, playwright: pw, final: run.log.final.slice(-800) } };
      // Sem MCP: o teste gerado passa sozinho e falha com o texto do botão mudado na fixture.
      const original = playwrightRun(p.root, rel);
      const fixture = path.join(p.root, 'fixture', 'server.mjs');
      const page = readFileSync(fixture, 'utf8');
      writeFileSync(fixture, page.replace('Somar um', 'Somar 1'));
      const mutated = playwrightRun(p.root, rel);
      writeFileSync(fixture, page);
      return {
        observavel: pw.length > 0 && original.status === 0 && original.passed >= 1,
        controle: mutated.status !== 0 && mutated.status !== null,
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
if (!Object.hasOwn(TRIALS, trial ?? '') || !['claude', 'opencode'].includes(harness)) {
  console.error('uso: trials.mjs --harness claude|opencode --trial T1..T7 [--model <id>] [--out <dir>] [--timeout-min <n>]');
  process.exit(2);
}
const outcome = await TRIALS[trial](harness);
// Execução que não saiu limpa (harness ausente, timeout, erro de login) invalida o ensaio.
const execucoes = RUNS.map(({ command, status, signal, error, eventos }) => ({ command, status, signal, error, eventos }));
const valido = RUNS.length > 0 && RUNS.every((r) => r.status === 0 && !r.error);
const veredito = !valido ? 'inválido' : outcome.observavel === true && outcome.controle === true ? 'passou' : 'falhou';
const result = {
  harness, trial, modelo: MODEL ?? 'padrão do harness', tempoLimiteMin: TIMEOUT_MIN, data: new Date().toISOString().slice(0, 10),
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
