// Tests da Fatia C de docs/in-progress/processo/harness-codex-paridade.md (C1-C5). C6 é [Codex real] e não roda aqui.
// Run: node --test scripts/harness/codex-roles.test.mjs
// O gerador é exercitado só pela linha de comando da spec (`node scripts/harness/codex-roles.mjs check|apply`), com a
// raiz no cwd, sobre raízes descartáveis; a spec não nomeia flag de raiz. Recusas vêm antes dos sucessos.

import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = path.join(HERE, 'codex-roles.mjs');
const REPO = path.resolve(HERE, '..', '..');
const ROLES = ['test-author', 'acceptance-verifier'];
const AGENT = (r) => `.claude/agents/${r}.md`;
const TOML = (r) => `.codex/agents/${r}.toml`;
const POLICY = 'harness/routing/policy.json';
const SUPPORT = ['.claude/model-routing.json', 'harness/core/contract.json'];

const roots = [];
after(() => { for (const r of roots) rmSync(r, { recursive: true, force: true }); });

const read = (root, rel) => readFileSync(path.join(root, rel), 'utf8');
const put = (root, rel, content) => { mkdirSync(path.dirname(path.join(root, rel)), { recursive: true }); writeFileSync(path.join(root, rel), content); };

// Sem o guard, um script ausente sai 1 e passaria por recusa; uma exceção também sai 1 e leria como recusa.
function run(cwd, command) {
  assert.ok(existsSync(SCRIPT), 'o script não existe: ' + SCRIPT);
  const r = spawnSync(process.execPath, [SCRIPT, command], { encoding: 'utf8', cwd, timeout: 20000 });
  assert.doesNotMatch(r.stderr, /^\s+at .+:\d+:\d+\)?$/m, 'o script quebrou em vez de responder:\n' + r.stderr);
  return { status: r.status, out: r.stdout + r.stderr };
}

// Valor de uma chave de nível superior escrita em uma linha: key = "valor".
const topString = (toml, key) => toml.match(new RegExp('^' + key + '\\s*=\\s*"([^"\\n]*)"', 'm'))?.[1];
const hasTopKey = (toml, key) => new RegExp('^' + key + '\\s*=', 'm').test(toml);

function profileOf(policy, role) {
  const entry = policy.roles[role];
  if (typeof entry === 'string') return entry;
  const key = Object.keys(entry).find((k) => typeof entry[k] === 'string' && entry[k] in policy.profiles);
  return entry[key];
}
const policyEffort = (policy, role) => policy.profiles[profileOf(policy, role)].effort;

// Raiz com a política e os agents reais e, quando `withToml`, os .toml reais do repositório.
function fixture({ withToml = true, withAgents = true } = {}) {
  const root = mkdtempSync(path.join(tmpdir(), 'codex-roles-'));
  roots.push(root);
  for (const f of [POLICY, ...SUPPORT]) put(root, f, read(REPO, f));
  if (withAgents) for (const r of ROLES) put(root, AGENT(r), read(REPO, AGENT(r)));
  if (withToml) for (const r of ROLES) {
    assert.ok(existsSync(path.join(REPO, TOML(r))), 'o repositório não tem ' + TOML(r));
    put(root, TOML(r), read(REPO, TOML(r)));
  }
  return root;
}

function refuses(root, file) {
  const r = run(root, 'check');
  assert.equal(r.status, 1, 'esperava saída 1, veio ' + r.status + '\n' + r.out);
  assert.ok(r.out.split('\n').some((l) => l.includes(file)), 'nenhuma linha nomeia ' + file + ':\n' + r.out);
}
// Controle: antes de provocar a deriva, a raiz em ordem tem de passar.
function controlPasses(root) {
  const r = run(root, 'check');
  assert.equal(r.status, 0, 'controle: a raiz em ordem deveria passar\n' + r.out);
}

// --- C2: recusas (deriva) ----------------------------------------------------------------------------

for (const role of ROLES) {
  test(`C2: corpo do agent do Claude muda sozinho, check sai 1 nomeando ${TOML(role)}`, () => {
    const root = fixture();
    controlPasses(root);
    put(root, AGENT(role), read(root, AGENT(role)) + '\nLINHA-NOVA-DE-DERIVA-XYZ.\n');
    refuses(root, TOML(role));
  });

  test(`C2: esforço da política muda sozinho, check sai 1 nomeando ${TOML(role)}`, () => {
    const root = fixture();
    controlPasses(root);
    const p = JSON.parse(read(root, POLICY));
    const novo = policyEffort(p, role) === 'xhigh' ? 'low' : 'xhigh';
    p.profiles[profileOf(p, role)].effort = novo;
    put(root, POLICY, JSON.stringify(p, null, 2) + '\n');
    refuses(root, TOML(role));
  });

  test(`C2: o próprio ${TOML(role)} muda sozinho, check sai 1 nomeando o arquivo`, () => {
    const root = fixture();
    controlPasses(root);
    put(root, TOML(role), read(root, TOML(role)) + '\n# editado à mão\n');
    refuses(root, TOML(role));
  });

  test(`C2: ${TOML(role)} apagado, check sai 1 nomeando o arquivo`, () => {
    const root = fixture();
    controlPasses(root);
    unlinkSync(path.join(root, TOML(role)));
    refuses(root, TOML(role));
  });
}

// --- C2: apply regenera ------------------------------------------------------------------------------

for (const role of ROLES) {
  test(`C2: apply regenera ${TOML(role)} adulterado byte a byte igual ao do repositório, e check passa`, () => {
    const root = fixture();
    put(root, TOML(role), read(root, TOML(role)).replace(/model_reasoning_effort\s*=\s*"[^"]*"/, 'model_reasoning_effort = "none"') + '\n# lixo\n');
    const a = run(root, 'apply');
    assert.equal(a.status, 0, a.out);
    assert.equal(read(root, TOML(role)), read(REPO, TOML(role)));
    assert.equal(run(root, 'check').status, 0);
  });

  test(`C2: apply leva a mudança do corpo do agent do Claude para o developer_instructions de ${role}`, () => {
    const root = fixture();
    put(root, AGENT(role), read(root, AGENT(role)) + '\nMARCADOR-DE-CORPO-QWERTY.\n');
    const a = run(root, 'apply');
    assert.equal(a.status, 0, a.out);
    assert.ok(read(root, TOML(role)).includes('MARCADOR-DE-CORPO-QWERTY'));
    assert.equal(run(root, 'check').status, 0);
  });

  test(`C2: apply leva o esforço da política para ${TOML(role)} e continua sem model`, () => {
    const root = fixture();
    const p = JSON.parse(read(root, POLICY));
    const novo = policyEffort(p, role) === 'xhigh' ? 'low' : 'xhigh';
    p.profiles[profileOf(p, role)].effort = novo;
    put(root, POLICY, JSON.stringify(p, null, 2) + '\n');
    const a = run(root, 'apply');
    assert.equal(a.status, 0, a.out);
    const toml = read(root, TOML(role));
    assert.equal(topString(toml, 'model_reasoning_effort'), novo);
    assert.equal(hasTopKey(toml, 'model'), false, 'o papel não pode fixar model');
    assert.equal(run(root, 'check').status, 0);
  });

  test(`C2: apply numa raiz sem ${TOML(role)} cria o arquivo`, () => {
    const root = fixture({ withToml: false });
    const a = run(root, 'apply');
    assert.equal(a.status, 0, a.out);
    assert.ok(existsSync(path.join(root, TOML(role))));
    assert.equal(run(root, 'check').status, 0);
  });
}

test('C2: apply não altera os agents do Claude nem a política (a fonte é só lida)', () => {
  const root = fixture({ withToml: false });
  const antes = [POLICY, ...ROLES.map(AGENT)].map((f) => read(root, f));
  assert.equal(run(root, 'apply').status, 0);
  assert.deepEqual([POLICY, ...ROLES.map(AGENT)].map((f) => read(root, f)), antes);
});

test('C2: check no repositório real sai 0 (os .toml batem com o gerado)', () => {
  const r = run(REPO, 'check');
  assert.equal(r.status, 0, r.out);
});

// Plano de build da spec (Fatia C, "cuidado conhecido"): projeto instalado sem .claude/agents/.
test('C2 (plano): check sem .claude/agents/ não quebra e sai 0, conferindo só o que existe', () => {
  const root = fixture({ withAgents: false });
  const r = run(root, 'check');
  assert.equal(r.status, 0, r.out);
});

// --- C1: os arquivos ---------------------------------------------------------------------------------

for (const role of ROLES) {
  test(`C1: ${TOML(role)} tem name, description, developer_instructions e o esforço da política, e não tem model`, () => {
    assert.ok(existsSync(path.join(REPO, TOML(role))), 'não existe ' + TOML(role));
    const toml = read(REPO, TOML(role));
    assert.equal(topString(toml, 'name'), role);
    assert.ok((topString(toml, 'description') ?? '').length > 0, 'description ausente ou vazia');
    assert.ok(hasTopKey(toml, 'developer_instructions'), 'developer_instructions ausente');
    const esperado = policyEffort(JSON.parse(read(REPO, POLICY)), role);
    assert.ok(esperado, 'a política não traz o esforço do papel');
    assert.equal(topString(toml, 'model_reasoning_effort'), esperado);
    assert.equal(hasTopKey(toml, 'model'), false, 'o papel não pode fixar model (herda o da sessão)');
  });
}

// --- C3: conteúdo das instruções ---------------------------------------------------------------------

test('C3: developer_instructions do test-author traz a fonte única (a spec) e o limite de só criar arquivos de teste', () => {
  const t = read(REPO, TOML('test-author')).toLowerCase();
  assert.ok(t.includes('a sua única fonte do comportamento é a spec'), 'falta "a sua única fonte do comportamento é a spec"');
  assert.ok(t.includes('só arquivos de teste'), 'falta o limite de só arquivos de teste');
});

test('C3: developer_instructions do acceptance-verifier traz "você não edita nada" e o formato do relatório', () => {
  const t = read(REPO, TOML('acceptance-verifier')).toLowerCase();
  assert.ok(t.includes('você não edita nada'), 'falta "você não edita nada"');
  assert.ok(t.includes('tabela'), 'falta a tabela por critério');
  for (const v of ['visto funcionando', 'falhou', 'não conferido']) assert.ok(t.includes(v), 'falta o veredito ' + v);
});

// --- C4 e C5: a skill --------------------------------------------------------------------------------

const SKILL = read(REPO, '.agents/skills/k0d3r-task/SKILL.md');
const section = (n) => {
  const s = SKILL.split(/^## /m).find((p) => p.startsWith(`Etapa ${n} `));
  assert.ok(s, 'a skill não tem a Etapa ' + n);
  return s;
};

test('C4: a Etapa 3 manda chamar o papel test-author com só o caminho da spec', () => {
  const s = section(3);
  assert.ok(s.includes('test-author'), 'a Etapa 3 não nomeia o papel test-author');
  assert.match(s, /só o caminho da spec/);
});

test('C4: a Etapa 4 manda chamar o papel acceptance-verifier com só o caminho da spec e a ref base', () => {
  const s = section(4);
  assert.ok(s.includes('acceptance-verifier'), 'a Etapa 4 não nomeia o papel acceptance-verifier');
  assert.match(s, /só o caminho da spec e a ref base/);
});

test('C4: o texto antigo "se a ferramenta permitir" saiu da skill', () => {
  assert.doesNotMatch(SKILL, /se a\s+ferramenta\s+permitir/i);
});

test('C4: a entrega diz em uma linha se a conferência foi do papel ou da própria sessão, e por quê', () => {
  const s = section(5);
  assert.match(s, /própria sessão/);
  assert.match(s, /indispon[ií]vel/);
  assert.match(s, /multiagente/);
});

test('C5: as Etapas 3 e 4 mandam conferir git status depois de cada chamada de papel e relatar o que mudou', () => {
  for (const n of [3, 4]) {
    const s = section(n);
    assert.match(s, /git status/, `a Etapa ${n} não manda conferir git status`);
    assert.match(s, /relat/i, `a Etapa ${n} não manda relatar o que mudou`);
  }
});
