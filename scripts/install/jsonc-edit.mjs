// Edição cirúrgica de JSON e JSONC para o instalador (docs/implemented/processo/k-toolkit-instalador.md › Posse:
// "preservando comentários e formatação"). O jsonc-parser acha os nós; o texto é emendado só no trecho do valor
// gerenciado. O `modify` do jsonc-parser não serve: com formatação, ele reformata a linha inteira em volta da
// edição (um valor compacto do projeto na mesma linha vira multilinha); sem formatação, a remoção dele quebra o
// JSON em listas (visto no jsonc-parser 3.3.1).
import { findNodeAtLocation, parseTree } from 'jsonc-parser';

const OPTIONS = { allowTrailingComma: true, disallowComments: false };

const end = (node) => node.offset + node.length;
const splice = (text, from, to, insert) => `${text.slice(0, from)}${insert}${text.slice(to)}`;

function lineIndent(text, offset) {
  const start = text.lastIndexOf('\n', offset - 1) + 1;
  return /^[ \t]*/.exec(text.slice(start))[0];
}

/** Unidade de indentação do arquivo: a do primeiro nível, ou dois espaços. */
function indentUnit(text) {
  return /\n([ \t]+)\S/.exec(text)?.[1] ?? '  ';
}

const pretty = (value, base, unit) => JSON.stringify(value, null, unit).replace(/\n/g, `\n${base}`);
const compact = (value) => JSON.stringify(value);
const multiline = (text, node) => text.slice(node.offset, end(node)).includes('\n');

/** Valor aninhado para as chaves que ainda não existem: ['a', 'b'] e 1 viram { a: { b: 1 } }. */
const nest = (keys, value) => keys.reduceRight((v, k) => ({ [k]: v }), value);

/** Primeiro caractere que não é espaço depois de `from`, sem atravessar comentários. */
function nextChar(text, from) {
  const m = /\S/.exec(text.slice(from));
  return m ? { char: m[0], at: from + m.index } : null;
}

/**
 * Acrescenta um membro ao fim de um contêiner (objeto ou lista). `member` é o texto do membro já pronto para
 * cada estilo: `(base, unit) => texto` multilinha e `() => texto` em linha. Contêiner multilinha recebe uma linha
 * nova na indentação dos irmãos; contêiner em linha recebe ", membro" no fim, sem tocar no resto da linha.
 */
function appendMember(text, container, member) {
  const close = end(container) - 1;
  const children = container.children ?? [];
  const base = lineIndent(text, container.offset);
  if (!children.length) {
    if (!multiline(text, container) && container.parent) return splice(text, container.offset + 1, close, ` ${member.inline()} `);
    const unit = indentUnit(text);
    return splice(text, container.offset + 1, close, `\n${base}${unit}${member.block(`${base}${unit}`, unit)}\n${base}`);
  }
  const last = children.at(-1);
  // Numa vírgula final do JSONC, o membro novo entra depois dela, e a vírgula dele vai para o fim.
  const after = nextChar(text, end(last));
  const trailing = after?.char === ',';
  const anchor = trailing ? after.at + 1 : end(last);
  const lineBreak = text.indexOf('\n', anchor);
  if (multiline(text, container) && lineBreak !== -1 && lineBreak < close) {
    const indent = lineIndent(text, last.offset);
    const unit = indent.startsWith(base) && indent.length > base.length ? indent.slice(base.length) : indentUnit(text);
    const added = `\n${indent}${member.block(indent, unit)}${trailing ? ',' : ''}`;
    const withNew = splice(text, lineBreak, lineBreak, added);
    return trailing ? withNew : splice(withNew, end(last), end(last), ',');
  }
  return splice(text, anchor, anchor, `${trailing ? ' ' : ', '}${member.inline()}${trailing ? ',' : ''}`);
}

const property = (key, value) => ({
  block: (base, unit) => `${JSON.stringify(key)}: ${pretty(value, base, unit)}`,
  inline: () => `${JSON.stringify(key)}: ${compact(value)}`,
});
const element = (value) => ({
  block: (base, unit) => pretty(value, base, unit),
  inline: () => compact(value),
});

function rootOf(text) {
  const root = parseTree(text, [], OPTIONS);
  return root?.type === 'object' ? root : null;
}

/** Grava `value` em `keys`, criando os objetos que faltam. O caminho já foi conferido por `pathIsFree`. */
export function setValue(text, keys, value) {
  const root = rootOf(text);
  if (!root) return `${pretty(nest(keys, value), '', '  ')}\n`;
  const found = findNodeAtLocation(root, keys);
  if (found) {
    const prop = found.parent;
    const base = lineIndent(text, prop.offset);
    const unit = indentUnit(text);
    const replacement = multiline(text, found) || multiline(text, prop.parent) ? pretty(value, base, unit) : compact(value);
    return splice(text, found.offset, end(found), replacement);
  }
  let depth = keys.length - 1;
  let container = findNodeAtLocation(root, keys.slice(0, depth));
  while (!container && depth > 0) container = findNodeAtLocation(root, keys.slice(0, --depth));
  if (depth === 0) container = root;
  return appendMember(text, container, property(keys[depth], nest(keys.slice(depth + 1), value)));
}

/** Acrescenta `value` ao fim da lista em `keys`, que já existe. */
export function appendValue(text, keys, value) {
  return appendMember(text, findNodeAtLocation(rootOf(text), keys), element(value));
}

/**
 * Tira o membro em `keys` (chave de objeto ou índice de lista) com a vírgula que o separa. Um membro com seguinte
 * sai do começo dele até o começo do seguinte (a vírgula e um comentário na linha dele vão junto); o último sai
 * desde o fim da linha do anterior, com a vírgula do anterior, para um comentário na linha do anterior ficar.
 */
export function removeValue(text, keys) {
  const root = rootOf(text);
  const found = root && findNodeAtLocation(root, keys);
  if (!found) return text;
  const member = typeof keys.at(-1) === 'number' ? found : found.parent;
  const container = member.parent;
  const siblings = container.children;
  const i = siblings.indexOf(member);
  // O único membro sai com tudo o que havia entre as chaves: o contêiner fica `{}` ou `[]`.
  if (siblings.length === 1) return splice(text, container.offset + 1, end(container) - 1, '');
  if (i < siblings.length - 1) return splice(text, member.offset, siblings[i + 1].offset, '');
  const prev = siblings[i - 1];
  const comma = nextChar(text, end(prev));
  const lineBreak = text.lastIndexOf('\n', member.offset);
  const from = lineBreak > end(prev) ? lineBreak : comma.at;
  const removed = splice(text, from, end(member), '');
  return lineBreak > end(prev) ? splice(removed, comma.at, comma.at + 1, '') : removed;
}
