#!/usr/bin/env node
// CLI do instalador (spec docs/implemented/processo/k-toolkit-instalador.md, "Interface"):
//   k-speckit init [<destino>] | doctor | update | remove  [--target <dir>] [--harness claude,opencode,codex]
//   [--with <ids>] [--yes] [--no-update]  (o init cria a pasta e roda git init quando o destino não existe)
// Saídas: 0 feito; 1 o doctor achou problema; 2 recusa ou falha; 3 cancelado na prévia.
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { doctor } from './doctor.mjs';
import { InstallError, isInside } from './fsutil.mjs';
import { HARNESSES, DEFAULT_HARNESSES } from './payload.mjs';
import { checkUpdate } from './self-update.mjs';
import { Cancelled, remove, sync } from './sync.mjs';
import { PlanError } from '../render/plan.mjs';

const COMMANDS = ['init', 'doctor', 'update', 'remove'];
// O update e o remove leem harness e stack do manifesto: aceitar a opção e ignorá-la diria que fez o que não fez.
const ALLOWED = {
  init: ['--target', '--harness', '--with', '--yes', '--no-update'],
  update: ['--target', '--yes'],
  remove: ['--target', '--yes'],
  doctor: ['--target'],
};
const PKG = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const USAGE = 'uso: k-speckit <init [<destino>]|doctor|update|remove> [--target <dir>] [--harness claude,opencode,codex] [--with <ids>] [--yes] [--no-update]';

const list = (v) => v.split(',').map((x) => x.trim()).filter(Boolean);

function parseArgs(argv) {
  const [command, ...rest] = argv;
  if (!COMMANDS.includes(command)) throw new InstallError(`comando desconhecido: ${command ?? '(nenhum)'}\n${USAGE}`);
  const opts = { command, target: process.cwd(), harness: [...DEFAULT_HARNESSES], stack: [], yes: false, noUpdate: false };
  let destino = null;
  let targetFlag = false;
  for (let i = 0; i < rest.length; i += 1) {
    const arg = rest[i];
    if (arg.startsWith('--') && !ALLOWED[command].includes(arg) && Object.values(ALLOWED).flat().includes(arg)) {
      throw new InstallError(`${arg} não vale para o ${command} (aceitas: ${ALLOWED[command].join(', ')})`);
    }
    const value = () => {
      const v = rest[i + 1];
      if (v === undefined || v.startsWith('--')) throw new InstallError(`${arg} precisa de um valor\n${USAGE}`);
      i += 1;
      return v;
    };
    if (arg === '--yes') opts.yes = true;
    else if (arg === '--no-update') opts.noUpdate = true;
    else if (arg === '--target') {
      if (destino !== null) throw new InstallError('init aceita o destino posicional ou --target, não os dois');
      targetFlag = true;
      opts.target = path.resolve(value());
    } else if (arg === '--harness') opts.harness = list(value());
    else if (arg === '--with') opts.stack.push(...list(value()));
    else if (!arg.startsWith('-')) {
      // Destino posicional do `init <pasta>`: só o init cria projeto; nos outros comandos continua sendo opção errada.
      if (command !== 'init') throw new InstallError(`opção desconhecida: ${arg}\n${USAGE}`);
      if (targetFlag || destino !== null) throw new InstallError('init aceita um destino só (posicional ou --target)');
      destino = arg;
    } else throw new InstallError(`opção desconhecida: ${arg}\n${USAGE}`);
  }
  if (destino !== null) opts.target = path.resolve(destino);
  const bad = opts.harness.filter((h) => !HARNESSES.includes(h));
  if (bad.length || !opts.harness.length) throw new InstallError(`harness desconhecido: ${bad.join(', ') || '(vazio)'}; aceitos: ${HARNESSES.join(', ')}`);
  opts.harness = HARNESSES.filter((h) => opts.harness.includes(h));
  return opts;
}

/**
 * O alvo existe (realpath, recusando home, o pacote e arquivo) ou, no `init`, ainda vai ser criado. Caminho
 * inexistente fora do `init` continua sendo recusa: update/remove/doctor precisam do projeto.
 */
function resolveTarget(target, { create = false } = {}) {
  let real = null;
  try {
    real = realpathSync(target);
  } catch (err) {
    if (err.code !== 'ENOENT') throw new InstallError(`alvo ${target} inacessível (${err.code})`);
  }
  if (real !== null) {
    if (!statSync(real).isDirectory()) throw new InstallError(`alvo ${target} não é diretório`);
    if (real === realpathSync(PKG)) throw new InstallError('o alvo é o próprio pacote do k-toolkit; aponte --target para o projeto');
    const home = realpathSync(homedir());
    if (isInside(real, home)) throw new InstallError(`o alvo ${real} é o home ou contém o home; aponte --target para o projeto`);
    return { target: real, create: false };
  }
  if (!create) throw new InstallError(`alvo ${target} não existe (ENOENT)`);
  // Ancora no ancestral existente mais próximo e resolve symlink: `~/link-para-o-home/sub` não pode escapar.
  const missing = [];
  let dir = path.resolve(target);
  while (!existsSync(dir)) {
    missing.unshift(path.basename(dir));
    dir = path.dirname(dir);
  }
  const abs = path.join(realpathSync(dir), ...missing);
  const home = realpathSync(homedir());
  if (abs === realpathSync(PKG)) throw new InstallError('o alvo é o próprio pacote do k-toolkit; aponte o init para o projeto');
  if (abs === home || isInside(abs, home)) throw new InstallError(`o alvo ${abs} é o home ou contém o home; aponte o init para o projeto`);
  return { target: abs, create: true };
}

function main(argv) {
  if (!['darwin', 'linux'].includes(process.platform)) throw new InstallError(`sistema ${process.platform} fora do escopo (só macOS e Linux)`);
  const opts = parseArgs(argv);
  // Só o init checa atualização; com --yes ou sem TTY a checagem é pulada, nunca fica esperando entrada.
  if (opts.command === 'init') {
    const update = checkUpdate(PKG, process.argv.slice(2), { noUpdate: opts.noUpdate, yes: opts.yes });
    if (update.reexec) return update.status;
  }
  const { target, create } = resolveTarget(opts.target, { create: opts.command === 'init' });
  const pkgJson = JSON.parse(readFileSync(path.join(PKG, 'package.json'), 'utf8'));
  const pkgInfo = { nome: pkgJson.name, versao: pkgJson.version };
  if (opts.command === 'doctor') return doctor(PKG, target);
  if (opts.command === 'remove') remove(target, opts);
  else sync(PKG, pkgInfo, target, { mode: opts.command, ...opts, create });
  return 0;
}

try {
  process.exitCode = main(process.argv.slice(2));
} catch (err) {
  if (err instanceof Cancelled) {
    process.stderr.write('Cancelado: nada foi escrito.\n');
    process.exitCode = 3;
  } else if (err instanceof InstallError || err instanceof PlanError || err.syscall) {
    // Erro de sistema de arquivos (EACCES, ENOSPC...) também é recusa: a mensagem diz o caminho, sem stack trace.
    process.stderr.write(`k-speckit: ${err.message}\n`);
    process.exitCode = 2;
  } else {
    // Defeito do instalador, não recusa prevista: saída 2 (nunca o 1 do doctor) e o stack só com K_TOOLKIT_DEBUG.
    process.stderr.write(`k-speckit: erro interno: ${err?.message ?? err}\n`);
    if (process.env.K_TOOLKIT_DEBUG) process.stderr.write(`${err?.stack}\n`);
    process.exitCode = 2;
  }
}
