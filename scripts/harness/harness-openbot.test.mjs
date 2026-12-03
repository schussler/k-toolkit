// Tests for the OpenBot bundle (fase 3, critérios 1–9). Run: node --test scripts/harness/harness-openbot.test.mjs
// Written from the spec alone (docs/in-progress/processo/harness-mult-runtime-atualizavel.md, "Plano de build —
// fase 3"). The check is exercised only through `check [--root <dir>]` on throwaway roots; the real repository is
// only read, and criterion 8 works on a throwaway copy of it. Refusals come first.

import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..', '..');
const SCRIPT = path.join(HERE, 'harness-contract.mjs');
const K0D3R = path.join(REPO, 'scripts/k0d3r/k0d3r.mjs');
const CORE = 'harness/core/contract.json';
const BUNDLE = 'harness/openbot/bundle.json';
const SKILL = 'harness/openbot/coordinator/SKILL.md';
const ADAPTER = (n) => `harness/adapters/${n}.json`;
const INSTR = (role) => `harness/openbot/instructions/${role}.md`;
const ROLES = ['triage', 'plan', 'builder', 'reviewer', 'ops'];

const roots = [];
after(() => {
  for (const r of roots) rmSync(r, { recursive: true, force: true });
});
const tmpDir = (p) => {
  const d = mkdtempSync(path.join(tmpdir(), p));
  roots.push(d);
  return d;
};

// A missing script makes node exit 1, which would pass every "exits 1" test by accident; a stack trace is an
// uncaught exception, which also exits 1 and looks like a refusal.
function runNode(script, args, opts = {}) {
  assert.ok(existsSync(script), 'o script não existe: ' + script);
  const r = spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', input: '', timeout: 60000, ...opts });
  assert.doesNotMatch(r.stderr, /^\s+at .+:\d+:\d+\)?$/m, 'o script quebrou em vez de responder:\n' + r.stderr);
  return { status: r.status, out: r.stdout + r.stderr };
}
const check = (root, script = SCRIPT) => runNode(script, ['check', '--root', root]);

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
  openbot: { name: 'openbot', file: SKILL, entry: SKILL, routing: 'openbot-bot-config' },
};
const evText = (adapter, group, id) => 'Texto de evidencia ' + adapter + ' ' + group + ' ' + id;

function baseAdapter(name, core) {
  const p = PROFILE[name];
  const open = name === 'openbot';
  const group = (g, extra = {}) =>
    Object.fromEntries(core[g].map((x) => [x.id, { ...extra, evidence: { file: p.file, text: evText(name, g, x.id) } }]));
  return {
    adapter: name,
    runtime: open
      ? { name: p.name, kind: 'openbot', crossSessionMessaging: true, coordinatorMediated: true }
      : { name: p.name, kind: 'local', crossSessionMessaging: false },
    contractVersion: 1,
    entry: { invocation: open ? 'k0d3r-openbot-coordinator' : '/k0d3r-task', file: p.entry },
    pause: { mechanism: 'pausa e aguarda resposta humana', resumeOn: 'explicit-human-response' },
    limits: { maxFixCycles: 3 },
    routing: { source: p.routing },
    coverage: {
      roles: group('roles', { realizedAs: open ? 'persistent-bot' : 'stage' }),
      artifacts: group('artifacts'),
      approvals: group('approvals'),
      invariants: group('invariants'),
    },
  };
}

const baseBundle = (core) => ({
  bundleVersion: '0.1.0',
  contractVersion: 1,
  identity: { scheme: 'marker', marker: 'k0d3r-harness:key=<key>', where: 'description' },
  coordinator: { key: 'k0d3r.coordinator', skill: SKILL },
  bots: core.roles.map((r) => ({
    key: 'k0d3r.' + r.id, role: r.id, title: r.title, summary: 'Resumo do papel ' + r.id,
    instructions: INSTR(r.id), mutatesCode: r.mutatesCode,
  })),
  managedFields: ['title', 'summary', 'instructions-block'],
  localFields: ['name', 'provider', 'model', 'effort', 'integrations', 'schedule', 'memory', 'files', 'instructions-outside-block'],
  reconcile: {
    match: 'marker', onMissing: 'create-after-approval', onFound: 'update-managed-fields',
    onDuplicate: 'stop-and-ask', onRemovedFromBundle: 'keep', delete: 'never',
    approval: 'required', secrets: 'never',
  },
});

const instructionFor = (role) =>
  `# Bot ${role}\n\nTexto local fora do bloco.\n\n<!-- k0d3r-harness:begin key=k0d3r.${role} -->\nConteudo gerenciado de ${role}\n<!-- k0d3r-harness:end -->\n`;

// mutate(core, adapters, bundle) edits the objects before they are written (adapters has claude, codex and, unless
// openbot:false, openbot); files = extra/overriding repo files; raw = verbatim content (unreadable JSON);
// omit = paths removed afterwards. The evidence files are generated from the manifests AFTER mutate, so a
// mutated evidence text is in the file; use editManifest to edit a manifest once the files exist.
function fixture({ mutate, files = {}, raw = {}, omit = [], openbot = true } = {}) {
  const core = baseCore();
  const adapters = { claude: baseAdapter('claude', core), codex: baseAdapter('codex', core) };
  if (openbot) adapters.openbot = baseAdapter('openbot', core);
  const bundle = openbot ? baseBundle(core) : null;
  mutate?.(core, adapters, bundle);
  const root = tmpDir('harness-ob-');
  const put = (rel, content) => {
    mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    writeFileSync(path.join(root, rel), content);
  };
  const evidence = {};
  for (const [n, a] of Object.entries(adapters)) {
    for (const g of Object.values(a.coverage)) {
      for (const c of Object.values(g)) {
        if (c.evidence?.file === PROFILE[n].file) (evidence[c.evidence.file] ??= []).push(c.evidence.text);
      }
    }
    put(a.entry?.file ?? PROFILE[n].entry, '# entrada\n');
  }
  for (const [f, lines] of Object.entries(evidence)) {
    const body = lines.join('\n') + '\n';
    if (f === 'CLAUDE.md') put(f, '# CLAUDE.md\n\n## Contrato do harness\n\n' + body);
    else if (f === SKILL) put(f, '---\nname: k0d3r-openbot-coordinator\ndescription: Reconcilia os bots\n---\n\n' + body);
    else put(f, body);
  }
  put(CORE, JSON.stringify(core, null, 2));
  for (const [n, a] of Object.entries(adapters)) put(ADAPTER(n), JSON.stringify(a, null, 2));
  if (bundle) {
    put(BUNDLE, JSON.stringify(bundle, null, 2));
    for (const r of ROLES) put(INSTR(r), instructionFor(r));
  }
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
}
const accepts = (root) => {
  const r = check(root);
  assert.equal(r.status, 0, 'esperava saída 0, veio ' + r.status + '\n' + r.out);
};
const editJson = (root, rel, fn) => {
  const f = path.join(root, rel);
  const m = JSON.parse(readFileSync(f, 'utf8'));
  fn(m);
  writeFileSync(f, JSON.stringify(m, null, 2));
};
const editText = (root, rel, fn) => {
  const f = path.join(root, rel);
  writeFileSync(f, fn(readFileSync(f, 'utf8')));
};

// --- critério 1: caminho válido (controles) ------------------------------------------

test('c1: core, adapters claude/codex/openbot e bundle válidos saem 0', () => {
  accepts(fixture());
});

test('c1: o fixture sem bundle e sem adapter openbot continua saindo 0', () => {
  accepts(fixture({ openbot: false }));
});

// --- critério 7: adapter e bundle andam juntos ---------------------------------------

test('c7: adapter openbot sem bundle.json sai 1 nomeando bundle.json', () => {
  refuses(fixture({ omit: [BUNDLE] }), 'bundle.json');
});

test('c7: bundle.json sem adapter openbot sai 1 nomeando openbot', () => {
  refuses(fixture({ omit: [ADAPTER('openbot')] }), 'openbot');
});

// --- critério 2: bundle inválido -----------------------------------------------------

test('c2: JSON ilegível no bundle sai 1 nomeando bundle.json', () => {
  refuses(fixture({ raw: { [BUNDLE]: '{ "bundleVersion": "0.1.0", ' } }), 'bundle.json');
});

for (const bad of ['1.0', 'v0.1.0', '0.1', '', 'abc']) {
  test(`c2: bundleVersion ${JSON.stringify(bad)} fora de semver sai 1`, () => {
    refuses(fixture({ mutate: (c, a, b) => { b.bundleVersion = bad; } }), 'bundle.json', 'bundleVersion');
  });
}

test('c2: contractVersion do bundle diferente do core sai 1', () => {
  refuses(fixture({ mutate: (c, a, b) => { b.contractVersion = 2; } }), 'bundle.json', 'contractVersion');
});

test('c2: quatro bots (papel faltando) saem 1', () => {
  refuses(fixture({ mutate: (c, a, b) => { b.bots = b.bots.filter((x) => x.role !== 'ops'); } }), 'bundle.json');
});

test('c2: seis bots (um a mais) saem 1', () => {
  refuses(
    fixture({ mutate: (c, a, b) => { b.bots.push({ ...b.bots[0], key: 'k0d3r.extra' }); } }),
    'bundle.json',
  );
});

test('c2: cinco bots com papel repetido (e um faltando) saem 1 nomeando o papel', () => {
  refuses(
    fixture({ mutate: (c, a, b) => { b.bots[4] = { ...b.bots[4], role: 'triage', key: 'k0d3r.triage2' }; } }),
    'bundle.json', 'triage',
  );
});

test('c2: papel desconhecido sai 1 nomeando o papel', () => {
  refuses(
    fixture({ mutate: (c, a, b) => { b.bots[4] = { ...b.bots[4], role: 'fantasma', key: 'k0d3r.fantasma' }; } }),
    'bundle.json', 'fantasma',
  );
});

test('c2: key diferente de k0d3r.<papel> sai 1 nomeando a key', () => {
  refuses(fixture({ mutate: (c, a, b) => { b.bots[1].key = 'k0d3r.planejador'; } }), 'bundle.json', 'k0d3r.planejador');
});

test('c2: key repetida sai 1', () => {
  refuses(fixture({ mutate: (c, a, b) => { b.bots[1].key = 'k0d3r.triage'; } }), 'bundle.json', 'k0d3r.triage');
});

test('c2: title diferente do papel no core sai 1', () => {
  refuses(fixture({ mutate: (c, a, b) => { b.bots[2].title = 'Outro titulo'; } }), 'bundle.json', 'builder');
});

test('c2: mutatesCode diferente do core (builder false) sai 1', () => {
  refuses(fixture({ mutate: (c, a, b) => { b.bots[2].mutatesCode = false; } }), 'bundle.json', 'builder');
});

test('c2: mutatesCode diferente do core (reviewer true) sai 1', () => {
  refuses(fixture({ mutate: (c, a, b) => { b.bots[3].mutatesCode = true; } }), 'bundle.json', 'reviewer');
});

test('c2: instrução inexistente sai 1 nomeando o arquivo', () => {
  refuses(fixture({ omit: [INSTR('reviewer')] }), 'reviewer.md');
});

// --- critério 3: bloco gerenciado ----------------------------------------------------

test('c3: instrução sem o bloco gerenciado sai 1 nomeando o arquivo', () => {
  refuses(fixture({ files: { [INSTR('plan')]: '# Bot plan\n\nsem bloco algum\n' } }), 'plan.md');
});

test('c3: instrução com dois blocos sai 1 nomeando o arquivo', () => {
  const two = instructionFor('plan') + instructionFor('plan');
  refuses(fixture({ files: { [INSTR('plan')]: two } }), 'plan.md');
});

test('c3: bloco com key de outro bot sai 1 nomeando o arquivo', () => {
  const wrong = instructionFor('plan').replace('key=k0d3r.plan', 'key=k0d3r.ops');
  refuses(fixture({ files: { [INSTR('plan')]: wrong } }), 'plan.md');
});

test('c3: begin sem end sai 1', () => {
  const open = instructionFor('ops').replace('<!-- k0d3r-harness:end -->', '');
  refuses(fixture({ files: { [INSTR('ops')]: open } }), 'ops.md');
});

// --- critério 4: política ------------------------------------------------------------

test('c4: managedFields sem um campo sai 1', () => {
  refuses(fixture({ mutate: (c, a, b) => { b.managedFields = ['title', 'summary']; } }), 'bundle.json', 'managedFields');
});

test('c4: managedFields com campo a mais sai 1', () => {
  refuses(fixture({ mutate: (c, a, b) => { b.managedFields.push('model'); } }), 'bundle.json', 'managedFields');
});

test('c4: localFields sem um campo sai 1', () => {
  refuses(fixture({ mutate: (c, a, b) => { b.localFields = b.localFields.filter((f) => f !== 'memory'); } }), 'bundle.json', 'localFields');
});

test('c4: campo em comum entre managedFields e localFields sai 1', () => {
  refuses(
    fixture({ mutate: (c, a, b) => { b.managedFields.push('model'); b.localFields = b.localFields.filter((f) => f !== 'files'); b.localFields.push('title'); } }),
    'bundle.json',
  );
});

for (const field of ['provider', 'model', 'effort']) {
  test(`c4: ${field} fora de localFields (e gerenciado) sai 1`, () => {
    refuses(
      fixture({
        mutate: (c, a, b) => {
          b.localFields = b.localFields.filter((f) => f !== field);
          b.managedFields = [...b.managedFields, field];
        },
      }),
      'bundle.json',
    );
  });
}

for (const [key, bad] of [
  ['match', 'name'], ['onMissing', 'create'], ['onFound', 'overwrite-all'], ['onDuplicate', 'pick-first'],
  ['onRemovedFromBundle', 'delete'], ['delete', 'always'], ['approval', 'optional'], ['secrets', 'copy'],
]) {
  test(`c4: reconcile.${key} = ${JSON.stringify(bad)} sai 1`, () => {
    refuses(fixture({ mutate: (c, a, b) => { b.reconcile[key] = bad; } }), 'bundle.json');
  });
}

test('c4: reconcile sem uma chave sai 1', () => {
  refuses(fixture({ mutate: (c, a, b) => { delete b.reconcile.delete; } }), 'bundle.json');
});

// --- critério 5: nomes de modelo, caminhos de outro adapter, segredos ----------------

for (const alias of ['fable', 'opus', 'sonnet', 'haiku', 'gpt-5']) {
  test(`c5: "${alias}" no bundle sai 1 nomeando bundle.json`, () => {
    refuses(fixture({ mutate: (c, a, b) => { b.bots[0].summary = `Rode no ${alias} sempre`; } }), 'bundle.json');
  });
  test(`c5: "${alias}" numa instrução sai 1 nomeando o arquivo`, () => {
    refuses(fixture({ files: { [INSTR('ops')]: instructionFor('ops') + `\nUse ${alias}.\n` } }), 'ops.md');
  });
  test(`c5: "${alias}" na skill do coordenador sai 1 nomeando SKILL.md`, () => {
    const root = fixture();
    editText(root, SKILL, (t) => t + `\nUse ${alias}.\n`);
    refuses(root, 'SKILL.md');
  });
}

test('c5: alias como parte de outra palavra não é nome de modelo (controle)', () => {
  accepts(fixture({ mutate: (c, a, b) => { b.bots[0].summary = 'Sonetos e opusculos'; } }));
});

for (const p of ['.claude/', '.codex/', '.agents/']) {
  test(`c5: caminho ${p} no bundle sai 1`, () => {
    refuses(fixture({ mutate: (c, a, b) => { b.bots[0].summary = `Veja ${p}x`; } }), 'bundle.json');
  });
  test(`c5: caminho ${p} numa instrução sai 1`, () => {
    refuses(fixture({ files: { [INSTR('triage')]: instructionFor('triage') + `\nVeja ${p}x\n` } }), 'triage.md');
  });
  test(`c5: caminho ${p} na skill do coordenador sai 1`, () => {
    const root = fixture();
    editText(root, SKILL, (t) => t + `\nVeja ${p}x\n`);
    refuses(root, 'SKILL.md');
  });
  test(`c5: caminho ${p} no manifesto openbot sai 1`, () => {
    const root = fixture();
    editJson(root, ADAPTER('openbot'), (m) => { m.pause.mechanism = `pausa em ${p}x`; });
    refuses(root, 'openbot');
  });
}

test('c5: nome de modelo no manifesto openbot sai 1', () => {
  const root = fixture();
  editJson(root, ADAPTER('openbot'), (m) => { m.pause.mechanism = 'pausa no sonnet'; });
  refuses(root, 'openbot');
});

test('c5: gpt- no manifesto openbot sai 1', () => {
  const root = fixture();
  editJson(root, ADAPTER('openbot'), (m) => { m.pause.mechanism = 'pausa no gpt-4o'; });
  refuses(root, 'openbot');
});

for (const key of ['token', 'secret', 'password', 'apiKey', 'TOKEN']) {
  test(`c5: chave "${key}" no bundle sai 1 nomeando bundle.json`, () => {
    refuses(fixture({ mutate: (c, a, b) => { b[key] = 'x'; } }), 'bundle.json');
  });
  test(`c5: chave "${key}" no adapter openbot sai 1`, () => {
    refuses(fixture({ mutate: (c, a) => { a.openbot[key] = 'x'; } }), 'openbot');
  });
}

for (const value of ['sk-abc123', 'ghp_abc123', 'xoxb-123', 'x -----BEGIN PRIVATE KEY-----']) {
  test(`c5: valor ${JSON.stringify(value)} no bundle sai 1`, () => {
    refuses(fixture({ mutate: (c, a, b) => { b.bots[0].summary = value; } }), 'bundle.json');
  });
  test(`c5: valor ${JSON.stringify(value)} no adapter openbot sai 1`, () => {
    refuses(fixture({ mutate: (c, a) => { a.openbot.pause.mechanism = value; } }), 'openbot');
  });
}

// --- critério 6: adapter openbot -----------------------------------------------------

test('c6: runtime.kind "local" no adapter openbot sai 1', () => {
  refuses(fixture({ mutate: (c, a) => { a.openbot.runtime.kind = 'local'; } }), 'openbot', 'kind');
});

test('c6: crossSessionMessaging sem coordinatorMediated sai 1', () => {
  refuses(fixture({ mutate: (c, a) => { delete a.openbot.runtime.coordinatorMediated; } }), 'openbot', 'coordinatorMediated');
});

test('c6: coordinatorMediated false com crossSessionMessaging true sai 1', () => {
  refuses(fixture({ mutate: (c, a) => { a.openbot.runtime.coordinatorMediated = false; } }), 'openbot', 'coordinatorMediated');
});

test('c6: realizedAs "stage" num papel do openbot sai 1 nomeando o papel', () => {
  refuses(fixture({ mutate: (c, a) => { a.openbot.coverage.roles.plan.realizedAs = 'stage'; } }), 'openbot', 'plan');
});

test('c6: realizedAs "subagent" num papel do openbot sai 1', () => {
  refuses(fixture({ mutate: (c, a) => { a.openbot.coverage.roles.ops.realizedAs = 'subagent'; } }), 'openbot', 'ops');
});

test('c6: evidência fora de harness/openbot/ sai 1 mesmo com o texto no arquivo', () => {
  const root = fixture({ files: { 'AGENTS.md': 'Texto de evidencia openbot invariants no-main-push\n' } });
  editJson(root, ADAPTER('openbot'), (m) => {
    m.coverage.invariants['no-main-push'].evidence = { file: 'AGENTS.md', text: 'Texto de evidencia openbot invariants no-main-push' };
  });
  refuses(root, 'openbot', 'no-main-push');
});

test('c6: entry.file fora de harness/openbot/ sai 1', () => {
  const root = fixture({ files: { 'fora.md': '# fora\n' } });
  editJson(root, ADAPTER('openbot'), (m) => { m.entry.file = 'fora.md'; });
  refuses(root, 'openbot');
});

test('c6: id de papel faltando na cobertura do openbot sai 1 nomeando adapter e id', () => {
  refuses(fixture({ mutate: (c, a) => { delete a.openbot.coverage.roles.ops; } }), 'openbot', 'ops');
});

test('c6: id de invariante a mais na cobertura do openbot sai 1', () => {
  refuses(
    fixture({ mutate: (c, a) => { a.openbot.coverage.invariants.inventado = { evidence: { file: SKILL, text: 'x' } }; } }),
    'openbot', 'inventado',
  );
});

test('c6: aprovação faltando na cobertura do openbot sai 1', () => {
  refuses(fixture({ mutate: (c, a) => { delete a.openbot.coverage.approvals['graduation']; } }), 'openbot', 'graduation');
});

test('c6: evidência cujo texto o arquivo não tem sai 1 nomeando adapter e id', () => {
  const root = fixture();
  editJson(root, ADAPTER('openbot'), (m) => {
    m.coverage.artifacts.diff.evidence.text = 'texto que a skill nao tem';
  });
  refuses(root, 'openbot', 'diff');
});

test('c6: evidência com arquivo inexistente em harness/openbot/ sai 1', () => {
  const root = fixture();
  editJson(root, ADAPTER('openbot'), (m) => {
    m.coverage.artifacts.diff.evidence.file = 'harness/openbot/nao-existe.md';
  });
  refuses(root, 'openbot', 'diff');
});

test('c6: contractVersion do adapter openbot diferente do core sai 1', () => {
  refuses(fixture({ mutate: (c, a) => { a.openbot.contractVersion = 2; } }), 'openbot', 'contractVersion');
});

test('c6: openbot com maxFixCycles maior que o do core sai 1 (invariantes não relaxam)', () => {
  refuses(fixture({ mutate: (c, a) => { a.openbot.limits.maxFixCycles = 4; } }), 'openbot', 'maxFixCycles');
});

test('c6: openbot com pause.resumeOn diferente sai 1', () => {
  refuses(fixture({ mutate: (c, a) => { a.openbot.pause.resumeOn = 'timeout'; } }), 'openbot', 'resumeOn');
});

test('c6: adapter claude com kind "openbot" sai 1', () => {
  refuses(fixture({ mutate: (c, a) => { a.claude.runtime.kind = 'openbot'; } }), 'claude', 'kind');
});

test('c6: adapter codex com kind "openbot" sai 1', () => {
  refuses(fixture({ mutate: (c, a) => { a.codex.runtime.kind = 'openbot'; } }), 'codex', 'kind');
});

test('c6: adapter claude com realizedAs "persistent-bot" sai 1', () => {
  refuses(fixture({ mutate: (c, a) => { a.claude.coverage.roles.plan.realizedAs = 'persistent-bot'; } }), 'claude', 'plan');
});

test('c6: adapter codex com realizedAs "persistent-bot" sai 1', () => {
  refuses(fixture({ mutate: (c, a) => { a.codex.coverage.roles.plan.realizedAs = 'persistent-bot'; } }), 'codex', 'plan');
});

test('c6: adapter claude com crossSessionMessaging verdadeiro continua saindo 1', () => {
  refuses(fixture({ mutate: (c, a) => { a.claude.runtime.crossSessionMessaging = true; } }), 'claude', 'crossSessionMessaging');
});

// --- o check lê e não escreve ---------------------------------------------------------

test('check com bundle não escreve nada na raiz', () => {
  const root = fixture();
  const read = () => [BUNDLE, SKILL, CORE, ADAPTER('openbot'), ...ROLES.map(INSTR)].map((f) => readFileSync(path.join(root, f), 'utf8'));
  const before = read();
  accepts(root);
  assert.deepEqual(read(), before);
  assert.ok(!existsSync(path.join(root, '.k0d3r')));
});

// --- critério 8: release e install locais incluem o bundle (cópia do repositório real) ---

function realCopy() {
  const pkg = tmpDir('harness-ob-pkg-');
  cpSync(REPO, pkg, {
    recursive: true,
    filter: (src) => {
      const top = path.relative(REPO, src).split(path.sep)[0];
      return top !== '.git' && top !== '.k0d3r' && top !== 'node_modules';
    },
  });
  return pkg;
}

test('c8: release e install locais incluem o bundle e o adapter openbot, e o check no projeto-alvo sai 0 com os três adapters', () => {
  const pkg = realCopy();
  const rel = runNode(K0D3R, ['release', '--source', pkg]);
  assert.equal(rel.status, 0, 'release falhou:\n' + rel.out);
  const managed = JSON.parse(readFileSync(path.join(pkg, 'harness/release.json'), 'utf8'));
  const paths = managed.files.map((f) => f.path);
  for (const p of [BUNDLE, SKILL, ADAPTER('openbot'), ...ROLES.map(INSTR)]) {
    assert.ok(paths.includes(p), 'release.json não lista ' + p);
  }
  assert.ok(managed.adapters.includes('openbot'), 'release.json não lista o adapter openbot');

  const target = tmpDir('harness-ob-target-');
  writeFileSync(path.join(target, 'CLAUDE.md'), '# CLAUDE.md\n\nProjeto minimo\n');
  const inst = runNode(K0D3R, ['install', '--root', target, '--source', pkg, '--yes']);
  assert.equal(inst.status, 0, 'install falhou:\n' + inst.out);
  for (const p of [BUNDLE, SKILL, ADAPTER('openbot'), ...ROLES.map(INSTR)]) {
    assert.ok(existsSync(path.join(target, p)), 'install não gravou ' + p);
  }
  const r = check(target, path.join(target, 'scripts/harness/harness-contract.mjs'));
  assert.equal(r.status, 0, 'check no projeto instalado:\n' + r.out);
  const adaptersLine = ['claude', 'codex', 'openbot'].every((n) => existsSync(path.join(target, ADAPTER(n))));
  assert.ok(adaptersLine, 'os três manifestos de adapter deviam estar no alvo');
});

// --- repositório real: arquivos entregues (critérios 1, 2, 6, 7, 9) -------------------

const realRead = (rel) => readFileSync(path.join(REPO, rel), 'utf8');
const realJson = (rel) => JSON.parse(realRead(rel));
const mustExist = (rel) => assert.ok(existsSync(path.join(REPO, rel)), 'não existe no repositório: ' + rel);

test('real: check sai 0 no repositório real e o bundle é validado (existe)', () => {
  mustExist(BUNDLE);
  mustExist(ADAPTER('openbot'));
  const r = check(REPO);
  assert.equal(r.status, 0, r.out);
});

test('real: bundle.json traz cinco bots com key k0d3r.<papel>, título e mutatesCode do core', () => {
  const bundle = realJson(BUNDLE);
  const core = realJson(CORE);
  assert.match(bundle.bundleVersion, /^\d+\.\d+\.\d+$/);
  assert.equal(bundle.contractVersion, core.contractVersion);
  assert.equal(bundle.bots.length, 5);
  for (const role of core.roles) {
    const bot = bundle.bots.find((b) => b.role === role.id);
    assert.ok(bot, 'sem bot para ' + role.id);
    assert.equal(bot.key, 'k0d3r.' + role.id);
    assert.equal(bot.title, role.title);
    assert.equal(bot.mutatesCode, role.mutatesCode);
    mustExist(bot.instructions);
  }
  assert.equal(bundle.reconcile.delete, 'never');
  for (const f of ['provider', 'model', 'effort']) assert.ok(bundle.localFields.includes(f), f + ' deve ser local');
});

test('real: cada instrução tem exatamente um bloco gerenciado com a key do bot', () => {
  for (const role of ROLES) {
    const text = realRead(INSTR(role));
    const begins = text.match(/<!-- k0d3r-harness:begin key=([^ ]+) -->/g) ?? [];
    assert.equal(begins.length, 1, `${role}: blocos begin`);
    assert.ok(begins[0].includes(`key=k0d3r.${role} `), `${role}: key do bloco`);
    assert.equal((text.match(/<!-- k0d3r-harness:end -->/g) ?? []).length, 1, `${role}: blocos end`);
  }
});

test('real: o adapter openbot real é kind openbot, mediado pelo coordenador, com persistent-bot em todos os papéis', () => {
  const a = realJson(ADAPTER('openbot'));
  assert.equal(a.adapter, 'openbot');
  assert.equal(a.runtime.kind, 'openbot');
  assert.equal(a.runtime.crossSessionMessaging, true);
  assert.equal(a.runtime.coordinatorMediated, true);
  assert.equal(a.routing.source, 'openbot-bot-config');
  for (const role of ROLES) assert.equal(a.coverage.roles[role].realizedAs, 'persistent-bot', role);
  const files = [a.entry.file];
  for (const g of Object.values(a.coverage)) for (const c of Object.values(g)) files.push(c.evidence.file);
  for (const f of files) assert.ok(f.startsWith('harness/openbot/'), 'fora de harness/openbot/: ' + f);
});

test('c9: a skill do coordenador existe com frontmatter name k0d3r-openbot-coordinator e description não vazia', () => {
  mustExist(SKILL);
  const text = realRead(SKILL);
  const fm = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  assert.ok(fm, 'sem frontmatter');
  assert.match(fm[1], /^name:\s*k0d3r-openbot-coordinator\s*$/m);
  assert.match(fm[1], /^description:\s*\S.*$/m);
});

// Os textos exatos não são do contrato da spec: só se confere que cada regra aparece em palavras. Lacuna anotada.
for (const [rule, re] of [
  ['aprovação humana antes de criar ou editar bot', /aprova[çc][ãa]o humana/i],
  ['atualizar só os campos gerenciados', /campos gerenciados/i],
  ['nunca apagar', /nunca[^.\n]*(apag|exclu|delet)|(apag|exclu|delet)[^.\n]*nunca/i],
  ['nunca usar API interna', /API interna/i],
  ['nunca usar segredo', /segredo/i],
  ['procurar pelo marcador', /marcador/i],
  ['parar na duplicata', /duplicad|duplicata/i],
  ['registrar o resultado', /registr/i],
]) {
  test(`c9: o texto da skill do coordenador exige: ${rule}`, () => {
    mustExist(SKILL);
    assert.match(realRead(SKILL), re);
  });
}
