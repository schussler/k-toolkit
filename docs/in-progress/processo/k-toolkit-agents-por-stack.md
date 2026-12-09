---
codigo:
  - scripts/catalog/catalog-check.mjs
  - scripts/install/payload.mjs
  - toolkit/catalog.json
conferido-em: 2026-12-09
---

# K Toolkit — revisores por stack, opcionais e paridade de migração

> Spec nova, a partir do inventário dos quatro projetos que migram para o toolkit (Extractor-webdiet,
> mn-clinic, CRM-v0, nina-v1). Depende de [`k-toolkit-revisores-e-portoes.md`](../../implemented/processo/k-toolkit-revisores-e-portoes.md),
> que criou o estado `opcional` para skills e o `typescript-reviewer` como `padrao`.
> Construção autorizada pela pessoa em 2026-12-09 ("faça todas as fases"), depois de aprovar o roadmap que
> põe a parada desta spec na fase 5. As decisões marcadas "proposta do agente" seguem como propostas até a
> graduação.

## Propósito

Levar para o catálogo os itens que o inventário apontou como lacuna genérica, com cada stack trazendo o seu
revisor, e fechar a paridade de migração: cada item dos quatro projetos tem correspondente no toolkit ou está
declarado local, com o motivo.

## Comportamento atual e evidências

- **A pré-condição pedida não existe hoje** (conferido em 2026-12-08, `1f09506`):
  - `scripts/catalog/catalog-check.mjs#checkAgentContent` recusa agent fora de `padrao` ("agent só pode ser
    padrao");
  - `scripts/install/payload.mjs#resolveSkills` aceita em `--with` só `skill` de estado `stack` ou `opcional`;
  - o payload instala **todos** os papéis de `toolkit/agents/` (`claudeArtifacts`, `opencodeArtifacts` e
    `codexArtifacts` percorrem `plan.roles` inteiro): não há seleção de papéis.
- `k-go` e `k-react` não puxam a skill de testes: `k-go` tem `dependencias: []`; só `k-react-test` depende de
  `k-react`.
- Nenhum dos itens novos está no catálogo. Todos existem no ECC em `76aaa77` (MIT, `LICENSE` conferido):
  `agents/{go,react,vue,database,rag-pipeline}-reviewer.md` e
  `skills/{postgres-patterns,database-migrations,contract-first,docker-patterns,deployment-patterns}/SKILL.md`.
- As cópias do CRM-v0 (`~/projects/k0d3r/CRM-v0`, `db9cd27`) diferem do ECC só no frontmatter (`model:`) e em
  2 a 3 linhas; a do `vue-reviewer` em 21 linhas. O porte usa a canônica do ECC.
- O upstream não cita caminho de harness nem link relativo. Cita itens que o toolkit não tem: `golang-patterns`
  (go-reviewer), `react-patterns`/`react-testing`, `rules/react/*` e `/react-review` (react-reviewer),
  `vue-patterns`, `rules/vue/*` e `/vue-review` (vue-reviewer), `clickhouse-io` e `backend-patterns`
  (postgres-patterns). Os agents trazem `model: sonnet` e `tools:`.

## Comportamento desejado

### Modelo do catálogo (fatia A)

- **`agent` + `stack`** passa a valer. O item ganha o campo `stack: "<id>"`, que aponta para uma skill de estado
  `stack` do catálogo. O `catalog-check` recusa agent `stack` sem `stack`, com `stack` que não existe, ou que
  aponta para item que não é skill `stack` (agent órfão).
- **`agent` + `opcional`** passa a valer, sem `stack`.
- O contrato de todo agent continua em `toolkit/agents/<id>.md`, com as mesmas conferências (`name`,
  `description`, `caminho`).
- **Instalação.** `--with` aceita skill `stack`/`opcional` (como hoje) e agent `opcional`. As skills resolvidas
  com dependências, como hoje. Os agents instalados são os `padrao`, os `opcional` pedidos e os `stack` cujo
  `stack` está entre as skills resolvidas. `--with` direto de agent `stack` sai com 2 e diz qual stack o traz.
- **Seleção de papéis no payload.** Os adaptadores de Claude, OpenCode e Codex saem só dos agents instalados.
  O campo `stack` do manifesto guarda, como antes, as skills resolvidas (com dependências) e passa a guardar
  também os agents `opcional` pedidos, sem estado. `update`, `remove` e `doctor` seguem o manifesto. (Corrigido
  na fatia A, 2026-12-09: o texto aprovado dizia "os ids pedidos", mas o campo já guardava as skills
  resolvidas; o comportamento não mudou.)
- Neste repositório, o `render` continua gerando os adaptadores de todos os contratos de `toolkit/agents/`.

### Agents (fatia B)

| id | estado | stack | origem |
| --- | --- | --- | --- |
| `go-reviewer` | `stack` | `k-go` | ECC `agents/go-reviewer.md` |
| `react-reviewer` | `stack` | `k-react` | ECC `agents/react-reviewer.md` |
| `vue-reviewer` | `stack` | `k-vue` | ECC `agents/vue-reviewer.md` |
| `database-reviewer` | `stack` | `k-postgres` | ECC `agents/database-reviewer.md` |
| `rag-pipeline-reviewer` | `opcional` | — | ECC `agents/rag-pipeline-reviewer.md` |

Porte mínimo, como o do `typescript-reviewer`:

- frontmatter do toolkit (`capacidades` `ler` e `shell`), sem `model:`, `effort:` e `tools:`;
- descrição que diz quando usar, sem "MUST BE USED";
- corpo preservado, exceto as citações a itens que o toolkit não tem, que passam a apontar para o equivalente
  (`golang-patterns` → `k-go`; `react-patterns`/`react-testing` → `k-react`/`k-react-test`; `vue-patterns` →
  `k-vue`; `rules/*` e comandos `/x-review` saem).

### Skills (fatia C)

- `k-postgres`: skill `stack` nova, em `toolkit/stack/k-postgres/SKILL.md`. É um índice curto, escrito aqui,
  que diz quando usar cada skill da stack e o revisor dela, com `dependencias: ["postgres-patterns",
  "database-migrations"]`.
- `postgres-patterns` e `database-migrations`: skills `stack` em `toolkit/stack/<id>/`, conteúdo do ECC. Do
  "Related" da `postgres-patterns` saem `clickhouse-io` e `backend-patterns`.
- `contract-first`, `docker-patterns` e `deployment-patterns`: skills `opcional` em `toolkit/opcional/<id>/`,
  conteúdo do ECC.
- `k-go` passa a depender de `k-go-test`, e `k-react` de `k-react-test`. Isso fecha um ciclo com o
  `k-react-test → k-react` que já existe; o `resolveSkills` já trata ciclo.
- Cada item novo entra com `adaptacao` dizendo o que mudou.

Resultado da instalação:

| Comando | Instala além do padrão |
| --- | --- |
| `--with k-go` | `k-go`, `k-go-test`, `go-reviewer` |
| `--with k-react` | `k-react`, `k-react-test`, `react-reviewer` |
| `--with k-vue` | `k-vue`, `vue-reviewer` |
| `--with k-postgres` | `k-postgres`, `postgres-patterns`, `database-migrations`, `database-reviewer` |
| `--with rag-pipeline-reviewer` | `rag-pipeline-reviewer` |
| sem `--with` | nenhum deles |

### Contagens e docs (fatia D)

- 21 contratos em `toolkit/agents/` e 21 adaptadores por harness neste repositório: 16 `padrao`, 4 `stack` e 1
  `opcional`.
- Skills `opcional`: `accessibility` mais as 3 novas.
- Testes e docs que contam agents, estados ou ids de stack são atualizados, cada número conferido contra o
  catálogo.

### Ensaio por projeto (fatia E)

Os quatro projetos são somente leitura. Para cada um, uma cópia em `$TMPDIR`:

| Projeto | Origem da cópia |
| --- | --- |
| Extractor-webdiet | `git archive 5915b2f` de `~/orca/projects/Extractor-webdiet` (antes da migração) |
| mn-clinic | `~/projects/mn-tech/mn-clinic`, `main` (`34dfddde9`) |
| CRM-v0 | `~/projects/k0d3r/CRM-v0`, `plataforma-e-telas` (`db9cd27`) |
| nina-v1 | worktree ativa `~/orca/workspaces/nina-v1/daggertooth` (`77810ee`) |

- Na cópia: rodar os portões do projeto, instalar com `k-toolkit init . --harness claude,opencode --with <ids>`
  e rodar os portões de novo, com o mesmo resultado.
- Os ids vêm da stack de cada projeto, lida no ensaio.
- Cada item do inventário do projeto (agents, commands, skills, hooks, rules, MCPs) recebe uma linha:
  correspondente no toolkit, local (com motivo), descartado (com o substituto) ou perda aceita.
- Para cada item instalado, conferir que o harness o descobre: o arquivo está onde o Claude e o OpenCode o leem
  (`.claude/agents`, `.claude/skills`, `.opencode/agents`, `.agents/skills`), mais o `doctor` com 0.
- O `git status` dos quatro projetos continua vazio.
- A tabela vai para esta spec, na seção "Paridade de migração".

## Ferramentas do catálogo para esta tarefa

Os itens novos são o objeto da tarefa. Nenhum outro item do catálogo é adotado.

## Perdas aceitas e itens que ficam locais (decisão da pessoa, 2026-12-08)

- **Descartados, com substituto:**

  | Item | Substituto |
  | --- | --- |
  | `go-build-resolver`, `build-error-resolver` | `k-build-fix` |
  | `security-scan` (skill) | `k-scan` |
  | `safety-guard` | `guard-shell` |
  | `frontend-patterns` | `k-react` |
  | `sync-ecc-tools`, `ecc-sync`, `toolset-staleness` | catálogo e `k-retro` |
- **Perda aceita, sem substituto:** `routing-guard`, `model-routing.json` e a rule `model-routing`. Os agents
  herdam o modelo da sessão.
- **Ficam locais:**
  - skills e agents: `dashboard-builder`, `backend-patterns`, `vite-patterns`, `hexagonal-architecture`,
    `click-path-audit`, `healthcare-*` (4), `legal-conformance`, `legal-compliance-reviewer`,
    `offline-data-pipeline`, `offline-data-reviewer`, `e2e-deploy-healer`, `agent-harness-construction`,
    `agent-security-hardening`, `cost-aware-llm-pipeline`;
  - hooks do MN: `session-bootstrap`, `frontend-ui-reminder`, `frontend-ui-lint`, `legal-doc-reminder`;
  - rules do MN: `typescript/*`, `web/*`, `verification-*`;
  - MCP `chrome-devtools`.
- **Variantes do MN e do CRM não entram:** vale a canônica do ECC.
- **`guard-shell`:** reconhece os portões pela lista `VERIFY_GATES`. Cada projeto que migra refaz essa lista
  com os portões da sua tabela, porque o hook não herda os gates próprios do projeto.
- **Sem licença clara, sem conteúdo:** item `local:` dos repositórios da MN Clinic.
- **Estado não muda:** os `candidato`/`rejeitado` existentes.

## Critérios de aceite

1. `catalog-check` aceita agent `stack` com `stack` apontando para skill `stack` existente. Recusa os agents
   `stack` sem `stack`, com `stack` inexistente ou com `stack` que aponta para item que não é skill `stack`.
   Aceita agent `opcional`. Continua recusando agent `candidato`/`rejeitado` com contrato.
2. `init --with k-go` instala `k-go`, `k-go-test` e os adaptadores do `go-reviewer`. `k-react` instala
   `k-react`, `k-react-test` e `react-reviewer`. `k-vue` instala `k-vue` e `vue-reviewer`. `k-postgres` instala
   `k-postgres`, `postgres-patterns`, `database-migrations` e `database-reviewer`. `--with
   rag-pipeline-reviewer` instala o agent. Os adaptadores saem só para os harnesses escolhidos.
3. `init` sem `--with` não instala nenhum dos itens novos (skill nem adaptador). Um segundo `init` não muda
   byte. `update` mantém os itens instalados por `--with`. `doctor` sai com 0 na instalação limpa.
4. `--with go-reviewer` sai com 2 e diz que ele vem com `--with k-go`. `--with` de id desconhecido ou de
   `candidato` continua saindo com 2.
5. Cada contrato novo tem adaptadores Claude, OpenCode e Codex iguais ao render, sem `model:` nem `effort:`, e
   cada item novo tem `licenca`, `origem.ref` e `adaptacao`.
6. Contagens coerentes em testes e docs: 21 contratos (16 `padrao`, 4 `stack`, 1 `opcional`) e 4 skills
   `opcional`.
7. Nenhum item da lista "fica local" ou sem licença clara está no pacote, e nenhum item novo é `padrao`.
8. Ensaio dos quatro projetos, na cópia:
   - tabela de correspondência item a item, sem item sem classificação;
   - cada item instalado no lugar que o harness lê, e o `doctor` com 0;
   - os portões do projeto com o mesmo resultado antes e depois da instalação.
9. `git status` dos quatro projetos vazio depois do ensaio.
10. Todos os portões do `AGENTS.md` verdes.

## Paridade de migração (ensaio de 2026-12-09, `b4c63b8`)

**Resultado: o critério 8 não se cumpre em nenhum dos quatro projetos; o 9 se cumpre.** O `init` sai com 0 em
todos, mas o `doctor` sai com 1, porque o instalador não substitui arquivo que não instalou e a spec não tem o
passo de retirar o toolset antigo antes do `init`. Docker estava parado: os portões que dependem dele não
rodaram.

| Projeto | `--with` | `init` | Conflitos | `doctor` | Portões que mudaram | `git status` |
| --- | --- | --- | --- | --- | --- | --- |
| Extractor-webdiet | `k-go,docker-patterns,deployment-patterns,accessibility` | 0 | 21 (17 agents, 3 scripts, context7) | 1 | `docs-check diff` 0 → 1 | igual |
| mn-clinic | `k-react,accessibility,deployment-patterns` | 0 | 20 (17 agents, 1 skill, 2 scripts) | 1 | `lint` 0 → 1, `test:scripts` 0 → 1 | igual (`?? opencode.jsonc` antes e depois) |
| CRM-v0 | `k-go,k-vue,k-postgres,contract-first,docker-patterns,deployment-patterns,accessibility,rag-pipeline-reviewer` | 0 | 30 (20 agents, 6 skills, 3 scripts, context7) | 1 | `docs-check diff` 0 → 1 | igual |
| nina-v1 | `k-go,k-react,k-postgres,contract-first,docker-patterns,deployment-patterns,rag-pipeline-reviewer` | 0 | 29 (20 agents, 5 skills, 3 scripts, context7) | 1 | `go test -count=1` 0 → 1, `docs-check diff` 0 → 1 | igual |

Nos quatro, `.agents/skills`, `.claude/skills` (fora os conflitos) e `.opencode/agents` têm o que o manifesto
diz; `.claude/agents` não recebe nenhum agent do toolkit. No Extractor, uma segunda cópia com os 21 arquivos
antigos retirados antes do `init` chegou ao `doctor` com 0, com `model-routing check` (perda aceita) e
`docs-check diff` vermelhos.

**Defeitos e lacunas achados:**

1. **`scripts/hooks/suggest-compact.js` quebra em projeto com `"type": "module"`**, inclusive neste repositório
   (`require is not defined in ES module scope`); no mn-clinic é ele que derruba o `lint`. Defeito anterior a
   esta spec.
2. **Links de pasta em `.claude/skills/`** entram no `git ls-files`, e testes de projeto que leem cada arquivo
   listado falham com `EISDIR` (mn-clinic, nina-v1).
3. **Hook registrado em dobro:** `config.mjs#entryKey` compara o comando inteiro, e o hook do projeto difere do
   do toolkit só na mensagem; entra um segundo `suggest-compact` e `guard-shell`, mesmo quando o script deu
   conflito e ficou o do projeto.
4. **`docs-check diff` vermelho depois do `init`:** o `init` edita `CLAUDE.md`, `.claude/settings.json` e
   `.mcp.json`, que docs do projeto citam (7 a 31 docs).
5. **Duas tabelas de portões:** o `AGENTS.md` criado do template traz `<comando>`, a tabela real fica no
   `CLAUDE.md`, e o `gates-time` só lê o `AGENTS.md` e recusa célula com dois comandos.
6. **Regras em dobro:** as do projeto em `.claude/rules/common/` seguem carregando ao lado das de
   `toolkit/rules/`; e o pacote não instala `agents.md`, `hooks.md` e `performance.md` do Claude.
7. **`doctor`:** atribui ao OpenCode os conflitos dos scripts só do Claude e procura `@playwright/test` só no
   `node_modules` da raiz.

**Itens sem classificação nesta spec** (propostas dos ensaios, para decisão da pessoa): `a11y-architect`,
`frontend-a11y` (descartado → `accessibility`); `e2e-runner` (descartado → `k-e2e`); `react-review` (descartado →
`react-reviewer`); `browser-qa`, `make-interfaces-feel-better`, `design-system`, `ux-checklist` (locais até a
`k-retro`); `permissions.allow` (local); `advisorModel`; `.claude/README.md` (descartado → catálogo e manifesto);
as rules `agents`, `hooks` e `performance` do Claude; `scripts/model-routing` do nina (perda aceita com o
roteamento); as variantes "adapt" do nina (estender "vale a canônica"); qual `docs-check.mjs` fica no mn-clinic;
scripts do produto no CRM (locais). A tabela item a item de cada projeto entra aqui depois dessas decisões.

## Estratégia de testes e verificação

O `test-author` escreve os testes por fatia (A a D), em `node:test`, sobre as fixtures de pacote e de alvo de
`tests/install/` e `tests/library/`. A fatia A usa agents de fixture. O ensaio (fatia E) é conferência da
sessão, com o log de cada projeto. O `acceptance-verifier` confere todos os critérios no fim.

## Decisões

- **Agent `stack` aponta para a stack pelo campo `stack`** (proposta do agente): `dependencias` quer dizer
  "conteúdo que este item precisa", e o revisor não é conteúdo da skill. Com um campo próprio, o `catalog-check`
  acusa o agent órfão e o instalador acha o agent pela stack. Rejeitado pôr o agent nas `dependencias` da skill,
  que misturaria skill e agent na expansão de dependências.
- **`k-postgres` como skill índice com duas dependências** (proposta do agente): o modelo atual instala por
  skill, e uma stack com duas skills de nomes próprios precisa de um id que as puxe. Rejeitado um tipo novo de
  "pacote de stack" no catálogo, que pediria outro mecanismo.
- **Seleção de papéis no payload** (pedido da pessoa): muda o que a spec anterior registrou ("papéis continuam
  todos instalados"). O `typescript-reviewer` continua `padrao`.
- **Sem push** (pedido da pessoa nesta tarefa): os commits ficam locais, por fatia, contra a regra do
  `AGENTS.md` de push depois de cada commit.

## Fora de escopo / questões em aberto

- Migrar os quatro projetos de verdade, substituir o `routing-guard`, portar os itens locais, adotar os
  `candidato`/`rejeitado`, publicar, abrir PR e fazer push.

## Plano de build (seção de plano)

Segunda spec do [`roadmap-portoes-e-agents.md`](../roadmap-portoes-e-agents.md): começa depois de [`k-toolkit-portoes-rapidos.md`](k-toolkit-portoes-rapidos.md)
graduada, e o ensaio usa o `gates-time` que ela entrega.

| Fatia | Conteúdo | Critérios | Commit |
| --- | --- | --- | --- |
| A — modelo do catálogo | `catalog-check` (agent `stack`/`opcional`, campo `stack`), `resolveSkills` e seleção de papéis no payload, testes com fixture | 1, 4 e parte do 3 | `feat(catalog): agents por stack e opcionais` |
| B — agents | 5 contratos, catálogo, `render` | 2 (agents), 5 | `feat(agents): revisores por stack e rag-pipeline-reviewer` |
| C — skills | `k-postgres` e as duas skills, 3 `opcional`, dependências de `k-go`/`k-react` | 2 (skills), 3 | `feat(catalog): k-postgres e skills opcionais` |
| D — contagens e docs | testes e docs com 21/16/4/1/4; docs de `implemented/` afetados | 6, 7 | `docs: contagens e catálogo` |
| E — ensaio | quatro cópias, tabela de paridade nesta spec; portões de cada projeto medidos com o `gates-time` antes e depois da instalação | 8, 9 | `docs(processo): paridade de migração` |

O critério 10 vale em cada commit.
