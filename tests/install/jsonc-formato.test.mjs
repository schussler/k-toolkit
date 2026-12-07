// "Arquivos JSONC são editados preservando comentários e formatação" (docs/in-progress/processo/
// k-toolkit-instalador.md › Posse): o que o projeto escreveu fica byte a byte, inclusive valores compactos na
// mesma linha em que o instalador acrescenta os dele, e tirar o que foi acrescentado devolve o arquivo original.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addEntry, parseConfig, removeEntry, removeKey, setKey } from '../../scripts/install/config.mjs';

const ORIGINAL = `{
  // comentário do projeto
  "mcp": { "meu": { "command": "meu-mcp", "env": { "X": "1" } } },
  "instructions": ["meu.md"],
  "outro":   true, /* depois */
  "vazio": {}
}
`;
const SERVER = { type: 'local', command: ['npx', '-y', 'c7@1.0.0'] };

function install(text) {
  let t = setKey(text, ['mcp', 'context7'], SERVER);
  t = addEntry(t, parseConfig(t, 'x'), ['instructions'], 'toolkit/rules/a.md');
  t = setKey(t, ['permission', 'playwright_x'], 'deny');
  t = setKey(t, ['vazio', 'k'], 1);
  return addEntry(t, parseConfig(t, 'x'), ['hooks', 'PreToolUse'], { hooks: [{ command: 'node a.mjs' }] });
}

function uninstall(text) {
  let t = removeKey(text, ['mcp', 'context7']);
  t = removeEntry(t, parseConfig(t, 'x'), ['instructions'], 'toolkit/rules/a.md');
  t = removeKey(t, ['permission', 'playwright_x']);
  t = removeKey(t, ['vazio', 'k']);
  return removeEntry(t, parseConfig(t, 'x'), ['hooks', 'PreToolUse'], { hooks: [{ command: 'node a.mjs' }] });
}

test('valores do projeto na linha editada ficam como estavam, com comentários e espaçamento', () => {
  const t = install(ORIGINAL);
  const data = parseConfig(t, 'x');
  assert.deepEqual(data.mcp, { meu: { command: 'meu-mcp', env: { X: '1' } }, context7: SERVER });
  assert.deepEqual(data.instructions, ['meu.md', 'toolkit/rules/a.md']);
  assert.deepEqual(data.permission, { playwright_x: 'deny' });
  assert.deepEqual(data.vazio, { k: 1 });
  assert.deepEqual(data.hooks, { PreToolUse: [{ hooks: [{ command: 'node a.mjs' }] }] });
  for (const kept of ['// comentário do projeto', '"meu": { "command": "meu-mcp", "env": { "X": "1" } }',
    '["meu.md", ', '"outro":   true, /* depois */']) {
    assert.ok(t.includes(kept), `trecho do projeto mudou: ${kept}\n${t}`);
  }
});

test('tirar o que foi acrescentado devolve o arquivo, salvo os contêineres que o instalador criou', () => {
  const back = uninstall(install(ORIGINAL));
  // Contêineres vazios criados pelo instalador ficam (linha do backlog); fora deles, byte a byte.
  const withoutCreated = back.replace(/,\n {2}"permission": \{\}/, '').replace(/,\n {2}"hooks": \{\n? *"PreToolUse": \[\]\n? *\}/, '');
  assert.equal(withoutCreated, ORIGINAL);
});

test('arquivo multilinha recebe entradas na mesma indentação e as perde sem sobra', () => {
  const src = '{\n    "a": 1,\n    "lista": [\n        "x"\n    ]\n}\n';
  let t = setKey(src, ['b'], { c: [1, 2] });
  t = addEntry(t, parseConfig(t, 'x'), ['lista'], 'y');
  assert.equal(t, '{\n    "a": 1,\n    "lista": [\n        "x",\n        "y"\n    ],\n    "b": {\n        "c": [\n            1,\n            2\n        ]\n    }\n}\n');
  let r = removeKey(t, ['b']);
  r = removeEntry(r, parseConfig(r, 'x'), ['lista'], 'y');
  assert.equal(r, src);
});

test('a primeira entrada sai sem levar a vírgula da seguinte, e a única deixa o contêiner vazio', () => {
  const src = '{\n  "l": ["a", "b"],\n  "o": { "k": 1 }\n}\n';
  let t = removeEntry(src, parseConfig(src, 'x'), ['l'], 'a');
  assert.equal(t, '{\n  "l": ["b"],\n  "o": { "k": 1 }\n}\n');
  t = removeKey(t, ['o', 'k']);
  assert.equal(t, '{\n  "l": ["b"],\n  "o": {}\n}\n');
  assert.deepEqual(parseConfig(t, 'x'), { l: ['b'], o: {} });
});

test('vírgula final do JSONC não vira vírgula dupla', () => {
  const src = '{\n  "a": 1,\n}\n';
  const t = setKey(src, ['b'], 2);
  assert.deepEqual(parseConfig(t, 'x'), { a: 1, b: 2 });
  assert.ok(!t.includes(',,'), t);
});

test('valor existente trocado mantém o resto da linha', () => {
  const src = '{ "a": 1, "b": "velho", "c": 3 }\n';
  assert.equal(setKey(src, ['b'], 'novo'), '{ "a": 1, "b": "novo", "c": 3 }\n');
});

test('arquivo vazio vira um objeto com a chave', () => {
  assert.deepEqual(parseConfig(setKey('{}\n', ['a', 'b'], true), 'x'), { a: { b: true } });
  assert.deepEqual(parseConfig(setKey('', ['a'], 1), 'x'), { a: 1 });
});

test('membro do meio sai sem levar a vírgula para dentro do comentário do anterior', () => {
  const src = '{\n  "p": {\n    "edit": "ask" // do time\n  }\n}\n';
  let t = setKey(src, ['p', 'a'], 'deny');
  t = setKey(t, ['p', 'b'], 'deny');
  const meio = removeKey(t, ['p', 'a']);
  assert.deepEqual(parseConfig(meio, 'x'), { p: { edit: 'ask', b: 'deny' } });
  assert.equal(removeKey(meio, ['p', 'b']), src);
});
