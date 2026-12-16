// Critério 1 da fatia 4a de docs/implemented/processo/k-toolkit-instalador.md: init, doctor, update e remove num
// projeto descartável, idempotência e prévia cancelada; mais a interface decidida em "Desvios técnicos decididos
// antes dos testes da 4a" (prévia sem TTY, códigos de saída, --harness, --with, --target, payload, manifesto).
// Os cancelamentos vêm antes do caminho feliz.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { lstatSync, readlinkSync, rmSync } from 'node:fs';
import path from 'node:path';
import {
  MANIFEST_REL, MARK_BEGIN, MARK_END, PENDING_REL, ROOT, UNSAFE_DENY, assertExit, assertItemsConfirmed,
  assertSameTree, changedPaths, cleanup, existsRel, filesUnder, installer, makeEnv, makePackage, makeProject, padraoSkills,
  presentRel, readConfig, readManifest, readPkgJson, readRel, ruleFiles, run, snapshot, stackSkills,
} from './helpers.mjs';

let pkg;
let env;
let k;

before(() => {
  pkg = makePackage();
  env = makeEnv();
  k = installer(pkg, env);
});
after(cleanup);

const mcpSource = () => JSON.parse(readRel(ROOT, 'toolkit/mcp.json'));
const pinned = () => Object.values(mcpSource().servers).map((s) => `${s.package}@${s.version}`);

function installed() {
  const target = makeProject();
  assertExit(k('init', target, ['--yes']), 0, 'init --yes');
  return target;
}

const linkResolvesTo = (target, rel, expectedRel) => {
  const file = path.join(target, rel);
  assert.ok(lstatSync(file).isSymbolicLink(), `${rel} não é link`);
  const dest = readlinkSync(file);
  assert.ok(!path.isAbsolute(dest), `${rel} aponta para caminho absoluto (${dest})`);
  assert.equal(path.resolve(path.dirname(file), dest), path.join(target, expectedRel), `${rel} → ${dest}`);
};

// --- prévia cancelada --------------------------------------------------------------------------------------

for (const answer of ['n\n', 'não\n', 'talvez\n']) {
  test(`criterio 1: responder ${JSON.stringify(answer.trim())} à prévia do init sai com 3 e não escreve nada`, () => {
    const target = makeProject();
    const before = snapshot(target);
    const r = k('init', target, [], { input: answer });
    assertExit(r, 3, 'init cancelado');
    assert.deepEqual(changedPaths(before, snapshot(target)), [], 'o init cancelado escreveu no alvo');
  });
}

test('criterio 1: init sem --yes e com a entrada fechada cancela (saída 3) sem escrever nada', () => {
  const target = makeProject();
  const before = snapshot(target);
  const r = k('init', target, [], { input: '' });
  assertExit(r, 3, 'init com a entrada fechada');
  assert.deepEqual(changedPaths(before, snapshot(target)), [], 'o init escreveu com a entrada fechada');
});

test('criterio 1: a prévia do init lista caminhos e os MCPs com versão exata antes de perguntar', () => {
  const target = makeProject();
  const r = k('init', target, [], { input: 'n\n' });
  assertExit(r, 3, 'init cancelado');
  for (const needle of ['.agents/skills/k-task', '.mcp.json', ...pinned().map((p) => p.split('@').at(-1))]) {
    assert.ok(r.out.includes(needle), `a prévia não mostra ${needle}:\n${r.out}`);
  }
});

test('criterio 1: cancelar a prévia do remove sai com 3 e deixa a instalação intacta', () => {
  const target = installed();
  const before = snapshot(target);
  const r = k('remove', target, [], { input: 'n\n' });
  assertExit(r, 3, 'remove cancelado');
  assert.deepEqual(changedPaths(before, snapshot(target)), [], 'o remove cancelado mexeu no alvo');
});

test('criterio 1: cancelar a prévia do update que reinstalaria um arquivo ausente sai com 3 e não escreve', () => {
  const target = installed();
  rmSync(path.join(target, 'toolkit/rules/testing.md'));
  const before = snapshot(target);
  const r = k('update', target, [], { input: 'n\n' });
  assertExit(r, 3, 'update cancelado');
  assert.deepEqual(changedPaths(before, snapshot(target)), [], 'o update cancelado mexeu no alvo');
});

// --- recusas de argumento -----------------------------------------------------------------------------------

test('criterio 1: --with com id que não é stack do catálogo é recusado com 2, sem escrever', () => {
  for (const id of ['k-search', 'nao-existe']) {
    const target = makeProject();
    const before = snapshot(target);
    const r = k('init', target, ['--with', id, '--yes']);
    assertExit(r, 2, `init --with ${id}`);
    assert.ok(r.out.includes(id), `a recusa não nomeia ${id}:\n${r.out}`);
    assert.deepEqual(changedPaths(before, snapshot(target)), [], `init --with ${id} escreveu`);
  }
});

test('criterio 1: comando ou harness desconhecido é recusado com 2, sem escrever', () => {
  for (const args of [['instalar'], ['init', '--harness', 'gemini', '--yes']]) {
    const target = makeProject();
    const before = snapshot(target);
    const r = run(pkg, [...args, '--target', target], { env: env.env });
    assertExit(r, 2, args.join(' '));
    assert.deepEqual(changedPaths(before, snapshot(target)), [], `${args.join(' ')} escreveu`);
  }
});

// --- confirmação ----------------------------------------------------------------------------------------------

for (const answer of ['s', 'SIM', 'y', 'Yes']) {
  test(`criterio 1: responder ${JSON.stringify(answer)} à prévia confirma o init (saída 0)`, () => {
    const target = makeProject();
    const r = k('init', target, [], { input: `${answer}\n` });
    assertExit(r, 0, `init confirmado com ${answer}`);
    assert.ok(existsRel(target, MANIFEST_REL), 'o init confirmado não gravou o manifesto');
  });
}

// --- caminho feliz --------------------------------------------------------------------------------------------

test('criterio 1: init, doctor, update e remove num projeto descartável saem com 0', () => {
  const target = makeProject();
  const original = snapshot(target);

  assertExit(k('init', target, ['--yes']), 0, 'init');
  const afterInit = snapshot(target);
  assertExit(k('doctor', target), 0, 'doctor');
  assert.deepEqual(changedPaths(afterInit, snapshot(target)), [], 'o doctor escreveu no alvo');
  assertExit(k('update', target, ['--yes']), 0, 'update');
  const r = k('remove', target, ['--yes']);
  assertExit(r, 0, 'remove');

  assert.ok(!existsRel(target, MANIFEST_REL), 'o manifesto ficou depois de remover tudo');
  assert.ok(!existsRel(target, PENDING_REL), 'o diário ficou depois do remove');
  for (const id of padraoSkills()) {
    assert.ok(!existsRel(target, `.agents/skills/${id}`), `.agents/skills/${id} ficou`);
    assert.ok(!presentRel(target, `.claude/skills/${id}`), `.claude/skills/${id} ficou`);
  }
  for (const rel of ['toolkit/rules', 'toolkit/lifecycle', 'toolkit/agents', 'toolkit/templates', 'toolkit/mcp.json',
    'toolkit/catalog.json', 'scripts/docs-check/docs-check.mjs', 'scripts/hooks/guard-shell.mjs',
    'scripts/hooks/suggest-compact.cjs', '.claude/agents/test-author.md', '.opencode/agents/test-author.md',
    '.opencode/commands/k-task.md', 'CLAUDE.md']) {
    assert.ok(!presentRel(target, rel), `${rel} ficou depois do remove`);
  }
  for (const rel of ['package.json', 'README.md']) {
    assert.equal(snapshot(target).get(rel), original.get(rel), `${rel} do projeto mudou`);
  }
  if (existsRel(target, 'AGENTS.md')) {
    const text = readRel(target, 'AGENTS.md');
    assert.ok(!text.includes(MARK_BEGIN) && !text.includes(MARK_END), 'o bloco ficou no AGENTS.md');
  }
  if (existsRel(target, '.mcp.json')) {
    const mcp = readConfig(target, '.mcp.json');
    assert.deepEqual(Object.keys(mcp.mcpServers ?? {}), [], 'servidores gerenciados ficaram no .mcp.json');
  }
  if (existsRel(target, '.claude/settings.json')) {
    const s = readConfig(target, '.claude/settings.json');
    assert.equal(s.advisorModel, undefined, 'advisorModel ficou');
    assert.ok(!(s.permissions?.deny ?? []).includes(UNSAFE_DENY), 'a negação gerenciada ficou');
    assert.ok(!JSON.stringify(s.hooks ?? {}).includes('guard-shell'), 'o hook guard-shell ficou registrado');
  }
});

test('criterio 1: init repetido com --yes não muda nenhum byte do alvo', () => {
  const target = installed();
  const before = snapshot(target);
  assertExit(k('init', target, ['--yes']), 0, 'segundo init');
  assert.deepEqual(changedPaths(before, snapshot(target)), [], 'o segundo init mudou bytes');
});

test('criterio 1: init repetido sem --yes, com nada a fazer, não pergunta: sai com 0 e não muda byte', () => {
  const target = installed();
  const before = snapshot(target);
  assertExit(k('init', target, [], { input: '' }), 0, 'segundo init sem resposta');
  assert.deepEqual(changedPaths(before, snapshot(target)), [], 'o segundo init mudou bytes');
});

test('criterio 1: update sem versão nova não muda nenhum byte e não duplica entradas de vetor', () => {
  const target = installed();
  const before = snapshot(target);
  assertExit(k('update', target, ['--yes']), 0, 'update');
  assert.deepEqual(changedPaths(before, snapshot(target)), [], 'o update sem versão nova mudou bytes');
  const deny = readConfig(target, '.claude/settings.json').permissions.deny;
  assert.equal(new Set(deny).size, deny.length, `permissions.deny duplicado: ${deny}`);
  const instructions = readConfig(target, '.opencode/opencode.jsonc').instructions;
  assert.equal(new Set(instructions).size, instructions.length, `instructions duplicado: ${instructions}`);
});

test('criterio 1: update --yes reinstala um arquivo gerenciado apagado, com os bytes do pacote', () => {
  const target = installed();
  rmSync(path.join(target, 'toolkit/rules/testing.md'));
  const r = k('update', target, ['--yes']);
  assertExit(r, 0, 'update');
  assert.ok(r.out.includes('toolkit/rules/testing.md'), `o update não relata o arquivo ausente:\n${r.out}`);
  assert.equal(readRel(target, 'toolkit/rules/testing.md'), readRel(ROOT, 'toolkit/rules/testing.md'));
});

test('criterio 1: init instala skills padrao com link relativo no Claude, toolkit de runtime e o portão de docs', () => {
  const target = installed();
  for (const id of padraoSkills()) {
    assertSameTree(target, path.join('.agents', 'skills', id));
    linkResolvesTo(target, `.claude/skills/${id}`, `.agents/skills/${id}`);
  }
  for (const dir of ['lifecycle', 'agents', 'rules', 'templates']) assertSameTree(target, path.join('toolkit', dir));
  for (const rel of ['toolkit/mcp.json', 'toolkit/catalog.json', 'scripts/docs-check/docs-check.mjs']) {
    assert.equal(readRel(target, rel), readRel(ROOT, rel), `${rel} difere do pacote`);
  }
});

test('criterio 1: init escreve os adaptadores dos dois harnesses, os hooks e o advisorModel', () => {
  const target = installed();
  for (const h of ['.claude', '.opencode']) {
    for (const role of ['test-author', 'acceptance-verifier']) {
      const text = readRel(target, `${h}/agents/${role}.md`);
      assert.ok(text.includes('gerado pelo K Toolkit a partir de toolkit/; não edite à mão'), `${h}/agents/${role}.md sem o marcador`);
    }
  }
  assert.ok(existsRel(target, '.opencode/commands/k-task.md'), '.opencode/commands/k-task.md ausente');
  for (const rel of ['scripts/hooks/guard-shell.mjs', 'scripts/hooks/suggest-compact.cjs']) {
    assert.ok(existsRel(target, rel), `${rel} ausente`);
  }

  const settings = readConfig(target, '.claude/settings.json');
  assert.equal(settings.advisorModel, 'fable');
  assert.ok(settings.permissions.deny.includes(UNSAFE_DENY), 'a negação do Playwright não entrou');
  const hooks = JSON.stringify(settings.hooks ?? {});
  assert.ok(hooks.includes('guard-shell.mjs') && hooks.includes('suggest-compact.cjs'), `hooks não registrados: ${hooks}`);

  const mcp = readConfig(target, '.mcp.json');
  const declared = JSON.stringify(mcp.mcpServers);
  for (const p of pinned()) assert.ok(declared.includes(p), `.mcp.json sem ${p}`);

  const oc = readConfig(target, '.opencode/opencode.jsonc');
  assert.deepEqual(oc.instructions, ['toolkit/rules/security.md', 'toolkit/rules/verification.md']);
  for (const rule of ruleFiles()) assert.ok(existsRel(target, `toolkit/rules/${rule}`), rule);
  for (const p of pinned()) assert.ok(JSON.stringify(oc.mcp).includes(p), `opencode.jsonc sem ${p}`);
});

test('criterio 1: num projeto sem AGENTS.md nem CLAUDE.md, os dois nascem com o bloco gerenciado', () => {
  const target = installed();
  const agents = readRel(target, 'AGENTS.md');
  assert.ok(agents.startsWith(readRel(ROOT, 'toolkit/templates/AGENTS.md')), 'o AGENTS.md não nasce do template');
  assert.ok(agents.includes(MARK_BEGIN) && agents.includes(MARK_END), 'AGENTS.md sem o bloco');
  const policy = readRel(ROOT, 'AGENTS.md').split('### Ativação seletiva')[1]?.split('\n##')[0].trim();
  assert.ok(policy?.includes('k-task') && policy.includes('portões'), 'política ausente na raiz');
  const managed = agents.split(MARK_BEGIN)[1].split(MARK_END)[0];
  assert.ok(managed.includes(policy), 'o bloco gerenciado deve distribuir a mesma política da raiz');
  const claude = readRel(target, 'CLAUDE.md');
  assert.ok(claude.includes(MARK_BEGIN) && claude.includes(MARK_END), 'CLAUDE.md sem o bloco');
  assert.ok(claude.includes('@AGENTS.md'), 'CLAUDE.md sem @AGENTS.md');
  assert.deepEqual(claude.split('\n').filter(line => line.startsWith('@')), ['@AGENTS.md', '@toolkit/rules/security.md', '@toolkit/rules/verification.md']);
});

test('criterio 1: o init cria o esqueleto de docs/ que a k-task cita', () => {
  const target = installed();
  for (const rel of ['docs/README.md', 'docs/planned/README.md', 'docs/in-progress/README.md',
    'docs/implemented/README.md', 'docs/planned/backlog.md', 'docs/implemented/processo/feature-spec-template.md']) {
    assert.ok(existsRel(target, rel), `${rel} ausente`);
  }
});

test('criterio 1: o manifesto registra versão, pacote, harness e itens que conferem com o disco', () => {
  const target = installed();
  const m = readManifest(target);
  assert.equal(m.versao, 1);
  assert.deepEqual(m.pacote, { nome: '@schussler/k-toolkit', versao: readPkgJson(ROOT).version });
  assert.deepEqual([...m.harness].sort(), ['claude', 'opencode']);
  assert.ok(Array.isArray(m.stack) && Array.isArray(m.diretoriosCriados), 'stack ou diretoriosCriados ausente');
  assert.ok(m.itens.length > 0, 'manifesto sem itens');
  assertItemsConfirmed(target, m.itens, 'manifesto');
  const keys = m.itens.map((i) => JSON.stringify(i));
  assert.equal(new Set(keys).size, keys.length, 'item duplicado no manifesto');
  for (const tipo of ['arquivo', 'link', 'chave', 'bloco']) {
    assert.ok(m.itens.some((i) => i.tipo === tipo), `nenhum item do tipo ${tipo}`);
  }
  assert.ok(!existsRel(target, PENDING_REL), 'o diário ficou depois do init');
});

test('criterio 1: o alvo não recebe scripts/render, scripts/catalog nem toolkit/stack', () => {
  const target = installed();
  for (const rel of ['scripts/render', 'scripts/catalog', 'toolkit/stack', 'scripts/install']) {
    assert.ok(!presentRel(target, rel), `${rel} foi instalado no alvo`);
  }
});

test('criterio 1: --harness opencode não escreve .claude/ nem .mcp.json; --harness claude não escreve .opencode/', () => {
  const oc = makeProject();
  assertExit(k('init', oc, ['--harness', 'opencode', '--yes']), 0, 'init --harness opencode');
  assert.ok(existsRel(oc, '.opencode/opencode.jsonc'), 'o OpenCode não foi instalado');
  assert.ok(!presentRel(oc, '.claude') && !presentRel(oc, '.mcp.json'), 'escreveu arquivos do Claude');
  assert.deepEqual(readManifest(oc).harness, ['opencode']);

  const cl = makeProject();
  assertExit(k('init', cl, ['--harness', 'claude', '--yes']), 0, 'init --harness claude');
  assert.ok(existsRel(cl, '.claude/settings.json'), 'o Claude não foi instalado');
  assert.ok(!presentRel(cl, '.opencode'), 'escreveu arquivos do OpenCode');
  assert.deepEqual(readManifest(cl).harness, ['claude']);
});

test('criterio 1: --with <stack> instala a skill de toolkit/stack/<id> em .agents/skills/<id> com link no Claude', () => {
  const id = stackSkills()[0];
  const target = makeProject();
  assertExit(k('init', target, ['--with', id, '--yes']), 0, `init --with ${id}`);
  const src = path.join('toolkit', 'stack', id);
  for (const f of filesUnder(ROOT, src)) {
    const rel = path.join('.agents', 'skills', id, path.relative(src, f));
    assert.ok(existsRel(target, rel), `${rel} não foi instalado`);
    assert.equal(readRel(target, rel), readRel(ROOT, f), `${rel} difere de ${f}`);
  }
  linkResolvesTo(target, `.claude/skills/${id}`, `.agents/skills/${id}`);
  // O manifesto guarda as skills resolvidas, com as dependências (k-go traz k-go-test).
  assert.ok(readManifest(target).stack.includes(id), JSON.stringify(readManifest(target).stack));
});

test('criterio 1: sem --target, o alvo é o diretório atual', () => {
  const target = makeProject();
  const r = run(pkg, ['init', '--yes'], { env: env.env, cwd: target });
  assertExit(r, 0, 'init no diretório atual');
  assert.ok(existsRel(target, MANIFEST_REL), 'o init sem --target não instalou no diretório atual');
});
