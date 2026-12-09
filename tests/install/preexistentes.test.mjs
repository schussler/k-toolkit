// Critério 4 da fatia 4a de docs/in-progress/processo/k-toolkit-instalador.md: AGENTS.md, CLAUDE.md, .mcp.json,
// .claude/settings.json e .opencode/opencode.jsonc do projeto mantêm o conteúdo (inclusive os comentários do
// JSONC) depois de `init` e de `remove`; mais o JSONC inválido (recusa sem reescrever) e o arquivo preexistente
// num caminho que o `init` escreveria (conflito, do critério 2).
//
// O JSONC não é comparado byte a byte: a spec admite que um comentário de fim de linha junto de uma chave
// alterada mude de linha. Valem os valores do projeto e o texto de cada comentário.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import {
  MANIFEST_REL, MARK_BEGIN, MARK_END, assertContains, assertExit, changedPaths, cleanup, existsRel, installer,
  itemPath, makeEnv, makePackage, makeProject, parseJsonc, pruneEmpty, readConfig, readManifest, readRel, snapshot,
} from './helpers.mjs';

let k;

before(() => {
  k = installer(makePackage(), makeEnv());
});
after(cleanup);

const PROJECT_AGENTS = '# AGENTS.md do projeto\n\nRegras do time, escritas antes do K Toolkit.\n\n## Stack\n\n- Go 1.23\n';
const PROJECT_CLAUDE = '# CLAUDE.md do projeto\n\nUse sempre o Makefile.\n';

const PROJECT_MCP = {
  mcpServers: { banco: { command: 'node', args: ['db-mcp.mjs'] } },
};
const PROJECT_SETTINGS = {
  model: 'sonnet',
  env: { PROJETO: '1' },
  permissions: { allow: ['Bash(make *)'], deny: ['Bash(rm -rf *)'] },
  hooks: {
    SessionStart: [{ hooks: [{ type: 'command', command: 'echo sessao-do-projeto' }] }],
    PreToolUse: [{ matcher: 'Read', hooks: [{ type: 'command', command: 'echo leitura-do-projeto' }] }],
  },
};
const JSONC_COMMENTS = [
  '// configuração do time: este comentário fica',
  '/* modelo escolhido pelo time */',
  '// regras do time',
  '// servidor do projeto',
  '// o time revisa cada edição',
];
const PROJECT_JSONC = `${JSONC_COMMENTS[0]}
{
  "$schema": "https://opencode.ai/config.json",
  ${JSONC_COMMENTS[1]}
  "model": "anthropic/claude-sonnet-4-5",
  ${JSONC_COMMENTS[2]}
  "instructions": ["docs/regras-do-time.md"],
  "mcp": {
    ${JSONC_COMMENTS[3]}
    "banco": { "type": "local", "command": ["node", "db-mcp.mjs"] }
  },
  "permission": {
    "edit": "ask" ${JSONC_COMMENTS[4]}
  }
}
`;

const json = (v) => `${JSON.stringify(v, null, 2)}\n`;

const PROJECT_FILES = {
  'AGENTS.md': PROJECT_AGENTS,
  'CLAUDE.md': PROJECT_CLAUDE,
  '.mcp.json': json(PROJECT_MCP),
  '.claude/settings.json': json(PROJECT_SETTINGS),
  '.opencode/opencode.jsonc': PROJECT_JSONC,
};

const PROJECT_JSONC_DATA = parseJsonc(PROJECT_JSONC);

function assertJsoncComments(text, when) {
  for (const c of JSONC_COMMENTS) assert.ok(text.includes(c), `${when}: o comentário ${c} sumiu do opencode.jsonc`);
}

/** Markdown do projeto intacto no começo; depois dele, só o bloco gerenciado (`withBlock`) ou nada. */
function assertMarkdown(target, rel, original, withBlock, when) {
  const text = readRel(target, rel);
  assert.ok(text.startsWith(original), `${when}: o conteúdo do projeto em ${rel} mudou`);
  const rest = text.slice(original.length);
  if (withBlock) {
    assert.ok(rest.includes(MARK_BEGIN) && rest.includes(MARK_END), `${when}: ${rel} sem o bloco no fim`);
    assert.equal(rest.slice(rest.lastIndexOf(MARK_END) + MARK_END.length).trim(), '', `${when}: texto depois do bloco em ${rel}`);
  } else {
    assert.equal(rest.trim(), '', `${when}: sobrou texto do bloco em ${rel}: ${JSON.stringify(rest)}`);
  }
}

// --- escotilhas: JSONC inválido e arquivo preexistente -------------------------------------------------------

test('criterio 4: opencode.jsonc inválido no alvo faz o init parar com 2, dizendo arquivo e posição, sem reescrevê-lo', () => {
  const broken = '// do projeto\n{\n  "model": "x",\n  "instructions": [,\n}\n';
  const target = makeProject({ '.opencode/opencode.jsonc': broken });

  const r = k('init', target, ['--yes']);

  assertExit(r, 2, 'init com JSONC inválido');
  assert.ok(r.out.includes('opencode.jsonc'), `a recusa não diz o arquivo:\n${r.out}`);
  assert.match(r.out, /(linha|line|posi[cç][aã]o|offset|coluna|column)\s*:?\s*\d+|jsonc:\d+/i, `a recusa não diz a posição:\n${r.out}`);
  assert.equal(readRel(target, '.opencode/opencode.jsonc'), broken, 'o init reescreveu o JSONC inválido');
});

test('criterio 2: arquivo preexistente num caminho que o init escreveria é conflito: listado, não escrito, não registrado, mantido no remove', () => {
  const mine = {
    '.claude/agents/test-author.md': '---\nname: test-author\ndescription: do projeto\n---\nCorpo do projeto.\n',
    'toolkit/rules/testing.md': '# Regra de testes do projeto\n',
    'scripts/docs-check/docs-check.mjs': '// portão de docs do próprio projeto\n',
  };
  const target = makeProject(mine);

  const preview = k('init', target, [], { input: 'n\n' });
  assertExit(preview, 3, 'init cancelado');
  for (const rel of Object.keys(mine)) assert.ok(preview.out.includes(rel), `a prévia não lista o conflito ${rel}:\n${preview.out}`);

  const r = k('init', target, ['--yes']);
  assertExit(r, 0, 'init com conflitos');
  const listed = new Set(readManifest(target).itens.map(itemPath));
  for (const [rel, content] of Object.entries(mine)) {
    assert.equal(readRel(target, rel), content, `o init sobrescreveu ${rel}`);
    assert.ok(!listed.has(rel), `o init registrou ${rel}, que é do projeto`);
    assert.ok(r.out.includes(rel), `o init não relata o conflito ${rel}:\n${r.out}`);
  }

  assertExit(k('remove', target, ['--yes']), 0, 'remove');
  for (const [rel, content] of Object.entries(mine)) assert.equal(readRel(target, rel), content, `o remove mexeu em ${rel}`);
});

// --- conteúdo do projeto preservado --------------------------------------------------------------------------

test('criterio 4: a prévia mostra o bloco que acrescentaria ao AGENTS.md e ao CLAUDE.md do projeto, sem escrever', () => {
  const target = makeProject(PROJECT_FILES);
  const before = snapshot(target);
  const r = k('init', target, [], { input: 'n\n' });
  assertExit(r, 3, 'init cancelado');
  for (const needle of ['AGENTS.md', 'CLAUDE.md', '@AGENTS.md']) assert.ok(r.out.includes(needle), `a prévia não mostra ${needle}:\n${r.out}`);
  assert.deepEqual(changedPaths(before, snapshot(target)), [], 'o init cancelado escreveu');
});

test('criterio 4: AGENTS.md e CLAUDE.md do projeto mantêm o conteúdo depois de init e de remove', () => {
  const target = makeProject(PROJECT_FILES);

  assertExit(k('init', target, ['--yes']), 0, 'init');
  assertMarkdown(target, 'AGENTS.md', PROJECT_AGENTS, true, 'depois do init');
  assertMarkdown(target, 'CLAUDE.md', PROJECT_CLAUDE, true, 'depois do init');
  assert.ok(readRel(target, 'CLAUDE.md').includes('@AGENTS.md'), 'o bloco do CLAUDE.md não importa o AGENTS.md');

  assertExit(k('remove', target, ['--yes']), 0, 'remove');
  assertMarkdown(target, 'AGENTS.md', PROJECT_AGENTS, false, 'depois do remove');
  assertMarkdown(target, 'CLAUDE.md', PROJECT_CLAUDE, false, 'depois do remove');
});

test('criterio 4: .mcp.json e .claude/settings.json do projeto mantêm os valores depois de init e de remove', () => {
  const target = makeProject(PROJECT_FILES);

  assertExit(k('init', target, ['--yes']), 0, 'init');
  assertContains(PROJECT_MCP, readConfig(target, '.mcp.json'), '.mcp.json depois do init');
  assertContains(PROJECT_SETTINGS, readConfig(target, '.claude/settings.json'), 'settings.json depois do init');
  assert.ok(readConfig(target, '.mcp.json').mcpServers.context7, 'controle: o init não acrescentou o context7');

  assertExit(k('remove', target, ['--yes']), 0, 'remove');
  assert.deepEqual(pruneEmpty(readConfig(target, '.mcp.json')), PROJECT_MCP, '.mcp.json depois do remove');
  assert.deepEqual(pruneEmpty(readConfig(target, '.claude/settings.json')), PROJECT_SETTINGS, 'settings.json depois do remove');
});

test('criterio 4: .opencode/opencode.jsonc do projeto mantém comentários e valores depois de init e de remove', () => {
  const target = makeProject(PROJECT_FILES);

  assertExit(k('init', target, ['--yes']), 0, 'init');
  const afterInit = readRel(target, '.opencode/opencode.jsonc');
  assertJsoncComments(afterInit, 'depois do init');
  assertContains(PROJECT_JSONC_DATA, parseJsonc(afterInit), 'opencode.jsonc depois do init');
  assert.ok(parseJsonc(afterInit).mcp.context7, 'controle: o init não acrescentou o context7');

  assertExit(k('remove', target, ['--yes']), 0, 'remove');
  const afterRemove = readRel(target, '.opencode/opencode.jsonc');
  assertJsoncComments(afterRemove, 'depois do remove');
  assert.deepEqual(pruneEmpty(parseJsonc(afterRemove)), PROJECT_JSONC_DATA, 'opencode.jsonc depois do remove');
});

test('criterio 4: o remove apaga o manifesto e mantém os cinco arquivos do projeto', () => {
  const target = makeProject(PROJECT_FILES);
  assertExit(k('init', target, ['--yes']), 0, 'init');
  assertExit(k('remove', target, ['--yes']), 0, 'remove');
  for (const rel of Object.keys(PROJECT_FILES)) assert.ok(existsRel(target, rel), `o remove apagou ${rel}, que é do projeto`);
  assert.ok(!existsRel(target, MANIFEST_REL), 'o manifesto ficou');
});

test('criterio 1: init repetido sobre configuração do projeto não muda byte nem duplica entradas de vetor', () => {
  const target = makeProject(PROJECT_FILES);
  assertExit(k('init', target, ['--yes']), 0, 'primeiro init');
  const before = snapshot(target);

  assertExit(k('init', target, ['--yes']), 0, 'segundo init');

  assert.deepEqual(changedPaths(before, snapshot(target)), [], 'o segundo init mudou bytes');
  const s = readConfig(target, '.claude/settings.json');
  assert.equal(new Set(s.permissions.deny).size, s.permissions.deny.length, `deny duplicado: ${s.permissions.deny}`);
  const pre = s.hooks.PreToolUse.map((h) => JSON.stringify(h));
  assert.equal(new Set(pre).size, pre.length, 'hook PreToolUse duplicado');
  const ins = parseJsonc(readRel(target, '.opencode/opencode.jsonc')).instructions;
  assert.equal(new Set(ins).size, ins.length, `instructions duplicado: ${ins}`);
});
