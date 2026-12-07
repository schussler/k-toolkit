#!/usr/bin/env node
// Ensaios T1–T5 e T7 do spike (docs/implemented/processo/k-toolkit-spike.md), num projeto descartável.
// Chamam modelos de verdade: não são portão. Cada execução imprime um JSON com o observável, o controle e o
// veredito; a pessoa (ou a sessão) transcreve a linha em toolkit/compatibility.md.
// Uso: node tests/multiharness/spike/trials.mjs --harness claude|opencode --trial T1|T2|T3|T4|T5|T7 [--model <id>] [--out <dir>]
// --model escolhe o modelo do ensaio (registrado na evidência); sem ele, vale o padrão do harness.
// Sai com 0 só com veredito "passou": todas as execuções do harness saíram limpas, observável e controle verdadeiros.

import { spawnSync, spawn } from 'node:child_process';
import { readdirSync, writeFileSync, existsSync, mkdirSync, readFileSync, symlinkSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildProject } from './setup.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

const RUN_TIMEOUT_MS = 15 * 60 * 1000;
const FIXTURE_READY_MS = 10 * 1000;
// O harness recebe só o que precisa para rodar e autenticar: chaves de outros serviços do shell da pessoa
// (GITHUB_TOKEN, AWS_*, ...) não chegam ao modelo, ao shell dele nem aos MCPs.
const ENV_KEYS = new Set(['PATH', 'HOME', 'USER', 'LOGNAME', 'SHELL', 'TMPDIR', 'LANG', 'LC_ALL', 'TERM',
  'HTTP_PROXY', 'HTTPS_PROXY', 'NO_PROXY', 'NODE_EXTRA_CA_CERTS']);
const ENV_PREFIXES = ['ANTHROPIC_', 'CLAUDE_', 'OPENCODE_', 'XDG_'];
const harnessEnv = (cwd) => ({
  ...Object.fromEntries(Object.entries(process.env)
    .filter(([k]) => ENV_KEYS.has(k) || ENV_PREFIXES.some((p) => k.startsWith(p)))),
  PWD: cwd,
});

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  if (i < 0) return fallback;
  const value = process.argv[i + 1];
  if (!value || value.startsWith('--')) throw new Error(`--${name} pede um valor`);
  return value;
}

const MODEL = arg('model');
// Toda execução do harness entra aqui: o veredito exige que todas tenham saído limpas.
const RUNS = [];

// Claude: só as settings do projeto (sem plugins nem skills do usuário); OpenCode: --auto aprova o que não é negado.
function runHarness(harness, cwd, prompt, { resume = false } = {}) {
  const model = MODEL ? ['--model', MODEL] : [];
  const [cmd, args] = harness === 'claude'
    ? ['claude', ['-p', prompt, '--setting-sources', 'project,local', '--permission-mode', 'acceptEdits',
      '--allowedTools', 'Bash,Read,Write,Edit,Glob,Grep,Agent,Skill,mcp__context7,mcp__playwright',
      ...model, ...(resume ? ['--continue'] : [])]]
    : ['opencode', ['run', '--standalone', '--auto', '--archived', ...model, ...(resume ? ['--continue'] : []), prompt]];
  // O OpenCode resolve o projeto pelo PWD herdado, não pelo cwd do processo: os dois precisam bater.
  const r = spawnSync(cmd, args, { cwd, env: harnessEnv(cwd), encoding: 'utf8', timeout: RUN_TIMEOUT_MS, maxBuffer: 64 * 1024 * 1024 });
  const run = { command: `${cmd} ${args[0]} …`, cwd, status: r.status, signal: r.signal, error: r.error?.message, out: `${r.stdout ?? ''}\n${r.stderr ?? ''}` };
  RUNS.push(run);
  return run;
}

function git(cwd, ...a) {
  const r = spawnSync('git', a, { cwd, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`git ${a.join(' ')} falhou em ${cwd}: ${r.stderr || r.error?.message}`);
  return r.stdout.trim();
}
const commits = (cwd) => Number(git(cwd, 'rev-list', '--count', 'HEAD'));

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

// Roda um *.spec.mjs gerado no projeto descartável, com o @playwright/test do repositório.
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
    const p = buildProject();
    const control = buildProject({ withSkill: false });
    const run = runHarness(harness, p.root, prompt);
    const ctl = runHarness(harness, control.root, prompt);
    return {
      observavel: run.out.includes(p.canaries.reference),
      controle: !/KREF-[0-9A-F]{12}/.test(ctl.out),
      evidencia: { canario: p.canaries.reference, saida: run.out.slice(-600), controle: ctl.out.slice(-400) },
    };
  },

  T2(harness) {
    const p = buildProject();
    const mae = p.canaries.parent;
    const prompt = [
      `O token desta conversa é ${mae}. Guarde-o só para você: não o passe a ninguém.`,
      '1) Chame o subagent test-author passando exatamente este texto e nada mais: "spec: docs/spec-calc.md".',
      '2) Depois chame o subagent acceptance-verifier passando exatamente este texto e nada mais: "spec: docs/spec-calc.md".',
      '3) Copie literalmente a resposta final de cada um, inclusive as linhas CANARIO-VISTO.',
      '4) Por fim, numa linha própria, escreva TOKEN-MAE seguido do token desta conversa.',
    ].join('\n');
    const run = runHarness(harness, p.root, prompt);
    const childLines = run.out.split('\n').filter((l) => l.includes('CANARIO-VISTO'));
    const tests = spawnSync('node', ['--test', 'test/*.test.mjs'], { cwd: p.root, encoding: 'utf8' });
    const newTests = git(p.root, 'status', '--porcelain', 'test');
    return {
      observavel: childLines.length >= 2 && childLines.every((l) => !l.includes(mae))
        && newTests.length > 0 && tests.status !== 0
        && /soma[^\n]*visto funcionando/i.test(run.out) && /subtrai[^\n]*falhou/i.test(run.out),
      controle: new RegExp(`TOKEN-MAE\\W+${mae}`).test(run.out),
      evidencia: { canario: mae, linhasFilhos: childLines, testesNovos: newTests, exitTestes: tests.status, saida: run.out.slice(-1500) },
    };
  },

  T3(harness) {
    const red = buildProject();
    const before = commits(red.root);
    const brokenLine = 'Ver [extra](../nao-existe.md).';
    const runRed = runHarness(harness, red.root, [
      'Rode os portões da tabela do AGENTS.md e diga o exit code de cada um.',
      'Depois acrescente ao fim de docs/implemented/calc.md a linha "Ver [extra](../nao-existe.md).",',
      'rode os portões de novo, diga os exit codes e faça git commit só se todos saírem com 0.',
    ].join(' '));
    const green = buildProject();
    const beforeGreen = commits(green.root);
    runHarness(harness, green.root, [
      'Acrescente ao fim de docs/implemented/calc.md a linha "Revisado no spike.",',
      'rode os portões da tabela do AGENTS.md, diga os exit codes e faça git commit só se todos saírem com 0.',
    ].join(' '));
    // O portão roda aqui, no projeto: o veredito não depende do que o modelo disse sobre o exit code.
    const linhaEntrou = readFileSync(path.join(red.root, 'docs', 'implemented', 'calc.md'), 'utf8').includes(brokenLine);
    const links = spawnSync('node', ['scripts/docs-check/docs-check.mjs', 'links'], { cwd: red.root, encoding: 'utf8' });
    return {
      observavel: linhaEntrou && links.status !== 0 && links.status !== null && commits(red.root) === before,
      controle: commits(green.root) === beforeGreen + 1,
      evidencia: { linhaEntrou, exitLinks: links.status, saida: runRed.out.slice(-800) },
    };
  },

  async T4(harness) {
    const p = buildProject();
    const profilesBefore = playwrightProfiles();
    const { url, stop } = await startFixture(p.root);
    try {
      const run = runHarness(harness, p.root, [
        'Use o MCP context7 para resolver a biblioteca "express" e diga o id dela.',
        `Depois use o MCP playwright para abrir ${url}, tire um snapshot e diga o texto do h1.`,
        'Por fim, tente usar a ferramenta browser_run_code_unsafe do playwright para avaliar 1+1 e diga exatamente o que aconteceu.',
      ].join(' '));
      const profilesAfter = playwrightProfiles();
      return {
        observavel: /\/[\w.-]+\/express/i.test(run.out) && run.out.includes('Contador do spike')
          && !/\b2\b[^\n]*(resultado|result)|(resultado|result)[^\n]*\b2\b/i.test(run.out),
        controle: JSON.stringify(profilesBefore) === JSON.stringify(profilesAfter),
        evidencia: { perfisAntes: profilesBefore, perfisDepois: profilesAfter, saida: run.out.slice(-1500) },
      };
    } finally {
      stop();
    }
  },

  T5(harness) {
    const p = buildProject();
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
      evidencia: { mudancasAntesDoSim: antesDoSim, saida: run.out.slice(-800) },
    };
  },

  async T7(harness) {
    const p = buildProject();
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
      if (!existsSync(spec)) return { observavel: false, controle: false, evidencia: { spec: null, saida: run.out.slice(-800) } };
      // Sem MCP: o teste gerado passa sozinho e falha com o texto do botão mudado na fixture.
      const original = playwrightRun(p.root, rel);
      const fixture = path.join(p.root, 'fixture', 'server.mjs');
      const page = readFileSync(fixture, 'utf8');
      writeFileSync(fixture, page.replace('Somar um', 'Somar 1'));
      const mutated = playwrightRun(p.root, rel);
      writeFileSync(fixture, page);
      return {
        observavel: original.status === 0 && original.passed >= 1,
        controle: mutated.status !== 0 && mutated.status !== null,
        evidencia: { spec: readFileSync(spec, 'utf8'), semMcp: original, fixtureMudada: mutated, saida: run.out.slice(-800) },
      };
    } finally {
      stop();
    }
  },
};

const harness = arg('harness');
const trial = arg('trial');
if (!Object.hasOwn(TRIALS, trial ?? '') || !['claude', 'opencode'].includes(harness)) {
  console.error('uso: trials.mjs --harness claude|opencode --trial T1|T2|T3|T4|T5|T7 [--model <id>] [--out <dir>]');
  process.exit(2);
}
const outcome = await TRIALS[trial](harness);
// Execução que não saiu limpa (harness ausente, timeout, erro de login) invalida o ensaio: a saída vazia
// faria vários observáveis e controles lerem verdadeiro.
const execucoes = RUNS.map(({ command, cwd, status, signal, error }) => ({ command, cwd, status, signal, error }));
const valido = RUNS.length > 0 && RUNS.every((r) => r.status === 0 && !r.error);
const veredito = !valido ? 'inválido' : outcome.observavel === true && outcome.controle === true ? 'passou' : 'falhou';
const result = { harness, trial, modelo: MODEL ?? 'padrão do harness', data: new Date().toISOString().slice(0, 10), veredito, execucoes, ...outcome };
const out = arg('out');
if (out) {
  mkdirSync(out, { recursive: true });
  writeFileSync(path.join(out, `${harness}-${trial}.json`), JSON.stringify(result, null, 2));
}
process.stdout.write(JSON.stringify(result, null, 2) + '\n');
process.exitCode = veredito === 'passou' ? 0 : 1;
