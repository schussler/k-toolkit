// Checagem de atualização do toolkit pelo checkout git (spec docs/in-progress/processo/k-toolkit-scaffolder.md,
// fatia C): `fetch`, comparação com o upstream, pergunta, `pull --ff-only`, `pnpm install --frozen-lockfile`
// quando o lock muda e reexecução. Só roda no `init` interativo; falha de rede ou de pull avisa e o init segue
// com a versão atual. Nada aqui escreve no projeto — o alvo da atualização é o checkout que hospeda o CLI.
import { spawnSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import path from 'node:path';
import { confirm, InstallError } from './fsutil.mjs';

const out = (line) => process.stdout.write(`${line}\n`);

const git = (pkg, args) => spawnSync('git', ['-C', pkg, ...args], { encoding: 'utf8' });
const stdout = (r) => (r.status === 0 ? `${r.stdout ?? ''}`.trim() : null);

/** O diretório do pacote é a raiz do próprio repositório git? Tarball ou cópia instalada por npm/pnpm não é. */
function checkoutRoot(pkg) {
  const top = stdout(git(pkg, ['rev-parse', '--show-toplevel']));
  if (!top) return null;
  try {
    return realpathSync(top) === realpathSync(pkg) ? pkg : null;
  } catch {
    return null;
  }
}

function skipped(why) {
  out(`${why}; a atualização do toolkit ficou sem verificar.`);
}

function skipReason({ noUpdate, yes }) {
  if (noUpdate) return '--no-update informado';
  if (yes) return '--yes informado';
  if (!process.stdin.isTTY) return 'entrada não interativa';
  return null;
}

/** `pnpm install --frozen-lockfile` no checkout; ausência do pnpm é mensagem, não stack. */
function installDeps(pkg) {
  const r = spawnSync('pnpm', ['install', '--frozen-lockfile'], { cwd: pkg, encoding: 'utf8' });
  if (r.error?.code === 'ENOENT') {
    out('pnpm ausente no PATH: o checkout foi atualizado, mas as dependências não; rode pnpm install --frozen-lockfile');
    return false;
  }
  if (r.status !== 0) {
    out(`pnpm install --frozen-lockfile falhou no checkout (${(r.stderr ?? '').trim() || `saída ${r.status}`})`);
    return false;
  }
  return true;
}

/**
 * Checa e, com "sim", atualiza o checkout e reexecuta o comando. Devolve o que fazer depois:
 * `{ reexec: true }` quando o processo atual precisa dar lugar ao código novo.
 */
export function checkUpdate(pkg, argv, { noUpdate = false, yes = false } = {}) {
  const reason = skipReason({ noUpdate, yes });
  if (reason) {
    skipped(reason);
    return { reexec: false };
  }
  const root = checkoutRoot(pkg);
  if (!root) {
    skipped('o pacote não é um checkout git do toolkit');
    return { reexec: false };
  }
  const fetch = git(root, ['fetch', '--quiet']);
  if (fetch.status !== 0) {
    out(`git fetch falhou: não deu para verificar atualização do toolkit (${(fetch.stderr ?? '').trim() || `saída ${fetch.status}`}); seguindo com a versão atual.`);
    return { reexec: false };
  }
  const upstream = stdout(git(root, ['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}']));
  if (!upstream) {
    skipped('o checkout não tem upstream configurado');
    return { reexec: false };
  }
  const behind = Number(stdout(git(root, ['rev-list', '--count', `HEAD..${upstream}`])) ?? '0');
  if (!Number.isFinite(behind) || behind <= 0) {
    out('Toolkit já está na versão do upstream.');
    return { reexec: false };
  }
  const dirty = `${git(root, ['status', '--porcelain']).stdout ?? ''}`.trim();
  if (dirty) {
    out(`Há alteração local não commitada no checkout do toolkit (worktree sujo); não vou atualizar nem tocar nela.`);
    return { reexec: false };
  }
  if (!confirm(`${behind} commit(s) novo(s) no toolkit (${upstream}). Atualizar antes de instalar?`)) {
    out('Atualização do toolkit recusada; seguindo com a versão atual.');
    return { reexec: false };
  }
  const before = stdout(git(root, ['rev-parse', 'HEAD']));
  const pull = git(root, ['pull', '--ff-only']);
  if (pull.status !== 0) {
    out(`git pull --ff-only falhou: ${(pull.stderr ?? '').trim() || `saída ${pull.status}`}; seguindo com a versão atual.`);
    return { reexec: false };
  }
  const after = stdout(git(root, ['rev-parse', 'HEAD']));
  const changed = before && after ? `${git(root, ['diff', '--name-only', before, after]).stdout ?? ''}`.trim().split('\n') : [];
  if (changed.includes('pnpm-lock.yaml') && !installDeps(root)) {
    // O checkout já está no commit novo, mas sem as dependências dele o CLI pode não rodar: não instala o projeto
    // com um payload que a versão em execução não sabe aplicar.
    throw new InstallError('o checkout do toolkit foi atualizado, mas as dependências não; rode pnpm install --frozen-lockfile no checkout e o init de novo');
  }
  out(`Toolkit atualizado para ${after ?? 'o topo do upstream'}; reexecutando o comando.`);
  const child = spawnSync(process.execPath, [process.argv[1], ...argv], { stdio: 'inherit' });
  if (child.error) throw new InstallError(`não deu para reexecutar o k-toolkit atualizado: ${child.error.message}`);
  return { reexec: true, status: child.status ?? 1 };
}
