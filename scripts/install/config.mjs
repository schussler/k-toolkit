// Edição dos arquivos que o projeto divide com o instalador (spec docs/in-progress/processo/k-toolkit-instalador.md):
// chaves e entradas de JSON e JSONC pelo jsonc-parser, preservando comentários e formatação, e o bloco entre
// marcadores no AGENTS.md e no CLAUDE.md.
import { applyEdits, modify, parse, printParseErrorCode } from 'jsonc-parser';
import { InstallError, canonical, isPlainObject } from './fsutil.mjs';

export const MARK_BEGIN = '<!-- k-toolkit:begin -->';
export const MARK_END = '<!-- k-toolkit:end -->';
export const EMPTY_CONFIG = '{}\n';

const FORMAT = { formattingOptions: { insertSpaces: true, tabSize: 2, eol: '\n' } };

function lineCol(text, offset) {
  const before = text.slice(0, offset).split('\n');
  return { line: before.length, col: before.at(-1).length + 1 };
}

/** Objeto do arquivo de configuração, ou recusa dizendo arquivo, linha e coluna do primeiro erro. */
export function parseConfig(text, rel) {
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

const edit = (text, keys, value, options = {}) => applyEdits(text, modify(text, keys, value, { ...FORMAT, ...options }));

export const setKey = (text, keys, value) => edit(text, keys, value);
export const removeKey = (text, keys) => edit(text, keys, undefined);

export const entryIndex = (data, keys, entry) => {
  const list = getAt(data, keys);
  const key = canonical(entry);
  return Array.isArray(list) ? list.findIndex((x) => canonical(x) === key) : -1;
};

export function addEntry(text, data, keys, entry) {
  const list = getAt(data, keys);
  if (!Array.isArray(list)) return edit(text, keys, [entry]);
  return edit(text, [...keys, list.length], entry, { isArrayInsertion: true });
}

export function removeEntry(text, data, keys, entry) {
  const i = entryIndex(data, keys, entry);
  return i === -1 ? text : edit(text, [...keys, i], undefined);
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

export function findBlock(text) {
  const start = text.indexOf(MARK_BEGIN);
  if (start === -1) return null;
  const end = text.indexOf(MARK_END, start);
  if (end === -1) return null;
  return { start, end: end + MARK_END.length, text: text.slice(start, end + MARK_END.length) };
}

/** Bloco no fim do arquivo, depois de uma linha em branco. */
export const appendBlock = (text, block) =>
  (text === '' ? `${block}\n` : `${text}${text.endsWith('\n') ? '' : '\n'}\n${block}\n`);

export function replaceBlock(text, block) {
  const found = findBlock(text);
  return `${text.slice(0, found.start)}${block}${text.slice(found.end)}`;
}

/** Tira o bloco, a quebra de linha dele e a linha em branco que o `appendBlock` pôs antes. */
export function removeBlock(text) {
  const found = findBlock(text);
  if (!found) return text;
  let { start, end } = found;
  if (text[end] === '\n') end += 1;
  if (text.slice(Math.max(0, start - 2), start) === '\n\n') start -= 1;
  return `${text.slice(0, start)}${text.slice(end)}`;
}
