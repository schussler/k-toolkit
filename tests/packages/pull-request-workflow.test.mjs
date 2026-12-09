// Fatia E de docs/implemented/processo/k-toolkit-revisores-e-portoes.md: portões em PR (critérios 9 e 10).
// Testes estáticos sobre o texto dos YAMLs, sem parser YAML nas dependências: o extrator abaixo lê só a forma
// que os workflows usam (jobs com dois espaços, steps com `- ` em seis, `run:` de uma linha ou em bloco `|`).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT } from '../adapters/helpers.mjs';

const PR_WORKFLOW = path.join(ROOT, '.github', 'workflows', 'pull-request.yml');
const PUBLISH_WORKFLOW = path.join(ROOT, '.github', 'workflows', 'publish-package.yml');

const BROWSER_INSTALL = 'pnpm exec playwright install chromium --with-deps';
const GATES = [
  'pnpm test',
  'pnpm run e2e',
  'pnpm audit --audit-level=high',
  'node scripts/catalog/catalog-check.mjs',
  'node scripts/render/render.mjs --check',
  'node scripts/docs-check/docs-check.mjs diff',
  'node scripts/docs-check/docs-check.mjs links',
];

const readText = (file) => readFileSync(file, 'utf8').replace(/\r\n/g, '\n');

function readPrWorkflow() {
  assert.ok(existsSync(PR_WORKFLOW), '.github/workflows/pull-request.yml não existe');
  return readText(PR_WORKFLOW);
}

const indentOf = (line) => line.length - line.trimStart().length;

/** Jobs do workflow: `{ name, start, end, lines }`, com `start`/`end` em índices de linha do texto inteiro. */
function jobsOf(text) {
  const lines = text.split('\n');
  const jobsAt = lines.findIndex((l) => /^jobs:\s*$/.test(l));
  assert.ok(jobsAt >= 0, 'workflow sem `jobs:`');
  const jobs = [];
  for (let i = jobsAt + 1; i < lines.length; i++) {
    if (/^\S/.test(lines[i])) break;
    const m = /^ {2}([\w-]+):\s*$/.exec(lines[i]);
    if (m) {
      if (jobs.length) jobs.at(-1).end = i;
      jobs.push({ name: m[1], start: i, end: lines.length });
    }
  }
  return jobs.map((j) => ({ ...j, lines: lines.slice(j.start, j.end) }));
}

/** Steps de um job: `{ name, uses, start, end }`, em índices de linha do texto inteiro. */
function stepsOf(text, job) {
  const lines = text.split('\n');
  const steps = [];
  for (let i = job.start + 1; i < job.end; i++) {
    if (/^ {6}- /.test(lines[i])) {
      if (steps.length) steps.at(-1).end = i;
      steps.push({ start: i, end: job.end });
    }
  }
  return steps.map((s) => {
    const body = lines.slice(s.start, s.end);
    const name = body.map((l) => /^\s*-?\s*name:\s*(.+?)\s*$/.exec(l)).find(Boolean)?.[1] ?? '';
    const uses = body.map((l) => /^\s*-?\s*uses:\s*(\S+)/.exec(l)).find(Boolean)?.[1] ?? '';
    return { ...s, name: name.replace(/^['"]|['"]$/g, ''), uses };
  });
}

/** Comandos `run:` de um step, cada um com o índice da linha em que está. */
function runCommandsOf(text, step) {
  const lines = text.split('\n');
  const out = [];
  for (let i = step.start; i < step.end; i++) {
    const m = /^(\s*)(?:- )?run:\s*(.*?)\s*$/.exec(lines[i]);
    if (!m) continue;
    const value = m[2];
    if (!/^[|>][-+]?$/.test(value)) {
      if (value) out.push({ command: value, line: i });
      continue;
    }
    const keyIndent = indentOf(lines[i]);
    for (let k = i + 1; k < step.end; k++) {
      const raw = lines[k];
      if (raw.trim() && indentOf(raw) <= keyIndent) break;
      const command = raw.trim();
      if (!command || command.startsWith('#') || /^set\s+-/.test(command)) continue;
      out.push({ command, line: k });
    }
  }
  return out;
}

/** A lista de portões: os comandos `run:` dos steps dados, do `pnpm exec playwright install` em diante. */
function gateList(text, steps) {
  const all = steps.flatMap((s) => runCommandsOf(text, s));
  const from = all.findIndex((c) => c.command.startsWith('pnpm exec playwright install'));
  return from < 0 ? [] : all.slice(from);
}

/** As três listas: os steps do `validate`, o "Revalidate refreshed main" do `release` e o job do PR. */
function threeLists(publishText, prText) {
  const publishJobs = jobsOf(publishText);
  const validate = publishJobs.find((j) => j.name === 'validate');
  const release = publishJobs.find((j) => j.name === 'release');
  assert.ok(validate, 'publish-package.yml sem o job `validate`');
  assert.ok(release, 'publish-package.yml sem o job `release`');
  const revalidate = stepsOf(publishText, release).filter((s) => s.name === 'Revalidate refreshed main');
  assert.equal(revalidate.length, 1, 'publish-package.yml: step "Revalidate refreshed main" ausente no `release`');

  // O job do PR é o que roda portões; escolher pela instalação do Chromium faria a mutação dela quebrar o extrator.
  const prJobs = jobsOf(prText).filter((j) => j.lines.some((l) => GATES.some((g) => l.includes(g))));
  assert.equal(prJobs.length, 1, 'pull-request.yml: esperado um único job que roda os portões');

  return {
    validate: gateList(publishText, stepsOf(publishText, validate)),
    revalidate: gateList(publishText, revalidate),
    pullRequest: gateList(prText, stepsOf(prText, prJobs[0])),
  };
}

/** Divergências entre as três listas; vazio quando coincidem. */
function parityProblems(publishText, prText) {
  const lists = threeLists(publishText, prText);
  const problems = [];
  for (const [name, list] of Object.entries(lists)) {
    if (list.length === 0) problems.push(`${name}: lista de portões vazia`);
  }
  const reference = JSON.stringify(lists.validate.map((c) => c.command));
  for (const [name, list] of Object.entries(lists)) {
    const commands = JSON.stringify(list.map((c) => c.command));
    if (commands !== reference) problems.push(`${name} diverge de validate: ${commands} != ${reference}`);
  }
  return problems;
}

const withoutLine = (text, index) => text.split('\n').filter((_, i) => i !== index).join('\n');

// Critério 9

test('critério 9: pull-request.yml dispara em pull_request', () => {
  const text = readPrWorkflow();
  const on = /^on:\s*(.*)$/m.exec(text);
  assert.ok(on, 'pull-request.yml sem `on:`');
  const inline = on[1].trim();
  const block = text.slice(on.index).split('\n').slice(1);
  const blockEnd = block.findIndex((l) => /^\S/.test(l));
  const triggers = inline || block.slice(0, blockEnd < 0 ? undefined : blockEnd).join('\n');
  assert.match(triggers, /(?:^|[\s[,])pull_request(?=[\s\],:]|$)/, '`on:` não inclui `pull_request`');
});

test('critério 9: todo checkout do workflow de PR usa fetch-depth: 0 e não troca para a main', () => {
  const text = readPrWorkflow();
  const lines = text.split('\n');
  const checkouts = jobsOf(text).flatMap((j) => stepsOf(text, j)).filter((s) => s.uses.startsWith('actions/checkout@'));
  assert.ok(checkouts.length > 0, 'pull-request.yml não faz checkout');
  for (const step of checkouts) {
    const body = lines.slice(step.start, step.end).join('\n');
    assert.match(body, /^\s*fetch-depth:\s*['"]?0['"]?\s*$/m, `checkout "${step.name}" sem fetch-depth: 0`);
    assert.doesNotMatch(body, /^\s*ref:\s*['"]?(?:refs\/heads\/)?main['"]?\s*$/m,
      `checkout "${step.name}" troca o código do PR pela main`);
  }
  assert.doesNotMatch(text, /git\s+checkout\s+-B\s+main/, 'o workflow de PR substitui o checkout do PR pela main');
  assert.doesNotMatch(text, /github\.ref\s*==\s*'refs\/heads\/main'/,
    'um `if:` restrito à main impede os portões de rodarem no PR');
});

test('critério 9: o job do PR roda os sete portões, com os comandos literais do validate', () => {
  const text = readPrWorkflow();
  const jobs = jobsOf(text).filter((j) => j.lines.some((l) => l.includes(BROWSER_INSTALL)));
  assert.equal(jobs.length, 1, `pull-request.yml: esperado um job com "${BROWSER_INSTALL}"`);
  const commands = gateList(text, stepsOf(text, jobs[0])).map((c) => c.command);
  for (const gate of GATES) {
    assert.ok(commands.includes(gate), `portão ausente ou com comando diferente do validate: ${gate}`);
  }
  assert.ok(!commands.some((c) => /docs-check\.mjs\s+diff\s+--base/.test(c)),
    'o docs-check diff do PR deve achar a base sozinho, sem --base');
});

test('critério 9: o Chromium é instalado antes do E2E no mesmo job', () => {
  const text = readPrWorkflow();
  const jobs = jobsOf(text).filter((j) => j.lines.some((l) => l.includes('pnpm run e2e')));
  assert.ok(jobs.length > 0, 'pull-request.yml: nenhum job roda `pnpm run e2e`');
  for (const job of jobs) {
    const commands = stepsOf(text, job).flatMap((s) => runCommandsOf(text, s)).map((c) => c.command);
    const install = commands.indexOf(BROWSER_INSTALL);
    const e2e = commands.indexOf('pnpm run e2e');
    assert.ok(install >= 0 && install < e2e, `job ${job.name}: o Chromium não é instalado antes do E2E`);
  }
});

test('critério 9: o workflow de PR não tem permissão de escrita', () => {
  const text = readPrWorkflow();
  assert.doesNotMatch(text, /^\s*(?:contents|packages)\s*:\s*['"]?write['"]?\s*$/m,
    'pull-request.yml concede contents: write ou packages: write');
  assert.doesNotMatch(text, /^\s*[\w-]+\s*:\s*['"]?write['"]?\s*$/m, 'pull-request.yml concede uma permissão de escrita');
  assert.doesNotMatch(text, /permissions\s*:\s*['"]?write-all/, 'pull-request.yml usa permissions: write-all');
});

test('critério 9: o workflow de PR não incrementa versão nem publica', () => {
  const text = readPrWorkflow();
  assert.doesNotMatch(text, /(?:pnpm|npm)\s+version\b/, 'pull-request.yml incrementa versão');
  assert.doesNotMatch(text, /(?:pnpm|npm)\s+publish\b/, 'pull-request.yml publica');
  assert.doesNotMatch(text, /git\s+commit\b/, 'pull-request.yml cria commit');
  assert.doesNotMatch(text, /git\s+push\b/, 'pull-request.yml faz push');
  assert.doesNotMatch(text, /NODE_AUTH_TOKEN|registry-url:/, 'pull-request.yml prepara credencial de registry');
});

// Critério 10

test('critério 10: as três listas de portões (validate, Revalidate refreshed main e PR) coincidem', () => {
  const publish = readText(PUBLISH_WORKFLOW);
  const pr = readPrWorkflow();
  const lists = threeLists(publish, pr);
  // Lista vazia em todos os lados coincidiria por acidente: cada uma precisa ter os portões de fato.
  for (const [name, list] of Object.entries(lists)) {
    const commands = list.map((c) => c.command);
    assert.equal(commands[0], BROWSER_INSTALL, `${name}: a lista não começa na instalação do Chromium`);
    for (const gate of GATES) assert.ok(commands.includes(gate), `${name}: portão ausente: ${gate}`);
  }
  assert.deepEqual(parityProblems(publish, pr), []);
});

test('critério 10: remover qualquer portão de qualquer das três listas faz a paridade falhar (mutação em memória)', () => {
  const publish = readText(PUBLISH_WORKFLOW);
  const pr = readPrWorkflow();
  assert.deepEqual(parityProblems(publish, pr), [], 'controle: sem mutação, as listas têm de coincidir');

  const lists = threeLists(publish, pr);
  let mutations = 0;
  for (const [name, list] of Object.entries(lists)) {
    const inPr = name === 'pullRequest';
    for (const gate of [BROWSER_INSTALL, ...GATES]) {
      const target = list.find((c) => c.command === gate);
      assert.ok(target, `${name}: portão ${gate} não encontrado para mutar`);
      const mutatedPublish = inPr ? publish : withoutLine(publish, target.line);
      const mutatedPr = inPr ? withoutLine(pr, target.line) : pr;
      const problems = parityProblems(mutatedPublish, mutatedPr);
      assert.ok(problems.length > 0, `remover "${gate}" de ${name} não fez a paridade falhar`);
      mutations++;
    }
  }
  assert.equal(mutations, 3 * (GATES.length + 1));
});

test('critério 10: a mutação remove só da lista visada; as outras duas continuam íntegras', () => {
  const publish = readText(PUBLISH_WORKFLOW);
  const pr = readPrWorkflow();
  const { validate } = threeLists(publish, pr);
  const target = validate.find((c) => c.command === 'pnpm audit --audit-level=high');
  const mutated = threeLists(withoutLine(publish, target.line), pr);
  assert.ok(!mutated.validate.some((c) => c.command === 'pnpm audit --audit-level=high'));
  assert.ok(mutated.revalidate.some((c) => c.command === 'pnpm audit --audit-level=high'));
  assert.ok(mutated.pullRequest.some((c) => c.command === 'pnpm audit --audit-level=high'));
});
