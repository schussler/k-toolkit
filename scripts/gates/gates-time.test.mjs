// Fatia P2 de docs/in-progress/processo/k-toolkit-portoes-rapidos.md (medição): critério 4 e o que a seção
// "Script de medição" e a proposta aprovada abaixo dela dizem do script. Run: node --test scripts/gates/gates-time.test.mjs
//
// O script roda sempre como no alvo: copiado sozinho para `scripts/gates/` de um projeto descartável fora do
// repositório (sem node_modules em nenhuma pasta acima), com `node scripts/gates/gates-time.mjs` e o cwd na raiz.
// A tabela é a de um AGENTS.md da fixture, nunca a deste repositório: os comandos são `node g/gate.mjs <código>
// <marca>`, que gravam uma marca e saem com o código pedido, sem espera de relógio e sem aspas (a spec não diz se o
// comando passa por shell). O formato da saída não está na spec: os testes procuram nomes, dígitos e literais
// que a spec cita, não colunas nem unidades.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'gates-time.mjs');
const SCRIPT_REL = path.join('scripts', 'gates', 'gates-time.mjs');

const temps = [];
after(() => {
  for (const d of temps) rmSync(d, { recursive: true, force: true });
});

function mkTemp(prefix) {
  const dir = realpathSync(mkdtempSync(path.join(tmpdir(), prefix)));
  temps.push(dir);
  return dir;
}

function write(root, rel, content) {
  mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
  writeFileSync(path.join(root, rel), content);
}

// Grava `marcas/<marca>` (uma linha por execução) e sai com o código pedido.
const GATE = `import { appendFileSync, mkdirSync } from 'node:fs';
const [code, mark] = process.argv.slice(2);
mkdirSync('marcas', { recursive: true });
appendFileSync('marcas/' + mark, 'rodou\\n');
process.stdout.write('portão ' + mark + ' rodou\\n');
process.exit(Number(code));
`;

/** AGENTS.md no formato do template: prosa em volta, comandos entre crases, `n/a` sem crases, Quando vazio. */
function agentsMd(rows) {
  const lines = rows.map(([name, cmd, quando = 'na iteração', obs = '']) => `| ${name} | ${cmd} | ${quando} | ${obs} |`);
  return [
    '# AGENTS.md',
    '',
    '## Stack',
    '',
    '- Linguagens: JavaScript',
    '',
    '## Portões de verificação',
    '',
    'Fonte única dos comandos de verificação. Marque `n/a` no portão que a stack não tem.',
    '',
    '| Portão | Comando | Quando | Observação |',
    '| --- | --- | --- | --- |',
    ...lines,
    '',
    '- **Quando rodar.** Na iteração, só os rápidos; antes do commit, todos.',
    '',
    '## Convenções',
    '',
    '- Idioma: português.',
    '',
  ].join('\n');
}

const gate = (code, mark) => `\`node g/gate.mjs ${code} ${mark}\``;

/** Projeto descartável com o script copiado sozinho, o AGENTS.md dado e os arquivos extras. */
function project(rows, files = {}) {
  const root = path.join(mkTemp('k-gates-'), 'projeto');
  mkdirSync(root);
  write(root, 'AGENTS.md', agentsMd(rows));
  write(root, 'g/gate.mjs', GATE);
  for (const [rel, content] of Object.entries(files)) write(root, rel, content);
  assert.ok(existsSync(SCRIPT), `${SCRIPT_REL} não existe no repositório`);
  mkdirSync(path.join(root, 'scripts', 'gates'), { recursive: true });
  copyFileSync(SCRIPT, path.join(root, SCRIPT_REL));
  return root;
}

/**
 * `node scripts/gates/gates-time.mjs` na raiz do projeto. Sem o NODE_TEST_CONTEXT herdado deste runner: com ele,
 * um `node --test` aninhado não roda nenhum arquivo (visto no Node 24 em 2026-12-09).
 */
function runGates(root, { pathPrefix } = {}) {
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  // O `node` dos comandos da tabela é o que roda os testes, não o que a máquina tiver primeiro no PATH.
  env.PATH = [pathPrefix, path.dirname(process.execPath), env.PATH].filter(Boolean).join(path.delimiter);
  const r = spawnSync(process.execPath, [SCRIPT_REL], { cwd: root, env, encoding: 'utf8', timeout: 120_000 });
  assert.notEqual(r.status, null, `o script não terminou (${r.error ?? r.signal})`);
  return { status: r.status, stdout: r.stdout ?? '', out: `${r.stdout ?? ''}${r.stderr ?? ''}` };
}

const ran = (root, mark) => (existsSync(path.join(root, 'marcas', mark))
  ? readFileSync(path.join(root, 'marcas', mark), 'utf8').split('\n').filter(Boolean).length
  : 0);
const STACK_TRACE = /^\s+at .+:\d+:\d+\)?$/m;

// --- caminhos de exceção ------------------------------------------------------------------------------------

// 3, 9, 4, 0: o maior (9) não é o primeiro, nem o último, nem o último não zero (4), nem o OU bit a bit (15).
test('criterio 4: sai com o maior código de saída dos portões, com o maior no meio da tabela', () => {
  const root = project([
    ['Lint', gate(3, 'lint')],
    ['Typecheck', gate(9, 'typecheck')],
    ['Teste', gate(4, 'teste')],
    ['Build', gate(0, 'build'), 'antes do commit'],
  ]);
  const r = runGates(root);
  assert.equal(r.status, 9, `esperado o maior código (9), não o primeiro (3), o último não zero (4) nem o último (0):\n${r.out}`);
  assert.doesNotMatch(r.out, STACK_TRACE, `a saída tem stack trace:\n${r.out}`);
});

test('criterio 4: um portão que falha não impede os seguintes de rodar, e cada um roda uma vez', () => {
  const root = project([
    ['Lint', gate(3, 'lint')],
    ['Typecheck', gate(7, 'typecheck')],
    ['Build', gate(0, 'build'), 'antes do commit'],
  ]);
  const r = runGates(root);
  assert.deepEqual(
    { lint: ran(root, 'lint'), typecheck: ran(root, 'typecheck'), build: ran(root, 'build') },
    { lint: 1, typecheck: 1, build: 1 },
    `cada portão da tabela deveria rodar uma vez:\n${r.out}`,
  );
  for (const name of ['Lint', 'Typecheck', 'Build']) {
    assert.ok(r.stdout.includes(name), `a saída não mostra o portão ${name}:\n${r.out}`);
  }
});

test('criterio 4: pula os portões n/a e sai com 0 quando os outros passam', () => {
  const root = project([
    ['Lint', 'n/a', '', 'este projeto não tem linter'],
    ['Typecheck', 'n/a', ''],
    ['Teste', gate(0, 'teste')],
    ['Build', gate(0, 'build'), 'antes do commit'],
  ]);
  const r = runGates(root);
  assert.equal(r.status, 0, `com os portões n/a pulados e os outros verdes, o script deveria sair com 0:\n${r.out}`);
  assert.equal(ran(root, 'teste'), 1, `o portão Teste não rodou:\n${r.out}`);
  assert.equal(ran(root, 'build'), 1, `o portão Build não rodou:\n${r.out}`);
  assert.doesNotMatch(r.out, /not found|não encontrado|ENOENT/i, `o script tentou rodar "n/a" como comando:\n${r.out}`);
});

test('criterio 4: não grava no AGENTS.md, nem com portão verde nem com portão vermelho', () => {
  const root = project([
    ['Lint', 'n/a', ''],
    ['Teste', gate(0, 'teste')],
    ['E2E', gate(5, 'e2e'), 'antes do commit'],
  ]);
  const before = readFileSync(path.join(root, 'AGENTS.md'));
  const r = runGates(root);
  assert.equal(r.status, 5, `o script deveria ter medido os portões e saído com 5:\n${r.out}`);
  assert.ok(r.stdout.includes('Teste') && r.stdout.includes('E2E'), `a saída não mostra os portões:\n${r.out}`);
  assert.ok(readFileSync(path.join(root, 'AGENTS.md')).equals(before), 'o AGENTS.md mudou depois da medição');
});

// --- caminho normal -----------------------------------------------------------------------------------------

test('criterio 4: imprime cada portão medido com a duração e uma linha de total', () => {
  const root = project([
    ['Lint', gate(0, 'lint')],
    ['Typecheck', 'n/a', ''],
    ['Build', gate(0, 'build'), 'antes do commit'],
    ['Auditoria de dependências', gate(0, 'auditoria'), 'antes do commit'],
  ]);
  const r = runGates(root);
  assert.equal(r.status, 0, r.out);
  const lines = r.stdout.split('\n');
  for (const name of ['Lint', 'Build', 'Auditoria de dependências']) {
    assert.ok(lines.some((l) => l.includes(name) && /\d/.test(l)), `nenhuma linha com o portão ${name} e uma duração:\n${r.stdout}`);
  }
  assert.ok(lines.some((l) => /total/i.test(l) && /\d/.test(l)), `a saída não tem a linha de total:\n${r.stdout}`);
});

test('criterio 4: só usa módulos node:*, e roda copiado sozinho num projeto sem node_modules', () => {
  assert.ok(existsSync(SCRIPT), `${SCRIPT_REL} não existe no repositório`);
  const src = readFileSync(SCRIPT, 'utf8');
  const specifiers = [
    ...src.matchAll(/^\s*import\s[^;]*?from\s+['"]([^'"]+)['"]/gm),
    ...src.matchAll(/^\s*import\s+['"]([^'"]+)['"]/gm),
    ...src.matchAll(/\bimport\(\s*['"]([^'"]+)['"]\s*\)/g),
    ...src.matchAll(/\brequire\(\s*['"]([^'"]+)['"]\s*\)/g),
  ].map((m) => m[1]);
  assert.deepEqual(specifiers.filter((s) => !s.startsWith('node:')), [], 'imports fora de node:*');

  const root = project([['Lint', gate(0, 'lint')]]);
  const r = runGates(root);
  assert.equal(r.status, 0, `o script copiado sozinho não rodou:\n${r.out}`);
  assert.equal(ran(root, 'lint'), 1, r.out);
});

// --- os 20 arquivos mais lentos -----------------------------------------------------------------------------

// 25 arquivos sem espera de relógio: o teste não decide quais são os mais lentos, só que saem 20 e não todos. Os
// testes têm nomes que não citam o arquivo, e o reporter padrão do Node 24 não nomeia o arquivo de um teste que
// passa (visto em 2026-12-09): o nome do arquivo na saída vem da medição, não do relato do runner.
const nodeTestFiles = () => Object.fromEntries(Array.from({ length: 25 }, (_, i) => {
  const n = String(i + 1).padStart(2, '0');
  return [`t/medido-${n}.test.mjs`, "import { test } from 'node:test';\ntest('caso', () => {});\n"];
}));

test('criterio 4: no portão de teste com node --test, lista 20 arquivos de teste medidos, não todos', () => {
  const files = nodeTestFiles();
  const root = project([
    ['Lint', 'n/a', ''],
    ['Teste', '`node --test t/*.test.mjs`'],
  ], files);
  const r = runGates(root);
  assert.equal(r.status, 0, r.out);
  const listed = Object.keys(files).map((f) => path.basename(f)).filter((b) => r.stdout.includes(b));
  assert.equal(listed.length, 20, `esperados os 20 arquivos mais lentos de 25, vieram ${listed.length}:\n${r.stdout}`);
  assert.doesNotMatch(r.out, /sem reporter suportado/i, 'node --test é runner suportado');
});

test('criterio 4: no portão de teste com go test -json, lista os pacotes medidos', () => {
  // Stub de `go`: o teste não depende de Go na máquina. Com -json, emite as linhas de pass por pacote do
  // `go test -json`; sem ele, só o resumo em texto.
  const bin = mkTemp('k-gates-bin-');
  const pkgs = Array.from({ length: 20 }, (_, i) => `example.com/projeto/pacote${String(i + 1).padStart(2, '0')}`);
  const json = pkgs.map((p, i) => [
    JSON.stringify({ Time: '2026-12-09T12:00:00Z', Action: 'start', Package: p }),
    JSON.stringify({ Time: '2026-12-09T12:00:01Z', Action: 'output', Package: p, Output: `ok  \t${p}\t${i + 1}.000s\n` }),
    JSON.stringify({ Time: '2026-12-09T12:00:01Z', Action: 'pass', Package: p, Elapsed: i + 1 }),
  ].join('\n')).join('\n');
  write(bin, 'saida.jsonl', `${json}\n`);
  write(bin, 'go', [
    '#!/bin/sh',
    'for a in "$@"; do',
    `  if [ "$a" = "-json" ]; then cat "${path.join(bin, 'saida.jsonl')}"; exit 0; fi`,
    'done',
    'echo "ok  	example.com/projeto	1.000s"',
    'exit 0',
    '',
  ].join('\n'));
  chmodSync(path.join(bin, 'go'), 0o755);

  const root = project([['Teste', '`go test -json ./...`']]);
  const r = runGates(root, { pathPrefix: bin });
  assert.equal(r.status, 0, r.out);
  const missing = pkgs.filter((p) => !r.stdout.includes(p));
  assert.deepEqual(missing, [], `pacotes que não aparecem entre os mais lentos:\n${r.stdout}`);
  assert.doesNotMatch(r.out, /sem reporter suportado/i, 'go test -json é runner suportado');
});

test('criterio 4: com outro runner no portão de teste, diz "sem reporter suportado" e não inventa arquivo', () => {
  const files = {
    'g/outro-runner.mjs': "process.stdout.write('3 testes passaram\\n');\n",
    't/outro-01.test.mjs': '// arquivo que o runner desconhecido roda\n',
    't/outro-02.test.mjs': '// arquivo que o runner desconhecido roda\n',
  };
  const root = project([['Teste', '`node g/outro-runner.mjs`']], files);
  const r = runGates(root);
  assert.equal(r.status, 0, r.out);
  assert.match(r.stdout, /sem reporter suportado/, `a linha dos arquivos mais lentos não diz "sem reporter suportado":\n${r.stdout}`);
  assert.ok(!r.stdout.includes('outro-01') && !r.stdout.includes('outro-02'), `o script inventou arquivos:\n${r.stdout}`);
});
