// Utilitários do instalador (spec docs/in-progress/processo/k-toolkit-instalador.md): erro de recusa, hash,
// JSON canônico, contenção de caminho no alvo, escrita atômica e leitura de linha da entrada sem TTY.
import { createHash } from 'node:crypto';
import { lstatSync, mkdirSync, readSync, realpathSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';

/** Recusa ou falha esperada: quem chama mostra a mensagem, sem stack trace, e sai com 2. */
export class InstallError extends Error {}

export const sha256 = (data) => createHash('sha256').update(data).digest('hex');

export const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** JSON canônico da spec: chaves ordenadas, sem espaço. */
export function canonical(v) {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  if (isPlainObject(v)) return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join(',')}}`;
  return JSON.stringify(v);
}

/** Há algo no caminho, inclusive link quebrado. */
export function lexists(p) {
  try {
    lstatSync(p);
    return true;
  } catch (err) {
    if (err.code === 'ENOENT' || err.code === 'ENOTDIR') return false;
    throw err;
  }
}

const isInside = (root, p) => p === root || p.startsWith(`${root}${path.sep}`);

/**
 * Caminho absoluto de `rel` no alvo, ou recusa: `rel` é relativo, sem `..`, e o `realpath` do diretório pai mais
 * próximo que existe fica dentro do `realpath` do alvo (um diretório do alvo que é link para fora não passa).
 */
export function safePath(target, rel) {
  const refuse = (why) => new InstallError(`caminho fora do alvo recusado: ${rel}${why ? ` (${why})` : ''}`);
  if (typeof rel !== 'string' || !rel || rel.includes('\0') || path.isAbsolute(rel)) throw refuse('');
  if (rel.split(/[\\/]/).includes('..')) throw refuse('tem ..');
  const full = path.join(target, rel);
  let dir = path.dirname(full);
  while (!lexists(dir)) dir = path.dirname(dir);
  let real;
  try {
    real = realpathSync(dir);
  } catch {
    throw refuse(`${path.relative(target, dir) || '.'} é um link quebrado`);
  }
  if (!isInside(realpathSync(target), real)) throw refuse(`${path.relative(target, dir)} aponta para fora`);
  return full;
}

/** Cria os diretórios que faltam até `relDir`, registrando em `created` os que este processo criou. */
export function ensureDir(target, relDir, created) {
  let cur = '';
  for (const part of relDir.split('/').filter((p) => p && p !== '.')) {
    cur = cur ? `${cur}/${part}` : part;
    const full = path.join(target, cur);
    if (!lexists(full)) {
      mkdirSync(full);
      created.add(cur);
    }
  }
}

/** Escreve por temporário no mesmo diretório e rename: o arquivo nunca fica pela metade. */
export function atomicWrite(file, content) {
  const tmp = `${file}.k-toolkit-${process.pid}.tmp`;
  writeFileSync(tmp, content);
  renameSync(tmp, file);
}

let pending = Buffer.alloc(0);
let ended = false;

/** Próxima linha da entrada padrão, ou null no fim dela. Lê byte a byte do fd 0, com ou sem TTY. */
export function readLine() {
  while (!ended && !pending.includes(0x0a)) {
    const chunk = Buffer.alloc(1024);
    let n;
    try {
      n = readSync(0, chunk, 0, chunk.length, null);
    } catch (err) {
      if (err.code === 'EAGAIN') continue;
      // Entrada fechada ou ausente (EOF, EBADF) é fim da entrada: a prévia cancela.
      if (['EOF', 'EBADF', 'ENXIO', 'EINVAL'].includes(err.code)) n = 0;
      else throw err;
    }
    if (n === 0) ended = true;
    else pending = Buffer.concat([pending, chunk.subarray(0, n)]);
  }
  if (!pending.length) return null;
  const i = pending.indexOf(0x0a);
  const line = (i === -1 ? pending : pending.subarray(0, i)).toString('utf8');
  pending = i === -1 ? Buffer.alloc(0) : pending.subarray(i + 1);
  return line.replace(/\r$/, '');
}

/** Pergunta e lê a resposta; `s`, `sim`, `y` ou `yes` confirmam, o resto e o fim da entrada não. */
export function confirm(question) {
  process.stdout.write(`${question} [s/N] `);
  const answer = readLine();
  process.stdout.write('\n');
  return answer !== null && ['s', 'sim', 'y', 'yes'].includes(answer.trim().toLowerCase());
}
