// Fatia A de docs/in-progress/processo/k-toolkit-guard-shell-correcoes.md: prefixo com variável, variante de
// comando de várias palavras e branches protegidas lidas do `AGENTS.md`. Critérios 1 a 5.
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

/**
 * `AGENTS.md` no formato do template: prosa em volta, comandos entre crases, `n/a` sem crases. `branches` só
 * escreve a seção quando é uma lista; `null` deixa o arquivo sem ela.
 */
function agentsMd({ rows, branches = null }) {
  const lines = [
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
  ];
  if (branches !== null) {
    lines.push('## Branches protegidas', '', ...branches.map((branch) => `- \`${branch}\``), '');
  }
  lines.push('## Convenções', '', '- Idioma: português.', '');
  return lines.join('\n');
}

/**
 * Projeto descartável com o guard copiado para `scripts/hooks/` e o `AGENTS.md` dado. O arquivo de entrada é
 * copiado sozinho: o guard é instalado como um arquivo só (package.json#files) e não pode depender de módulos
 * vizinhos neste teste.
 */
function project({ agents }) {
  const root = mkRoot('guard-correcoes-');
  writeFileSync(path.join(root, 'AGENTS.md'), agents);
  mkdirSync(path.join(root, 'scripts', 'hooks'), { recursive: true });
  copyFileSync(SCRIPT, path.join(root, SCRIPT_REL));
  return root;
}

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

/** Bloqueio pelo motivo certo: exit 2 e a regra esperada, não uma quebra qualquer. */
function assertBlocked(result, label, rule = 'verification-pipe') {
  assert.equal(result.status, 2, `${label}: esperado bloqueio (exit 2), veio ${result.status}\n${result.out}`);
  assert.match(result.stderr, new RegExp(`\\[guard-shell:${rule}\\]`), `${label}: bloqueio pelo motivo errado\n${result.out}`);
}

function assertAllowed(result, label) {
  assert.equal(result.status, 0, `${label}: não devia bloquear\n${result.out}`);
  assert.doesNotMatch(result.stderr, /\[guard-shell:(?:verification-pipe|destructive|no-verify|protected-branch)\]/, label);
}

// --- critério 1: linha da tabela que começa com atribuição ------------------------------------------------

test('criterio 1: `PARITY_ENV=local go -C parity test -timeout 40m ./... | tail` é bloqueado pela linha exata da tabela', () => {
  // Só a linha com a variável na tabela: o único jeito de bloquear é ela casar consigo mesma.
  const root = project({
    agents: agentsMd({
      rows: [['Teste', '`PARITY_ENV=local go -C parity test -timeout 40m ./...`']],
    }),
  });
  assertBlocked(
    runGuard(root, 'PARITY_ENV=local go -C parity test -timeout 40m ./... | tail'),
    'PARITY_ENV=local go -C parity test -timeout 40m ./... | tail',
  );
});

// --- critério 2: variante com flag e caminho --------------------------------------------------------------

test('criterio 2: `go -C parity test -timeout 40m ./... | tail` é bloqueado pela linha `go -C parity test ./...`', () => {
  // A linha da tabela tem um caminho no fim; a variante interpõe `-timeout 40m` antes dele.
  const root = project({
    agents: agentsMd({
      rows: [['Teste', '`go -C parity test ./...`']],
    }),
  });
  assertBlocked(
    runGuard(root, 'go -C parity test -timeout 40m ./... | tail'),
    'go -C parity test -timeout 40m ./... | tail',
  );
});

// --- critério 3: o prefixo não vira lista de tokens -------------------------------------------------------

test('criterio 3: `make test-go | tail` continua bloqueado pela tabela que só tem `make test`', () => {
  const root = project({ agents: agentsMd({ rows: [['Teste', '`make test`']] }) });
  assertBlocked(runGuard(root, 'make test-go | tail'), 'make test-go | tail');
});

test('criterio 3: com a tabela só de `make test`, portões de outro runner continuam liberados', () => {
  const root = project({ agents: agentsMd({ rows: [['Teste', '`make test`']] }) });
  assertAllowed(runGuard(root, 'npm run typecheck | tail'), 'npm run typecheck | tail');
  assertAllowed(runGuard(root, 'cargo check | tail'), 'cargo check | tail');
});

// --- critérios 4 e 5: branches protegidas lidas do AGENTS.md ----------------------------------------------

const BRANCHES = ['main', 'master', 'develop'];

test('criterio 4: com a seção declarando master e develop, `git push origin master` e `git push origin develop` são bloqueados', () => {
  const root = project({
    agents: agentsMd({ rows: [['Teste', '`make test`']], branches: BRANCHES }),
  });
  assertBlocked(runGuard(root, 'git push origin master'), 'git push origin master', 'protected-branch');
  assertBlocked(runGuard(root, 'git push origin develop'), 'git push origin develop', 'protected-branch');
});

test('criterio 4: sem a seção, `main` continua bloqueado e `master`/`develop` passam', () => {
  const root = project({
    agents: agentsMd({ rows: [['Teste', '`make test`']], branches: null }),
  });
  assertBlocked(runGuard(root, 'git push origin main'), 'git push origin main', 'protected-branch');
  assertAllowed(runGuard(root, 'git push origin master'), 'git push origin master');
  assertAllowed(runGuard(root, 'git push origin develop'), 'git push origin develop');
});

test('criterio 5: `git push origin feature` continua liberado com a seção declarada', () => {
  const root = project({
    agents: agentsMd({ rows: [['Teste', '`make test`']], branches: BRANCHES }),
  });
  assertAllowed(runGuard(root, 'git push origin feature'), 'git push origin feature');
});
