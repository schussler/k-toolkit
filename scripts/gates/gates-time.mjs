#!/usr/bin/env node
// Mede cada portão da tabela "Portões de verificação" do AGENTS.md (spec
// docs/implemented/processo/k-toolkit-portoes-rapidos.md, "Script de medição"). Roda cada comando na raiz do
// projeto, imprime a duração de cada um, o total e o mais lento e, no portão de teste, os 20 arquivos mais
// lentos quando o runner é `node --test` ou `go test -json`. Não grava no AGENTS.md: a pessoa copia a duração
// para a coluna Observação. Sai com o maior código de saída dos portões, para nunca ler verde um portão
// vermelho. Só módulos `node:*`, porque é instalado sozinho no projeto.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SLOWEST = 20;
const EXIT_USAGE = 2;
const TEST_GATE_NAME = /^(?:testes?|tests?)$/i;

/** Linhas da tabela de portões: `{ name, command }`, com `n/a` e placeholders fora. */
export function parseGates(markdown) {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const start = lines.findIndex((l) => /^## Portões de verificação\s*$/.test(l));
  if (start < 0) return null;
  const end = lines.findIndex((l, i) => i > start && /^#{1,2} /.test(l));
  const rows = lines.slice(start + 1, end < 0 ? undefined : end)
    .filter((l) => /^\|/.test(l))
    // `\|` dentro da célula é barra do comando, não divisão de coluna.
    .map((l) => l.split(/(?<!\\)\|/).slice(1, -1).map((c) => c.trim().replace(/\\\|/g, '|')));
  if (rows.length < 2) return [];
  const header = rows[0];
  const nameCol = header.indexOf('Portão');
  const cmdCol = header.indexOf('Comando');
  if (nameCol < 0 || cmdCol < 0) return null;
  return rows.slice(2)
    .map((r) => ({ name: r[nameCol] ?? '', ...commandOf(r[cmdCol] ?? '') }))
    .filter((g) => g.name && (g.problem || (g.command && g.command !== 'n/a' && !/^<.*>$/.test(g.command))));
}

/**
 * O comando de uma célula: o trecho entre crases, ou a célula inteira sem crases. Dois trechos de código
 * (`` `a` e `b` ``) não viram um comando de shell com substituição: o portão sai como problema, sem rodar.
 */
function commandOf(cell) {
  const spans = cell.match(/`[^`]+`/g) ?? [];
  if (spans.length > 1) return { command: cell, problem: 'célula com mais de um trecho de código; escreva um comando só' };
  if (spans.length === 1) return { command: spans[0].slice(1, -1).trim() };
  return { command: cell.trim() };
}

const isTestGate = (g) => TEST_GATE_NAME.test(g.name) || /\bnode\b.*--test\b|\bgo test\b/.test(g.command);

// Reporter do `node --test`, escrito no diretório temporário da rodada: anota a duração dos testes de primeiro
// nível de cada arquivo. Vai por NODE_OPTIONS para alcançar o `node --test` que um `pnpm test` chama, e devolve
// o NODE_OPTIONS original assim que carrega: um `node --test` que o próprio teste roda não herda os reporters.
const REPORTER = `import { appendFileSync } from 'node:fs';
const original = process.env.K_GATES_NODE_OPTIONS;
if (original) process.env.NODE_OPTIONS = original;
else delete process.env.NODE_OPTIONS;
export default async function* timings(source) {
  for await (const ev of source) {
    if ((ev.type === 'test:pass' || ev.type === 'test:fail') && ev.data.nesting === 0 && ev.data.file) {
      appendFileSync(process.env.K_GATES_TIMES, JSON.stringify({ file: ev.data.file, ms: ev.data.details?.duration_ms ?? 0 }) + '\\n');
    }
  }
}
`;

// Um `--test-reporter` do próprio projeto sem destino colide com os dois do script (o Node exige o mesmo
// número de reporters e destinos) e faria um portão verde sair vermelho: nesse caso, nada é injetado.
function ownReporter(gate, root) {
  if (/--test-reporter/.test(gate.command)) return true;
  const pkg = path.join(root, 'package.json');
  return existsSync(pkg) && /--test-reporter/.test(readFileSync(pkg, 'utf8'));
}

function nodeTestEnv(work) {
  const reporter = path.join(work, 'reporter.mjs');
  if (reporter.includes('"')) return null;
  const times = path.join(work, 'node-test.jsonl');
  writeFileSync(reporter, REPORTER);
  writeFileSync(times, '');
  // Entre aspas: um TMPDIR com espaço quebraria o NODE_OPTIONS de todo processo Node do portão.
  const extra = `--test-reporter="${reporter}" --test-reporter-destination=stderr --test-reporter=spec --test-reporter-destination=stdout`;
  const env = { ...process.env, K_GATES_TIMES: times, K_GATES_NODE_OPTIONS: process.env.NODE_OPTIONS ?? '' };
  env.NODE_OPTIONS = [process.env.NODE_OPTIONS, extra].filter(Boolean).join(' ');
  return { env, times };
}

/** Arquivos do `node --test` dentro do projeto, somando a duração dos testes de cada um. */
function nodeTestSlowest(times, root) {
  const byFile = new Map();
  let bad = 0;
  for (const line of readFileSync(times, 'utf8').split('\n')) {
    if (!line) continue;
    let ev;
    // Linha cortada ou intercalada no arquivo de tempos: conta e segue, porque o tempo por arquivo é extra e o
    // portão já tem o código de saída dele.
    try { ev = JSON.parse(line); } catch { bad += 1; continue; }
    const { file, ms } = ev;
    if (typeof file !== 'string' || typeof ms !== 'number') { bad += 1; continue; }
    const rel = path.relative(root, file);
    if (rel.startsWith('..') || path.isAbsolute(rel)) continue;
    byFile.set(rel, (byFile.get(rel) ?? 0) + ms);
  }
  if (bad) process.stderr.write(`gates-time: ${bad} linha(s) ilegível(is) no tempo por arquivo, ignorada(s)\n`);
  return [...byFile].map(([name, ms]) => ({ name, ms }));
}

/** Pacotes do `go test -json`: o `Elapsed` do evento final de cada pacote. */
function goTestSlowest(stdout) {
  const out = [];
  for (const line of stdout.split('\n')) {
    if (!line.startsWith('{')) continue;
    let ev;
    // Linha de texto que começa com chave não é evento do go test: fica fora da lista, sem afetar o portão.
    try { ev = JSON.parse(line); } catch { continue; }
    if ((ev.Action === 'pass' || ev.Action === 'fail') && ev.Package && !ev.Test) {
      out.push({ name: ev.Package, ms: (ev.Elapsed ?? 0) * 1000 });
    }
  }
  return out;
}

export function formatMs(ms) {
  if (ms < 1000) return `${Math.round(ms)} ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)} s`;
  return `${(ms / 60_000).toFixed(1)} min`;
}

function runGate(gate, root, work, index) {
  if (gate.problem) {
    process.stderr.write(`gates-time: ${gate.name}: ${gate.problem}\n`);
    return { gate, code: EXIT_USAGE, ms: 0, log: null, slowest: null };
  }
  const injectable = isTestGate(gate) && !/\bgo test\b/.test(gate.command) && !ownReporter(gate, root);
  const nodeTest = injectable ? nodeTestEnv(work) : null;
  const t0 = performance.now();
  const r = spawnSync('/bin/sh', ['-c', gate.command], {
    cwd: root, env: nodeTest?.env ?? process.env, encoding: 'utf8', maxBuffer: 1 << 30,
  });
  const ms = performance.now() - t0;
  const log = path.join(work, `${String(index + 1).padStart(2, '0')}.log`);
  writeFileSync(log, `${r.stdout ?? ''}${r.stderr ?? ''}${r.error ? `\n${r.error.message}\n` : ''}`);
  const code = r.status ?? 1;
  let slowest = null;
  if (isTestGate(gate)) {
    if (/\bgo test\b/.test(gate.command) && /(^|\s)-json\b/.test(gate.command)) slowest = goTestSlowest(r.stdout ?? '');
    else if (nodeTest) slowest = nodeTestSlowest(nodeTest.times, root);
    if (slowest && slowest.length === 0) slowest = null;
  }
  return { gate, code, ms, log, slowest };
}

function main() {
  const root = process.cwd();
  const agents = path.join(root, 'AGENTS.md');
  if (!existsSync(agents)) {
    process.stderr.write('gates-time: AGENTS.md não encontrado na pasta atual; rode da raiz do projeto.\n');
    return EXIT_USAGE;
  }
  const gates = parseGates(readFileSync(agents, 'utf8'));
  if (gates === null) {
    process.stderr.write('gates-time: AGENTS.md sem a tabela "## Portões de verificação" com as colunas Portão e Comando.\n');
    return EXIT_USAGE;
  }
  if (gates.length === 0) {
    process.stderr.write('gates-time: nenhum portão com comando na tabela (todos n/a ou <comando>); nada foi medido.\n');
    return EXIT_USAGE;
  }
  const work = mkdtempSync(path.join(tmpdir(), 'k-gates-time-'));
  const results = gates.map((g, i) => {
    process.stdout.write(`… ${g.name}: ${g.command}\n`);
    return runGate(g, root, work, i);
  });

  process.stdout.write('\nPortão | código | duração\n');
  for (const r of results) process.stdout.write(`${r.gate.name} | ${r.code} | ${formatMs(r.ms)}\n`);
  const total = results.reduce((s, r) => s + r.ms, 0);
  process.stdout.write(`total | | ${formatMs(total)}\n`);
  if (results.length) {
    const slowest = results.reduce((a, b) => (b.ms > a.ms ? b : a));
    process.stdout.write(`mais lento: ${slowest.gate.name} (${formatMs(slowest.ms)})\n`);
  }
  for (const r of results.filter((x) => isTestGate(x.gate))) {
    if (!r.slowest) {
      process.stdout.write(`\n${r.gate.name}: arquivos mais lentos: sem reporter suportado (node --test ou go test -json)\n`);
      continue;
    }
    const top = [...r.slowest].sort((a, b) => b.ms - a.ms).slice(0, SLOWEST);
    process.stdout.write(`\n${r.gate.name}: ${top.length} mais lentos de ${r.slowest.length}\n`);
    for (const f of top) process.stdout.write(`  ${formatMs(f.ms)}  ${f.name}\n`);
  }
  process.stdout.write(`\nlogs: ${work}\n`);
  return results.reduce((max, r) => Math.max(max, r.code), 0);
}

// Entrada direta: compara os caminhos reais dos dois lados. A comparação crua falha com espaço, acento ou link no
// caminho (o `pathname` da URL vem codificado e o argv não passa por realpath), e o script sairia com 0 sem
// rodar portão nenhum; na dúvida, roda.
function isEntrypoint() {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return true;
  }
}

if (isEntrypoint()) process.exitCode = main();
