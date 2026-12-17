---
codigo:
  - scripts/catalog/catalog-check.mjs
  - scripts/install/payload.mjs
  - toolkit/catalog.json
conferido-em: 2026-12-16
---

# K Toolkit — revisores por stack e opcionais

> Nasceu do inventário dos quatro projetos que migram para o toolkit (Extractor-webdiet, mn-clinic, CRM-v0,
> nina-v1). Depende de [`k-toolkit-revisores-e-portoes.md`](k-toolkit-revisores-e-portoes.md), que criou o estado
> `opcional` para skills e o `typescript-reviewer` como `padrao`. Graduada em 2026-12-09 com as fatias A a D. A
> migração dos quatro projetos saiu daqui na graduação, por decisão da pessoa: o ensaio mostrou que ela pede
> retirar o toolset antigo antes do `init`, e isso fica num prompt por projeto, em
> [`k-toolkit-migracao-dos-projetos.md`](../../planned/processo/k-toolkit-migracao-dos-projetos.md).

## Propósito

Levar para o catálogo os itens que o inventário apontou como lacuna genérica, com cada stack trazendo o seu
revisor.

## Ponto de partida (2026-12-08, `1f09506`)

- **A pré-condição pedida não existia:**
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
- **`guard-shell`:** reconhece os portões pela tabela do `AGENTS.md`. O hook lê a tabela, então cada projeto que
  migra leva a sua tabela e não edita o script.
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
   `opcional` (6 desde 2026-12-16, com o par `k-paper` e `k-paper-to-code` de
   [`k-toolkit-paper.md`](../../in-progress/processo/k-toolkit-paper.md)).
7. Nenhum item da lista "fica local" ou sem licença clara está no pacote, e nenhum item novo é `padrao`.
8. Todos os portões do `AGENTS.md` verdes.

Os critérios do ensaio de migração (tabela item a item, `doctor` com 0 e portões iguais nos quatro projetos)
foram para [`k-toolkit-migracao-dos-projetos.md`](../../planned/processo/k-toolkit-migracao-dos-projetos.md).

## Estratégia de testes e verificação

O `test-author` escreve os testes por fatia (A a D), em `node:test`, sobre as fixtures de pacote e de alvo de
`tests/install/` e `tests/library/`. A fatia A usa agents de fixture. O `acceptance-verifier` confere todos os
critérios no fim.

## Decisões

- **Agent `stack` aponta para a stack pelo campo `stack`** (decisão da pessoa, 2026-12-09): `dependencias` quer dizer
  "conteúdo que este item precisa", e o revisor não é conteúdo da skill. Com um campo próprio, o `catalog-check`
  acusa o agent órfão e o instalador acha o agent pela stack. Rejeitado pôr o agent nas `dependencias` da skill,
  que misturaria skill e agent na expansão de dependências.
- **`k-postgres` como skill índice com duas dependências** (decisão da pessoa, 2026-12-09): o modelo atual instala por
  skill, e uma stack com duas skills de nomes próprios precisa de um id que as puxe. Rejeitado um tipo novo de
  "pacote de stack" no catálogo, que pediria outro mecanismo.
- **Seleção de papéis no payload** (pedido da pessoa): muda o que a spec anterior registrou ("papéis continuam
  todos instalados"). O `typescript-reviewer` continua `padrao`.
- **Id do manifesto que o pacote não instala mais sai com aviso** (decisão da pessoa, 2026-12-09): o id
  digitado em `--with` continua estrito, mas o que vem do manifesto (skill renomeada, removida ou
  reclassificada) sai com aviso no `update` e no `init`, e vira aviso no `doctor`. Rejeitado o erro, que
  travava `update`, `doctor` e `init` do projeto depois de uma mudança no catálogo.
- **Duas recusas a mais no `catalog-check`** (decisão da pessoa, 2026-12-09): dependência só liga skill a
  skill, e o campo `stack` só vale em agent `stack`. O instalador não segue dependência de agent nem a usa para
  achar revisor, então aceitá-las daria um catálogo que diz o que a instalação não faz.
- **O alvo recebe todos os contratos de `toolkit/agents/`** (decisão da pessoa, 2026-12-09): só os adaptadores
  são filtrados pela seleção de papéis, e `toolkit/` segue igual ao pacote. Rejeitado filtrar os contratos,
  que faria o `toolkit/` do alvo diferir do pacote conforme o `--with`.
- **Push só no fim** (pedido da pessoa nesta tarefa): os commits ficaram locais, por fatia, contra a regra do
  `AGENTS.md` de push depois de cada commit, e subiram juntos depois da graduação.
- **Migração por prompt, não pelo instalador** (decisão da pessoa, 2026-12-09): são só quatro projetos com
  toolset próprio, e os novos nascem com o `init`. Rejeitado um modo de adotar e substituir no instalador, que
  seria código mantido para quatro usos.

## Fora de escopo / questões em aberto

- Migrar os quatro projetos ([`k-toolkit-migracao-dos-projetos.md`](../../planned/processo/k-toolkit-migracao-dos-projetos.md)),
  substituir o `routing-guard`, portar os itens locais, adotar os `candidato`/`rejeitado`, publicar.
