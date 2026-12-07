// Critério 2 da fatia 4a de docs/in-progress/processo/k-toolkit-instalador.md: arquivo e chave gerenciados
// editados sobrevivem a `update` e a `remove` e são relatados; arquivo do projeto fora do manifesto nunca é
// apagado; `remove` apaga o link e mantém o alvo. Escotilhas primeiro (regra 10 do verification.md).
//
// O update com edição local só prova algo quando a versão nova do pacote muda o mesmo arquivo: o pacote v2 é
// uma segunda cópia com versão nova, dois arquivos mudados, versões de MCP novas, dois arquivos retirados e um
// novo. O controle é sempre um item intocado que o mesmo comando atualiza ou remove.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import {
  ROOT, UNSAFE_DENY, assertExit, cleanup, existsRel, installer, itemPath, makeEnv, makePackage, makeProject,
  presentRel, readConfig, readManifest, readPkgJson, readRel, writeRel,
} from './helpers.mjs';

const V2 = '0.99.0';
const V2_LINE = `\nLinha nova da versão ${V2} do pacote.\n`;
const EDIT_LINE = '\nLinha que o projeto acrescentou à mão.\n';

let pkg;
let pkgV2;
let k;
let kV2;

function makeV2() {
  const p = makePackage();
  const pj = readPkgJson(p);
  writeFileSync(path.join(p, 'package.json'), `${JSON.stringify({ ...pj, version: V2 }, null, 2)}\n`);
  for (const rel of ['toolkit/rules/testing.md', 'toolkit/rules/verification.md']) {
    writeFileSync(path.join(p, rel), `${readRel(p, rel)}${V2_LINE}`);
  }
  const mcp = JSON.parse(readRel(p, 'toolkit/mcp.json'));
  mcp.servers.context7.version = '4.9.7';
  mcp.servers.playwright.version = '0.0.87';
  writeFileSync(path.join(p, 'toolkit/mcp.json'), `${JSON.stringify(mcp, null, 2)}\n`);
  for (const rel of ['toolkit/lifecycle/portoes.md', 'toolkit/lifecycle/vias.md']) rmSync(path.join(p, rel));
  writeRel(p, 'toolkit/lifecycle/novo.md', '# Arquivo novo da versão nova\n');
  return p;
}

before(() => {
  pkg = makePackage();
  pkgV2 = makeV2();
  const env = makeEnv();
  k = installer(pkg, env);
  kV2 = installer(pkgV2, env);
});
after(cleanup);

function installed(files) {
  const target = makeProject(files);
  assertExit(k('init', target, ['--yes']), 0, 'init --yes');
  return target;
}

function appendEdit(target, rel) {
  const edited = `${readRel(target, rel)}${EDIT_LINE}`;
  writeFileSync(path.join(target, rel), edited);
  return edited;
}

function editJson(target, rel, fn) {
  const data = readConfig(target, rel);
  fn(data);
  writeFileSync(path.join(target, rel), `${JSON.stringify(data, null, 2)}\n`);
  return data;
}

const EDITED = /edi(tad|ção|cao)/i;

// --- remove com edição local ----------------------------------------------------------------------------------

test('criterio 2: remove mantém o arquivo gerenciado editado, relata-o como editado e apaga o intocado', () => {
  const target = installed();
  const edited = appendEdit(target, 'toolkit/rules/testing.md');
  assert.ok(existsRel(target, 'toolkit/rules/verification.md'), 'controle: o arquivo intocado devia existir');

  const r = k('remove', target, ['--yes']);

  assertExit(r, 0, 'remove');
  assert.equal(readRel(target, 'toolkit/rules/testing.md'), edited, 'o remove mexeu no arquivo editado');
  assert.ok(r.out.includes('toolkit/rules/testing.md'), `o remove não relata o arquivo editado:\n${r.out}`);
  assert.match(r.out, EDITED, `o remove não diz que o arquivo foi editado:\n${r.out}`);
  assert.ok(!existsRel(target, 'toolkit/rules/verification.md'), 'controle: o arquivo intocado não foi removido');
});

test('criterio 2: remove mantém as chaves gerenciadas editadas, relata-as e remove só as intocadas', () => {
  const target = installed();
  const mcp = editJson(target, '.mcp.json', (d) => d.mcpServers.context7.args.push('--opcao-do-projeto'));
  editJson(target, '.claude/settings.json', (d) => { d.advisorModel = 'opus'; });

  const r = k('remove', target, ['--yes']);

  assertExit(r, 0, 'remove');
  const after = readConfig(target, '.mcp.json');
  assert.deepEqual(after.mcpServers.context7, mcp.mcpServers.context7, 'a chave editada mudou');
  assert.equal(after.mcpServers.playwright, undefined, 'controle: a chave intocada não foi removida');
  const settings = readConfig(target, '.claude/settings.json');
  assert.equal(settings.advisorModel, 'opus', 'o advisorModel editado foi removido ou sobrescrito');
  assert.ok(!(settings.permissions?.deny ?? []).includes(UNSAFE_DENY), 'controle: a negação intocada ficou');
  for (const needle of ['context7', 'advisorModel']) {
    assert.ok(r.out.includes(needle), `o remove não relata a chave editada ${needle}:\n${r.out}`);
  }
});

test('criterio 2: remove apaga o link .claude/skills/k-task e nunca o alvo dele', () => {
  const target = installed();
  const notes = 'Notas do projeto dentro da pasta da skill.\n';
  writeRel(target, '.agents/skills/k-task/notas-do-projeto.md', notes);
  assert.equal(readRel(target, '.claude/skills/k-task/notas-do-projeto.md'), notes, 'controle: o link devia resolver');

  const r = k('remove', target, ['--yes']);

  assertExit(r, 0, 'remove');
  assert.ok(!presentRel(target, '.claude/skills/k-task'), 'o link .claude/skills/k-task ficou');
  assert.equal(readRel(target, '.agents/skills/k-task/notas-do-projeto.md'), notes, 'o remove apagou dentro do alvo do link');
});

test('criterio 2: arquivo do projeto fora do manifesto nunca é apagado, mesmo dentro de pasta gerenciada', () => {
  const projectFiles = {
    '.agents/skills/minha-skill/SKILL.md': '---\nname: minha-skill\ndescription: do projeto\n---\n',
    '.claude/agents/meu-agent.md': '---\nname: meu-agent\ndescription: do projeto\n---\n',
    'scripts/docs-check/portao-do-projeto.mjs': '// portão do projeto\n',
    'scripts/hooks/hook-do-projeto.mjs': '// hook do projeto\n',
  };
  const target = installed(projectFiles);
  const later = {
    'toolkit/rules/regra-do-projeto.md': '# Regra do projeto\n',
    '.agents/skills/k-tdd/extra-do-projeto.md': 'extra\n',
    '.opencode/agents/agent-do-projeto.md': '---\ndescription: do projeto\n---\n',
  };
  for (const [rel, content] of Object.entries(later)) writeRel(target, rel, content);
  const all = { ...projectFiles, ...later };
  const listed = new Set(readManifest(target).itens.map(itemPath));
  for (const rel of Object.keys(all)) assert.ok(!listed.has(rel), `o manifesto lista o arquivo do projeto ${rel}`);

  assertExit(k('remove', target, ['--yes']), 0, 'remove');

  for (const [rel, content] of Object.entries(all)) {
    assert.ok(existsRel(target, rel), `o remove apagou ${rel}, que é do projeto`);
    assert.equal(readRel(target, rel), content, `o remove mexeu em ${rel}`);
  }
});

// --- update com edição local ----------------------------------------------------------------------------------

test('criterio 2: update --yes com versão nova mantém o arquivo editado, relata-o e atualiza o intocado', () => {
  const target = installed();
  const edited = appendEdit(target, 'toolkit/rules/verification.md');

  const r = kV2('update', target, ['--yes']);

  assertExit(r, 0, 'update para a versão nova');
  assert.equal(readRel(target, 'toolkit/rules/verification.md'), edited, '--yes substituiu a edição local');
  assert.ok(r.out.includes('toolkit/rules/verification.md'), `o update não relata o arquivo editado:\n${r.out}`);
  assert.match(r.out, EDITED, `o update não diz que o arquivo foi editado:\n${r.out}`);
  assert.equal(readRel(target, 'toolkit/rules/testing.md'), readRel(pkgV2, 'toolkit/rules/testing.md'),
    'controle: o arquivo intocado não foi atualizado para a versão nova');
});

test('criterio 2: o pular do --yes pergunta de novo — um segundo update --yes ainda relata o editado', () => {
  const target = installed();
  const edited = appendEdit(target, 'toolkit/rules/verification.md');
  assertExit(kV2('update', target, ['--yes']), 0, 'primeiro update');

  const r = kV2('update', target, ['--yes']);

  assertExit(r, 0, 'segundo update');
  assert.equal(readRel(target, 'toolkit/rules/verification.md'), edited);
  assert.ok(r.out.includes('toolkit/rules/verification.md'), `o segundo update não relata o editado:\n${r.out}`);
});

test('criterio 2: update sem --yes e com a entrada fechada não substitui a edição local', () => {
  const target = installed();
  const edited = appendEdit(target, 'toolkit/rules/verification.md');

  const r = kV2('update', target, [], { input: '' });

  // A spec não diz se a edição local vem depois de uma pergunta de confirmação da prévia (que a entrada fechada
  // cancela, saída 3) ou só da decisão por item (que a entrada fechada pula, saída 0): as duas são aceitas.
  assert.ok([0, 3].includes(r.status), `saída ${r.status}:\n${r.out}`);
  assert.equal(readRel(target, 'toolkit/rules/verification.md'), edited, 'a entrada fechada substituiu a edição');
  assert.ok(r.out.includes('toolkit/rules/verification.md'), `o update não mostra o arquivo editado:\n${r.out}`);
});

test('criterio 2: update --yes com versão nova mantém a chave editada e atualiza a intocada', () => {
  const target = installed();
  const mcp = editJson(target, '.mcp.json', (d) => d.mcpServers.playwright.args.push('--opcao-do-projeto'));

  const r = kV2('update', target, ['--yes']);

  assertExit(r, 0, 'update para a versão nova');
  const after = readConfig(target, '.mcp.json');
  assert.deepEqual(after.mcpServers.playwright, mcp.mcpServers.playwright, '--yes substituiu a chave editada');
  assert.ok(r.out.includes('playwright'), `o update não relata a chave editada:\n${r.out}`);
  assert.ok(JSON.stringify(after.mcpServers.context7).includes('@upstash/context7-mcp@4.9.7'),
    `controle: a chave intocada não foi atualizada: ${JSON.stringify(after.mcpServers.context7)}`);
});

test('criterio 2: artefato que saiu do pacote é removido se confere e mantido e relatado se foi editado', () => {
  const target = installed();
  const edited = appendEdit(target, 'toolkit/lifecycle/vias.md');

  const r = kV2('update', target, ['--yes']);

  assertExit(r, 0, 'update para a versão nova');
  assert.ok(!existsRel(target, 'toolkit/lifecycle/portoes.md'), 'o artefato retirado e intocado ficou');
  assert.equal(readRel(target, 'toolkit/lifecycle/vias.md'), edited, 'o artefato retirado e editado foi apagado');
  assert.ok(r.out.includes('toolkit/lifecycle/vias.md'), `o update não relata o retirado editado:\n${r.out}`);
});

test('criterio 2: update com versão nova instala o artefato novo e registra a versão nova no manifesto', () => {
  const target = installed();
  assertExit(kV2('update', target, ['--yes']), 0, 'update para a versão nova');
  assert.equal(readRel(target, 'toolkit/lifecycle/novo.md'), readRel(pkgV2, 'toolkit/lifecycle/novo.md'));
  const m = readManifest(target);
  assert.equal(m.pacote.versao, V2);
  assert.ok(m.itens.some((i) => itemPath(i) === 'toolkit/lifecycle/novo.md'), 'o artefato novo não entrou no manifesto');
  assert.ok(!m.itens.some((i) => itemPath(i) === 'toolkit/lifecycle/portoes.md'), 'o artefato retirado ficou no manifesto');
  // Sanidade do fixture: o v2 é mesmo diferente do pacote de origem.
  assert.notEqual(readFileSync(path.join(pkgV2, 'toolkit/rules/testing.md'), 'utf8'), readRel(ROOT, 'toolkit/rules/testing.md'));
});
