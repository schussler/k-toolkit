// Os quatro tipos de posse da spec (docs/implemented/processo/k-toolkit-instalador.md, "Posse"): como cada artefato
// é lido no alvo, comparado com o registrado, escrito e removido, e como vira item do manifesto.
import { lstatSync, readFileSync, readlinkSync, symlinkSync, unlinkSync } from 'node:fs';
import path from 'node:path';
import {
  addEntry, appendBlock, emptyConfig, entryIndex, entryKey, findBlock, getAt, parseConfig, removeBlock, removeEntry,
  removeKey, replaceBlock, setKey,
} from './config.mjs';
import { InstallError, atomicWrite, canonical, ensureDir, lexists, safePath, sha256, show } from './fsutil.mjs';

export const itemPath = (item) => item.caminho ?? item.arquivo;

/** Identidade de um artefato ou item: o que é "o mesmo" entre o pacote, o manifesto e o diário. */
export function identity(a) {
  if (a.tipo === 'chave') {
    const base = `chave ${a.arquivo} ${canonical(a.chave)}`;
    return Object.hasOwn(a, 'entrada') ? `${base} ${entryKey(a.entrada)}` : base;
  }
  return `${a.tipo} ${itemPath(a)}`;
}

/** Nome legível na prévia e no relatório (`.mcp.json › mcpServers.context7`). */
export function label(a) {
  if (a.tipo !== 'chave') return show(itemPath(a));
  const where = `${a.arquivo} › ${a.chave.join('.')}`;
  if (!Object.hasOwn(a, 'entrada')) return show(where);
  const key = entryKey(a.entrada);
  return show(`${where} += ${typeof a.entrada === 'string' ? a.entrada : (key.startsWith('hook:') ? key : canonical(a.entrada).slice(0, 80))}`);
}

/** Hash (ou alvo, no link) que o artefato desejado terá no disco. */
export function desiredMark(a) {
  if (a.tipo === 'arquivo') return sha256(a.conteudo);
  if (a.tipo === 'link') return a.alvo;
  if (a.tipo === 'bloco') return sha256(a.conteudo);
  return sha256(canonical(Object.hasOwn(a, 'entrada') ? a.entrada : a.valor));
}

export const recordedMark = (item) => (item.tipo === 'link' ? item.alvo : item.sha256);

/** Arquivos de configuração e de bloco lidos uma vez por artefato; parse com erro vira recusa. */
export function readText(target, rel) {
  const full = safePath(target, rel);
  if (!lexists(full)) return null;
  if (!lstatSync(full).isFile()) throw new InstallError(`${show(rel)} existe e não é arquivo`);
  return readFileSync(full, 'utf8');
}

/**
 * Estado atual no alvo: `{ present: false }` ou `{ present: true, mark }`, com `mark` comparável a
 * `desiredMark`/`recordedMark` (null quando há algo que não é do tipo esperado).
 */
export function inspect(target, a) {
  const full = safePath(target, itemPath(a));
  if (a.tipo === 'arquivo') {
    if (!lexists(full)) return { present: false };
    return { present: true, mark: lstatSync(full).isFile() ? sha256(readFileSync(full)) : null };
  }
  if (a.tipo === 'link') {
    if (!lexists(full)) return { present: false };
    return { present: true, mark: lstatSync(full).isSymbolicLink() ? readlinkSync(full) : null };
  }
  const text = readText(target, a.arquivo);
  if (text === null) return { present: false };
  if (a.tipo === 'bloco') {
    const found = findBlock(text, a.arquivo);
    return found ? { present: true, mark: sha256(found.text) } : { present: false };
  }
  const data = parseConfig(text, a.arquivo);
  if (Object.hasOwn(a, 'entrada')) {
    const i = entryIndex(data, a.chave, a.entrada);
    return i === -1 ? { present: false } : { present: true, mark: sha256(canonical(getAt(data, a.chave)[i])) };
  }
  const value = getAt(data, a.chave);
  return value === undefined ? { present: false } : { present: true, mark: sha256(canonical(value)) };
}

/** Item do manifesto do artefato escrito ou adotado. */
export function toItem(a, createdFiles) {
  if (a.tipo === 'arquivo') return { tipo: 'arquivo', caminho: a.caminho, sha256: desiredMark(a) };
  if (a.tipo === 'link') return { tipo: 'link', caminho: a.caminho, alvo: a.alvo };
  const item = a.tipo === 'bloco'
    ? { tipo: 'bloco', arquivo: a.arquivo, sha256: desiredMark(a) }
    : { tipo: 'chave', arquivo: a.arquivo, chave: a.chave, ...(Object.hasOwn(a, 'entrada') ? { entrada: a.entrada } : {}), sha256: desiredMark(a) };
  return createdFiles.has(a.arquivo) ? { ...item, criouArquivo: true } : item;
}

function writeConfig(target, a, ctx) {
  const full = safePath(target, a.arquivo);
  let text = readText(target, a.arquivo);
  if (text === null) {
    ensureDir(target, path.posix.dirname(a.arquivo), ctx.createdDirs);
    ctx.createdFiles.add(a.arquivo);
    text = emptyConfig(a.arquivo);
  }
  const data = parseConfig(text, a.arquivo);
  const next = Object.hasOwn(a, 'entrada') ? addEntry(text, data, a.chave, a.entrada) : setKey(text, a.chave, a.valor, a.arquivo);
  atomicWrite(full, next);
}

function writeBlock(target, a, ctx) {
  const full = safePath(target, a.arquivo);
  let text = readText(target, a.arquivo);
  if (text === null) {
    ensureDir(target, path.posix.dirname(a.arquivo), ctx.createdDirs);
    ctx.createdFiles.add(a.arquivo);
    text = a.base;
  }
  atomicWrite(full, findBlock(text, a.arquivo) ? replaceBlock(text, a.conteudo, a.arquivo) : appendBlock(text, a.conteudo));
}

/** Escreve o artefato desejado (novo, atualizado ou reinstalado). */
export function writeArtifact(target, a, ctx) {
  if (a.tipo === 'chave') return writeConfig(target, a, ctx);
  if (a.tipo === 'bloco') return writeBlock(target, a, ctx);
  const full = safePath(target, a.caminho);
  ensureDir(target, path.posix.dirname(a.caminho), ctx.createdDirs);
  if (a.tipo === 'arquivo') return atomicWrite(full, a.conteudo);
  if (lexists(full)) unlinkSync(full);
  try {
    symlinkSync(a.alvo, full);
  } catch (err) {
    const why = ['EPERM', 'ENOTSUP', 'EOPNOTSUPP'].includes(err.code) ? 'o sistema de arquivos precisa de symlink; nada é copiado no lugar' : err.message;
    throw new InstallError(`não deu para criar o link ${a.caminho} (${err.code}): ${why}`);
  }
}

/**
 * Remove o item do manifesto do alvo: link sem tocar o alvo dele, chave sem tocar o resto do arquivo. Lê e
 * escreve o mesmo caminho (o item já veio reconstruído por tipo em state.mjs).
 */
export function removeItem(target, item) {
  const rel = itemPath(item);
  const full = safePath(target, rel);
  if (item.tipo === 'arquivo' || item.tipo === 'link') {
    if (lexists(full)) unlinkSync(full);
    return;
  }
  const text = readText(target, rel);
  if (text === null) return;
  if (item.tipo === 'bloco') return atomicWrite(full, removeBlock(text, rel));
  const data = parseConfig(text, rel);
  atomicWrite(full, Object.hasOwn(item, 'entrada') ? removeEntry(text, data, item.chave, item.entrada) : removeKey(text, item.chave, rel));
}

/** Texto atual e texto do pacote de um artefato editado, para a diferença que o update mostra. */
export function editTexts(target, a) {
  if (a.tipo === 'arquivo') {
    const full = safePath(target, a.caminho);
    return { atual: readFileSync(full).toString('utf8'), pacote: a.conteudo.toString('utf8') };
  }
  if (a.tipo === 'link') return { atual: `-> ${readlinkSync(safePath(target, a.caminho))}`, pacote: `-> ${a.alvo}` };
  const text = readText(target, a.arquivo) ?? '';
  if (a.tipo === 'bloco') return { atual: findBlock(text, a.arquivo)?.text ?? '', pacote: a.conteudo };
  const data = parseConfig(text, a.arquivo);
  const pretty = (v) => JSON.stringify(v, null, 2) ?? '';
  if (!Object.hasOwn(a, 'entrada')) return { atual: pretty(getAt(data, a.chave)), pacote: pretty(a.valor) };
  const i = entryIndex(data, a.chave, a.entrada);
  return { atual: i === -1 ? '' : pretty(getAt(data, a.chave)[i]), pacote: pretty(a.entrada) };
}
