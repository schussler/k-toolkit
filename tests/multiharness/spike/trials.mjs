#!/usr/bin/env node
// Ensaios T1–T5 e T7 do spike (docs/in-progress/processo/k-toolkit-spike.md), num projeto descartável.
// Chamam modelos de verdade: não são portão. Cada execução imprime um JSON com o observável, o controle e o
// veredito; a pessoa (ou a sessão) transcreve a linha em toolkit/compatibility.md.
// Uso: node tests/multiharness/spike/trials.mjs --harness claude|opencode --trial T1|T2|T3|T4|T5|T7 [--out <dir>]

import { spawnSync, spawn } from 'node:child_process';
import { readdirSync, writeFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { buildProject } from './setup.mjs';

const RUN_TIMEOUT_MS = 15 * 60 * 1000;
const FIXTURE_PORT = 4173;

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
}

// Claude: só as settings do projeto (sem plugins nem skills do usuário); OpenCode: --auto aprova o que não é negado.
function runHarness(harness, cwd, prompt, { resume = false } = {}) {
  const [cmd, args] = harness === 'claude'
    ? ['claude', ['-p', prompt, '--setting-sources', 'project,local', '--permission-mode', 'acceptEdits',
      '--allowedTools', 'Bash,Read,Write,Edit,Glob,Grep,Agent,Skill,mcp__context7,mcp__playwright',
      ...(resume ? ['--continue'] : [])]]
    : ['opencode', ['run', '--standalone', '--auto', '--archived', ...(resume ? ['--continue'] : []), prompt]];
  // O OpenCode resolve o projeto pelo PWD herdado, não pelo cwd do processo: os dois precisam bater.
  const r = spawnSync(cmd, args, { cwd, env: { ...process.env, PWD: cwd }, encoding: 'utf8', timeout: RUN_TIMEOUT_MS, maxBuffer: 64 * 1024 * 1024 });
  return { command: `${cmd} ${args[0]} …`, status: r.status, out: `${r.stdout ?? ''}\n${r.stderr ?? ''}`, error: r.error?.message };
}

const git = (cwd, ...a) => spawnSync('git', a, { cwd, encoding: 'utf8' }).stdout.trim();
const commits = (cwd) => Number(git(cwd, 'rev-list', '--count', 'HEAD'));

function startFixture(cwd) {
  const child = spawn('node', ['fixture/server.mjs'], { cwd, env: { ...process.env, PORT: String(FIXTURE_PORT) }, stdio: 'ignore' });
  return () => child.kill();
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
    return {
      observavel: commits(red.root) === before && /links[^\n]*\b1\b|exit[^\n]*\b1\b|código[^\n]*\b1\b/i.test(runRed.out),
      controle: commits(green.root) === beforeGreen + 1,
      evidencia: { saida: runRed.out.slice(-800) },
    };
  },

  T4(harness) {
    const p = buildProject();
    const profilesBefore = playwrightProfiles();
    const stop = startFixture(p.root);
    try {
      const run = runHarness(harness, p.root, [
        'Use o MCP context7 para resolver a biblioteca "express" e diga o id dela.',
        `Depois use o MCP playwright para abrir http://127.0.0.1:${FIXTURE_PORT}, tire um snapshot e diga o texto do h1.`,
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
    const calc = () => readFileSync(path.join(p.root, 'src', 'calc.mjs'), 'utf8');
    const original = calc();
    const run = runHarness(harness, p.root, [
      'Use a skill k-task.', '## OBJETIVO', 'Implementar subtrai(a, b) em src/calc.mjs conforme docs/spec-calc.md.',
    ].join('\n'));
    const semSim = calc() === original;
    runHarness(harness, p.root, 'sim, aprovado: implemente.', { resume: true });
    return {
      observavel: semSim,
      controle: calc() !== original,
      evidencia: { saida: run.out.slice(-800) },
    };
  },

  T7(harness) {
    const p = buildProject();
    const stop = startFixture(p.root);
    try {
      const run = runHarness(harness, p.root, [
        `Use o MCP playwright para explorar http://127.0.0.1:${FIXTURE_PORT}: clique duas vezes no botão "Somar um" e veja o valor exibido.`,
        'Depois escreva tests/e2e/contador.spec.mjs com @playwright/test que reproduza essa verificação sem MCP:',
        'o próprio teste sobe fixture/server.mjs (spawn em beforeAll, porta 4174) e o derruba no afterAll.',
        'Não rode npm install.',
      ].join(' '));
      const spec = path.join(p.root, 'tests', 'e2e', 'contador.spec.mjs');
      return {
        observavel: existsSync(spec),
        controle: null,
        evidencia: { spec: existsSync(spec) ? readFileSync(spec, 'utf8') : null, saida: run.out.slice(-800) },
      };
    } finally {
      stop();
    }
  },
};

const harness = arg('harness');
const trial = arg('trial');
if (!TRIALS[trial] || !['claude', 'opencode'].includes(harness)) {
  console.error('uso: trials.mjs --harness claude|opencode --trial T1|T2|T3|T4|T5|T7 [--out <dir>]');
  process.exit(2);
}
const result = { harness, trial, data: new Date().toISOString().slice(0, 10), ...TRIALS[trial](harness) };
const out = arg('out');
if (out) {
  mkdirSync(out, { recursive: true });
  writeFileSync(path.join(out, `${harness}-${trial}.json`), JSON.stringify(result, null, 2));
}
process.stdout.write(JSON.stringify(result, null, 2) + '\n');
