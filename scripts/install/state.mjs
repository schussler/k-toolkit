// Manifesto e diário do alvo (spec docs/in-progress/processo/k-toolkit-instalador.md, "Manifesto" e "Falha
// parcial"): leitura validada antes de qualquer escrita ou remoção, e gravação atômica.
import { readFileSync, unlinkSync } from 'node:fs';
import path from 'node:path';
import { itemPath } from './artifacts.mjs';
import { InstallError, atomicWrite, ensureDir, isPlainObject, lexists, safePath } from './fsutil.mjs';

export const MANIFEST_REL = 'toolkit/manifest.json';
export const PENDING_REL = 'toolkit/manifest.pending.json';
const TIPOS = ['arquivo', 'link', 'chave', 'bloco'];

function readJson(target, rel) {
  const full = safePath(target, rel);
  if (!lexists(full)) return null;
  try {
    return JSON.parse(readFileSync(full, 'utf8'));
  } catch (err) {
    throw new InstallError(`${rel} ilegível (${err.message}); nada foi escrito`);
  }
}

/** Confere forma e contenção de cada caminho do manifesto ou do diário; recusa no primeiro problema. */
function validate(target, data, rel) {
  if (!isPlainObject(data) || !Array.isArray(data.itens)) throw new InstallError(`${rel} sem a lista itens; nada foi escrito`);
  for (const item of data.itens) {
    if (!isPlainObject(item) || !TIPOS.includes(item.tipo)) throw new InstallError(`${rel}: item inválido ${JSON.stringify(item)}`);
    safePath(target, itemPath(item));
    if (item.tipo === 'chave' && !Array.isArray(item.chave)) throw new InstallError(`${rel}: item chave sem caminho de chave`);
  }
  for (const dir of data.diretoriosCriados ?? []) safePath(target, dir);
  return data;
}

export function readManifest(target) {
  const m = readJson(target, MANIFEST_REL);
  return m === null ? null : validate(target, m, MANIFEST_REL);
}

export function readJournal(target) {
  const j = readJson(target, PENDING_REL);
  return j === null ? null : validate(target, j, PENDING_REL);
}

const json = (v) => `${JSON.stringify(v, null, 2)}\n`;

export function manifestText(m) {
  return json({
    versao: 1,
    pacote: m.pacote,
    harness: m.harness,
    stack: m.stack,
    itens: m.itens,
    diretoriosCriados: [...new Set(m.diretoriosCriados)].sort(),
  });
}

export function writeJson(target, rel, text, createdDirs) {
  ensureDir(target, path.posix.dirname(rel), createdDirs);
  atomicWrite(safePath(target, rel), text);
}

export function writeJournal(target, itens, createdDirs) {
  writeJson(target, PENDING_REL, json({ versao: 1, itens, diretoriosCriados: [...createdDirs].sort() }), createdDirs);
}

export function removeFile(target, rel) {
  const full = safePath(target, rel);
  if (lexists(full)) unlinkSync(full);
}
