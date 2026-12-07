// Edição dos arquivos que o projeto divide com o instalador (spec docs/implemented/processo/k-toolkit-instalador.md):
// chaves e entradas de JSON e JSONC por jsonc-edit.mjs, preservando comentários e formatação, e o bloco entre
// marcadores no AGENTS.md e no CLAUDE.md.
import { parse, printParseErrorCode } from 'jsonc-parser';
import { InstallError, canonical, isPlainObject } from './fsutil.mjs';
import { appendValue, removeValue, setValue } from './jsonc-edit.mjs';
import { isToml, parseTomlValue, removeTomlKey, setTomlKey } from './toml-config.mjs';

export const MARK_BEGIN = '<!-- k-toolkit:begin -->';
export const MARK_END = '<!-- k-toolkit:end -->';
export const EMPTY_CONFIG = '{}\n';

function lineCol(text, offset) {
  const before = text.slice(0, offset).split('\n');
  return { line: before.length, col: before.at(-1).length + 1 };
}

/** Objeto do arquivo de configuração, ou recusa dizendo arquivo, linha e coluna do primeiro erro. */
export function parseConfig(text, rel) {
  if (isToml(rel)) return parseTomlValue(text, rel);
  const errors = [];
  const data = parse(text, errors, { allowTrailingComma: true, disallowComments: false });
  if (errors.length) {
    const { line, col } = lineCol(text, errors[0].offset);
    throw new InstallError(`${rel} inválido: ${printParseErrorCode(errors[0].error)} na linha ${line}, coluna ${col}; nada foi escrito`);
  }
  if (!isPlainObject(data)) throw new InstallError(`${rel} não é um objeto JSON; nada foi escrito`);
  return data;
}

export function getAt(obj, keys) {
  let cur = obj;
  for (const k of keys) {
    if (!isPlainObject(cur) || !Object.hasOwn(cur, k)) return undefined;
    cur = cur[k];
  }
  return cur;
}

/** O caminho até a chave atravessa só objetos (ou nada): senão a escrita trocaria um valor do projeto. */
export function pathIsFree(data, keys, { list = false } = {}) {
  let cur = data;
  for (const k of keys.slice(0, -1)) {
    cur = isPlainObject(cur) ? cur[k] : undefined;
    if (cur === undefined) return true;
    if (!isPlainObject(cur)) return false;
  }
  if (!list) return true;
  const last = isPlainObject(cur) ? cur[keys.at(-1)] : undefined;
  return last === undefined || Array.isArray(last);
}

export const setKey = (text, keys, value, rel) => (isToml(rel) ? setTomlKey(text, keys, value, rel) : setValue(text, keys, value));
export const removeKey = (text, keys, rel) => (isToml(rel) ? removeTomlKey(text, keys, rel) : removeValue(text, keys));

/** Semente de um arquivo de configuração novo: TOML vazio é válido; JSON precisa do objeto vazio. */
export const emptyConfig = (rel) => (isToml(rel) ? '' : EMPTY_CONFIG);

/**
 * Identidade de um elemento de lista gerenciado. Um registro de hook é reconhecido pelos comandos que roda: a
 * pessoa que muda o `timeout` ou o `matcher` editou o hook do toolkit, não o tirou. O resto é o valor inteiro.
 */
export function entryKey(entry) {
  if (isPlainObject(entry) && Array.isArray(entry.hooks) && entry.hooks.length
    && entry.hooks.every((h) => isPlainObject(h) && typeof h.command === 'string')) {
    return `hook:${entry.hooks.map((h) => h.command).join('\n')}`;
  }
  return canonical(entry);
}

export const entryIndex = (data, keys, entry) => {
  const list = getAt(data, keys);
  const key = entryKey(entry);
  return Array.isArray(list) ? list.findIndex((x) => entryKey(x) === key) : -1;
};

export function addEntry(text, data, keys, entry) {
  const list = getAt(data, keys);
  if (list !== undefined && !Array.isArray(list)) throw new InstallError(`${keys.join('.')} existe e não é lista; o valor do projeto não é trocado`);
  if (list === undefined) return setValue(text, keys, [entry]);
  return appendValue(text, keys, entry);
}

export function removeEntry(text, data, keys, entry) {
  const i = entryIndex(data, keys, entry);
  return i === -1 ? text : removeValue(text, [...keys, i]);
}

/** Vazio para o `remove`: sem nenhum valor depois de tirar objetos e listas vazios. */
export function configIsEmpty(text, rel) {
  const prune = (v) => {
    if (Array.isArray(v)) return v.length === 0;
    if (isPlainObject(v)) return Object.values(v).every(prune);
    return false;
  };
  return prune(parseConfig(text, rel));
}

// --- bloco -------------------------------------------------------------------------------------------

const count = (text, mark) => text.split(mark).length - 1;

/**
 * O bloco gerenciado, null sem marcador nenhum, ou recusa com marcadores quebrados (um sem o outro, repetidos,
 * fora de ordem): adivinhar onde o bloco termina apagaria texto do projeto.
 */
export function findBlock(text, rel) {
  const begins = count(text, MARK_BEGIN);
  const ends = count(text, MARK_END);
  if (begins === 0 && ends === 0) return null;
  const start = text.indexOf(MARK_BEGIN);
  const end = text.indexOf(MARK_END);
  if (begins !== 1 || ends !== 1 || end < start) {
    throw new InstallError(`${rel}: marcadores do bloco k-toolkit quebrados (${begins} begin, ${ends} end); conserte à mão, nada foi escrito`);
  }
  return { start, end: end + MARK_END.length, text: text.slice(start, end + MARK_END.length) };
}

/** Bloco no fim do arquivo, depois de uma linha em branco. */
export const appendBlock = (text, block) =>
  (text === '' ? `${block}\n` : `${text}${text.endsWith('\n') ? '' : '\n'}\n${block}\n`);

export function replaceBlock(text, block, rel) {
  const found = findBlock(text, rel);
  return `${text.slice(0, found.start)}${block}${text.slice(found.end)}`;
}

/** Tira o bloco, a quebra de linha dele e a linha em branco que o `appendBlock` pôs antes. */
export function removeBlock(text, rel) {
  const found = findBlock(text, rel);
  if (!found) return text;
  let { start, end } = found;
  if (text[end] === '\n') end += 1;
  if (text.slice(Math.max(0, start - 2), start) === '\n\n') start -= 1;
  return `${text.slice(0, start)}${text.slice(end)}`;
}
