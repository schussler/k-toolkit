// Critérios 2, 3 e 7 da fatia 3b de docs/in-progress/processo/k-toolkit-task.md: contrato neutro dos papéis em
// toolkit/agents/, render por harness (scripts/render/render.mjs), deriva acusada pelo `--check` e o portão
// "Adaptadores". O render só roda em cópias do repositório (helpers.mjs); o repositório real só é lido.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { evaluate } from '../../scripts/hooks/guard-shell.mjs';
import {
  ROLES, RENDERED_FILES, UNSAFE_TOOL, at, changedPaths, cleanupTemp, copyRepo, enabledCapabilities, frontmatter,
  readRaw, readRequired, runRender, snapshot, toolList,
} from './helpers.mjs';

after(cleanupTemp);

// Capacidade neutra → ferramentas, na ordem decidida em "Desvios técnicos decididos antes dos testes da 3b".
const CLAUDE_TOOLS = [
  ['ler', ['Read', 'Grep', 'Glob']],
  ['editar', ['Write', 'Edit']],
  ['shell', ['Bash']],
  ['web', ['WebFetch', 'WebSearch']],
];
const OPENCODE_PERMISSIONS = [['editar', 'edit'], ['shell', 'bash'], ['web', 'webfetch']];
const CLAUDE_EDIT_TOOLS = ['Write', 'Edit', 'MultiEdit', 'NotebookEdit'];
const STACK_TRACE = /^\s+at .+:\d+:\d+\)?$/m;

const contractOf = (role) => {
  const label = `toolkit/agents/${role}.md`;
  return frontmatter(readRequired(label), label);
};
const adapterOf = (rel) => frontmatter(readRequired(rel), rel);
const hasModelField = (raw) => /^\s*(model|modelo)\s*:/m.test(raw);

/** Edição à mão de um arquivo da cópia que muda o conteúdo sem quebrar o formato dele. */
function handEdit(root, rel) {
  const file = path.join(root, rel);
  const text = readFileSync(file, 'utf8');
  if (rel.endsWith('.md')) {
    writeFileSync(file, `${text}\nLinha acrescentada à mão.\n`);
  } else if (rel === '.claude/settings.json') {
    const s = JSON.parse(text);
    const deny = (s.permissions?.deny ?? []).filter((d) => !d.includes(UNSAFE_TOOL));
    writeFileSync(file, `${JSON.stringify({ ...s, permissions: { ...s.permissions, deny } }, null, 2)}\n`);
  } else {
    writeFileSync(file, text.replace(/\{/, '{\n  "editado-a-mao": true,'));
  }
}

// --- caminhos de exceção: deriva --------------------------------------------------------------------

test('criterio 3: controle — --check numa cópia intocada do repositório sai com 0 e não escreve', () => {
  const root = copyRepo();
  const before = snapshot(root);
  const r = runRender(root, ['--check']);
  assert.equal(r.status, 0, r.out);
  assert.deepEqual(changedPaths(before, snapshot(root)), [], '--check escreveu na árvore');
});

test('criterio 3: --check acusa um agent e o .mcp.json editados à mão, lista os dois, não lista o intocado e não escreve', () => {
  const root = copyRepo();
  assert.equal(runRender(root, ['--check']).status, 0, 'controle: a cópia intocada já devia passar no --check');
  handEdit(root, '.claude/agents/acceptance-verifier.md');
  handEdit(root, '.mcp.json');
  const edited = snapshot(root);

  const r = runRender(root, ['--check']);

  assert.notEqual(r.status, 0, 'o --check aceitou adaptador editado à mão');
  assert.equal(r.status === null, false, `o --check não terminou: ${r.error}`);
  assert.ok(r.out.includes('.claude/agents/acceptance-verifier.md'), `não lista o agent editado:\n${r.out}`);
  assert.ok(r.out.includes('.mcp.json'), `não lista o .mcp.json editado:\n${r.out}`);
  assert.ok(!r.out.includes('.claude/agents/test-author.md'), `lista um arquivo intocado:\n${r.out}`);
  assert.doesNotMatch(r.out, STACK_TRACE, `o --check quebrou em vez de recusar:\n${r.out}`);
  assert.deepEqual(changedPaths(edited, snapshot(root)), [], '--check escreveu na árvore (desfez a edição?)');
});

for (const rel of RENDERED_FILES) {
  test(`criterio 3: --check sai com ≠ 0 e lista ${rel} quando ele é editado à mão`, () => {
    const root = copyRepo();
    assert.ok(existsSync(path.join(root, rel)), `${rel} não existe no repositório`);
    handEdit(root, rel);
    const r = runRender(root, ['--check']);
    assert.notEqual(r.status, 0, `o --check aceitou ${rel} editado à mão`);
    assert.ok(r.out.includes(rel), `não lista ${rel}:\n${r.out}`);
    assert.doesNotMatch(r.out, STACK_TRACE, `o --check quebrou em vez de recusar:\n${r.out}`);
  });
}

test('criterio 3: contrato do papel editado sem rodar o render faz o --check acusar os dois adaptadores dele', () => {
  const root = copyRepo();
  const contract = path.join(root, 'toolkit', 'agents', 'test-author.md');
  assert.ok(existsSync(contract), 'toolkit/agents/test-author.md não existe');
  writeFileSync(contract, `${readFileSync(contract, 'utf8')}\nInstrução nova no contrato.\n`);
  const r = runRender(root, ['--check']);
  assert.notEqual(r.status, 0, 'o --check não viu o contrato mudado');
  assert.ok(r.out.includes('.claude/agents/test-author.md'), r.out);
  assert.ok(r.out.includes('.opencode/agents/test-author.md'), r.out);
  assert.doesNotMatch(r.out, STACK_TRACE, r.out);
});

test('criterio 3: edição do settings.json fora de permissions.deny não é deriva e o render a preserva', () => {
  const root = copyRepo();
  const file = path.join(root, '.claude', 'settings.json');
  // Edição no texto cru, sem reserializar: a spec não diz em que estilo o render escreve o arquivo.
  const rawBefore = readFileSync(file, 'utf8');
  const rawEdited = rawBefore.replace('"Bash(cat *)"', '"Bash(echo *)"');
  assert.notEqual(rawEdited, rawBefore, 'a entrada Bash(cat *) de allow não estava lá para ser trocada');
  writeFileSync(file, rawEdited);

  const check = runRender(root, ['--check']);
  assert.equal(check.status, 0, `o --check acusou chave que o render não escreve:\n${check.out}`);

  const original = JSON.parse(rawEdited);
  const edited = { ...original, 'chave-extra-de-teste': { valor: 1 } };
  writeFileSync(file, `${JSON.stringify(edited, null, 2)}\n`);
  const write = runRender(root);
  assert.equal(write.status, 0, write.out);

  const after = JSON.parse(readFileSync(file, 'utf8'));
  const withoutDeny = (s) => JSON.stringify({ ...s, permissions: { ...s.permissions, deny: undefined } });
  assert.equal(withoutDeny(after), withoutDeny(edited), 'o render mexeu fora de permissions.deny');
  assert.ok(after.permissions.deny.includes(`mcp__playwright__${UNSAFE_TOOL}`));
});

test('criterio 3: settings.json sem permissions.deny volta a ter a negação depois do render, com o resto igual', () => {
  const root = copyRepo();
  const file = path.join(root, '.claude', 'settings.json');
  const original = JSON.parse(readFileSync(file, 'utf8'));
  const stripped = { ...original, permissions: { ...original.permissions, deny: undefined } };
  writeFileSync(file, `${JSON.stringify(stripped, null, 2)}\n`);

  const r = runRender(root);

  assert.equal(r.status, 0, r.out);
  const after = JSON.parse(readFileSync(file, 'utf8'));
  assert.ok(after.permissions?.deny?.includes(`mcp__playwright__${UNSAFE_TOOL}`), 'negação não restaurada');
  assert.deepEqual(after.hooks, original.hooks);
  assert.deepEqual(after.permissions.allow, original.permissions.allow);
  for (const key of Object.keys(original).filter((k) => !['permissions', 'hooks'].includes(k))) {
    assert.deepEqual(after[key], original[key], `chave ${key} mudou`);
  }
});

// --- critério 3: render determinístico ----------------------------------------------------------------

test('criterio 3: o render sobre a cópia do repositório não muda nenhum byte da árvore nem escreve no HOME', () => {
  const root = copyRepo();
  const before = snapshot(root);
  const r = runRender(root);
  assert.equal(r.status, 0, r.out);
  for (const rel of RENDERED_FILES) assert.ok(existsSync(path.join(root, rel)), `${rel} não existe`);
  assert.deepEqual(changedPaths(before, snapshot(root)), [], 'o render mudou arquivos versionados');
  assert.deepEqual(readdirSync(r.home), [], 'o render escreveu no HOME');
});

test('criterio 3: o render rodado duas vezes, com fuso e locale diferentes, não muda nenhum byte', () => {
  const root = copyRepo();
  for (const rel of RENDERED_FILES.filter((f) => f !== '.claude/settings.json')) rmSync(path.join(root, rel), { force: true });

  const first = runRender(root, [], { TZ: 'UTC', LANG: 'pt_BR.UTF-8', LC_ALL: 'pt_BR.UTF-8' });
  assert.equal(first.status, 0, first.out);
  const once = snapshot(root);
  for (const rel of RENDERED_FILES) assert.ok(once.has(rel), `o render não escreveu ${rel}`);

  const second = runRender(root, [], { TZ: 'Pacific/Kiritimati', LANG: 'C', LC_ALL: 'C' });
  assert.equal(second.status, 0, second.out);
  assert.deepEqual(changedPaths(once, snapshot(root)), []);
});

// --- critério 2: adaptadores iguais ao render ---------------------------------------------------------

test('criterio 2: os quatro adaptadores apagados da cópia voltam do render iguais, byte a byte, aos versionados', () => {
  const root = copyRepo();
  const adapters = RENDERED_FILES.filter((f) => f.endsWith('.md'));
  for (const rel of adapters) {
    assert.ok(existsSync(at(rel)), `${rel} não existe no repositório`);
    rmSync(path.join(root, rel));
  }
  const r = runRender(root);
  assert.equal(r.status, 0, r.out);
  for (const rel of adapters) {
    assert.ok(existsSync(path.join(root, rel)), `o render não escreveu ${rel}`);
    assert.equal(readRaw(root, rel), readFileSync(at(rel), 'utf8'), `${rel} difere da saída do render`);
  }
});

// A spec 5 (k-toolkit-migracao.md) leva toolkit/agents/ a 15 papéis; o conjunto exato é conferido em
// agents.test.mjs, e aqui ficam só os dois papéis do lifecycle.
test('criterio 2: toolkit/agents/ traz os dois papéis, cada um com name, description e capacidades', () => {
  const dir = at('toolkit', 'agents');
  assert.ok(existsSync(dir), 'toolkit/agents/ não existe');
  const roles = readdirSync(dir).filter((f) => f.endsWith('.md') && f !== 'README.md').map((f) => f.replace(/\.md$/, ''));
  for (const role of ROLES) assert.ok(roles.includes(role), `toolkit/agents/ sem ${role}`);
  for (const role of ROLES) {
    const { data, body } = contractOf(role);
    assert.equal(data.name, role);
    assert.ok(typeof data.description === 'string' && data.description.length > 0, `${role} sem description`);
    const caps = enabledCapabilities(data.capacidades, role);
    const unknown = [...caps].filter((c) => !['ler', 'editar', 'shell', 'web'].includes(c));
    assert.deepEqual(unknown, [], `${role}: capacidade fora de ler, editar, shell, web`);
    assert.ok(body.trim().length > 0, `${role} sem corpo de instruções`);
  }
});

test('criterio 2: nenhum contrato nem adaptador dos dois papéis tem campo de modelo', () => {
  const files = [...ROLES.map((r) => `toolkit/agents/${r}.md`), ...RENDERED_FILES.filter((f) => f.endsWith('.md'))];
  const withModel = files.filter((rel) => hasModelField(frontmatter(readRequired(rel), rel).raw));
  assert.deepEqual(withModel, []);
});

test('criterio 2: o acceptance-verifier não tem capacidade de edição no contrato, no Claude nem no OpenCode', () => {
  const role = 'acceptance-verifier';
  assert.equal(enabledCapabilities(contractOf(role).data.capacidades, role).has('editar'), false, 'contrato com editar');
  const claudeTools = toolList(adapterOf(`.claude/agents/${role}.md`).data.tools);
  assert.ok(claudeTools.length > 0, 'adaptador do Claude sem tools');
  assert.deepEqual(claudeTools.filter((t) => CLAUDE_EDIT_TOOLS.includes(t)), []);
  assert.equal(adapterOf(`.opencode/agents/${role}.md`).data.permission?.edit, 'deny');
});

for (const role of ROLES) {
  test(`criterio 2: ${role} no Claude tem name, description, corpo do contrato e tools derivado das capacidades`, () => {
    const contract = contractOf(role);
    const adapter = adapterOf(`.claude/agents/${role}.md`);
    const caps = enabledCapabilities(contract.data.capacidades, role);
    const expected = CLAUDE_TOOLS.filter(([cap]) => caps.has(cap)).flatMap(([, tools]) => tools);
    assert.equal(adapter.data.name, role);
    assert.equal(adapter.data.description, contract.data.description);
    assert.deepEqual(toolList(adapter.data.tools), expected);
    assert.ok(adapter.body.includes(contract.body.trim()), 'o corpo do contrato não está no adaptador do Claude');
  });

  test(`criterio 2: ${role} no OpenCode é subagent com description, corpo do contrato e permissões das capacidades`, () => {
    const contract = contractOf(role);
    const adapter = adapterOf(`.opencode/agents/${role}.md`);
    const caps = enabledCapabilities(contract.data.capacidades, role);
    assert.equal(adapter.data.mode, 'subagent');
    assert.equal(adapter.data.description, contract.data.description);
    for (const [cap, perm] of OPENCODE_PERMISSIONS) {
      assert.equal(adapter.data.permission?.[perm], caps.has(cap) ? 'allow' : 'deny', `permission.${perm}`);
    }
    assert.ok(adapter.body.includes(contract.body.trim()), 'o corpo do contrato não está no adaptador do OpenCode');
  });
}

// --- critério 7: portão "Adaptadores" ------------------------------------------------------------------

test('criterio 7: a tabela de portões do AGENTS.md tem "Adaptadores" com render --check, na iteração', () => {
  const rows = readRequired('AGENTS.md').split('\n').filter((l) => l.startsWith('|'));
  const row = rows.find((l) => l.split('|')[1]?.trim() === 'Adaptadores');
  assert.ok(row, 'AGENTS.md sem a linha Adaptadores na tabela de portões');
  assert.match(row, /`node scripts\/render\/render\.mjs --check`/);
  assert.match(row, /na iteração/);
});

test('criterio 7: o guard-shell trata o render --check como portão (com pipe bloqueia, redirecionado passa)', () => {
  assert.equal(evaluate('node scripts/render/render.mjs --check | tail')?.id, 'verification-pipe');
  assert.equal(evaluate('node scripts/render/render.mjs --check 2>&1 | head -5')?.id, 'verification-pipe');
  const safe = 'node scripts/render/render.mjs --check > "$TMPDIR/a.log" 2>&1; echo "EXIT: $?"; tail -20 "$TMPDIR/a.log"';
  assert.equal(evaluate(safe), null);
});
