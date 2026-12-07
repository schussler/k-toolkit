// Casos de borda decididos na implementação da fatia 3b (docs/in-progress/processo/k-toolkit-task.md, seção
// "Desvios técnicos da implementação da 3b"): o render preserva as negações da pessoa e recusa fonte inválida
// sem escrever nada. Escritos depois do código e provados por mutação.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { changedPaths, cleanupTemp, copyRepo, runRender, snapshot } from './helpers.mjs';

after(cleanupTemp);

const STACK_TRACE = /^\s+at .+:\d+:\d+\)?$/m;

function assertRefusedWithoutWriting(root, pattern) {
  const before = snapshot(root);
  for (const args of [[], ['--check']]) {
    const r = runRender(root, args);
    assert.notEqual(r.status, 0, `o render ${args.join(' ')} aceitou a fonte inválida`);
    assert.match(r.out, pattern);
    assert.doesNotMatch(r.out, STACK_TRACE, r.out);
  }
  assert.deepEqual(changedPaths(before, snapshot(root)), [], 'o render escreveu com a fonte inválida');
}

test('render preserva as negações que a pessoa acrescentou ao permissions.deny', () => {
  const root = copyRepo();
  const file = path.join(root, '.claude', 'settings.json');
  const s = JSON.parse(readFileSync(file, 'utf8'));
  writeFileSync(file, `${JSON.stringify({ ...s, permissions: { ...s.permissions, deny: ['Bash(curl *)'] } }, null, 2)}\n`);

  assert.notEqual(runRender(root, ['--check']).status, 0, 'a negação do toolkit faltando não foi acusada');
  const r = runRender(root);

  assert.equal(r.status, 0, r.out);
  const deny = JSON.parse(readFileSync(file, 'utf8')).permissions.deny;
  assert.ok(deny.includes('Bash(curl *)'), 'o render apagou a negação da pessoa');
  assert.ok(deny.includes('mcp__playwright__browser_run_code_unsafe'));
  assert.equal(runRender(root, ['--check']).status, 0, 'o --check acusou a negação da pessoa como deriva');
});

test('render recusa versão de MCP que não é exata, sem escrever', () => {
  const root = copyRepo();
  const file = path.join(root, 'toolkit', 'mcp.json');
  writeFileSync(file, readFileSync(file, 'utf8').replace('"0.0.86"', '"latest"'));
  assertRefusedWithoutWriting(root, /playwright.*não é exata/);
});

test('render recusa contrato de papel com campo de modelo, sem escrever', () => {
  const root = copyRepo();
  const file = path.join(root, 'toolkit', 'agents', 'test-author.md');
  writeFileSync(file, readFileSync(file, 'utf8').replace('\ncapacidades:', '\nmodel: sonnet\ncapacidades:'));
  assertRefusedWithoutWriting(root, /campo model fora do contrato/);
});

test('render recusa capacidade desconhecida no contrato, sem escrever', () => {
  const root = copyRepo();
  const file = path.join(root, 'toolkit', 'agents', 'acceptance-verifier.md');
  writeFileSync(file, readFileSync(file, 'utf8').replace('  web: false', '  web: false\n  rede: true'));
  assertRefusedWithoutWriting(root, /capacidade rede fora de/);
});

// --- achados da revisão da spec 3 -------------------------------------------------------------------

function editFile(root, rel, edit) {
  const file = path.join(root, rel);
  writeFileSync(file, edit(readFileSync(file, 'utf8')));
}

test('render recusa chave desconhecida num servidor de toolkit/mcp.json (um "argz" não apaga o --headless)', () => {
  const root = copyRepo();
  editFile(root, 'toolkit/mcp.json', (t) => t.replace('"args": ["--isolated", "--headless"]', '"argz": ["--isolated", "--headless"]'));
  assertRefusedWithoutWriting(root, /chave argz fora de/);
});

test('render recusa negação com o prefixo mcp__ em toolkit/mcp.json', () => {
  const root = copyRepo();
  editFile(root, 'toolkit/mcp.json', (t) => t.replace('"browser_run_code_unsafe"', '"mcp__playwright__browser_run_code_unsafe"'));
  assertRefusedWithoutWriting(root, /sem prefixo mcp__/);
});

test('render recusa permissions do settings.json que não é objeto, sem escrever', () => {
  const root = copyRepo();
  editFile(root, '.claude/settings.json', (t) => JSON.stringify({ ...JSON.parse(t), permissions: 'abc' }, null, 2));
  assertRefusedWithoutWriting(root, /permissions não é um objeto/);
});

test('render recusa chave repetida no contrato do papel', () => {
  const root = copyRepo();
  editFile(root, 'toolkit/agents/acceptance-verifier.md', (t) => t.replace('  editar: false', '  editar: true\n  editar: false'));
  assertRefusedWithoutWriting(root, /chave editar repetida/);
});

test('erro de disco sai com 2, sem stack trace e sem escrever', () => {
  const root = copyRepo();
  mkdirSync(path.join(root, 'toolkit', 'agents', 'pasta.md'));
  assertRefusedWithoutWriting(root, /EISDIR/);
});

test('--check acusa agent gerado cujo papel saiu de toolkit/agents/, e o render o remove sem tocar agent feito à mão', () => {
  const root = copyRepo();
  const contract = path.join(root, 'toolkit', 'agents', 'test-author.md');
  writeFileSync(path.join(root, 'toolkit', 'agents', 'test-writer.md'),
    readFileSync(contract, 'utf8').replace('name: test-author', 'name: test-writer'));
  rmSync(contract);
  // O agent feito à mão é criado aqui: a spec 5 (k-toolkit-migracao.md) passa os agents versionados a gerados.
  const handMade = path.join(root, '.claude', 'agents', 'agent-do-projeto.md');
  writeFileSync(handMade, '---\nname: agent-do-projeto\ndescription: feito à mão no projeto\n---\nCorpo do projeto.\n');
  const handMadeBefore = readFileSync(handMade, 'utf8');

  const check = runRender(root, ['--check']);
  assert.equal(check.status, 1, check.out);
  for (const rel of ['.claude/agents/test-author.md', '.opencode/agents/test-author.md']) {
    assert.ok(check.out.includes(rel), `órfão ${rel} não acusado:\n${check.out}`);
  }
  assert.ok(!check.out.includes('agent-do-projeto'), `acusou agent feito à mão:\n${check.out}`);

  const r = runRender(root);
  assert.equal(r.status, 0, r.out);
  assert.ok(!existsSync(path.join(root, '.claude', 'agents', 'test-author.md')), 'órfão do Claude ficou');
  assert.ok(!existsSync(path.join(root, '.opencode', 'agents', 'test-author.md')), 'órfão do OpenCode ficou');
  assert.ok(existsSync(path.join(root, '.claude', 'agents', 'test-writer.md')));
  assert.equal(readFileSync(handMade, 'utf8'), handMadeBefore, 'agent feito à mão mudou');
  assert.equal(runRender(root, ['--check']).status, 0);
});

test('description com indicador de YAML sai entre aspas e volta igual', () => {
  const root = copyRepo();
  const desc = '? papel: escreve testes #1 a partir da spec:';
  editFile(root, 'toolkit/agents/test-author.md', (t) => t.replace(/^description: .*$/m, `description: ${JSON.stringify(desc)}`));
  const r = runRender(root);
  assert.equal(r.status, 0, r.out);
  for (const rel of ['.claude/agents/test-author.md', '.opencode/agents/test-author.md']) {
    const line = readFileSync(path.join(root, rel), 'utf8').match(/^description: (.*)$/m)[1];
    assert.equal(JSON.parse(line), desc, `${rel}: description não está entre aspas duplas`);
  }
});

// Bordas do campo `mcp` decididas na implementação da 5a (docs/in-progress/processo/k-toolkit-migracao.md):
// escritas depois do código e provadas por mutação.
for (const [label, value, pattern] of [
  ['vazio (vira mapa)', '', /mcp não é texto/],
  ['com servidor vazio', 'context7,', /mcp com servidor vazio/],
  ['com servidor repetido', 'context7, context7', /mcp com servidor repetido: context7/],
]) {
  test(`render recusa mcp ${label} no contrato, sem escrever`, () => {
    const root = copyRepo();
    const file = path.join(root, 'toolkit', 'agents', 'test-author.md');
    writeFileSync(file, readFileSync(file, 'utf8').replace('\ncapacidades:', `\nmcp:${value ? ` ${value}` : ''}\ncapacidades:`));
    assertRefusedWithoutWriting(root, pattern);
  });
}
