// Tests for routing-policy (política declarativa de roteamento). Run: node --test scripts/harness/routing-policy.test.mjs
// Written from the spec alone (docs/implemented/processo/harness-mult-runtime-atualizavel.md). The script is exercised only through `check` and `resolve` on throwaway roots,
// plus the real repository for criterion 9. Refusals come first.

import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CLI, cleanup as cleanupK0d3r, install as installPkg, makePackage, makeProject, run as runK0d3r, snapshot, writeRelease } from '../k0d3r/fixtures.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = path.join(HERE, 'routing-policy.mjs');
const REPO = path.resolve(HERE, '..', '..');
const POLICY = 'harness/routing/policy.json';
const MODEL_ROUTING = '.claude/model-routing.json';
const CORE = 'harness/core/contract.json';

const roots = [];
after(() => {
  for (const r of roots) rmSync(r, { recursive: true, force: true });
  cleanupK0d3r();
});

// A missing script makes node exit 1, which would pass every "exits 1" test by accident; an uncaught exception also
// exits 1 and looks like a refusal. Both are rejected here, so a refusal test needs the real refusal.
function run(args, { cwd } = {}) {
  assert.ok(existsSync(SCRIPT), 'o script não existe: ' + SCRIPT);
  const r = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8', cwd, timeout: 20000 });
  assert.doesNotMatch(r.stderr, /^\s+at .+:\d+:\d+\)?$/m, 'o script quebrou em vez de responder:\n' + r.stderr);
  return { status: r.status, stdout: r.stdout, stderr: r.stderr, out: r.stdout + r.stderr };
}
const check = (root) => run(['check', '--root', root]);
const resolve = (root, cls, available, extra = []) => run(['resolve', '--class', cls, '--available', available, ...extra, '--root', root]);
const resolveJson = (root, cls, available) => {
  const r = resolve(root, cls, available, ['--json']);
  const lines = r.stdout.split('\n').filter((l) => l.trim());
  assert.equal(lines.length, 1, '--json deve imprimir um objeto em uma linha:\n' + r.stdout);
  return { ...r, json: JSON.parse(lines[0]) };
};

// --- fixtures ----------------------------------------------------------------------

const baseModelRouting = () => ({
  niveis: {
    fronteira: { model: 'fable', effort: 'high' },
    raciocinio: { model: 'opus', effort: 'high' },
    padrao: { model: 'sonnet', effort: 'medium' },
    rapido: { model: 'haiku', effort: 'low' },
  },
  orquestrador: 'fronteira',
});

// The example of the spec, with a second Claude profile and a complete Codex profile so that fallback cases
// can be assembled by `mutate`.
const basePolicy = () => ({
  policyVersion: 1,
  contractVersion: 1,
  status: 'draft',
  profiles: {
    'claude-orchestrator': { provider: 'anthropic', runtime: 'claude-code', level: 'fronteira' },
    'claude-fast': { provider: 'anthropic', runtime: 'claude-code', level: 'rapido' },
    'codex-default': { provider: 'openai', runtime: 'codex', model: null, effort: null },
    'codex-full': { provider: 'openai', runtime: 'codex', model: 'modelo-teste-codex', effort: 'high' },
  },
  classes: {
    low: { primary: 'claude-orchestrator', fallback: [] },
    medium: { primary: 'claude-orchestrator', fallback: [] },
    high: { primary: 'claude-orchestrator', fallback: [] },
  },
  fallback: { crossProvider: false },
  pending: ['modelo e esforço do Codex'],
});

// mutate(policy, modelRouting, core) edits the objects before they are written; raw = verbatim content for the
// policy; omit = paths removed afterwards.
function fixture({ mutate, raw, omit = [] } = {}) {
  const policy = basePolicy();
  const modelRouting = baseModelRouting();
  const core = { contractVersion: 1 };
  mutate?.(policy, modelRouting, core);
  const root = mkdtempSync(path.join(tmpdir(), 'routing-'));
  roots.push(root);
  const put = (rel, content) => {
    mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    writeFileSync(path.join(root, rel), content);
  };
  put(POLICY, raw ?? JSON.stringify(policy, null, 2) + '\n');
  put(MODEL_ROUTING, JSON.stringify(modelRouting, null, 2) + '\n');
  put(CORE, JSON.stringify(core, null, 2) + '\n');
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
const refusesWith = (mutate, ...needles) => refuses(fixture({ mutate }), ...needles);
const accepts = (root) => {
  const r = check(root);
  assert.equal(r.status, 0, 'esperava saída 0, veio ' + r.status + '\n' + r.out);
  return r;
};

// --- critério 2: política inválida ----------------------------------------------------

test('c2: JSON ilegível sai 1 nomeando o arquivo da política', () => {
  refuses(fixture({ raw: '{ isto não é json' }), 'policy.json');
});

test('c2: política ausente sai 1 nomeando o arquivo da política', () => {
  refuses(fixture({ omit: [POLICY] }), 'policy.json');
});

test('c2: policyVersion diferente de 1 sai 1 nomeando o campo', () => {
  refusesWith((p) => { p.policyVersion = 2; }, 'policyVersion');
  refusesWith((p) => { p.policyVersion = '1'; }, 'policyVersion');
  refusesWith((p) => { delete p.policyVersion; }, 'policyVersion');
});

test('c2: contractVersion diferente do core sai 1 nomeando o campo', () => {
  refusesWith((p) => { p.contractVersion = 2; }, 'contractVersion');
  refusesWith((p) => { delete p.contractVersion; }, 'contractVersion');
  refusesWith((p, m, core) => { core.contractVersion = 2; }, 'contractVersion');
});

test('c2: status fora de draft/approved sai 1 nomeando o campo', () => {
  refusesWith((p) => { p.status = 'final'; }, 'status');
  refusesWith((p) => { delete p.status; }, 'status');
});

test('c2: runtime desconhecido sai 1 nomeando o perfil', () => {
  refusesWith((p) => { p.profiles['claude-fast'].runtime = 'openbot'; }, 'claude-fast');
});

test('c2: chave desconhecida num perfil sai 1 nomeando o perfil', () => {
  refusesWith((p) => { p.profiles['claude-fast'].extra = 'x'; }, 'claude-fast');
  refusesWith((p) => { p.profiles['codex-full'].extra = 'x'; }, 'codex-full');
});

test('c2: level que não existe em niveis sai 1 nomeando o perfil', () => {
  refusesWith((p) => { p.profiles['claude-fast'].level = 'inexistente'; }, 'claude-fast');
});

test('c2: perfil Claude sem level sai 1 nomeando o perfil', () => {
  refusesWith((p) => { delete p.profiles['claude-fast'].level; }, 'claude-fast');
});

test('c2: model ou effort num perfil Claude sai 1 nomeando o perfil', () => {
  refusesWith((p) => { p.profiles['claude-fast'].model = null; }, 'claude-fast');
  refusesWith((p) => { p.profiles['claude-fast'].effort = null; }, 'claude-fast');
  refusesWith((p) => { p.profiles['claude-fast'].model = 'qualquer'; }, 'claude-fast');
});

test('c2: provider errado para o runtime sai 1 nomeando o perfil', () => {
  refusesWith((p) => { p.profiles['claude-fast'].provider = 'openai'; }, 'claude-fast');
  refusesWith((p) => { p.profiles['codex-full'].provider = 'anthropic'; }, 'codex-full');
});

test('c2: perfil Codex sem as chaves model e effort sai 1 nomeando o perfil', () => {
  refusesWith((p) => { delete p.profiles['codex-full'].model; }, 'codex-full');
  refusesWith((p) => { delete p.profiles['codex-full'].effort; }, 'codex-full');
});

test('c2: model ou effort do Codex que não é string não vazia nem null sai 1', () => {
  refusesWith((p) => { p.profiles['codex-full'].model = ''; }, 'codex-full');
  refusesWith((p) => { p.profiles['codex-full'].effort = ''; }, 'codex-full');
  refusesWith((p) => { p.profiles['codex-full'].model = 7; }, 'codex-full');
});

test('c2: nome de perfil fora de ^[a-z0-9-]+$ sai 1 nomeando o perfil', () => {
  refusesWith((p) => { p.profiles['Perfil_Ruim'] = { provider: 'anthropic', runtime: 'claude-code', level: 'rapido' }; }, 'Perfil_Ruim');
});

for (const alias of ['fable', 'opus', 'sonnet', 'haiku']) {
  test(`c2: alias Claude "${alias}" em perfil Codex sai 1 nomeando o perfil`, () => {
    refusesWith((p) => { p.profiles['codex-full'].model = `${alias}`; }, 'codex-full');
    refusesWith((p) => { p.profiles['codex-full'].model = `modelo ${alias.toUpperCase()} novo`; }, 'codex-full');
  });
}

test('c2: alias Claude só vale como palavra inteira (haikuesque no Codex é aceito)', () => {
  const r = check(fixture({ mutate: (p) => { p.profiles['codex-full'].model = 'haikuesque-1'; } }));
  assert.equal(r.status, 0, r.out);
});

test('c2: valor começando por gpt- num perfil Claude sai 1 nomeando o perfil', () => {
  // The level exists in niveis, so only the gpt- rule can refuse it.
  refuses(
    fixture({
      mutate: (p, m) => {
        m.niveis['gpt-nivel'] = { model: 'sonnet', effort: 'low' };
        p.profiles['claude-fast'].level = 'gpt-nivel';
      },
    }),
    'claude-fast',
  );
});

test('c2: classe faltando sai 1 nomeando a classe', () => {
  refusesWith((p) => { delete p.classes.high; }, 'high');
});

test('c2: classe a mais sai 1 nomeando a classe', () => {
  refusesWith((p) => { p.classes.critical = { primary: 'claude-orchestrator', fallback: [] }; }, 'critical');
});

test('c2: primary inexistente sai 1 nomeando a classe', () => {
  refusesWith((p) => { p.classes.medium.primary = 'nao-existe'; }, 'medium');
});

test('c2: fallback com perfil inexistente sai 1 nomeando a classe', () => {
  refusesWith((p) => { p.classes.low.fallback = ['nao-existe']; }, 'low');
});

test('c2: fallback com perfil repetido sai 1 nomeando a classe', () => {
  refusesWith((p) => { p.classes.high.fallback = ['claude-fast', 'claude-fast']; }, 'high');
});

test('c2: primary dentro do fallback sai 1 nomeando a classe', () => {
  refusesWith((p) => { p.classes.medium.fallback = ['claude-orchestrator']; }, 'medium');
});

test('c2: classe sem primary ou sem fallback sai 1 nomeando a classe', () => {
  refusesWith((p) => { delete p.classes.low.primary; }, 'low');
  refusesWith((p) => { delete p.classes.low.fallback; }, 'low');
});

test('c2: model-routing sem o nível usado: sai 1 nomeando o perfil', () => {
  refuses(fixture({ mutate: (p, m) => { delete m.niveis.fronteira; } }), 'claude-orchestrator');
});

// --- critério 3: fallback entre provedores ---------------------------------------------

test('c3: fallback de outro provedor sem crossProvider true sai 1 nomeando a classe', () => {
  refusesWith((p) => { p.classes.medium.fallback = ['codex-full']; }, 'medium');
  refusesWith((p) => { p.classes.medium.fallback = ['codex-full']; p.fallback = {}; }, 'medium');
});

test('c3: fallback de outro provedor com crossProvider true é aceito', () => {
  accepts(fixture({ mutate: (p) => { p.classes.medium.fallback = ['codex-full']; p.fallback.crossProvider = true; } }));
});

test('c3: fallback do mesmo provedor é aceito sem crossProvider', () => {
  accepts(fixture({ mutate: (p) => { p.classes.medium.fallback = ['claude-fast']; } }));
});

test('c3: primary Codex com fallback Claude também exige crossProvider', () => {
  refusesWith((p) => { p.classes.low = { primary: 'codex-full', fallback: ['claude-orchestrator'] }; }, 'low');
});

// --- critério 4: approved ----------------------------------------------------------------

test('c4: approved com perfil Codex incompleto usado por uma classe sai 1 nomeando o perfil', () => {
  refusesWith((p) => { p.status = 'approved'; p.classes.low.primary = 'codex-default'; }, 'codex-default');
});

test('c4: approved com perfil Codex incompleto só em fallback de uma classe também sai 1', () => {
  refusesWith((p) => {
    p.status = 'approved';
    p.fallback.crossProvider = true;
    p.classes.low.fallback = ['codex-default'];
  }, 'codex-default');
});

test('c4: approved com model completo mas effort null sai 1', () => {
  refusesWith((p) => {
    p.status = 'approved';
    p.profiles['codex-full'].effort = null;
    p.classes.low.primary = 'codex-full';
  }, 'codex-full');
});

test('c4: draft com perfil Codex incompleto usado por uma classe sai 0', () => {
  accepts(fixture({ mutate: (p) => { p.classes.low.primary = 'codex-default'; } }));
});

test('c4: approved com todos os perfis usados completos sai 0', () => {
  accepts(fixture({ mutate: (p) => { p.status = 'approved'; p.classes.low.primary = 'codex-full'; } }));
});

test('c4: approved ignora perfil incompleto que nenhuma classe usa', () => {
  accepts(fixture({ mutate: (p) => { p.status = 'approved'; } }));
});

// --- segredos (regra da fase 1 vale para a política) ------------------------------------

test('segredo: chave token/secret/password/apiKey na política sai 1', () => {
  for (const key of ['token', 'Secret', 'PASSWORD', 'apiKey']) {
    const r = check(fixture({ mutate: (p) => { p.profiles['codex-full'][key] = 'x'; } }));
    assert.equal(r.status, 1, key + '\n' + r.out);
    assert.match(r.out, new RegExp(key, 'i'), 'a violação deve nomear a chave ' + key);
  }
});

test('segredo: valor com prefixo sk-, ghp_, xoxb- ou -----BEGIN na política sai 1', () => {
  for (const v of ['sk-abc123', 'ghp_abc123', 'xoxb-abc123', 'x -----BEGIN PRIVATE KEY']) {
    const r = check(fixture({ mutate: (p) => { p.pending = [v]; } }));
    assert.equal(r.status, 1, v + '\n' + r.out);
  }
});

// --- critério 1 ---------------------------------------------------------------------------

test('c1: a política de exemplo com model-routing contendo o nível usado sai 0 com uma linha de resumo', () => {
  const r = accepts(fixture());
  assert.ok(r.stdout.trim().length > 0, 'esperava uma linha de resumo na saída padrão');
});

test('c1: pending vazio é aceito', () => {
  accepts(fixture({ mutate: (p) => { p.pending = []; } }));
});

test('c1: o exemplo literal da spec (dois perfis, classes sobre o claude-orchestrator) sai 0', () => {
  accepts(
    fixture({
      mutate: (p) => {
        delete p.profiles['claude-fast'];
        delete p.profiles['codex-full'];
        p.pending = ['modelo e esforço do Codex', 'perfis por classe de tarefa e critérios de custo e qualidade'];
      },
    }),
  );
});

// --- critério 8: uso incorreto -------------------------------------------------------------

test('c8: uso incorreto sai 2 (e não 1)', () => {
  const root = fixture();
  const cases = [
    [],
    ['inexistente', '--root', root],
    ['check', '--root'],
    ['check', '--root', path.join(root, 'nao-existe')],
    ['resolve', '--available', 'claude-code', '--root', root],
    ['resolve', '--class', 'medium', '--root', root],
    ['resolve', '--class', 'critical', '--available', 'claude-code', '--root', root],
    ['resolve', '--class', 'medium', '--available', 'openbot', '--root', root],
    ['resolve', '--class', 'medium', '--available', 'claude-code,openbot', '--root', root],
    ['resolve', '--class', 'medium', '--available', 'claude-code', '--root', path.join(root, 'nao-existe')],
  ];
  for (const args of cases) {
    const r = run(args);
    assert.equal(r.status, 2, 'args ' + JSON.stringify(args) + ' esperava saída 2, veio ' + r.status + '\n' + r.out);
  }
});

// --- critério 5: resolve --------------------------------------------------------------------

const crossPolicy = (p) => {
  p.fallback.crossProvider = true;
  p.classes.medium = { primary: 'claude-orchestrator', fallback: ['codex-full'] };
};

test('c5: com o primary disponível escolhe o primary, sem fallback usado', () => {
  const { status, json, stdout } = resolveJson(fixture(), 'medium', 'claude-code');
  assert.equal(status, 0, stdout);
  assert.equal(json.ok, true);
  assert.equal(json.class, 'medium');
  assert.equal(json.selected, 'claude-orchestrator');
  assert.equal(json.runtime, 'claude-code');
  assert.equal(json.fallbackUsed, false);
  assert.equal(json.policyStatus, 'draft');
  assert.equal(typeof json.reason, 'string');
  assert.ok(json.reason.length > 0);
  assert.deepEqual(json.skipped, []);
});

test('c5: a saída sem --json é legível e traz o perfil escolhido', () => {
  const r = resolve(fixture(), 'medium', 'claude-code');
  assert.equal(r.status, 0, r.out);
  assert.ok(r.stdout.includes('claude-orchestrator'), r.stdout);
});

test('c5: sem o runtime do primary e com fallback declarado e disponível escolhe o fallback e registra', () => {
  const root = fixture({ mutate: crossPolicy });
  const { status, json, stdout } = resolveJson(root, 'medium', 'codex');
  assert.equal(status, 0, stdout);
  assert.equal(json.ok, true);
  assert.equal(json.selected, 'codex-full');
  assert.equal(json.runtime, 'codex');
  assert.equal(json.fallbackUsed, true);
  assert.deepEqual(json.skipped, [{ profile: 'claude-orchestrator', reason: 'unavailable' }]);
  assert.ok(json.reason.length > 0);
});

test('c5: com os dois runtimes disponíveis o primary ganha do fallback', () => {
  const root = fixture({ mutate: crossPolicy });
  const { status, json } = resolveJson(root, 'medium', 'codex,claude-code');
  assert.equal(status, 0);
  assert.equal(json.selected, 'claude-orchestrator');
  assert.equal(json.fallbackUsed, false);
});

test('c5: sem fallback e primary indisponível sai 1 com unavailable listado', () => {
  const r = resolve(fixture(), 'medium', 'codex');
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /claude-orchestrator/);
  assert.match(r.out, /unavailable/);
});

test('c5: primary Codex incompleto (model null) sai 1 com model-pending listado', () => {
  const root = fixture({ mutate: (p) => { p.classes.medium.primary = 'codex-default'; } });
  const r = resolve(root, 'medium', 'codex');
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /codex-default/);
  assert.match(r.out, /model-pending/);
});

test('c5: com --json, primary Codex incompleto sem fallback também sai 1', () => {
  const root = fixture({ mutate: (p) => { p.classes.medium.primary = 'codex-default'; } });
  const { status, stdout } = resolveJson(root, 'medium', 'codex');
  assert.equal(status, 1, stdout);
});

test('c5: primary Codex incompleto cai no fallback Claude autorizado, registrando model-pending', () => {
  const root = fixture({
    mutate: (p) => {
      p.fallback.crossProvider = true;
      p.classes.medium = { primary: 'codex-default', fallback: ['claude-orchestrator'] };
    },
  });
  const { status, json, stdout } = resolveJson(root, 'medium', 'codex,claude-code');
  assert.equal(status, 0, stdout);
  assert.equal(json.selected, 'claude-orchestrator');
  assert.equal(json.fallbackUsed, true);
  assert.deepEqual(json.skipped, [{ profile: 'codex-default', reason: 'model-pending' }]);
});

test('c5: perfil Codex incompleto fora de --available é pulado como unavailable', () => {
  const root = fixture({
    mutate: (p) => {
      p.fallback.crossProvider = true;
      p.classes.medium = { primary: 'codex-default', fallback: ['claude-orchestrator'] };
    },
  });
  const { json } = resolveJson(root, 'medium', 'claude-code');
  assert.deepEqual(json.skipped, [{ profile: 'codex-default', reason: 'unavailable' }]);
  assert.equal(json.selected, 'claude-orchestrator');
});

test('c5: percorre o fallback na ordem e escolhe o primeiro escolhível', () => {
  const root = fixture({
    mutate: (p) => {
      p.fallback.crossProvider = true;
      p.classes.high = { primary: 'codex-default', fallback: ['claude-fast', 'claude-orchestrator'] };
    },
  });
  const { status, json } = resolveJson(root, 'high', 'claude-code,codex');
  assert.equal(status, 0);
  assert.equal(json.selected, 'claude-fast');
  assert.equal(json.fallbackUsed, true);
});

test('c5: nunca escolhe perfil de runtime fora de --available', () => {
  const root = fixture({ mutate: crossPolicy });
  for (const available of ['claude-code', 'codex', 'claude-code,codex']) {
    const { status, json } = resolveJson(root, 'medium', available);
    if (status === 0) assert.ok(available.split(',').includes(json.runtime), available + ' → ' + json.runtime);
  }
});

test('c5: policyStatus reflete approved', () => {
  const root = fixture({ mutate: (p) => { p.status = 'approved'; } });
  const { json } = resolveJson(root, 'low', 'claude-code');
  assert.equal(json.policyStatus, 'approved');
});

test('c5: política inválida faz o resolve sair 1', () => {
  const r = resolve(fixture({ mutate: (p) => { p.policyVersion = 9; } }), 'low', 'claude-code');
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /policyVersion/);
});

// --- critério 6: sem troca silenciosa de provedor ---------------------------------------------

test('c6: sem crossProvider nunca devolve perfil de outro provedor, nem com o outro runtime disponível', () => {
  const root = fixture({ mutate: (p) => { p.classes.low.fallback = ['claude-fast']; } });
  for (const available of ['claude-code', 'claude-code,codex']) {
    const { status, json } = resolveJson(root, 'low', available);
    assert.equal(status, 0);
    assert.equal(json.runtime, 'claude-code', available);
  }
  const r = resolve(root, 'low', 'codex');
  assert.equal(r.status, 1, r.out);
});

test('c6: política com fallback entre provedores sem crossProvider é recusada pelo resolve (sai 1), não executada', () => {
  const root = fixture({ mutate: (p) => { p.classes.medium.fallback = ['codex-full']; } });
  const r = resolve(root, 'medium', 'codex');
  assert.equal(r.status, 1, r.out);
  assert.doesNotMatch(r.stdout, /codex-full.*selected|"selected":"codex-full"/);
});

// --- critério 7: determinismo e somente leitura ------------------------------------------------

test('c7: duas chamadas com a mesma entrada dão a mesma saída', () => {
  const root = fixture({ mutate: crossPolicy });
  const a = run(['resolve', '--class', 'medium', '--available', 'codex', '--json', '--root', root]);
  const b = run(['resolve', '--class', 'medium', '--available', 'codex', '--json', '--root', root]);
  assert.equal(a.status, b.status);
  assert.equal(a.stdout, b.stdout);
  const c = run(['resolve', '--class', 'medium', '--available', 'codex', '--root', root]);
  const d = run(['resolve', '--class', 'medium', '--available', 'codex', '--root', root]);
  assert.equal(c.stdout, d.stdout);
});

test('c7: a ordem e a repetição em --available não mudam a saída', () => {
  const root = fixture({ mutate: crossPolicy });
  const a = run(['resolve', '--class', 'medium', '--available', 'codex,claude-code', '--json', '--root', root]);
  const b = run(['resolve', '--class', 'medium', '--available', 'claude-code,codex', '--json', '--root', root]);
  assert.equal(a.stdout, b.stdout);
});

test('c7: check e resolve não escrevem nada na raiz (nem mtime)', () => {
  const root = fixture({ mutate: crossPolicy });
  const before = snapshot(root);
  check(root);
  resolve(root, 'medium', 'codex');
  resolve(root, 'medium', 'claude-code', ['--json']);
  resolve(root, 'medium', 'openbot'); // usage error
  run(['check', '--root', fixture({ mutate: (p) => { p.status = 'x'; } })]);
  assert.deepEqual(snapshot(root), before);
});

test('c7: check e resolve não escrevem nada na raiz mesmo quando a política é inválida', () => {
  const root = fixture({ mutate: (p) => { p.status = 'x'; } });
  const before = snapshot(root);
  check(root);
  resolve(root, 'low', 'claude-code');
  assert.deepEqual(snapshot(root), before);
});

// --- critério 9: a política real -----------------------------------------------------------------

test('c9: a política real passa no check contra o .claude/model-routing.json real', () => {
  const r = run(['check']); // sem --root: a raiz é a do repositório que contém o script
  assert.equal(r.status, 0, r.out);
  const r2 = check(REPO);
  assert.equal(r2.status, 0, r2.out);
});

test('c9: a política real é draft, tem perfis Codex com model e effort null e crossProvider false', () => {
  const p = JSON.parse(readFileSync(path.join(REPO, POLICY), 'utf8'));
  assert.equal(p.status, 'draft');
  assert.equal(p.fallback.crossProvider, false);
  const codex = Object.values(p.profiles).filter((x) => x.runtime === 'codex');
  assert.ok(codex.length >= 1, 'esperava ao menos um perfil Codex');
  // A Fatia B da spec de paridade do Codex dá esforço aos perfis dos papéis (`roles`); os demais seguem sem.
  const roleProfiles = new Set(Object.values(p.roles ?? {}).map((e) => (typeof e === 'string' ? e : Object.values(e).find((v) => v in p.profiles))));
  for (const [name, c] of Object.entries(p.profiles).filter(([, x]) => x.runtime === 'codex')) {
    assert.equal(c.model, null);
    if (!roleProfiles.has(name)) assert.equal(c.effort, null);
  }
});

test('c9: a política real não inventa nome de modelo (perfis Claude usam level, sem model)', () => {
  const p = JSON.parse(readFileSync(path.join(REPO, POLICY), 'utf8'));
  for (const x of Object.values(p.profiles).filter((x) => x.runtime === 'claude-code')) {
    assert.equal(typeof x.level, 'string');
    assert.ok(!('model' in x) && !('effort' in x));
  }
});

test('c9: resolve --class medium --available claude-code escolhe o perfil Claude', () => {
  const r = run(['resolve', '--class', 'medium', '--available', 'claude-code', '--json']);
  assert.equal(r.status, 0, r.out);
  const json = JSON.parse(r.stdout.trim());
  assert.equal(json.ok, true);
  assert.equal(json.runtime, 'claude-code');
  assert.equal(json.policyStatus, 'draft');
  assert.equal(json.fallbackUsed, false);
  const p = JSON.parse(readFileSync(path.join(REPO, POLICY), 'utf8'));
  assert.equal(json.selected, p.classes.medium.primary);
});

test('c9: resolve --available codex falha com unavailable registrado', () => {
  const r = run(['resolve', '--class', 'medium', '--available', 'codex']);
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /unavailable/);
});

test('c9: nenhuma classe real resolve para o Codex, mesmo com os dois runtimes disponíveis', () => {
  for (const cls of ['low', 'medium', 'high']) {
    const r = run(['resolve', '--class', cls, '--available', 'claude-code,codex', '--json']);
    assert.equal(r.status, 0, r.out);
    assert.equal(JSON.parse(r.stdout.trim()).runtime, 'claude-code');
  }
});

// --- critério 10: conjunto gerenciado da fase 2 ----------------------------------------------------

// The managed-set part needs the phase 2 CLI, which is absent from this checkout: skipped (and reported) rather
// than failing for the wrong reason.
const needsCli = { skip: !existsSync(CLI) && 'scripts/k0d3r/k0d3r.mjs ausente neste checkout' };

// Fatia D, D1 (substitui o antigo "sai 1"): sem o model-routing o check sai 0 e avisa que os níveis não foram conferidos.
function assertSkipNotice(r) {
  const line = r.out.split('\n').find((l) => l.includes('model-routing.json') && /não\s+(foram|foi)\s+conferid/i.test(l));
  assert.ok(line, 'esperava uma linha dizendo que os níveis Claude não foram conferidos porque o arquivo falta:\n' + r.out);
}

test('d1: sem .claude/model-routing.json o check sai 0 e diz que os níveis dos perfis Claude não foram conferidos', () => {
  const root = fixture({ omit: [MODEL_ROUTING] });
  assert.ok(!existsSync(path.join(root, MODEL_ROUTING)), 'o fixture não pode ter o model-routing');
  assertSkipNotice(accepts(root));
});

test('d1: sem .claude/model-routing.json o resolve continua funcionando', () => {
  const root = fixture({ omit: [MODEL_ROUTING] });
  const r = resolveJson(root, 'medium', 'claude-code');
  assert.equal(r.status, 0, r.out);
  assert.equal(r.json.selected, 'claude-orchestrator');
});

test('d1: com o arquivo presente, level inexistente continua saindo 1 e o aviso de arquivo ausente não aparece', () => {
  const root = fixture({ mutate: (p) => { p.profiles['claude-fast'].level = 'nivel-que-nao-existe'; } });
  const r = refuses(root, 'claude-fast');
  assert.doesNotMatch(r.out, /não\s+(foram|foi)\s+conferid/i);
  const ok = accepts(fixture());
  assert.doesNotMatch(ok.out, /não\s+(foram|foi)\s+conferid/i);
});

test('d1: sem o arquivo, uma violação que não depende dele continua saindo 1', () => {
  refuses(fixture({ omit: [MODEL_ROUTING], mutate: (p) => { p.profiles['codex-full'].model = 'sonnet'; } }), 'codex-full');
});

function installedWithPolicy({ modelRouting }) {
  const policy = JSON.stringify(basePolicy(), null, 2) + '\n';
  const pkg = makePackage({ release: false, files: { [POLICY]: policy } });
  writeRelease(pkg);
  const project = makeProject(modelRouting ? { [MODEL_ROUTING]: JSON.stringify(baseModelRouting(), null, 2) + '\n' } : {});
  const r = installPkg(project, pkg);
  return { pkg, project, install: r };
}

test('c10: release lista a política em harness/routing/ como arquivo gerenciado', needsCli, () => {
  const policy = JSON.stringify(basePolicy(), null, 2) + '\n';
  const pkg = makePackage({ release: false, files: { [POLICY]: policy } });
  const r = runK0d3r(['release', '--source', pkg]);
  assert.equal(r.status, 0, r.out);
  const rel = JSON.parse(readFileSync(path.join(pkg, 'harness/release.json'), 'utf8'));
  const entry = rel.files.find((f) => f.path === POLICY);
  assert.ok(entry, 'harness/routing/policy.json deve estar em files do release');
  assert.equal(entry.kind, 'file');
});

test('c10: o install grava a política no projeto-alvo e o check dela passa se o alvo tem o model-routing', needsCli, () => {
  const { project, install } = installedWithPolicy({ modelRouting: true });
  assert.equal(install.status, 0, install.out);
  assert.ok(existsSync(path.join(project, POLICY)), 'a política deve ser instalada');
  const r = check(project);
  assert.equal(r.status, 0, r.out);
});

test('d1: no alvo instalado sem .claude/model-routing.json o check sai 0 com o aviso, e o resolve funciona', needsCli, () => {
  const { project, install } = installedWithPolicy({ modelRouting: false });
  assert.equal(install.status, 0, install.out);
  assert.ok(existsSync(path.join(project, POLICY)));
  assert.ok(!existsSync(path.join(project, MODEL_ROUTING)), 'o fixture não pode ter o model-routing');
  assertSkipNotice(accepts(project));
  const r = resolve(project, 'medium', 'claude-code', ['--json']);
  assert.equal(r.status, 0, r.out);
  assert.ok(!existsSync(path.join(project, MODEL_ROUTING)), 'o check não pode instalar o arquivo');
});

// --- Fatia D, D2: effort do perfil Codex ---------------------------------------------------------------

const CODEX_EFFORTS = ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max', 'ultra', 'persistent'];

test('d2: effort do Codex fora da lista sai 1 nomeando o perfil', () => {
  for (const bad of ['altissimo', 'nivel-teste', 'hgih']) {
    refusesWith((p) => { p.profiles['codex-full'].effort = bad; }, 'codex-full');
    refusesWith((p) => { p.profiles['codex-default'].effort = bad; }, 'codex-default');
  }
});

test('d2: cada effort da lista é aceito, e null continua aceito', () => {
  for (const ok of CODEX_EFFORTS) accepts(fixture({ mutate: (p) => { p.profiles['codex-full'].effort = ok; } }));
  accepts(fixture());
});

test('d2: o model do Codex continua qualquer texto não vazio que não seja nome Claude', () => {
  accepts(fixture({ mutate: (p) => { p.profiles['codex-full'].model = 'um-modelo-qualquer-123'; } }));
  refusesWith((p) => { p.profiles['codex-full'].model = ''; }, 'codex-full');
  refusesWith((p) => { p.profiles['codex-full'].model = 'opus'; }, 'codex-full');
});

test('d2: a observação do portão no CLAUDE.md deixou de prometer "sem modelo inventado"', () => {
  const row = readFileSync(path.join(REPO, 'CLAUDE.md'), 'utf8').split('\n').find((l) => l.includes('routing-policy.mjs check'));
  assert.ok(row, 'linha do portão Política de roteamento não achada');
  assert.doesNotMatch(row, /sem modelo inventado/i);
});

// Revisão das correções: um link simbólico quebrado no lugar do arquivo de níveis não é "arquivo ausente". Ele é
// recusado, e não vira o aviso de níveis não conferidos.
test('d1: .claude/model-routing.json como link simbólico quebrado é recusado, não tratado como ausente', () => {
  const root = fixture({ omit: [MODEL_ROUTING] });
  symlinkSync(path.join(root, 'nao-existe.json'), path.join(root, MODEL_ROUTING));
  const r = refuses(root, MODEL_ROUTING);
  assert.doesNotMatch(r.out, /não\s+(foram|foi)\s+conferid/i);
});
