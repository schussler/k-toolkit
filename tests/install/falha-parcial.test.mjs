// Critério 3 da fatia 4a de docs/in-progress/processo/k-toolkit-instalador.md: uma falha simulada no meio do
// `init` (K_TOOLKIT_FAIL_AFTER=<n>, saída 2) deixa o manifesto só com o confirmado, e o `init` seguinte termina
// sem duplicar e sem adotar arquivo que ele não escreveu. A ordem de escrita é desconhecida: o arquivo
// preexistente é plantado antes do primeiro `init`, e a árvore retomada é comparada à de um `init` limpo.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import {
  MANIFEST_REL, PENDING_REL, assertExit, assertItemsConfirmed, changedPaths, cleanup, existsRel, installer,
  itemPath, makeEnv, makePackage, makeProject, readManifest, readRel, snapshot, sortedItems,
} from './helpers.mjs';

const PROJECT_AGENT = '---\nname: test-author\ndescription: agent do próprio projeto, de antes do K Toolkit\n---\n';
const PRE = { '.claude/agents/test-author.md': PROJECT_AGENT };

let k;
let cleanItems;
let cleanFiles;

before(() => {
  const env = makeEnv();
  k = installer(makePackage(), env);
  const clean = makeProject(PRE);
  assertExit(k('init', clean, ['--yes']), 0, 'init limpo de referência');
  const items = readManifest(clean).itens;
  cleanItems = items.length;
  cleanFiles = new Set(items.filter((i) => i.tipo === 'arquivo').map(itemPath));
});
after(cleanup);

const failAt = (target, n, extra = []) =>
  k('init', target, ['--yes', ...extra], { extraEnv: { K_TOOLKIT_FAIL_AFTER: String(n) } });

/** Objetos com `tipo` dentro do diário, qualquer que seja a forma de fora (a spec não a fixa). */
function journalItems(root) {
  const file = path.join(root, PENDING_REL);
  if (!existsSync(file)) return [];
  const found = [];
  const walk = (v) => {
    if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') {
      if (typeof v.tipo === 'string') found.push(v);
      else Object.values(v).forEach(walk);
    }
  };
  walk(JSON.parse(readFileSync(file, 'utf8')));
  return found;
}

// diretoriosCriados fica fora: a spec não diz que o diário guarda os diretórios criados pela execução que falhou.
function manifestHeader(root) {
  const { itens, diretoriosCriados, ...rest } = readManifest(root);
  return rest;
}

const counts = () => [1, 3, Math.floor(cleanItems / 2)];

// --- a falha -------------------------------------------------------------------------------------------------

test('criterio 3: falha simulada no meio do init sai com 2, não grava o manifesto e o diário só tem o confirmado', () => {
  for (const n of counts()) {
    const target = makeProject(PRE);

    const r = failAt(target, n);

    assertExit(r, 2, `init com falha depois de ${n}`);
    assert.ok(!existsRel(target, MANIFEST_REL), `n=${n}: o manifesto foi gravado antes do fim`);
    assert.ok(existsRel(target, PENDING_REL), `n=${n}: sem o diário toolkit/manifest.pending.json`);
    const items = journalItems(target);
    assert.ok(items.length <= n, `n=${n}: o diário registra ${items.length} artefatos, mais que os ${n} escritos`);
    assertItemsConfirmed(target, items, `diário depois da falha em n=${n}`);
    assert.equal(readRel(target, '.claude/agents/test-author.md'), PROJECT_AGENT, `n=${n}: o arquivo do projeto mudou`);
  }
});

// --- a retomada ----------------------------------------------------------------------------------------------

test('criterio 3: o init seguinte à falha termina com 0, sem duplicar, igual a um init limpo e sem adotar o arquivo do projeto', () => {
  for (const n of counts()) {
    const resumed = makeProject(PRE);
    const fresh = makeProject(PRE);
    assertExit(failAt(resumed, n), 2, `init com falha depois de ${n}`);

    assertExit(k('init', resumed, ['--yes']), 0, `init retomado depois da falha em n=${n}`);
    assertExit(k('init', fresh, ['--yes']), 0, 'init limpo');

    assert.ok(!existsRel(resumed, PENDING_REL), `n=${n}: o diário ficou depois da retomada`);
    const a = snapshot(resumed);
    const b = snapshot(fresh);
    a.delete(MANIFEST_REL);
    b.delete(MANIFEST_REL);
    assert.deepEqual(changedPaths(b, a), [], `n=${n}: a árvore retomada difere da de um init limpo`);

    const items = readManifest(resumed).itens;
    assert.deepEqual(sortedItems(items), sortedItems(readManifest(fresh).itens), `n=${n}: itens diferentes do init limpo`);
    assert.equal(new Set(sortedItems(items)).size, items.length, `n=${n}: item duplicado no manifesto`);
    assert.deepEqual(manifestHeader(resumed), manifestHeader(fresh), `n=${n}: cabeçalho do manifesto difere`);
    assertItemsConfirmed(resumed, items, `manifesto retomado (n=${n})`);

    assert.equal(readRel(resumed, '.claude/agents/test-author.md'), PROJECT_AGENT, `n=${n}: o arquivo do projeto mudou`);
    assert.ok(!items.some((i) => itemPath(i) === '.claude/agents/test-author.md'),
      `n=${n}: o arquivo do projeto virou gerenciado`);
  }
});

test('criterio 3: arquivo escrito antes da falha e alterado depois dela é conflito na retomada: não é sobrescrito nem registrado', () => {
  const target = makeProject(PRE);
  const before = snapshot(target);
  const n = Math.floor(cleanItems / 2);
  assertExit(failAt(target, n), 2, `init com falha depois de ${n}`);
  const written = changedPaths(before, snapshot(target))
    .filter((rel) => cleanFiles.has(rel) && existsRel(target, rel));
  assert.ok(written.length > 0, `a falha em ${n} não deixou nenhum arquivo gerenciado escrito para alterar`);
  const victim = written[0];
  const changed = 'Conteúdo que o projeto pôs aqui entre a falha e a retomada.\n';
  writeFileSync(path.join(target, victim), changed);

  const r = k('init', target, ['--yes']);

  assertExit(r, 0, 'init retomado');
  assert.equal(readRel(target, victim), changed, `a retomada sobrescreveu ${victim}`);
  assert.ok(!readManifest(target).itens.some((i) => itemPath(i) === victim), `a retomada adotou ${victim}`);
  assert.ok(r.out.includes(victim), `a retomada não relata o conflito em ${victim}:\n${r.out}`);
});
