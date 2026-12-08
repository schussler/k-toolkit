// Fixtures da fatia C de docs/in-progress/processo/k-toolkit-scaffolder.md (critério 4 e a seção "Erros"):
// um checkout git do toolkit com upstream de verdade (um repositório bare local) e ambientes em que `git` e
// `pnpm` registram cada chamada. A spec nomeia `git fetch`, `git pull --ff-only` e
// `pnpm install --frozen-lockfile`, então o registro das chamadas é a forma de observar o contrato sem depender
// de como o instalador foi escrito.
//
// A pergunta de atualização só existe com entrada interativa (a spec manda pular quando não há TTY), e um pipe
// não é TTY: os testes que precisam ver a pergunta rodam o instalador sob um pseudo-terminal (python3 + openpty)
// e entregam as respostas como o terminal entregaria. O teste roda no mesmo diretório neutro dos outros.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { INSTALLER_REL, makeEnv, makePackage, mkTemp } from './helpers.mjs';

/** Linha que só o código NOVO do CLI imprime: é a única forma de observar a reexecução depois do pull. */
export const REEXEC_MARK = 'K-TOOLKIT-REEXECUTOU-DA-SONDA';
export const PNPM_VERSION = '11.10.0';

// O git da máquina não pode trazer configuração global (hooks, assinatura, branch padrão) para dentro do fixture.
const GIT_ENV = {
  ...process.env,
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_TERMINAL_PROMPT: '0',
};
const IDENT = ['-c', 'user.name=K Teste', '-c', 'user.email=k@teste.invalid'];

const toolPaths = new Map();
/** Caminho absoluto de uma ferramenta do PATH do runner; falha com mensagem própria quando ela falta. */
function tool(name) {
  if (!toolPaths.has(name)) {
    const r = spawnSync('/bin/sh', ['-c', `command -v ${name}`], { encoding: 'utf8' });
    assert.equal(r.status, 0, `fixture: ${name} não está no PATH de quem roda os testes`);
    toolPaths.set(name, `${r.stdout ?? ''}`.trim());
  }
  return toolPaths.get(name);
}

const gitBinary = () => tool('git');

/** Git de verdade, com configuração global neutralizada. Falha do fixture é erro do teste, nunca silêncio. */
export function git(cwd, args) {
  const r = spawnSync(gitBinary(), args, { cwd, env: GIT_ENV, encoding: 'utf8' });
  assert.equal(r.status, 0, `git ${args.join(' ')} falhou${cwd ? ` em ${cwd}` : ''}:\n${r.stdout ?? ''}${r.stderr ?? ''}`);
  return `${r.stdout ?? ''}`.trim();
}

export const head = (dir) => git(dir, ['rev-parse', 'HEAD']);
export const originHead = (origin) => git(origin, ['rev-parse', 'main']);
export const status = (dir) => git(dir, ['status', '--porcelain']);

export function commitAll(dir, message) {
  git(dir, ['add', '-A']);
  git(dir, [...IDENT, 'commit', '-q', '-m', message]);
  return head(dir);
}

/** Fixture: o local está atrás do upstream e o pull poderia ser fast-forward. Devolve o sha do upstream. */
export function assertBehind(pkg, origin) {
  const local = head(pkg);
  const upstream = originHead(origin);
  assert.notEqual(local, upstream, 'fixture: o checkout local já está no commit do upstream');
  // A conferência roda no bare, onde os dois commits existem: o do upstream ainda não foi buscado no local.
  const r = spawnSync(gitBinary(), ['merge-base', '--is-ancestor', local, upstream], { cwd: origin, env: GIT_ENV });
  assert.equal(r.status, 0, 'fixture: o commit do upstream não descende do local, o pull não seria fast-forward');
  return upstream;
}

// --- checkout git do toolkit --------------------------------------------------------------------------

/**
 * O pacote como checkout git em `main`, com `origin` num repositório bare local e o branch rastreando o
 * upstream. `makePackage` já deixa `node_modules` ligado ao real (o instalador importa jsonc-parser).
 */
export function makeCheckout() {
  const pkg = makePackage();
  git(pkg, ['init', '-q']);
  git(pkg, ['symbolic-ref', 'HEAD', 'refs/heads/main']);
  // O `.gitignore` do repositório ignora `node_modules/` (diretório), não o link que `makePackage` cria para o
  // `node_modules` real: sem esta exclusão local, o link absoluto entraria no commit do fixture.
  writeFileSync(path.join(pkg, '.git', 'info', 'exclude'), 'node_modules\ntest-results\nplaywright-report\n');
  git(pkg, ['add', '-A']);
  git(pkg, [...IDENT, 'commit', '-q', '-m', 'carga inicial do toolkit']);
  const origin = path.join(mkTemp('k-origin-'), 'toolkit.git');
  git(null, ['init', '--bare', '-q', origin]);
  git(origin, ['symbolic-ref', 'HEAD', 'refs/heads/main']);
  git(pkg, ['remote', 'add', 'origin', origin]);
  git(pkg, ['push', '-q', '-u', 'origin', 'main']);
  assert.ok(existsSync(path.join(pkg, '.git')), 'fixture: o pacote devia ser um checkout git');
  assert.equal(status(pkg), '', 'fixture: o checkout devia nascer limpo');
  return { pkg, origin };
}

/**
 * Um commit novo no upstream, feito numa cópia clonada do bare: `mutate` recebe a pasta de trabalho do clone
 * e o push deixa o checkout local atrás. Devolve o sha de `main` no upstream.
 */
export function advanceUpstream({ origin }, message, mutate) {
  const work = path.join(mkTemp('k-upstream-'), 'toolkit');
  git(null, ['clone', '-q', origin, work]);
  mutate(work);
  git(work, ['add', '-A']);
  git(work, [...IDENT, 'commit', '-q', '-m', message]);
  git(work, ['push', '-q', 'origin', 'main']);
  return originHead(origin);
}

/** Regra nova no payload: só ela já prova que o init aplicou o checkout atualizado. */
export const newRule = (name) => (work) => {
  writeFileSync(path.join(work, 'toolkit', 'rules', name),
    '# Regra que só a versão nova do toolkit tem\n\nEscrita pela sonda de atualização.\n');
};

/** Muda o lockfile, o gatilho do `pnpm install --frozen-lockfile` depois do pull. */
export const changeLockfile = (work) => {
  const file = path.join(work, 'pnpm-lock.yaml');
  assert.ok(existsSync(file), 'fixture: o checkout não tem pnpm-lock.yaml');
  writeFileSync(file, `${readFileSync(file, 'utf8')}\n# commit da sonda de atualização\n`);
};

/**
 * Acrescenta ao fim do CLI uma linha que o processo ANTIGO não pode imprimir (ele já carregou o arquivo da
 * memória). Se o comando se reexecuta depois do pull, a linha nova aparece; se continua no processo antigo, não.
 */
export const markReexec = (work) => {
  const file = path.join(work, INSTALLER_REL);
  const text = readFileSync(file, 'utf8');
  writeFileSync(file, `${text.replace(/\n*$/, '\n')}process.stdout.write('${REEXEC_MARK}\\n');\n`);
};

// --- ambiente falso com git e pnpm registrados --------------------------------------------------------

function script(file, body) {
  writeFileSync(file, `#!/bin/sh\n${body}\n`);
  chmodSync(file, 0o755);
}

const readLines = (file) => (existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean) : []);

/**
 * HOME e PATH falsos como em helpers, com `git` e (por padrão) `pnpm` que anotam a chamada e repassam:
 * `git <args> @ <cwd>` e `pnpm <args> @ <cwd>`. `pnpm: false` tira o pnpm do PATH para o caso de ausência;
 * `failPull` faz o `git pull` falhar de propósito (a spec também manda avisar quando o pull falha). O pnpm
 * real da máquina nunca responde no lugar do fixture.
 */
export function makeCheckoutEnv({ pnpm = true, failPull = false } = {}) {
  const base = makeEnv({ pnpm: false });
  const dir = mkTemp('k-inst-');
  const binDir = path.join(dir, 'bin');
  mkdirSync(binDir);
  const gitLog = path.join(dir, 'git.log');
  const pnpmLog = path.join(dir, 'pnpm.log');

  script(path.join(binDir, 'git'), [
    `printf '%s\\n' "git $* @ $(/bin/pwd)" >> "$K_TEST_GIT_LOG"`,
    failPull
      ? 'for arg in "$@"; do if [ "$arg" = "pull" ]; then printf "%s\\n" "sonda: git pull falhou de propósito" >&2; exit 1; fi; done'
      : ':',
    `exec "${gitBinary()}" "$@"`,
  ].join('\n'));
  if (pnpm) {
    script(path.join(binDir, 'pnpm'), [
      `printf '%s\\n' "pnpm $* @ $(/bin/pwd)" >> "$K_TEST_PNPM_LOG"`,
      `case "$1" in --version|-v) printf '%s\\n' "${PNPM_VERSION}";; esac`,
      'exit 0',
    ].join('\n'));
  }

  const env = {
    ...base.env,
    PATH: [binDir, base.env.PATH].join(path.delimiter),
    K_TEST_GIT_LOG: gitLog,
    K_TEST_PNPM_LOG: pnpmLog,
  };
  return { env, gitCalls: () => readLines(gitLog), pnpmCalls: () => readLines(pnpmLog) };
}

// --- rodar o instalador ---------------------------------------------------------------------------------

/**
 * Repassa ao filho um pseudo-terminal no lugar da entrada: é o que faz `isTTY` valer para o instalador. As
 * respostas são entregues uma de cada vez, quando o filho fica parado (sem saída por um tempo) depois de ter
 * produzido alguma saída — ou seja, quando está bloqueado numa pergunta. Entregar tudo de uma vez faria o
 * readLine do processo antigo engolir as duas linhas, e depois da reexecução a segunda já teria sido lida.
 */
const PTY_HOST = String.raw`
import os, pty, select, subprocess, sys, time
answers = sys.argv[1].split('|') if sys.argv[1] else []
master, slave = pty.openpty()
proc = subprocess.Popen(sys.argv[2:], stdin=slave, stdout=slave, stderr=slave, close_fds=True)
os.close(slave)
os.set_blocking(master, False)
next_answer = 0
ready = False
last_output = time.time()
while True:
    if proc.poll() is not None:
        while True:
            try:
                data = os.read(master, 65536)
            except OSError:
                data = b''
            if not data:
                break
            os.write(1, data)
        break
    ready_fds, _, _ = select.select([master], [], [], 0.05)
    if ready_fds:
        try:
            data = os.read(master, 4096)
        except OSError:
            data = b''
        if data:
            os.write(1, data)
            last_output = time.time()
            ready = True
    elif next_answer < len(answers) and ready and time.time() - last_output > 0.6:
        try:
            os.write(master, (answers[next_answer] + '\n').encode())
        except OSError:
            pass
        next_answer += 1
        ready = False
        last_output = time.time()
sys.exit(proc.wait())
`;

const outcome = (r) => ({ status: r.status, out: `${r.stdout ?? ''}${r.stderr ?? ''}`, stdout: r.stdout ?? '', error: r.error });

function installerPath(pkg) {
  const installer = path.join(pkg, INSTALLER_REL);
  assert.ok(existsSync(installer), `${INSTALLER_REL} não existe no checkout`);
  return installer;
}

/** `init` com entrada interativa: o filho vê um TTY e a pergunta de atualização pode aparecer. */
export function runPty(pkg, args, { answers = [], env, timeoutMs = 120_000 } = {}) {
  const r = spawnSync(tool('python3'), ['-c', PTY_HOST, answers.join('|'), process.execPath, installerPath(pkg), ...args], {
    cwd: mkTemp('k-cwd-'), encoding: 'utf8', env, timeout: timeoutMs,
  });
  return outcome(r);
}

/** `init` com a entrada por pipe (não interativa), como nos outros testes do instalador. */
export function runPlain(pkg, args, { input = '', env, timeoutMs = 120_000 } = {}) {
  const r = spawnSync(process.execPath, [installerPath(pkg), ...args], {
    cwd: mkTemp('k-cwd-'), input, encoding: 'utf8', env, timeout: timeoutMs,
  });
  return outcome(r);
}
