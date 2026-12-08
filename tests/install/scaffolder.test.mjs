// Critérios 1, 2, 3 e 7 da fatia B de docs/in-progress/processo/k-toolkit-scaffolder.md:
// `init <destino>` posicional, scaffolder (pasta + git init + toolkit), `--target` como alias, guardas,
// prévia que avisa a criação, projeto existente como hoje e nenhum caminho não interativo esperando entrada.
//
// O contrato vem da spec: o comando é `k-toolkit init [<destino>]`; o destino inexistente é criado com os pais
// (a spec diz "incluindo pais"), ganha `git init` e o toolkit, sem `package.json`; o destino existente sem `.git`
// não ganha repositório; a prévia cancelada não cria nada; caminho relativo resolve contra o cwd.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import path from 'node:path';
import {
  INSTALLER_REL, MANIFEST_REL, assertExit, changedPaths, cleanup, existsRel, installer, makeEnv, makePackage,
  makeProject, mkTemp, readManifest, readRel, run, snapshot, writeRel,
} from './helpers.mjs';

let pkg;
let env;
let k;

before(() => {
  pkg = makePackage();
  env = makeEnv();
  k = installer(pkg, env);
});
after(cleanup);

/** `k-toolkit init <destino> ...` posicional, o cwd neutro por padrão (só o destino diz onde escrever). */
const init = (target, extra = [], opts = {}) => run(pkg, ['init', target, ...extra], { env: env.env, ...opts });

/** Pai temporário novo e o destino ainda inexistente dentro dele. */
function missingTarget(rel = path.join('novo', 'projeto')) {
  const parent = mkTemp('k-alvo-');
  return { parent, target: path.join(parent, rel) };
}

/** Diretório existente sem git e sem nada do toolkit. */
function plainDir(files = {}) {
  const parent = mkTemp('k-alvo-');
  const root = path.join(parent, 'existente');
  mkdirSync(root);
  for (const [rel, content] of Object.entries(files)) writeRel(root, rel, content);
  return root;
}

const isGitRepo = (dir) => {
  const r = spawnSync('git', ['-C', dir, 'rev-parse', '--is-inside-work-tree'], { encoding: 'utf8', env: env.env });
  return r.status === 0 && r.stdout.trim() === 'true';
};

const gitTopLevel = (dir) => {
  const r = spawnSync('git', ['-C', dir, 'rev-parse', '--show-toplevel'], { encoding: 'utf8', env: env.env });
  assert.equal(r.status, 0, `git não respondeu em ${dir}: ${r.stderr}`);
  return realpathSync(r.stdout.trim());
};

/** Snapshot só das chaves sob `rel` (inclusive `rel`). */
const onlyUnder = (snap, rel) => new Map([...snap].filter(([k]) => k === rel || k.startsWith(`${rel}${path.sep}`)));

/** Snapshot sem as chaves sob `rel`: o que ficou fora da pasta criada. */
const outside = (snap, rel) => new Map([...snap].filter(([k]) => k !== rel && !k.startsWith(`${rel}${path.sep}`)));

// --- critério 2: scaffolder ---------------------------------------------------------------------------------

test('criterio 2: init <pasta-inexistente> cria a pasta com os pais, roda git init e instala o toolkit', () => {
  const { target } = missingTarget();
  assert.ok(!existsSync(target), 'fixture: o destino não devia existir');

  const r = init(target, ['--yes']);

  assertExit(r, 0, 'init em pasta inexistente');
  assert.ok(existsSync(target), 'a pasta não foi criada');
  assert.ok(existsRel(target, MANIFEST_REL), 'o toolkit não foi instalado na pasta criada');
  assert.ok(isGitRepo(target), 'a pasta criada não é um repositório git');
  assert.equal(gitTopLevel(target), realpathSync(target), 'o repositório git não nasceu na própria pasta');
  assert.ok(!existsRel(target, 'package.json'), 'o scaffolder criou um package.json (a spec diz sem)');
});

test('criterio 2: repetir o init na pasta recém-criada é idempotente e não muda nenhum byte', () => {
  const { target } = missingTarget();
  assertExit(init(target, ['--yes']), 0, 'primeiro init');
  const before = snapshot(target);

  const r = init(target, ['--yes']);

  assertExit(r, 0, 'segundo init');
  assert.deepEqual(changedPaths(before, snapshot(target)), [], 'o segundo init mudou bytes');
  assert.ok(isGitRepo(target), 'o segundo init desfez o repositório');
});

test('criterio 2: cancelar a prévia numa pasta inexistente sai com 3 e não cria a pasta nem nada ao lado', () => {
  const { parent, target } = missingTarget();
  const before = snapshot(parent);

  const r = init(target, [], { input: 'n\n' });

  assertExit(r, 3, 'init cancelado');
  assert.ok(!existsSync(target), 'a pasta foi criada apesar do cancelamento');
  assert.deepEqual(changedPaths(before, snapshot(parent)), [], 'o init cancelado escreveu ao lado do destino');
});

test('criterio 2: a prévia da pasta inexistente avisa que vai criar a pasta e rodar git init', () => {
  const { target } = missingTarget();

  const r = init(target, [], { input: 'n\n' });

  assertExit(r, 3, 'init cancelado');
  assert.ok(r.out.includes(target), `a prévia não nomeia a pasta que será criada:\n${r.out}`);
  assert.match(r.out, /pasta/i, `a prévia não diz que vai criar a pasta:\n${r.out}`);
  assert.match(r.out, /git init/i, `a prévia não diz que vai rodar git init:\n${r.out}`);
});

test('criterio 2: diretório existente sem .git instala o toolkit e não ganha repositório', () => {
  const target = plainDir({ 'README.md': '# Projeto de antes\n' });

  const r = init(target, ['--yes']);

  assertExit(r, 0, 'init em diretório existente sem git');
  assert.ok(existsRel(target, MANIFEST_REL), 'o toolkit não foi instalado');
  assert.ok(!existsSync(path.join(target, '.git')), 'o init criou um repositório num diretório que já existia');
  assert.equal(readRel(target, 'README.md'), '# Projeto de antes\n', 'o init mexeu no conteúdo que já existia');
});

test('criterio 2: --target continua aceito como alias e cria a pasta inexistente igual à posição', () => {
  const { target } = missingTarget();

  const r = run(pkg, ['init', '--target', target, '--yes'], { env: env.env });

  assertExit(r, 0, 'init --target em pasta inexistente');
  assert.ok(existsRel(target, MANIFEST_REL), 'o --target não instalou na pasta criada');
  assert.ok(isGitRepo(target), 'o --target não rodou git init');
});

test('criterio 2: caminho relativo resolve contra o diretório atual', () => {
  const cwd = mkTemp('k-cwd-');
  const rel = path.join('base', 'novo');

  const r = run(pkg, ['init', rel, '--yes'], { env: env.env, cwd });

  assertExit(r, 0, 'init com caminho relativo');
  assert.ok(existsRel(path.join(cwd, rel), MANIFEST_REL), 'o caminho relativo não resolveu contra o cwd');
});

test('criterio 2: sem destino e com a entrada fechada, a prévia do diretório atual cancela sem escrever', () => {
  const target = plainDir({ 'README.md': '# Projeto\n' });
  const before = snapshot(target);

  const r = run(pkg, ['init'], { env: env.env, cwd: target, input: '' });

  assertExit(r, 3, 'init sem destino com entrada fechada');
  assert.deepEqual(changedPaths(before, snapshot(target)), [], 'o init cancelado escreveu no diretório atual');
});

test('criterio 2: sem destino e com --yes, o alvo é o diretório atual e ele não ganha .git', () => {
  const target = plainDir({ 'README.md': '# Projeto\n' });

  const r = run(pkg, ['init', '--yes'], { env: env.env, cwd: target });

  assertExit(r, 0, 'init sem destino com --yes');
  assert.ok(existsRel(target, MANIFEST_REL), 'o init não instalou no diretório atual');
  assert.ok(!existsSync(path.join(target, '.git')), 'o init criou repositório num diretório existente sem .git');
});

// --- guardas que continuam valendo ---------------------------------------------------------------------------

test('criterio 2: as guardas recusam home, caminho que contém o home, o próprio pacote e alvo que é arquivo', () => {
  const fileParent = mkTemp('k-alvo-');
  const file = path.join(fileParent, 'arquivo.txt');
  writeFileSync(file, 'conteúdo do arquivo\n');

  const cases = [
    { label: 'home', target: env.home, needle: /home/i, snapshot: env.home },
    { label: 'caminho que contém o home', target: path.dirname(env.home), needle: /home/i },
    { label: 'próprio pacote', target: pkg, needle: /pacote/i, snapshot: pkg },
    { label: 'alvo que é arquivo', target: file, needle: /diretório|arquivo/i, snapshot: fileParent },
  ];

  for (const { label, target, needle, snapshot: root } of cases) {
    const before = root ? snapshot(root) : null;
    const r = init(target, ['--yes']);
    assertExit(r, 2, `init em ${label}`);
    assert.match(r.out, needle, `a recusa de ${label} não explica o motivo:\n${r.out}`);
    // Se o destino nem foi reconhecido, a recusa é de argumento, não da guarda: a posição tem de ser aceita.
    assert.doesNotMatch(r.out, /opção desconhecida|desconhecid[ao]/i, `a posição foi lida como opção desconhecida:\n${r.out}`);
    if (root) assert.deepEqual(changedPaths(before, snapshot(root)), [], `a recusa de ${label} escreveu`);
  }

  assert.equal(readFileSync(file, 'utf8'), 'conteúdo do arquivo\n', 'a recusa mexeu no arquivo que era o alvo');
});

// --- critério 1: nada fora do destino ------------------------------------------------------------------------

test('criterio 1: criar a pasta nova não escreve nada fora do destino (home, pacote e vizinhos intactos)', () => {
  const { parent, target } = missingTarget(path.join('novo', 'projeto'));
  const homeBefore = snapshot(env.home);
  const pkgBefore = snapshot(pkg);
  const parentBefore = snapshot(parent);
  assert.ok(!existsSync(target), 'fixture: o destino não devia existir');

  assertExit(init(target, ['--yes']), 0, 'init em pasta inexistente');

  const after = snapshot(parent);
  assert.deepEqual(changedPaths(homeBefore, snapshot(env.home)), [], 'o init escreveu no HOME');
  assert.deepEqual(changedPaths(pkgBefore, snapshot(pkg)), [], 'o init escreveu no pacote de origem');
  assert.deepEqual([...outside(after, 'novo')], [...parentBefore], 'o init escreveu ao lado da pasta criada');
  assert.ok(onlyUnder(after, 'novo').size > 0, 'controle: a pasta criada devia ter conteúdo');
});

// --- critério 3: projeto existente ---------------------------------------------------------------------------

test('criterio 3: init posicional num projeto existente aplica o toolkit, e doctor e update seguem valendo', () => {
  const target = makeProject();

  assertExit(init(target, ['--yes']), 0, 'init posicional');
  assert.ok(existsRel(target, MANIFEST_REL), 'o init posicional não instalou o manifesto');
  assertExit(k('doctor', target), 0, 'doctor');
  const before = snapshot(target);
  assertExit(k('update', target, ['--yes']), 0, 'update');
  assert.deepEqual(changedPaths(before, snapshot(target)), [], 'o update sem versão nova mudou bytes');
  assertExit(k('remove', target, ['--yes']), 0, 'remove');
  assert.ok(!existsRel(target, MANIFEST_REL), 'o remove deixou o manifesto');
});

test('criterio 3: init posicional num projeto existente mostra a prévia e instala só ao confirmar', () => {
  const target = makeProject();

  const r = init(target, [], { input: 's\n' });

  assertExit(r, 0, 'init confirmado');
  assert.ok(existsRel(target, MANIFEST_REL), 'o init confirmado não instalou');
  assert.match(r.out, /MCPs/i, `a prévia não mostrou os MCPs:\n${r.out}`);
});

test('criterio 3: init posicional mantém o arquivo do projeto que colide com um caminho gerenciado', () => {
  const mine = { 'toolkit/rules/testing.md': '# Regra de testes do projeto\n' };
  const target = makeProject(mine);

  const r = init(target, ['--yes']);

  assertExit(r, 0, 'init com conflito');
  assert.equal(readRel(target, 'toolkit/rules/testing.md'), mine['toolkit/rules/testing.md'], 'o init sobrescreveu o arquivo do projeto');
  assert.ok(!readManifest(target).itens.some((i) => (i.caminho ?? i.arquivo) === 'toolkit/rules/testing.md'),
    'o init registrou como seu o arquivo do projeto');
  assert.ok(r.out.includes('toolkit/rules/testing.md'), `o init não relata o conflito:\n${r.out}`);

  assertExit(k('remove', target, ['--yes']), 0, 'remove');
  assert.equal(readRel(target, 'toolkit/rules/testing.md'), mine['toolkit/rules/testing.md'], 'o remove mexeu no arquivo do projeto');
});

test('criterio 3: remove preserva o arquivo gerenciado editado numa instalação feita pela posição', () => {
  const target = makeProject();
  assertExit(init(target, ['--yes']), 0, 'init posicional');
  const rel = 'toolkit/rules/testing.md';
  const edited = `${readRel(target, rel)}\nnota do projeto, escrita depois do init\n`;
  writeRel(target, rel, edited);
  assert.ok(existsRel(target, 'toolkit/rules/verification.md'), 'controle: o arquivo intocado devia existir');

  const r = k('remove', target, ['--yes']);

  assertExit(r, 0, 'remove');
  assert.equal(readRel(target, rel), edited, 'o remove mexeu no arquivo editado');
  assert.ok(!existsRel(target, 'toolkit/rules/verification.md'), 'controle: o arquivo intocado não foi removido');
});

// --- critério 7: nenhum caminho não interativo espera entrada ------------------------------------------------

/** Roda o instalador com o stdin aberto e sem nada escrito: se ele ler a entrada, fica parado até o timeout. */
function runWithOpenStdin(args, { timeoutMs = 20_000 } = {}) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [path.join(pkg, INSTALLER_REL), ...args], {
      cwd: mkTemp('k-cwd-'),
      env: env.env,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    let out = '';
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { out += d; });
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      resolve({ status: null, out, timedOut: true });
    }, timeoutMs);
    child.on('close', (status, signal) => {
      clearTimeout(timer);
      child.stdin.destroy();
      resolve({ status, out, signal, timedOut: false });
    });
  });
}

test('criterio 7: init --yes numa pasta inexistente termina sem esperar entrada, com o stdin aberto', async () => {
  const { target } = missingTarget();

  const r = await runWithOpenStdin(['init', target, '--yes']);

  assert.equal(r.timedOut, false, 'o init --yes ficou esperando entrada com o stdin aberto');
  assertExit(r, 0, 'init --yes com o stdin aberto');
  assert.ok(existsRel(target, MANIFEST_REL), 'o init --yes não instalou');
});

test('criterio 7: init --yes num projeto já instalado termina sem esperar entrada, com o stdin aberto', () => {
  // A forma síncrona com a entrada fechada já prova o retorno; o stdin aberto cobre um prompt futuro que leria
  // a entrada mesmo sem TTY.
  const { target } = missingTarget();
  assertExit(init(target, ['--yes']), 0, 'init inicial');
  return runWithOpenStdin(['init', target, '--yes']).then((r) => {
    assert.equal(r.timedOut, false, 'o segundo init --yes ficou esperando entrada');
    assertExit(r, 0, 'segundo init --yes com o stdin aberto');
  });
});

// --- critério 1: instalação global pelo tarball --------------------------------------------------------------

/** `pnpm pack` na cópia do pacote, com destino e cache temporários. */
function packTarball() {
  const dest = mkTemp('k-tarball-');
  const r = spawnSync('pnpm', ['pack', '--pack-destination', dest, '--silent'], {
    cwd: pkg,
    encoding: 'utf8',
    // PATH real: o stub de `pnpm` do ambiente falso só responde ao `--version`.
    env: { ...env.env, PATH: process.env.PATH, npm_config_cache: mkTemp('k-npm-cache-'), npm_config_update_notifier: 'false' },
  });
  assert.equal(r.status, 0, `pnpm pack falhou:\n${r.stdout}${r.stderr}`);
  const tarball = readdirSync(dest).find((f) => f.endsWith('.tgz'));
  assert.ok(tarball, `pnpm pack não produziu o .tgz em ${dest}`);
  return path.join(dest, tarball);
}

/** Diretório de cache do pnpm da máquina, para a instalação global achar os metadados já baixados. */
function pnpmCacheDir() {
  const base = process.platform === 'darwin'
    ? path.join(homedir(), 'Library', 'Caches')
    : path.join(process.env.XDG_CACHE_HOME ?? path.join(homedir(), '.cache'));
  return path.join(base, 'pnpm');
}

test('criterio 1: a instalação global pelo tarball expõe um k-toolkit que inicializa de qualquer diretório', () => {
  const tarball = packTarball();
  const pnpmHome = mkTemp('k-pnpm-');
  const home = mkTemp('k-home-');

  const binDir = path.join(pnpmHome, 'bin');
  const addArgs = ['add', '-g', tarball];
  const store = spawnSync('pnpm', ['store', 'path'], { encoding: 'utf8' });
  if (store.status === 0 && store.stdout.trim()) addArgs.push(`--store-dir=${store.stdout.trim()}`);
  const cache = pnpmCacheDir();
  if (existsSync(cache)) addArgs.push(`--config.cache-dir=${cache}`, '--offline');
  const add = spawnSync('pnpm', addArgs, {
    cwd: tmpdir(),
    encoding: 'utf8',
    env: {
      ...process.env,
      HOME: home,
      USERPROFILE: home,
      PNPM_HOME: pnpmHome,
      // O pnpm recusa qualquer instalação global se o bin global não estiver no PATH.
      PATH: `${binDir}${path.delimiter}${process.env.PATH}`,
      npm_config_cache: mkTemp('k-npm-cache-'),
      npm_config_update_notifier: 'false',
    },
    timeout: 120_000,
  });
  assert.equal(add.status, 0, `pnpm add -g do tarball falhou:\n${add.stdout}${add.stderr}`);
  assert.ok(existsSync(path.join(binDir, 'k-toolkit')), `o pnpm não criou o shim k-toolkit em ${binDir}`);

  const { target } = missingTarget();
  const r = spawnSync('/bin/sh', ['-c', 'k-toolkit init "$1" --yes', 'sh', target], {
    cwd: mkTemp('k-cwd-'),
    encoding: 'utf8',
    env: { ...process.env, HOME: home, USERPROFILE: home, PNPM_HOME: pnpmHome, PATH: `${binDir}${path.delimiter}${process.env.PATH}` },
    timeout: 120_000,
  });

  assert.equal(r.status, 0, `o k-toolkit global não inicializou de outro diretório:\n${r.stdout}${r.stderr}`);
  assert.ok(existsRel(target, MANIFEST_REL), 'o k-toolkit global não instalou no destino');
  assert.ok(isGitRepo(target), 'o k-toolkit global não rodou git init');
});

// --- doctor: Codex precisa de repositório ---------------------------------------------------------------
const withCodex = () => installer(pkg, makeEnv({ codex: '0.173.0' }));

test('criterio 3: doctor avisa que o Codex precisa de repositório num diretório existente sem .git', () => {
  const target = plainDir({ 'README.md': '# Projeto\n' });
  assertExit(init(target, ['--harness', 'codex', '--yes']), 0, 'init sem git');

  const r = withCodex()('doctor', target);

  assertExit(r, 0, 'doctor');
  assert.ok(r.out.split('\n').some((l) => /codex/i.test(l) && /git|reposit/i.test(l)),
    `o doctor não avisou do repositório para o Codex:\n${r.out}`);
});

test('criterio 3: controle — projeto criado pelo scaffolder tem .git e o doctor não dá o aviso', () => {
  const { target } = missingTarget();
  assertExit(init(target, ['--harness', 'codex', '--yes']), 0, 'init com git');

  const r = withCodex()('doctor', target);

  assertExit(r, 0, 'doctor');
  assert.doesNotMatch(r.out, /codex:.*(git|reposit)/i, `o aviso apareceu num projeto com .git:\n${r.out}`);
});

test('criterio 2: ancestral que é link para o home é recusado no caminho de criação', () => {
  const fakeHome = mkTemp('k-fakehome-');
  const linkParent = mkTemp('k-link-');
  const link = path.join(linkParent, 'linkhome');
  symlinkSync(fakeHome, link);

  // O link aponta para o home: criar "naquele diretório" seria instalar no próprio home. Um projeto *dentro* do
  // home (ex.: ~/projetos/novo) continua permitido.
  const r = run(pkg, ['init', link, '--yes'], { env: { ...env.env, HOME: fakeHome } });

  assertExit(r, 2, 'link para o home');
  assert.ok(!existsSync(path.join(fakeHome, 'toolkit')), 'instalou no home através do link');
});
