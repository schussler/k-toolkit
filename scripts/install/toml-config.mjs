// Backend TOML do instalador (spec docs/in-progress/processo/k-toolkit-codex.md, fatia "1 — TOML preservador"):
// lê e edita `.codex/config.toml` pelo AST de `toml-eslint-parser`, trocando só o trecho gerenciado. Nunca
// reserializa o arquivo inteiro: comentários, CRLF, Unicode, strings multilinha e chaves alheias ficam nos bytes.
import { getStaticTOMLValue, parseTOML } from 'toml-eslint-parser';
import { InstallError, isPlainObject } from './fsutil.mjs';

export const isToml = (rel) => typeof rel === 'string' && /\.toml$/i.test(rel);

const eolOf = (text) => (text.includes('\r\n') ? '\r\n' : '\n');

function lineCol(text, index) {
  const before = text.slice(0, index).split('\n');
  return { line: before.length, col: before.at(-1).length + 1 };
}

function refuse(rel, err, text) {
  const at = typeof err.index === 'number' ? lineCol(text, err.index) : null;
  const where = at ? ` na linha ${at.line}, coluna ${at.col}` : '';
  return new InstallError(`${rel} inválido: ${err.message}${where}; nada foi escrito`);
}

/** Árvore do TOML, com a recusa tipada e localizada de `refuse`. */
export function parseTomlAst(text, rel) {
  try {
    return parseTOML(text);
  } catch (err) {
    throw refuse(rel, err, text);
  }
}

/** Valor TOML como objeto simples; o mesmo contrato de `parseConfig` para JSON/JSONC. */
export function parseTomlValue(text, rel) {
  return getStaticTOMLValue(parseTomlAst(text, rel));
}

// --- localização do trecho gerenciado -------------------------------------------------------------------

const segmentsOf = (keyNode) => keyNode.keys.map((k) => (k.type === 'TOMLQuoted' ? k.value : k.name));

const samePath = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

/**
 * Nó que representa exatamente `keys`: uma tabela (`[a.b]`) ou uma atribuição (`a.b = ...`). Devolve null quando
 * o caminho só existe como tabela implícita de chave pontilhada, que o editor não reescreve com segurança.
 */
function findNode(ast, keys) {
  const top = ast.body[0];
  if (!top) return null;
  for (const st of top.body) {
    if (!st.key) continue;
    if (!samePath(segmentsOf(st.key), keys)) continue;
    if (st.type === 'TOMLKeyValue') return { kind: 'keyvalue', node: st };
    if (st.type === 'TOMLTable') return { kind: st.kind === 'array' ? 'array' : 'table', node: st };
  }
  return null;
}

const BARE = /^[A-Za-z0-9_-]+$/;
const keyText = (k) => (BARE.test(k) ? k : JSON.stringify(k));
const pathText = (keys) => keys.map(keyText).join('.');

function valueText(v, rel) {
  if (typeof v === 'string') return JSON.stringify(v);
  if (typeof v === 'number' || typeof v === 'boolean' || typeof v === 'bigint') return String(v);
  if (Array.isArray(v)) return `[${v.map((x) => valueText(x, rel)).join(', ')}]`;
  if (isPlainObject(v)) throw new InstallError(`${rel}: objeto aninhado só é escrito como tabela; nada foi escrito`);
  throw new InstallError(`${rel}: valor ${typeof v} não é representável em TOML; nada foi escrito`);
}

function tableBlock(keys, value, eol, rel) {
  if (!isPlainObject(value)) throw new InstallError(`${rel}: a tabela ${pathText(keys)} exige um objeto; nada foi escrito`);
  const lines = [`[${pathText(keys)}]`];
  for (const [k, v] of Object.entries(value)) lines.push(`${keyText(k)} = ${valueText(v, rel)}`);
  return lines.join(eol) + eol;
}

/** Pai escalar, inline table ou array de tabelas não recebe sub-tabela sem adivinhar; recusa. */
function assertParentWritable(data, keys, rel) {
  const parent = keys.slice(0, -1);
  const value = parent.reduce((cur, k) => (isPlainObject(cur) ? cur[k] : undefined), data);
  if (value === undefined || isPlainObject(value)) return;
  throw new InstallError(`${rel}: ${pathText(parent)} não é uma tabela; a escrita em ${pathText(keys)} pararia de preservar o arquivo; nada foi escrito`);
}

/** Acha o pai como tabela implícita de chave pontilhada para usá-lo como âncora de remoção? Não: recusa. */

/**
 * Escreve `value` na tabela `keys`, trocando só o bloco existente ou acrescentando no fim. A segunda escrita
 * produz os mesmos bytes: o bloco é sempre regenerado a partir de `value`.
 */
export function setTomlKey(text, keys, value, rel) {
  const ast = parseTomlAst(text, rel);
  const data = getStaticTOMLValue(ast);
  const eol = eolOf(text);
  const current = keys.reduce((cur, k) => (isPlainObject(cur) ? cur[k] : undefined), data);
  const found = findNode(ast, keys);
  if (current !== undefined || found) {
    if (found?.kind !== 'table') {
      throw new InstallError(`${rel}: ${pathText(keys)} já existe como ${found?.kind === 'array' ? 'array de tabelas' : 'valor ou tabela implícita'}; o editor não altera essa representação; nada foi escrito`);
    }
    const [start, end] = found.node.range;
    const cut = text.startsWith(eol, end) ? end + eol.length : end;
    return text.slice(0, start) + tableBlock(keys, value, eol, rel) + text.slice(cut);
  }
  assertParentWritable(data, keys, rel);
  const base = text === '' ? '' : `${text}${text.endsWith(eol) ? eol : eol + eol}`;
  return base + tableBlock(keys, value, eol, rel);
}

/** Tira o bloco gerenciado, a quebra de linha dele e uma linha em branco vizinha; caminho ausente não muda bytes. */
export function removeTomlKey(text, keys, rel) {
  const ast = parseTomlAst(text, rel);
  const found = findNode(ast, keys);
  if (!found) {
    const data = getStaticTOMLValue(ast);
    const current = keys.reduce((cur, k) => (isPlainObject(cur) ? cur[k] : undefined), data);
    if (current === undefined) return text;
    throw new InstallError(`${rel}: ${pathText(keys)} está em representação que o editor não remove com segurança; nada foi escrito`);
  }
  if (found.kind !== 'table') {
    throw new InstallError(`${rel}: ${pathText(keys)} é ${found.kind === 'array' ? 'array de tabelas' : 'valor'}, não uma tabela gerenciada; nada foi escrito`);
  }
  const eol = eolOf(text);
  let [start, end] = found.node.range;
  if (text.startsWith(eol, end)) end += eol.length;
  if (start >= eol.length && text.slice(start - eol.length, start) === eol) start -= eol.length;
  return text.slice(0, start) + text.slice(end);
}
