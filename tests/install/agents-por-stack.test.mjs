// Critério 2, parte dos agents, da fatia B de docs/in-progress/processo/k-toolkit-agents-por-stack.md: com o pacote
// real, `--with <skill stack>` instala os adaptadores do revisor daquela stack e `--with rag-pipeline-reviewer`
// instala o agent opcional; os adaptadores saem só para os harnesses escolhidos. As skills que as dependências
// novas trazem (k-go-test, k-react-test, postgres-patterns, database-migrations) são da fatia C e não entram aqui.
// Cada adaptador instalado é comparado, byte a byte, ao versionado no pacote (a saída do render).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import {
  assertExit, cleanup, existsRel, installer, makeEnv, makePackage, makeProject, presentRel, readRel,
} from './helpers.mjs';

const ALL_HARNESS = ['--harness', 'claude,opencode,codex'];

const ADAPTER = {
  claude: (id) => `.claude/agents/${id}.md`,
  opencode: (id) => `.opencode/agents/${id}.md`,
  codex: (id) => `.codex/agents/${id}.toml`,
};
const adapters = (id, harnesses = Object.keys(ADAPTER)) => harnesses.map((h) => ADAPTER[h](id));

/** `--with` → o revisor que ele traz (tabela "Resultado da instalação" da spec). */
const CASES = [
  { with: 'k-go', agent: 'go-reviewer', skill: 'k-go' },
  { with: 'k-react', agent: 'react-reviewer', skill: 'k-react' },
  { with: 'k-vue', agent: 'vue-reviewer', skill: 'k-vue' },
  { with: 'k-postgres', agent: 'database-reviewer', skill: 'k-postgres' },
  { with: 'rag-pipeline-reviewer', agent: 'rag-pipeline-reviewer', skill: null },
];
const NEW_AGENTS = CASES.map((c) => c.agent);

let pkg;
let k;

before(() => {
  pkg = makePackage();
  k = installer(pkg, makeEnv({ codex: '0.173.0' }));
});
after(cleanup);

function initWith(id, harness = ALL_HARNESS) {
  const target = makeProject();
  assertExit(k('init', target, [...harness, '--with', id, '--yes']), 0, `init --with ${id}`);
  return target;
}

/** Adaptadores que faltam ou que diferem do versionado no pacote. */
function adapterProblems(target, id, harnesses) {
  return adapters(id, harnesses).flatMap((rel) => {
    if (!existsRel(target, rel)) return [`${rel}: não instalado`];
    if (!existsRel(pkg, rel)) return [`${rel}: o pacote não tem o adaptador versionado`];
    return readRel(target, rel) === readRel(pkg, rel) ? [] : [`${rel}: difere do adaptador do pacote`];
  });
}

for (const c of CASES) {
  test(`criterio 2: init --with ${c.with} instala nos três harnesses os adaptadores do ${c.agent}, iguais aos do pacote`, () => {
    const target = initWith(c.with);
    if (c.skill) assert.ok(existsRel(target, `.agents/skills/${c.skill}/SKILL.md`), `a skill ${c.skill} não foi instalada`);
    else assert.equal(presentRel(target, `.agents/skills/${c.agent}`), false, `o agent ${c.agent} foi instalado como skill`);
    assert.deepEqual(adapterProblems(target, c.agent, ['claude', 'opencode', 'codex']), []);
    const others = NEW_AGENTS.filter((a) => a !== c.agent)
      .flatMap((a) => adapters(a).filter((rel) => presentRel(target, rel)));
    assert.deepEqual(others, [], `--with ${c.with} instalou adaptadores de outros revisores novos`);
  });

  test(`criterio 2: init --with ${c.with} só com claude e opencode instala o ${c.agent} nesses dois e não no Codex`, () => {
    const target = initWith(c.with, ['--harness', 'claude,opencode']);
    assert.deepEqual(adapterProblems(target, c.agent, ['claude', 'opencode']), []);
    assert.equal(presentRel(target, ADAPTER.codex(c.agent)), false, `${ADAPTER.codex(c.agent)} instalado sem o Codex escolhido`);
  });
}
