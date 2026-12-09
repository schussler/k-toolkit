// Critérios 2 (parte das skills) e 3 da fatia C de docs/implemented/processo/k-toolkit-agents-por-stack.md, com o
// pacote real: a tabela "Resultado da instalação" conferida como conjunto exato do que cada `--with` instala além de
// um `init` sem `--with` no mesmo pacote (skills em .agents/skills e adaptadores de agent em .claude/agents); init sem
// `--with` sem nenhum item novo; segundo init sem mudar byte; update mantendo o que o `--with` trouxe; doctor com 0.
// A comparação é contra o init sem `--with`, e não contra totais, para os itens padrao não entrarem na conta.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import {
  assertExit, changedPaths, cleanup, cloneProject, existsRel, installer, makeEnv, makePackage, makeProject, presentRel,
  readManifest, readPkgJson, readRel, snapshot,
} from './helpers.mjs';

const ALL_HARNESS = ['--harness', 'claude,opencode,codex'];
const V2 = '0.99.0';
const V2_LINE = `\nLinha nova da versão ${V2} do pacote.\n`;

const NEW_SKILLS = {
  'k-postgres': 'toolkit/stack',
  'postgres-patterns': 'toolkit/stack',
  'database-migrations': 'toolkit/stack',
  'contract-first': 'toolkit/opcional',
  'docker-patterns': 'toolkit/opcional',
  'deployment-patterns': 'toolkit/opcional',
};
const NEW_AGENTS = ['go-reviewer', 'react-reviewer', 'vue-reviewer', 'database-reviewer', 'rag-pipeline-reviewer'];

/** A tabela "Resultado da instalação" da spec, mais o ciclo k-react-test → k-react e as três opcional. */
const CASES = [
  { with: 'k-go', skills: ['k-go', 'k-go-test'], agents: ['go-reviewer'] },
  { with: 'k-react', skills: ['k-react', 'k-react-test'], agents: ['react-reviewer'] },
  { with: 'k-react-test', skills: ['k-react', 'k-react-test'], agents: ['react-reviewer'] },
  { with: 'k-vue', skills: ['k-vue'], agents: ['vue-reviewer'] },
  { with: 'k-postgres', skills: ['k-postgres', 'postgres-patterns', 'database-migrations'], agents: ['database-reviewer'] },
  { with: 'rag-pipeline-reviewer', skills: [], agents: ['rag-pipeline-reviewer'] },
  { with: 'contract-first', skills: ['contract-first'], agents: [] },
  { with: 'docker-patterns', skills: ['docker-patterns'], agents: [] },
  { with: 'deployment-patterns', skills: ['deployment-patterns'], agents: [] },
];

// Só stacks: o init repetido e o update com agent opcional são da fatia A (tests/install/agents-stack.test.mjs).
const SELECTED = 'k-go,k-react,k-postgres';
const SELECTED_SKILLS = ['k-go', 'k-go-test', 'k-react', 'k-react-test', 'k-postgres', 'postgres-patterns', 'database-migrations'];
const SELECTED_AGENTS = ['go-reviewer', 'react-reviewer', 'database-reviewer'];

const agentAdapters = (id) => [`.claude/agents/${id}.md`, `.opencode/agents/${id}.md`, `.codex/agents/${id}.toml`];
const skillPaths = (id) => [`.agents/skills/${id}`, `.claude/skills/${id}`];

let pkg;
let k;
let kV2;
let plain;

/** Pacote com versão nova, com o SKILL.md de cada skill selecionada mudado (quando existe). */
function makeV2() {
  const p = makePackage();
  writeFileSync(path.join(p, 'package.json'), `${JSON.stringify({ ...readPkgJson(p), version: V2 }, null, 2)}\n`);
  for (const id of SELECTED_SKILLS) {
    const rel = path.join('toolkit', 'stack', id, 'SKILL.md');
    // Sem o conteúdo da skill o before() não pode quebrar: o teste falha depois, com o motivo.
    if (existsSync(path.join(p, rel))) writeFileSync(path.join(p, rel), `${readRel(p, rel)}${V2_LINE}`);
  }
  return p;
}

before(() => {
  pkg = makePackage();
  const env = makeEnv({ codex: '0.173.0' });
  k = installer(pkg, env);
  kV2 = installer(makeV2(), env);
  plain = makeProject();
  assertExit(k('init', plain, [...ALL_HARNESS, '--yes']), 0, 'init sem --with');
});
after(cleanup);

function initWith(ids) {
  const target = makeProject();
  assertExit(k('init', target, [...ALL_HARNESS, '--with', ids, '--yes']), 0, `init --with ${ids}`);
  return target;
}

const listing = (root, rel) => (existsRel(root, rel) ? readdirSync(path.join(root, rel)).sort() : []);
const beyondPlain = (target, rel) => {
  const base = new Set(listing(plain, rel));
  return listing(target, rel).filter((name) => !base.has(name));
};
const presentOf = (root, rels) => rels.filter((rel) => presentRel(root, rel));
const missingOf = (root, rels) => rels.filter((rel) => !existsRel(root, rel));

/** Arquivos de `toolkit/<dir>/<id>` no pacote que faltam ou diferem em `.agents/skills/<id>` do alvo. */
function skillProblems(target, id) {
  const src = `${NEW_SKILLS[id] ?? 'toolkit/stack'}/${id}`;
  if (!existsRel(pkg, `${src}/SKILL.md`)) return [`${src}/SKILL.md: não existe no pacote`];
  const files = [];
  const walk = (rel) => {
    for (const e of readdirSync(path.join(pkg, src, rel), { withFileTypes: true })) {
      const child = path.join(rel, e.name);
      if (e.isDirectory()) walk(child);
      else files.push(child);
    }
  };
  walk('');
  return files.flatMap((f) => {
    const dest = `.agents/skills/${id}/${f}`;
    if (!existsRel(target, dest)) return [`${dest}: não instalado`];
    const same = readFileSync(path.join(target, dest)).equals(readFileSync(path.join(pkg, src, f)));
    return same ? [] : [`${dest}: difere de ${src}/${f}`];
  });
}

// --- critério 3: sem --with, nenhum item novo ---------------------------------------------------------------------

test('criterio 3: init sem --with não instala nenhuma das skills novas (nem cópia, nem link)', () => {
  assert.ok(existsRel(plain, '.agents/skills'), 'controle: o init sem --with não instalou nenhuma skill');
  assert.deepEqual(presentOf(plain, Object.keys(NEW_SKILLS).flatMap(skillPaths)), []);
});

test('criterio 3: init sem --with não instala adaptador de nenhum dos agents novos', () => {
  assert.ok(existsRel(plain, '.claude/agents/typescript-reviewer.md'), 'controle: o init sem --with não instalou o padrao');
  assert.deepEqual(presentOf(plain, NEW_AGENTS.flatMap(agentAdapters)), []);
});

test('criterio 3: init sem --with também não traz k-go-test nem k-react-test', () => {
  assert.deepEqual(presentOf(plain, ['k-go-test', 'k-react-test'].flatMap(skillPaths)), []);
});

// --- critério 2: o que cada --with instala além do padrão ---------------------------------------------------------

for (const c of CASES) {
  test(`criterio 2: init --with ${c.with} instala além do padrão exatamente as skills ${JSON.stringify(c.skills)} e os agents ${JSON.stringify(c.agents)}`, () => {
    const target = initWith(c.with);
    assert.deepEqual(beyondPlain(target, '.agents/skills'), [...c.skills].sort(), 'skills além do init sem --with');
    assert.deepEqual(beyondPlain(target, '.claude/agents'), c.agents.map((a) => `${a}.md`).sort(), 'agents além do init sem --with');
  });
}

for (const id of Object.keys(NEW_SKILLS)) {
  const via = CASES.find((c) => c.skills.includes(id)).with;
  test(`criterio 2: ${id} instalada por --with ${via} é a cópia byte a byte de ${NEW_SKILLS[id]}/${id}, com o link do Claude`, () => {
    const target = initWith(via);
    assert.deepEqual(skillProblems(target, id), []);
    assert.ok(presentRel(target, `.claude/skills/${id}`), `.claude/skills/${id} não foi criado`);
  });
}

test('criterio 2: o manifesto guarda no campo stack as skills resolvidas de --with k-postgres, com as dependências', () => {
  const stack = readManifest(initWith('k-postgres')).stack;
  assert.ok(Array.isArray(stack), `stack do manifesto: ${JSON.stringify(stack)}`);
  const missing = ['k-postgres', 'postgres-patterns', 'database-migrations'].filter((id) => !stack.includes(id));
  assert.deepEqual(missing, [], `stack do manifesto: ${JSON.stringify(stack)}`);
});

// --- critério 3: init repetido, update, doctor --------------------------------------------------------------------

test(`criterio 3: um segundo init com --with ${SELECTED} não muda byte`, () => {
  const target = initWith(SELECTED);
  assert.deepEqual(missingOf(target, ['k-go-test', 'postgres-patterns'].map((id) => `.agents/skills/${id}/SKILL.md`)), [],
    'controle: as dependências novas não foram instaladas');
  const before = snapshot(target);
  assertExit(k('init', target, [...ALL_HARNESS, '--with', SELECTED, '--yes']), 0, 'segundo init');
  assert.deepEqual(changedPaths(before, snapshot(target)), [], 'o segundo init mudou arquivos');
});

test(`criterio 3: update para um pacote novo mantém as skills e os agents que --with ${SELECTED} instalou, e atualiza as skills`, () => {
  const target = initWith(SELECTED);
  assertExit(kV2('update', target, ['--yes']), 0, 'update para o pacote novo');
  assert.deepEqual(missingOf(target, SELECTED_SKILLS.map((id) => `.agents/skills/${id}/SKILL.md`)), [], 'skills que o update tirou');
  assert.deepEqual(missingOf(target, SELECTED_AGENTS.flatMap(agentAdapters)), [], 'adaptadores que o update tirou');
  const stale = SELECTED_SKILLS.filter((id) => !readRel(target, `.agents/skills/${id}/SKILL.md`).includes(V2_LINE.trim()));
  assert.deepEqual(stale, [], 'skills que o update não trouxe da versão nova');
});

test('criterio 3: update de uma instalação sem --with continua sem os itens novos', () => {
  const target = cloneProject(plain);
  assertExit(kV2('update', target, ['--yes']), 0, 'update para o pacote novo');
  assert.deepEqual(presentOf(target, [...Object.keys(NEW_SKILLS).flatMap(skillPaths), ...NEW_AGENTS.flatMap(agentAdapters)]), []);
});

test('criterio 3: doctor sai com 0 na instalação limpa sem --with', () => {
  assertExit(k('doctor', cloneProject(plain)), 0, 'doctor sem --with');
});

test(`criterio 3: doctor sai com 0 na instalação limpa com --with ${SELECTED},contract-first,docker-patterns,deployment-patterns,k-vue`, () => {
  const target = initWith(`${SELECTED},contract-first,docker-patterns,deployment-patterns,k-vue`);
  assert.ok(existsRel(target, '.agents/skills/k-postgres/SKILL.md'), 'controle: k-postgres não foi instalada');
  assertExit(k('doctor', target), 0, 'doctor com --with');
});
