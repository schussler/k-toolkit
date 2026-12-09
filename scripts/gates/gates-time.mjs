#!/usr/bin/env node
// Mede cada portão da tabela "Portões de verificação" do AGENTS.md (spec
// docs/in-progress/processo/k-toolkit-portoes-rapidos.md, "Script de medição"). Roda cada comando na raiz do
// projeto, imprime a duração de cada um, o total e o mais lento e, no portão de teste, os 20 arquivos mais
// lentos quando o runner é `node --test` ou `go test -json`. Não grava no AGENTS.md: a pessoa copia a duração
// para a coluna Observação. Sai com o maior código de saída dos portões, para nunca ler verde um portão
// vermelho. Só módulos `node:*`, porque é instalado sozinho no projeto.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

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
    .map((l) => l.split('|').slice(1, -1).map((c) => c.trim()));
  if (rows.length < 2) return [];
  const header = rows[0];
  const nameCol = header.indexOf('Portão');
  const cmdCol = header.indexOf('Comando');
  if (nameCol < 0 || cmdCol < 0) return null;
  return rows.slice(2)
    .map((r) => ({ name: r[nameCol] ?? '', command: (r[cmdCol] ?? '').replace(/^`+|`+$/g, '').trim() }))
    .filter((g) => g.name && g.command && g.command !== 'n/a' && !/^<.*>$/.test(g.command));
}

const isTestGate = (g) => TEST_GATE_NAME.test(g.name) || /\bnode\b.*--test\b|\bgo test\b/.test(g.command);

// Reporter do `node --test`, escrito no diretório temporário da rodada: anota a duração dos testes de primeiro
// nível de cada arquivo. Vai por NODE_OPTIONS para alcançar o `node --test` que um `pnpm test` chama.
const REPORTER = `import { appendFileSync } from 'node:fs';
export default async function* timings(source) {
  for await (const ev of source) {
    if ((ev.type === 'test:pass' || ev.type === 'test:fail') && ev.data.nesting === 0 && ev.data.file) {
      appendFileSync(process.env.K_GATES_TIMES, JSON.stringify({ file: ev.data.file, ms: ev.data.details?.duration_ms ?? 0 }) + '\\n');
    }
  }
}
`;

function nodeTestEnv(work) {
  const reporter = path.join(work, 'reporter.mjs');
  const times = path.join(work, 'node-test.jsonl');
  writeFileSync(reporter, REPORTER);
  writeFileSync(times, '');
  const extra = `--test-reporter=${reporter} --test-reporter-destination=stderr --test-reporter=spec --test-reporter-destination=stdout`;
  const env = { ...process.env, K_GATES_TIMES: times };
  env.NODE_OPTIONS = [process.env.NODE_OPTIONS, extra].filter(Boolean).join(' ');
  return { env, times };
}

/** Arquivos do `node --test` dentro do projeto, somando a duração dos testes de cada um. */
function nodeTestSlowest(times, root) {
  const byFile = new Map();
  for (const line of readFileSync(times, 'utf8').split('\n')) {
    if (!line) continue;
    const { file, ms } = JSON.parse(line);
    const rel = path.relative(root, file);
    if (rel.startsWith('..') || path.isAbsolute(rel)) continue;
    byFile.set(rel, (byFile.get(rel) ?? 0) + ms);
  }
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
  const nodeTest = isTestGate(gate) && !/\bgo test\b/.test(gate.command) ? nodeTestEnv(work) : null;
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

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  process.exitCode = main();
}
