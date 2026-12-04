// Tests for harness-contract (fatia 1: critérios 1–9). Run: node --test scripts/harness/harness-contract.test.mjs
// Written from the spec alone (docs/implemented/processo/harness-mult-runtime-atualizavel.md). The script is
// exercised only through `check [--root <dir>]` on throwaway roots. Refusals come first.

import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'harness-contract.mjs');
const CORE = 'harness/core/contract.json';
const ADAPTER = (n) => `harness/adapters/${n}.json`;

const roots = [];
after(() => {
  for (const r of roots) rmSync(r, { recursive: true, force: true });
});

// A missing script makes node exit 1, which would pass every "exits 1" test by accident; a stack trace is an
// uncaught exception, which also exits 1 and looks like a refusal.
function run(args, { cwd, script = SCRIPT } = {}) {
  assert.ok(existsSync(script), 'o script não existe: ' + script);
  const r = spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', cwd, timeout: 20000 });
  assert.doesNotMatch(r.stderr, /^\s+at .+:\d+:\d+\)?$/m, 'o script quebrou em vez de responder:\n' + r.stderr);
  return { status: r.status, stdout: r.stdout, stderr: r.stderr, out: r.stdout + r.stderr };
}
const check = (root) => run(['check', '--root', root]);

// --- fixtures ----------------------------------------------------------------------

const baseCore = () => ({
  contractVersion: 1,
  roles: [
    { id: 'triage', title: 'Triagem & PM', mutatesCode: false },
    { id: 'plan', title: 'Plano Técnico', mutatesCode: false },
    { id: 'builder', title: 'Builder / Dev', mutatesCode: true },
    { id: 'reviewer', title: 'Reviewer / QA', mutatesCode: false },
    { id: 'ops', title: 'Ops & Monitoramento', mutatesCode: false },
  ],
  artifacts: [
    ['classification', 'triage'], ['plan', 'plan'], ['diff', 'builder'], ['gate-results', 'builder'],
    ['review-verdict', 'reviewer'], ['delivery-report', 'builder'], ['ops-findings', 'ops'],
  ].map(([id, producedBy]) => ({ id, producedBy, fields: ['campo-a'] })),
  approvals: [
    ['plan-acceptance', 'builder'], ['scope-change', 'builder'], ['graduation', 'reviewer'],
    ['pull-request', 'reviewer'], ['production-action', 'ops'],
  ].map(([id, before]) => ({ id, before, resumeOn: 'explicit-human-response' })),
  invariants: [
    'isolated-branch', 'no-main-push', 'fix-cycle-limit', 'gates-from-repo', 'reviewer-read-only',
    'ops-read-only', 'no-implicit-release', 'no-local-session-channels', 'no-secrets-in-artifacts',
  ].map((id) => ({ id, text: 'Texto do invariante ' + id })),
  limits: { maxFixCycles: 3, onExceeded: 'stop-and-report' },
  gates: { source: 'CLAUDE.md', discovery: 'repository' },
});

const PROFILE = {
  claude: { name: 'claude-code', file: 'CLAUDE.md', entry: '.claude/commands/k0d3r-task.md', routing: '.claude/model-routing.json' },
  codex: { name: 'codex', file: 'AGENTS.md', entry: '.agents/skills/k0d3r-task/SKILL.md', routing: '.codex/config.toml' },
};

const evText = (adapter, group, id) => 'Texto de evidencia ' + adapter + ' ' + group + ' ' + id;

function baseAdapter(name, core) {
  const p = PROFILE[name];
  const group = (g, extra = {}) =>
    Object.fromEntries(core[g].map((x) => [x.id, { ...extra, evidence: { file: p.file, text: evText(name, g, x.id) } }]));
  return {
    adapter: name,
    runtime: { name: p.name, kind: 'local', crossSessionMessaging: false },
    contractVersion: 1,
    entry: { invocation: '/k0d3r-task', file: p.entry },
    pause: { mechanism: 'pausa e aguarda resposta humana', resumeOn: 'explicit-human-response' },
    limits: { maxFixCycles: 3 },
    routing: { source: p.routing },
    coverage: {
      roles: group('roles', { realizedAs: 'stage' }),
      artifacts: group('artifacts'),
      approvals: group('approvals'),
      invariants: group('invariants'),
    },
  };
}

// mutate(core, {claude, codex}) edits the objects before they are written; files = extra repo files;
// raw = verbatim content written over a path (unreadable JSON); omit = paths removed afterwards.
function fixture({ mutate, files = {}, raw = {}, omit = [] } = {}) {
  const core = baseCore();
  const adapters = { claude: baseAdapter('claude', core), codex: baseAdapter('codex', core) };
  mutate?.(core, adapters);
  const root = mkdtempSync(path.join(tmpdir(), 'harness-'));
  roots.push(root);
  const put = (rel, content) => {
    mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    writeFileSync(path.join(root, rel), content);
  };
  const evidence = {};
  for (const [n, a] of Object.entries(adapters)) {
    const lines = [];
    for (const g of Object.values(a.coverage)) for (const c of Object.values(g)) if (c.evidence) lines.push(c.evidence.text);
    evidence[PROFILE[n].file] = (evidence[PROFILE[n].file] ?? '') + lines.join('\n') + '\n';
    put(PROFILE[n].entry, '# entrada\n');
  }
  for (const [f, c] of Object.entries(evidence)) put(f, c);
  put(CORE, JSON.stringify(core, null, 2));
  for (const [n, a] of Object.entries(adapters)) put(ADAPTER(n), JSON.stringify(a, null, 2));
  for (const [f, c] of Object.entries(files)) put(f, c);
  for (const [f, c] of Object.entries(raw)) put(f, c);
  for (const f of omit) rmSync(path.join(root, f), { force: true });
  return root;
}

// Asserts a refusal (exit 1, not a crash) and that one single line carries every needle.
function refuses(root, ...needles) {
  const r = check(root);
  assert.equal(r.status, 1, 'esperava saída 1, veio ' + r.status + '\n' + r.out);
  const line = r.out.split('\n').find((l) => needles.every((n) => l.includes(n)));
  assert.ok(line, 'nenhuma linha traz ' + JSON.stringify(needles) + ':\n' + r.out);
  return r;
}
const accepts = (root) => {
  const r = check(root);
  assert.equal(r.status, 0, 'esperava saída 0, veio ' + r.status + '\n' + r.out);
  return r;
};

function snapshot(root) {
  const out = {};
  const walk = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) { out[path.relative(root, p) + '/'] = 'dir'; walk(p); }
      else out[path.relative(root, p)] = readFileSync(p, 'utf8') + '@' + statSync(p).mtimeMs;
    }
  };
  walk(root);
  return out;
}

// fixture() writes the evidence file from the manifest it was given, so a test that mutates an evidence text
// inside `mutate` ends up with a file that contains it. This edits a manifest after the files exist.
function editManifest(root, name, fn) {
  const f = path.join(root, ADAPTER(name));
  const m = JSON.parse(readFileSync(f, 'utf8'));
  fn(m);
  writeFileSync(f, JSON.stringify(m, null, 2));
}

// --- critério 9 / uso (códigos 1 e 2 se distinguem) -----------------------------------

test('c9: sem subcomando sai 2', () => {
  const r = run([]);
  assert.equal(r.status, 2, r.out);
  assert.ok(r.out.trim().length > 0);
});

test('c9: subcomando desconhecido sai 2', () => {
  assert.equal(run(['frobnicate', '--root', fixture()]).status, 2);
});

test('c9: --root sem valor sai 2', () => {
  assert.equal(run(['check', '--root']).status, 2);
});

test('c9: --root para diretório inexistente sai 2 (e não 1)', () => {
  const r = run(['check', '--root', path.join(tmpdir(), 'nao-existe-harness-xyz')]);
  assert.equal(r.status, 2, r.out);
});

test('c9: violação sai 1, não 2', () => {
  assert.equal(check(fixture({ omit: [CORE] })).status, 1);
});

test('c9: check não escreve nada na raiz (sucesso)', () => {
  const root = fixture();
  const before = snapshot(root);
  accepts(root);
  assert.deepEqual(snapshot(root), before);
});

test('c9: check não escreve nada na raiz (violação)', () => {
  const root = fixture({ mutate: (c) => { c.limits.maxFixCycles = 9; } });
  const before = snapshot(root);
  assert.equal(check(root).status, 1);
  assert.deepEqual(snapshot(root), before);
});

test('c9: sem --root a raiz é a do repositório que contém o script', () => {
  const root = fixture();
  const dir = path.join(root, 'scripts/harness');
  mkdirSync(dir, { recursive: true });
  const copy = path.join(dir, 'harness-contract.mjs');
  copyFileSync(SCRIPT, copy);
  const elsewhere = mkdtempSync(path.join(tmpdir(), 'harness-cwd-'));
  roots.push(elsewhere);
  const ok = run(['check'], { cwd: elsewhere, script: copy });
  assert.equal(ok.status, 0, ok.out);
  rmSync(path.join(root, CORE));
  assert.equal(run(['check'], { cwd: elsewhere, script: copy }).status, 1);
});

// --- critério 6: adapter obrigatório ausente -----------------------------------------

test('c6: sem o adapter codex sai 1 nomeando codex', () => {
  refuses(fixture({ omit: [ADAPTER('codex')] }), 'codex');
});

test('c6: sem o adapter claude sai 1 nomeando claude', () => {
  refuses(fixture({ omit: [ADAPTER('claude')] }), 'claude');
});

test('c6: sem os dois adapters, ambos são listados', () => {
  const r = check(fixture({ omit: [ADAPTER('claude'), ADAPTER('codex')] }));
  assert.equal(r.status, 1);
  assert.match(r.out, /claude/);
  assert.match(r.out, /codex/);
});

// --- critério 2: core inválido -------------------------------------------------------

test('c2: core ausente sai 1 nomeando o arquivo', () => {
  refuses(fixture({ omit: [CORE] }), 'contract.json');
});

test('c2: JSON ilegível no core sai 1 nomeando o arquivo', () => {
  refuses(fixture({ raw: { [CORE]: '{ "contractVersion": 1, ' } }), 'contract.json');
});

test('c2: JSON ilegível em adapter sai 1 nomeando o adapter', () => {
  refuses(fixture({ raw: { [ADAPTER('codex')]: '{ nao é json' } }), 'codex');
});

test('c2: papel faltando', () => {
  refuses(fixture({ mutate: (c) => { c.roles = c.roles.filter((r) => r.id !== 'ops'); } }), 'contract.json', 'ops');
});

test('c2: papel extra', () => {
  refuses(fixture({ mutate: (c) => { c.roles.push({ id: 'intruso', title: 'X', mutatesCode: false }); } }), 'contract.json', 'intruso');
});

test('c2: papel repetido', () => {
  refuses(fixture({ mutate: (c) => { c.roles.push({ id: 'plan', title: 'Outra', mutatesCode: false }); } }), 'contract.json', 'plan');
});

test('c2: artefato com producedBy desconhecido', () => {
  refuses(fixture({ mutate: (c) => { c.artifacts.find((a) => a.id === 'diff').producedBy = 'fantasma'; } }), 'contract.json', 'diff');
});

test('c2: aprovação com before desconhecido', () => {
  refuses(fixture({ mutate: (c) => { c.approvals.find((a) => a.id === 'graduation').before = 'fantasma'; } }), 'contract.json', 'graduation');
});

test('c2: aprovação com resumeOn diferente de explicit-human-response', () => {
  refuses(fixture({ mutate: (c) => { c.approvals.find((a) => a.id === 'pull-request').resumeOn = 'timeout'; } }), 'contract.json', 'pull-request');
});

for (const v of [2, 4, 0]) {
  test('c2: maxFixCycles ' + v + ' no core sai 1', () => {
    refuses(fixture({ mutate: (c) => { c.limits.maxFixCycles = v; } }), 'contract.json', 'maxFixCycles');
  });
}

test('c2: contractVersion ausente no core', () => {
  refuses(fixture({ mutate: (c) => { delete c.contractVersion; } }), 'contract.json', 'contractVersion');
});

test('c2: todas as violações são listadas, não só a primeira', () => {
  const r = check(fixture({
    mutate: (c) => { c.limits.maxFixCycles = 5; c.roles = c.roles.filter((x) => x.id !== 'ops'); delete c.contractVersion; },
  }));
  assert.equal(r.status, 1);
  assert.match(r.out, /maxFixCycles/);
  assert.match(r.out, /\bops\b/);
  assert.match(r.out, /contractVersion/);
});

// --- critério 3: cobertura do adapter ------------------------------------------------

const GROUPS = [['roles', 'builder'], ['artifacts', 'diff'], ['approvals', 'scope-change'], ['invariants', 'no-main-push']];

for (const [group, id] of GROUPS) {
  test('c3: adapter sem ' + group + '.' + id + ' nomeia adapter e id', () => {
    refuses(fixture({ mutate: (c, a) => { delete a.codex.coverage[group][id]; } }), 'codex', id);
  });
  test('c3: adapter com ' + group + ' a mais nomeia adapter e id', () => {
    refuses(fixture({
      mutate: (c, a) => { a.claude.coverage[group].fantasma = structuredClone(a.claude.coverage[group][id]); },
    }), 'claude', 'fantasma');
  });
}

// --- critério 4: evidência -----------------------------------------------------------

test('c4: evidência com arquivo inexistente nomeia adapter, id e arquivo', () => {
  refuses(fixture({
    mutate: (c, a) => { a.codex.coverage.invariants['no-main-push'].evidence.file = 'docs/nao-existe.md'; },
  }), 'codex', 'no-main-push', 'docs/nao-existe.md');
});

test('c4: evidência com texto ausente do arquivo nomeia adapter, id e arquivo', () => {
  const root = fixture();
  editManifest(root, 'claude', (m) => { m.coverage.approvals.graduation.evidence.text = 'frase que o arquivo nao tem'; });
  refuses(root, 'claude', 'graduation', 'CLAUDE.md');
});

test('c4: comparação sensível a maiúsculas', () => {
  const root = fixture();
  const m = JSON.parse(readFileSync(path.join(root, ADAPTER('claude')), 'utf8'));
  m.coverage.roles.ops.evidence.text = evText('claude', 'roles', 'ops').toUpperCase();
  writeFileSync(path.join(root, ADAPTER('claude')), JSON.stringify(m));
  refuses(root, 'claude', 'ops');
});

test('c4: entry.file inexistente sai 1 nomeando adapter e arquivo', () => {
  refuses(fixture({ omit: [PROFILE.codex.entry] }), 'codex', PROFILE.codex.entry);
});

test('c4: quebras de linha e recuos diferentes entre text e arquivo não causam falha', () => {
  const root = fixture();
  editManifest(root, 'claude', (m) => {
    m.coverage.roles.ops.evidence.text = 'primeira   linha\n\t segunda linha';
    m.coverage.roles.plan.evidence.text = 'um dois três';
  });
  const f = path.join(root, 'CLAUDE.md');
  const kept = readFileSync(f, 'utf8').split('\n').filter((l) => !l.includes(evText('claude', 'roles', 'ops')) && !l.includes(evText('claude', 'roles', 'plan')));
  writeFileSync(f, kept.join('\n') + '\nprimeira\r\n    linha segunda\n\n   linha\num\tdois\n  três\n');
  accepts(root);
});

test('c4: palavras coladas no arquivo (sem espaço) não casam com texto separado', () => {
  const root = fixture();
  editManifest(root, 'claude', (m) => { m.coverage.roles.ops.evidence.text = 'alfa beta'; });
  const f = path.join(root, 'CLAUDE.md');
  const kept = readFileSync(f, 'utf8').split('\n').filter((l) => !l.includes(evText('claude', 'roles', 'ops')));
  writeFileSync(f, kept.join('\n') + '\nalfabeta\n');
  refuses(root, 'claude', 'ops');
});

// --- critério 5: adapter não relaxa o core -------------------------------------------

test('c5: maxFixCycles do adapter maior que o do core', () => {
  refuses(fixture({ mutate: (c, a) => { a.codex.limits.maxFixCycles = 4; } }), 'codex', 'maxFixCycles');
});

test('c5: pause.resumeOn diferente de explicit-human-response', () => {
  refuses(fixture({ mutate: (c, a) => { a.claude.pause.resumeOn = 'timeout'; } }), 'claude', 'resumeOn');
});

test('c5: crossSessionMessaging verdadeiro', () => {
  refuses(fixture({ mutate: (c, a) => { a.codex.runtime.crossSessionMessaging = true; } }), 'codex', 'crossSessionMessaging');
});

test('c5: contractVersion do adapter diferente do core', () => {
  refuses(fixture({ mutate: (c, a) => { a.claude.contractVersion = 2; } }), 'claude', 'contractVersion');
});

test('c5: contractVersion do core diferente do dos adapters', () => {
  const r = check(fixture({ mutate: (c) => { c.contractVersion = 2; } }));
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /contractVersion/);
});

test('c5: maxFixCycles menor ou igual é aceito', () => {
  accepts(fixture({ mutate: (c, a) => { a.claude.limits.maxFixCycles = 2; a.codex.limits.maxFixCycles = 3; } }));
});

// --- critério 7: isolamento de provedor ---------------------------------------------

// pause.mechanism is free text that no evidence depends on, so only the isolation rule can refuse it.
const cite = (adapter, text) => fixture({
  mutate: (c, a) => { a[adapter].pause.mechanism = text; },
});

test('c7: manifesto codex que cita .claude/ sai 1', () => {
  refuses(cite('codex', 'ver .claude/rules'), 'codex');
});

for (const alias of ['fable', 'opus', 'sonnet', 'haiku']) {
  test('c7: manifesto codex que cita o alias ' + alias + ' sai 1', () => {
    refuses(cite('codex', 'usar ' + alias + ' para tudo'), 'codex');
  });
}

test('c7: alias Claude em outro campo do manifesto codex também sai 1', () => {
  refuses(fixture({ mutate: (c, a) => { a.codex.routing.profile = 'sonnet'; } }), 'codex');
});

test('c7: alias que é só parte de outra palavra não é violação', () => {
  accepts(cite('codex', 'fabled opuscule sonnets haikus'));
});

test('c7: manifesto claude que cita .codex/ sai 1', () => {
  refuses(cite('claude', 'ver .codex/config'), 'claude');
});

test('c7: manifesto claude que cita .agents/ sai 1', () => {
  refuses(cite('claude', 'ver .agents/skills'), 'claude');
});

test('c7: codex pode citar .agents/ e .codex/, claude pode citar .claude/', () => {
  accepts(fixture());
});

// --- critério 8: segredos ------------------------------------------------------------

for (const key of ['token', 'secret', 'password', 'apiKey', 'TOKEN', 'Password', 'APIKEY', 'ApiKey']) {
  test('c8: chave ' + key + ' num adapter sai 1', () => {
    refuses(fixture({ mutate: (c, a) => { a.codex.pause[key] = 'x'; } }), 'codex');
  });
}

test('c8: chave secreta aninhada no core sai 1 nomeando o core', () => {
  refuses(fixture({ mutate: (c) => { c.gates.secret = 'x'; } }), 'contract.json');
});

test('c8: chave secreta dentro de um item de lista no core', () => {
  refuses(fixture({ mutate: (c) => { c.invariants[0].password = 'x'; } }), 'contract.json');
});

for (const value of ['sk-abc123', 'ghp_abc123', 'xoxb-123-456', '-----BEGIN PRIVATE KEY-----', 'antes -----BEGIN CERT']) {
  test('c8: valor ' + value + ' num adapter sai 1', () => {
    refuses(fixture({ mutate: (c, a) => { a.claude.pause.mechanism = value; } }), 'claude');
  });
  test('c8: valor ' + value + ' no core sai 1', () => {
    refuses(fixture({ mutate: (c) => { c.invariants[1].text = value; } }), 'contract.json');
  });
}

test('c8: sk- no meio de uma palavra não é segredo (só prefixo conta)', () => {
  accepts(fixture({ mutate: (c, a) => { a.claude.pause.mechanism = 'pausa no task-flow e ask-me'; } }));
});

// --- critério 1 ----------------------------------------------------------------------

test('c1: core e dois adapters válidos saem 0 com resumo na saída padrão', () => {
  const r = accepts(fixture());
  assert.ok(r.stdout.trim().length > 0, 'esperava uma linha de resumo em stdout');
});

test('c1: realizedAs subagent é aceito', () => {
  accepts(fixture({ mutate: (c, a) => { a.claude.coverage.roles.reviewer.realizedAs = 'subagent'; } }));
});

// --- casos de borda decididos na implementação (lacunas da spec, ver "Lacunas" no `check`) ----------

test('borda: runtime.kind diferente de local sai 1', () => {
  refuses(fixture({ mutate: (c, a) => { a.codex.runtime.kind = 'openbot'; } }), 'codex', 'runtime.kind');
});

test('borda: realizedAs fora de stage/subagent sai 1', () => {
  refuses(fixture({ mutate: (c, a) => { a.claude.coverage.roles.ops.realizedAs = 'persistent-bot'; } }), 'claude', 'realizedAs');
});

test('borda: contractVersion ausente no adapter sai 1', () => {
  refuses(fixture({ mutate: (c, a) => { delete a.codex.contractVersion; } }), 'codex', 'contractVersion');
});

test('borda: alias Claude é recusado sem diferenciar maiúsculas no manifesto codex', () => {
  refuses(fixture({ mutate: (c, a) => { a.codex.pause.mechanism = 'usar Sonnet'; } }), 'codex');
});

test('borda: core sem um artefato, aprovação ou invariante listados sai 1', () => {
  for (const [group, id] of [['artifacts', 'diff'], ['approvals', 'graduation'], ['invariants', 'no-main-push']]) {
    refuses(fixture({
      mutate: (c, a) => {
        c[group] = c[group].filter((x) => x.id !== id);
        for (const n of Object.keys(a)) delete a[n].coverage[group][id];
      },
    }), 'contract.json', id);
  }
});

test('borda: ids extras no core são aceitos quando os adapters os cobrem', () => {
  accepts(fixture({
    mutate: (c, a) => {
      c.invariants.push({ id: 'extra', text: 'Invariante extra' });
      for (const n of Object.keys(a)) a[n].coverage.invariants.extra = { evidence: { file: PROFILE[n].file, text: evText(n, 'invariants', 'extra') } };
    },
  }));
});

test('borda: só o Builder altera código (mutatesCode)', () => {
  refuses(fixture({ mutate: (c) => { c.roles.find((r) => r.id === 'reviewer').mutatesCode = true; } }), 'contract.json', 'reviewer');
  refuses(fixture({ mutate: (c) => { c.roles.find((r) => r.id === 'builder').mutatesCode = false; } }), 'contract.json', 'builder');
});

test('borda: evidência fora da raiz (.. ou caminho absoluto) é recusada', () => {
  for (const file of ['../fora.md', path.join(tmpdir(), 'qualquer.md')]) {
    refuses(fixture({
      mutate: (c, a) => { a.claude.coverage.invariants['no-main-push'].evidence.file = file; },
    }), 'claude', 'no-main-push');
  }
});

test('borda: outro adapter em harness/adapters é validado pelas mesmas regras', () => {
  const root = fixture();
  const other = JSON.parse(readFileSync(path.join(root, ADAPTER('claude')), 'utf8'));
  other.adapter = 'outro';
  delete other.coverage.roles.ops;
  mkdirSync(path.join(root, 'harness/adapters'), { recursive: true });
  writeFileSync(path.join(root, ADAPTER('outro')), JSON.stringify(other));
  refuses(root, 'outro', 'ops');
});

test('borda: nome do adapter diferente do arquivo sai 1', () => {
  refuses(fixture({ mutate: (c, a) => { a.codex.adapter = 'claude'; } }), 'codex');
});

test('borda: evidência que é diretório não quebra o script', () => {
  refuses(fixture({
    mutate: (c, a) => { a.codex.coverage.invariants['no-main-push'].evidence.file = 'harness'; },
  }), 'codex', 'no-main-push');
});

// The evidence text really exists in a file outside the root, so only the containment rule can refuse it.
test('borda: evidência em arquivo existente fora da raiz (.. ou link simbólico) é recusada', () => {
  const outside = mkdtempSync(path.join(tmpdir(), 'harness-outside-'));
  roots.push(outside);
  const id = 'no-main-push';
  writeFileSync(path.join(outside, 'fora.md'), evText('claude', 'invariants', id) + '\n');
  const viaDots = fixture();
  editManifest(viaDots, 'claude', (m) => { m.coverage.invariants[id].evidence.file = path.relative(viaDots, path.join(outside, 'fora.md')); });
  refuses(viaDots, 'claude', id);
  const viaLink = fixture();
  symlinkSync(path.join(outside, 'fora.md'), path.join(viaLink, 'link.md'));
  editManifest(viaLink, 'claude', (m) => { m.coverage.invariants[id].evidence.file = 'link.md'; });
  refuses(viaLink, 'claude', id);
});

test('borda: JSON com conteúdo null ou lista no core ou num adapter sai 1, sem quebrar', () => {
  for (const content of ['null', '[]', '42', '"texto"']) {
    refuses(fixture({ raw: { [CORE]: content } }), 'contract.json');
    refuses(fixture({ raw: { [ADAPTER('claude')]: content } }), 'claude');
  }
});

test('borda: JSON do harness que é link simbólico para fora da raiz é recusado', () => {
  const outside = mkdtempSync(path.join(tmpdir(), 'harness-outside-'));
  roots.push(outside);
  const root = fixture();
  writeFileSync(path.join(outside, 'claude.json'), readFileSync(path.join(root, ADAPTER('claude'))));
  rmSync(path.join(root, ADAPTER('claude')));
  symlinkSync(path.join(outside, 'claude.json'), path.join(root, ADAPTER('claude')));
  refuses(root, 'claude');
});

test('borda: entry.file ausente é dito como ausente, não como "undefined"', () => {
  const r = refuses(fixture({ mutate: (c, a) => { delete a.codex.entry.file; } }), 'codex', 'entry.file');
  assert.doesNotMatch(r.out, /undefined/);
});

// Papel que existe mas não é o aprovado para aquele id: só a regra semântica pode recusar.
const PRODUCER = { classification: 'triage', plan: 'plan', diff: 'builder', 'gate-results': 'builder', 'review-verdict': 'reviewer', 'delivery-report': 'builder', 'ops-findings': 'ops' };
const BEFORE = { 'plan-acceptance': 'builder', 'scope-change': 'builder', graduation: 'reviewer', 'pull-request': 'reviewer', 'production-action': 'ops' };
const ROLE_IDS = ['triage', 'plan', 'builder', 'reviewer', 'ops'];

for (const [id, right] of Object.entries(PRODUCER)) {
  for (const wrong of ROLE_IDS.filter((r) => r !== right)) {
    test('relação: artefato ' + id + ' produzido por ' + wrong + ' (existente, incorreto) sai 1', () => {
      const r = refuses(fixture({ mutate: (c) => { c.artifacts.find((a) => a.id === id).producedBy = wrong; } }), 'contract.json', id, right);
      assert.doesNotMatch(r.out, /não é um papel/, 'o papel existe: a recusa é pela atribuição');
    });
  }
}

for (const [id, right] of Object.entries(BEFORE)) {
  for (const wrong of ROLE_IDS.filter((r) => r !== right)) {
    test('relação: aprovação ' + id + ' antes de ' + wrong + ' (existente, incorreto) sai 1', () => {
      const r = refuses(fixture({ mutate: (c) => { c.approvals.find((a) => a.id === id).before = wrong; } }), 'contract.json', id, right);
      assert.doesNotMatch(r.out, /não é um papel/, 'o papel existe: a recusa é pela atribuição');
    });
  }
}

test('relação: exemplos dos achados da revisão (production-action antes de builder; review-verdict por builder)', () => {
  refuses(fixture({ mutate: (c) => { c.approvals.find((a) => a.id === 'production-action').before = 'builder'; } }), 'contract.json', 'production-action');
  refuses(fixture({ mutate: (c) => { c.artifacts.find((a) => a.id === 'review-verdict').producedBy = 'builder'; } }), 'contract.json', 'review-verdict');
});

test('relação: id extra do core pode usar qualquer papel existente', () => {
  accepts(fixture({
    mutate: (c, a) => {
      c.artifacts.push({ id: 'extra-art', producedBy: 'reviewer', fields: ['x'] });
      c.approvals.push({ id: 'extra-appr', before: 'triage', resumeOn: 'explicit-human-response' });
      for (const n of Object.keys(a)) {
        a[n].coverage.artifacts['extra-art'] = { evidence: { file: PROFILE[n].file, text: evText(n, 'artifacts', 'extra-art') } };
        a[n].coverage.approvals['extra-appr'] = { evidence: { file: PROFILE[n].file, text: evText(n, 'approvals', 'extra-appr') } };
      }
    },
  }));
});

test('relação: os valores do contrato real batem com as relações aprovadas', () => {
  const core = JSON.parse(readFileSync(path.join(path.dirname(SCRIPT), '..', '..', CORE), 'utf8'));
  for (const [id, who] of Object.entries(PRODUCER)) assert.equal(core.artifacts.find((a) => a.id === id).producedBy, who, id);
  for (const [id, who] of Object.entries(BEFORE)) assert.equal(core.approvals.find((a) => a.id === id).before, who, id);
});
