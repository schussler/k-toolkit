// Fatia A de docs/in-progress/processo/k-toolkit-guard-shell-tabela.md: o `guard-shell` passa a ler a tabela
// "Portões de verificação" do `AGENTS.md` do projeto, em vez de manter a lista fixa no script. Critérios 1 a 4.
//
// O guard roda como no alvo, e não importado aqui: copiado para `scripts/hooks/` de um projeto descartável, com o
// cwd na raiz do projeto e o payload do hook por stdin. Assim o `AGENTS.md` lido é o da fixture (nunca o deste
// repositório), e tanto faz se a implementação o procura pelo `cwd` quanto pelo `CLAUDE_PROJECT_DIR` quanto pelo
// caminho do script: na fixture os três apontam para a mesma raiz.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'guard-shell.mjs');
const SCRIPT_REL = path.join('scripts', 'hooks', 'guard-shell.mjs');

const TEMPS = [];
after(() => {
  for (const dir of TEMPS) rmSync(dir, { recursive: true, force: true });
});

function mkRoot(prefix) {
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), prefix)));
  TEMPS.push(root);
  return root;
}

/** AGENTS.md no formato do template: prosa em volta, comandos entre crases, `n/a` sem crases. */
function agentsMd(rows) {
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
    ...rows.map(([name, cmd, quando = 'na iteração', obs = '']) => `| ${name} | ${cmd} | ${quando} | ${obs} |`),
    '',
    '- **Quando rodar.** Na iteração, só os rápidos; antes do commit, todos.',
    '',
    '## Convenções',
    '',
    '- Idioma: português.',
    '',
  ].join('\n');
}

/**
 * Projeto descartável com o guard copiado para `scripts/hooks/` e, se `agents` não for `null`, o `AGENTS.md` dado.
 * O arquivo de entrada é copiado sozinho: o guard é instalado como um arquivo só (package.json#files) e não pode
 * depender de módulos vizinhos neste teste.
 */
function project({ agents = null } = {}) {
  const root = mkRoot('guard-tabela-');
  if (agents !== null) writeFileSync(path.join(root, 'AGENTS.md'), agents);
  mkdirSync(path.join(root, 'scripts', 'hooks'), { recursive: true });
  copyFileSync(SCRIPT, path.join(root, SCRIPT_REL));
  return root;
}

const table = (rows) => agentsMd(rows);

// A spec diz "avisa em uma linha", não as palavras: aceita qualquer aviso que nomeie a tabela ou a lista de reserva.
const AVISO_FALLBACK = /AGENTS\.md|tabela|lista|conservador|embutid|fallback|reserva/i;

/** Roda o guard na raiz do projeto com o payload de PreToolUse por stdin. */
function runGuard(root, command) {
  const payload = JSON.stringify({ tool_name: 'Bash', tool_input: { command } });
  const r = spawnSync(process.execPath, [SCRIPT_REL], {
    cwd: root,
    input: payload,
    encoding: 'utf8',
    timeout: 20_000,
    env: { ...process.env, CLAUDE_PROJECT_DIR: root },
  });
  assert.notEqual(r.status, null, `o guard não terminou (${r.error ?? r.signal})`);
  return { status: r.status, stdout: r.stdout ?? '', stderr: r.stderr ?? '', out: `${r.stdout ?? ''}${r.stderr ?? ''}` };
}

/** Bloqueio pelo motivo certo: exit 2 e a regra de portão com pipe, não uma quebra qualquer. */
function assertBlocked(result, label) {
  assert.equal(result.status, 2, `${label}: esperado bloqueio (exit 2), veio ${result.status}\n${result.out}`);
  assert.match(result.stderr, /\[guard-shell:verification-pipe\]/, `${label}: bloqueio pelo motivo errado\n${result.out}`);
}

function assertAllowed(result, label) {
  assert.equal(result.status, 0, `${label}: não devia bloquear\n${result.out}`);
  assert.doesNotMatch(result.stderr, /\[guard-shell:(?:verification-pipe|destructive|no-verify|protected-branch)\]/, label);
}

// --- caminhos de exceção: tabela ilegível não pode desligar o guard --------------------------------------

test('criterio 4: sem AGENTS.md, avisa e usa a lista conservadora, e o portão continua bloqueado', () => {
  const root = project({ agents: null });

  // O aviso aparece mesmo num comando que não é portão: cada chamada do hook é um processo novo.
  const neutral = runGuard(root, 'ls | head');
  assert.equal(neutral.status, 0, `ls | head devia passar sem AGENTS.md\n${neutral.out}`);
  assert.match(
    neutral.out,
    AVISO_FALLBACK,
    `sem AGENTS.md o guard tem de avisar que caiu na lista conservadora:\n${neutral.out}`,
  );

  assertBlocked(runGuard(root, 'make test | tail'), 'make test | tail sem AGENTS.md');
});

test('criterio 4: AGENTS.md sem a tabela de portões avisa e ainda bloqueia o portão', () => {
  const root = project({ agents: '# AGENTS.md\n\n## Stack\n\n- Linguagens: JavaScript\n' });

  const neutral = runGuard(root, 'ls | head');
  assert.equal(neutral.status, 0, `ls | head devia passar com a tabela ausente\n${neutral.out}`);
  assert.match(
    neutral.out,
    AVISO_FALLBACK,
    `com a tabela ausente o guard tem de avisar que caiu na lista conservadora:\n${neutral.out}`,
  );

  assertBlocked(runGuard(root, 'make test | tail'), 'make test | tail com a tabela ausente');
});

test('criterio 4: tabela que não pode ser lida (sem a coluna Comando) avisa e ainda bloqueia o portão', () => {
  const agents = [
    '# AGENTS.md',
    '',
    '## Portões de verificação',
    '',
    '| Portão | Quando |',
    '| --- | --- |',
    '| Teste | na iteração |',
    '',
  ].join('\n');
  const root = project({ agents });

  const neutral = runGuard(root, 'ls | head');
  assert.equal(neutral.status, 0, `ls | head devia passar com a tabela ilegível\n${neutral.out}`);
  assert.match(
    neutral.out,
    AVISO_FALLBACK,
    `com a tabela ilegível o guard tem de avisar que caiu na lista conservadora:\n${neutral.out}`,
  );

  assertBlocked(runGuard(root, 'make test | tail'), 'make test | tail com a tabela ilegível');
});

// --- caminho normal: a tabela é a fonte dos portões ------------------------------------------------------

test('criterio 1: com `make test` na tabela, `make test | tail` é bloqueado', () => {
  const root = project({
    agents: table([
      ['Lint', 'n/a'],
      ['Teste', '`make test`'],
      ['Build', 'n/a'],
    ]),
  });
  assertBlocked(runGuard(root, 'make test | tail'), 'make test | tail');
});

test('criterio 1: a tabela é a fonte: um portão que não está nela não é bloqueado', () => {
  // A tabela só tem `make test`. `typecheck` e `check` estavam na lista fixa antiga; sem a lista, um comando que
  // não começa por um comando da tabela não é portão.
  const root = project({
    agents: table([
      ['Lint', 'n/a'],
      ['Teste', '`make test`'],
      ['Build', 'n/a'],
    ]),
  });
  assertAllowed(runGuard(root, 'npm run typecheck | tail'), 'npm run typecheck | tail');
  assertAllowed(runGuard(root, 'cargo check | tail'), 'cargo check | tail');
});

test('criterio 2: `make test-go | tail` é bloqueado pelo prefixo `make test`, sem `test-go` na tabela', () => {
  const root = project({
    agents: table([
      ['Teste', '`make test`'],
    ]),
  });
  assertBlocked(runGuard(root, 'make test-go | tail'), 'make test-go | tail');
});

test('criterio 3: `echo "make test" | tail` e `grep test arquivo | head` não são bloqueados', () => {
  const root = project({
    agents: table([
      ['Teste', '`make test`'],
    ]),
  });
  assertAllowed(runGuard(root, 'echo "make test" | tail'), 'echo "make test" | tail');
  assertAllowed(runGuard(root, 'grep test arquivo | head'), 'grep test arquivo | head');
});
