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
antigos retirados antes do `init` chegou ao `doctor` com 0, com `model-routing check` (perda aceita), um teste do `guard-shell.test.mjs`
do projeto (o `VERIFY_GATES` sem o `model-routing`) e `docs-check diff` vermelhos; nela não rodaram o
`node --test` completo nem os portões Go.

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
scripts do produto no CRM (locais).

### Inventário item a item

Transcrito dos relatórios do ensaio. Linha marcada "SEM CLASSIFICAÇÃO NA SPEC" é proposta, até a decisão da pessoa.

#### Extractor-webdiet (`5915b2f`)

Fonte: `git ls-tree -r 5915b2f`, `.claude/settings.json` e `.mcp.json`. O mapeamento segue `origem.nomeOriginal` e
`origem.caminho` do `toolkit/catalog.json`.

#### Agents (`.claude/agents/`, 18)

| Item | Classificação |
| --- | --- |
| `acceptance-verifier` | correspondente no toolkit: `acceptance-verifier` |
| `architect` | correspondente no toolkit: `architect` |
| `code-architect` | correspondente no toolkit: `code-architect` |
| `code-reviewer` | correspondente no toolkit: `code-reviewer` |
| `code-simplifier` | correspondente no toolkit: `code-simplifier` |
| `doc-updater` | correspondente no toolkit: `doc-updater` |
| `docs-lookup` | correspondente no toolkit: `docs-lookup` |
| `go-reviewer` | correspondente no toolkit: `go-reviewer` (stack, via `--with k-go`) |
| `planner` | correspondente no toolkit: `planner` |
| `pr-test-analyzer` | correspondente no toolkit: `pr-test-analyzer` |
| `refactor-cleaner` | correspondente no toolkit: `refactor-cleaner` |
| `security-reviewer` | correspondente no toolkit: `security-reviewer` |
| `silent-failure-hunter` | correspondente no toolkit: `silent-failure-hunter` |
| `tdd-guide` | correspondente no toolkit: `tdd-guide` |
| `test-author` | correspondente no toolkit: `test-author` |
| `type-design-analyzer` | correspondente no toolkit: `type-design-analyzer` |
| `typescript-reviewer` | correspondente no toolkit: `typescript-reviewer` |
| `a11y-architect` | **SEM CLASSIFICAÇÃO NA SPEC.** No catálogo é `candidato`, sem conteúdo no pacote. Proposta: "descartado (substituto: `accessibility`)", ou "local" até a `k-retro` promovê-lo |

#### Commands (`.claude/commands/`, 11)

| Item | Classificação |
| --- | --- |
| `audit-docs` | correspondente no toolkit: `k-audit-docs` |
| `build-fix` | correspondente no toolkit: `k-build-fix` |
| `code-review` | correspondente no toolkit: `k-review` |
| `feature-dev` | correspondente no toolkit: `k-feature` |
| `k0d3r-task` | correspondente no toolkit: `k-task` (skill; no OpenCode também `.opencode/commands/k-task.md`) |
| `refactor-clean` | correspondente no toolkit: `k-refactor` |
| `security-scan` | correspondente no toolkit: `k-scan` (o catálogo tem `nomeOriginal` `security-scan`, `commands/security-scan.md`; a linha "descartado" da spec é a skill homônima, que este projeto não tem) |
| `sync-ecc-tools` | descartado (substituto: catálogo e `k-retro`) |
| `test-coverage` | correspondente no toolkit: `k-coverage` |
| `toolset-retro` | correspondente no toolkit: `k-retro` |
| `update-docs` | correspondente no toolkit: `k-update-docs` |

#### Skills (`.claude/skills/`, 12)

| Item | Classificação |
| --- | --- |
| `api-design` | correspondente no toolkit: `k-api` |
| `coding-standards` | correspondente no toolkit: `k-coding` |
| `context-budget` | correspondente no toolkit: `k-context` |
| `conventional-commit-review` | correspondente no toolkit: `k-commit` |
| `documentation-lookup` | correspondente no toolkit: `k-docs-lookup` |
| `error-handling` | correspondente no toolkit: `k-errors` |
| `pr-body` | correspondente no toolkit: `k-pr` |
| `search-first` | correspondente no toolkit: `k-search` |
| `security-review` (com `cloud-infrastructure-security.md`) | correspondente no toolkit: `k-security` (o anexo é idêntico, conferido com `cmp`) |
| `strategic-compact` | correspondente no toolkit: `k-compact` |
| `tdd-workflow` | correspondente no toolkit: `k-tdd` |
| `verification-loop` | correspondente no toolkit: `k-verify` |

#### Hooks (`.claude/settings.json`) e scripts que os sustentam

| Item | Classificação |
| --- | --- |
| `SessionStart` → `toolset-staleness.mjs` (+ teste) | descartado (substituto: catálogo e `k-retro`; o aviso de docs passa ao `docs-staleness.mjs` do toolkit) |
| `PreToolUse Bash` → `guard-shell.mjs` (+ teste) | correspondente no toolkit: `guard-shell`. Refazer `VERIFY_GATES` com os portões do projeto, como a spec manda; na cópia B o teste do projeto falha por isso |
| `PreToolUse Edit\|Write` → `suggest-compact.js` | correspondente no toolkit: hook da `k-compact` (`scripts/hooks/suggest-compact.js`) |
| `PreToolUse Agent\|Task` → `routing-guard.mjs` (+ teste) | perda aceita |
| `permissions.allow` (10 regras `Bash(...)`) | **SEM CLASSIFICAÇÃO NA SPEC.** O init preserva. Proposta: local (configuração do projeto) |
| `advisorModel: "fable"` | **SEM CLASSIFICAÇÃO NA SPEC.** É conferido pelo `model-routing check`. Proposta: perda aceita junto com o roteamento, ou local (o init preserva) |

#### Rules (`.claude/rules/common/`, 14)

| Item | Classificação |
| --- | --- |
| `code-review`, `coding-style`, `development-workflow`, `docs-writing`, `feature-lifecycle`, `git-workflow`, `patterns`, `security`, `testing`, `verification` (10) | correspondente no toolkit: `toolkit/rules/<mesmo nome>` |
| `model-routing` | perda aceita |
| `agents`, `hooks`, `performance` | **SEM CLASSIFICAÇÃO NA SPEC.** No toolkit elas ficam em `.claude/rules/common/` do próprio repositório e o pacote não as instala (`docs/implemented/processo/k-toolkit-task.md` do toolkit diz que são só do Claude). Proposta: instalar as três como rules só do Claude, ou classificá-las como local/perda aceita na spec |

#### Outros itens do toolset

| Item | Classificação |
| --- | --- |
| `.claude/ecc-sync/catalog.json`, `manifest.json`, `scripts/ecc-sync/report.mjs` (+ teste) | descartado (substituto: catálogo e `k-retro`) |
| `.claude/model-routing.json`, `scripts/model-routing/model-routing.mjs` (+ teste; portão da tabela) | perda aceita (o portão sai da tabela na migração) |
| `scripts/docs-check/docs-check.mjs` (+ teste) | correspondente no toolkit: `scripts/docs-check/docs-check.mjs` (em conflito na cópia A; na B os testes do projeto passaram contra o do toolkit) |
| `.claude/README.md` (inventário do toolset) | **SEM CLASSIFICAÇÃO NA SPEC.** Proposta: descartado (substituto: `toolkit/catalog.json` e `toolkit/manifest.json`) |
| `scripts/release-check/` (Makefile) | fora do toolset: código do projeto, não entra no inventário |

#### MCPs e OpenCode

| Item | Classificação |
| --- | --- |
| MCP `context7` (`npx -y @upstash/context7-mcp@4.4.4`) | correspondente no toolkit: context7 (`pnpm dlx @4.9.6`). Na cópia A o init preserva o do projeto (conflito) e o `doctor` acusa deriva |
| OpenCode | não há `.opencode/`, `opencode.json(c)` nem `AGENTS.md` na árvore da ref (procurado em `git ls-tree -r 5915b2f`); nada a classificar |

#### mn-clinic (`34dfddde9`)

Correspondências pelo campo `origem.nomeOriginal` do `toolkit/catalog.json`, não pela semelhança de nome.

#### Agents (`.claude/agents/`, 23)

| Item | Classificação |
| --- | --- |
| acceptance-verifier | correspondente no toolkit: `acceptance-verifier` |
| architect | correspondente no toolkit: `architect` |
| build-error-resolver | descartado (substituto: `k-build-fix`) |
| code-architect | correspondente no toolkit: `code-architect` |
| code-reviewer | correspondente no toolkit: `code-reviewer` |
| code-simplifier | correspondente no toolkit: `code-simplifier` |
| doc-updater | correspondente no toolkit: `doc-updater` |
| docs-lookup | correspondente no toolkit: `docs-lookup` |
| e2e-deploy-healer | local (lista "ficam locais" da spec) |
| e2e-runner | **SEM CLASSIFICAÇÃO NA SPEC** (no catálogo está `rejeitado`). Proposta: descartado (substituto: `k-e2e`) |
| healthcare-reviewer | local (`healthcare-*`, adaptado para Firestore/LGPD) |
| legal-compliance-reviewer | local (lista da spec) |
| offline-data-reviewer | local (lista da spec) |
| planner | correspondente no toolkit: `planner` |
| pr-test-analyzer | correspondente no toolkit: `pr-test-analyzer` |
| react-reviewer | correspondente no toolkit: `react-reviewer` (vem com `k-react`; vale a canônica do ECC, e a variante do MN não entra) |
| refactor-cleaner | correspondente no toolkit: `refactor-cleaner` |
| security-reviewer | correspondente no toolkit: `security-reviewer` |
| silent-failure-hunter | correspondente no toolkit: `silent-failure-hunter` |
| tdd-guide | correspondente no toolkit: `tdd-guide` |
| test-author | correspondente no toolkit: `test-author` |
| type-design-analyzer | correspondente no toolkit: `type-design-analyzer` |
| typescript-reviewer | correspondente no toolkit: `typescript-reviewer` |

#### Commands (`.claude/commands/`, 12)

| Item | Classificação |
| --- | --- |
| audit-docs | correspondente no toolkit: `k-audit-docs` |
| build-fix | correspondente no toolkit: `k-build-fix` |
| code-review | correspondente no toolkit: `k-review` |
| feature-dev | correspondente no toolkit: `k-feature` |
| k0d3r-task | correspondente no toolkit: `k-task` |
| react-review | **SEM CLASSIFICAÇÃO NA SPEC.** Proposta: descartado (substituto: agent `react-reviewer` via `k-react` e `k-review`); o comando só chamava esse agent |
| refactor-clean | correspondente no toolkit: `k-refactor` |
| security-scan | correspondente no toolkit: `k-scan` |
| sync-ecc-tools | descartado (substituto: catálogo e `k-retro`) |
| test-coverage | correspondente no toolkit: `k-coverage` |
| toolset-retro | correspondente no toolkit: `k-retro` |
| update-docs | correspondente no toolkit: `k-update-docs` |

#### Skills (`.claude/skills/`, 33)

| Item | Classificação |
| --- | --- |
| accessibility | correspondente no toolkit: `accessibility` (opcional, instalado; aqui deu conflito com a cópia do projeto) |
| api-design | correspondente no toolkit: `k-api` |
| backend-patterns | local (lista da spec) |
| browser-qa | **SEM CLASSIFICAÇÃO NA SPEC** (no catálogo está `candidato`). Proposta: local até ser promovido |
| click-path-audit | local (lista da spec) |
| coding-standards | correspondente no toolkit: `k-coding` |
| context-budget | correspondente no toolkit: `k-context` |
| conventional-commit-review | correspondente no toolkit: `k-commit` |
| documentation-lookup | correspondente no toolkit: `k-docs-lookup` |
| e2e-testing | correspondente no toolkit: `k-e2e` |
| error-handling | correspondente no toolkit: `k-errors` |
| frontend-a11y | **SEM CLASSIFICAÇÃO NA SPEC** (no catálogo está `candidato`). Proposta: descartado (substituto: `accessibility`) |
| frontend-patterns | descartado (substituto: `k-react`) |
| healthcare-cdss-patterns | local (`healthcare-*`) |
| healthcare-emr-patterns | local (`healthcare-*`) |
| healthcare-phi-compliance | local (`healthcare-*`) |
| hexagonal-architecture | local (lista da spec) |
| legal-conformance (+ `facts.md`) | local (lista da spec) |
| make-interfaces-feel-better | **SEM CLASSIFICAÇÃO NA SPEC** (no catálogo está `candidato`). Proposta: local até ser promovido |
| offline-data-pipeline | local (lista da spec) |
| pr-body (+ `LICENSE.upstream`) | correspondente no toolkit: `k-pr` |
| react-patterns | correspondente no toolkit: `k-react` |
| react-performance | correspondente no toolkit: `k-react` (`references/performance.md`, segundo a `origem.referencias` do catálogo; a spec não cita) |
| react-testing | correspondente no toolkit: `k-react-test` |
| safety-guard | descartado (substituto: `guard-shell`) |
| search-first | correspondente no toolkit: `k-search` |
| security-review (+ `cloud-infrastructure-security.md`) | correspondente no toolkit: `k-security` |
| security-scan | descartado (substituto: `k-scan`) |
| strategic-compact | correspondente no toolkit: `k-compact` |
| tdd-workflow | correspondente no toolkit: `k-tdd` |
| ux-checklist (+ `LICENSE.upstream`) | **SEM CLASSIFICAÇÃO NA SPEC** (no catálogo está `rejeitado`). Proposta: local; o `CLAUDE.md` do MN a torna obrigatória em mudança de front-end |
| verification-loop | correspondente no toolkit: `k-verify` |
| vite-patterns | local (lista da spec) |

#### Hooks (`.claude/settings.json` na ref)

| Item | Classificação |
| --- | --- |
| SessionStart `scripts/session-bootstrap.sh` | local (lista da spec) |
| PreToolUse Edit/Write `frontend-ui-reminder.mjs` | local (lista da spec) |
| PreToolUse Edit/Write `legal-doc-reminder.mjs` | local (lista da spec) |
| PreToolUse Bash `guard-shell.mjs` | correspondente no toolkit: `guard-shell` (refazer `VERIFY_GATES` com os portões do MN; ver D3) |
| PreToolUse Agent/Task `routing-guard.mjs` | perda aceita |
| PostToolUse Edit/Write `frontend-ui-lint.mjs` | local (lista da spec) |
| `permissions.allow` (25 entradas) | **SEM CLASSIFICAÇÃO NA SPEC.** Proposta: local (permissão do projeto; o init preserva e só acrescenta o `deny`) |
| `advisorModel: "fable"` | **SEM CLASSIFICAÇÃO NA SPEC.** Proposta: correspondente no toolkit (o payload grava o mesmo `advisorModel: fable` como preferência; aqui já era igual) |

#### Rules (`.claude/rules/`, 28: 18 em common, 5 em typescript, 5 em web)

| Item | Classificação |
| --- | --- |
| common/agents.md | **SEM CLASSIFICAÇÃO NA SPEC.** O toolkit tem `.claude/rules/common/agents.md` no próprio repositório, mas o instalador não o escreve. Proposta: incluir no payload do Claude, ou declarar perda aceita |
| common/code-review.md | correspondente no toolkit: `toolkit/rules/code-review.md` |
| common/coding-style.md | correspondente no toolkit: `toolkit/rules/coding-style.md` |
| common/development-workflow.md | correspondente no toolkit: `toolkit/rules/development-workflow.md` |
| common/docs-writing.md | correspondente no toolkit: `toolkit/rules/docs-writing.md` |
| common/feature-lifecycle.md | correspondente no toolkit: `toolkit/rules/feature-lifecycle.md` |
| common/git-workflow.md | correspondente no toolkit: `toolkit/rules/git-workflow.md` (a seção `#envio-para-hml`, citada pelo `CLAUDE.md`, é do MN: SEM CLASSIFICAÇÃO NA SPEC; proposta: vira texto local) |
| common/hooks.md | **SEM CLASSIFICAÇÃO NA SPEC** (mesmo caso do `agents.md`: existe no toolkit e não é instalado). Proposta: idem |
| common/model-routing.md | perda aceita |
| common/patterns.md | correspondente no toolkit: `toolkit/rules/patterns.md` |
| common/performance.md | **SEM CLASSIFICAÇÃO NA SPEC** (mesmo caso do `agents.md`). Proposta: idem |
| common/security.md | correspondente no toolkit: `toolkit/rules/security.md` |
| common/testing.md | correspondente no toolkit: `toolkit/rules/testing.md` |
| common/verification.md | correspondente no toolkit: `toolkit/rules/verification.md` (a âncora `#p3-verde-parcial`, citada pelo `CLAUDE.md`, é do MN: ver D7) |
| common/verification-e2e.md, -functions.md, -infra.md, -pwa.md | local (`verification-*`) |
| typescript/coding-style, hooks, patterns, security, testing | local (`typescript/*`) |
| web/base-ui-popups, coding-style, design-system, performance, security | local (`web/*`) |

Observação: o init não escreveu nada em `.claude/rules/` (o `git show --stat` do commit do init não tem arquivo
nessa pasta, e o `init.log` não cita `rules/common`). Não conferi se isso é intencional.

#### Outros itens do toolbox

| Item | Classificação |
| --- | --- |
| `.claude/model-routing.json` | perda aceita |
| `scripts/model-routing/` (+ teste) e o portão `model-routing:check` | perda aceita (vai junto com `model-routing.json`) |
| `scripts/hooks/routing-guard.mjs` (+ teste) | perda aceita |
| `.claude/ecc-sync/manifest.json` | descartado (substituto: catálogo e `k-retro`) |
| `.claude/README.md` | **SEM CLASSIFICAÇÃO NA SPEC.** Proposta: local, reescrito como inventário dos itens locais (o init não o escreve) |
| `scripts/docs-check/docs-check.mjs` (+ teste) | correspondente no toolkit: `scripts/docs-check/docs-check.mjs` (deu conflito; o MN tem modos a mais, como `lifecycle`. O `docs-staleness.mjs` do toolkit importa dele o `staleCounts`: rodado na cópia, saiu com 0 e imprimiu "docs: 96 com código alterado desde a última conferência, 30 nunca conferidos (k-audit-docs)") — **SEM CLASSIFICAÇÃO NA SPEC** quanto a qual versão fica |
| MCP `chrome-devtools` (`.mcp.json`) | local (lista da spec) |
| OpenCode | nada versionado na ref; o `opencode.jsonc` não versionado da raiz do original não é item do inventário |
| Codex | nada na ref |

#### CRM-v0 (`db9cd27`)

Lido da cópia antes do init (primeiro commit), `.claude/README.md` e `.claude/ecc-sync/manifest.json`. Mapeado pelo
`origem.nomeOriginal` do `toolkit/catalog.json`.

#### Agents (`.claude/agents/`, 22)

| Item | Classificação |
| --- | --- |
| `acceptance-verifier` | correspondente no toolkit: `acceptance-verifier` |
| `architect` | correspondente no toolkit: `architect` |
| `code-architect` | correspondente no toolkit: `code-architect` |
| `code-reviewer` | correspondente no toolkit: `code-reviewer` |
| `code-simplifier` | correspondente no toolkit: `code-simplifier` |
| `database-reviewer` | correspondente no toolkit: `database-reviewer` (via `--with k-postgres`) |
| `doc-updater` | correspondente no toolkit: `doc-updater` |
| `docs-lookup` | correspondente no toolkit: `docs-lookup` |
| `go-build-resolver` | descartado (substituto: `k-build-fix`) |
| `go-reviewer` | correspondente no toolkit: `go-reviewer` (via `--with k-go`) |
| `planner` | correspondente no toolkit: `planner` |
| `pr-test-analyzer` | correspondente no toolkit: `pr-test-analyzer` |
| `rag-pipeline-reviewer` | correspondente no toolkit: `rag-pipeline-reviewer` (`opcional`) |
| `refactor-cleaner` | correspondente no toolkit: `refactor-cleaner` |
| `security-reviewer` | correspondente no toolkit: `security-reviewer` |
| `silent-failure-hunter` | correspondente no toolkit: `silent-failure-hunter` |
| `tdd-guide` | correspondente no toolkit: `tdd-guide` |
| `test-author` | correspondente no toolkit: `test-author` |
| `type-design-analyzer` | correspondente no toolkit: `type-design-analyzer` |
| `typescript-reviewer` | correspondente no toolkit: `typescript-reviewer` |
| `vue-reviewer` | correspondente no toolkit: `vue-reviewer` (via `--with k-vue`) |
| `a11y-architect` | **SEM CLASSIFICAÇÃO NA SPEC.** A spec só diz "Estado não muda: os `candidato`/`rejeitado` existentes", e no catálogo ele é `candidato`, sem conteúdo no pacote. Isso fixa o estado no catálogo, não a linha de paridade. Proposta: "local (o CRM o usa na revisão de interface; não tem correspondente instalável)" até a `k-retro` promovê-lo, ou "descartado (substituto: `accessibility` + `k-ui-review`)" |

#### Commands (`.claude/commands/`, 11)

| Item | Classificação |
| --- | --- |
| `/audit-docs` | correspondente no toolkit: `k-audit-docs` |
| `/build-fix` | correspondente no toolkit: `k-build-fix` |
| `/code-review` | correspondente no toolkit: `k-review` |
| `/feature-dev` | correspondente no toolkit: `k-feature` |
| `/k0d3r-task` | correspondente no toolkit: `k-task` |
| `/refactor-clean` | correspondente no toolkit: `k-refactor` |
| `/security-scan` | correspondente no toolkit: `k-scan` (`nomeOriginal` `security-scan`, `commands/security-scan.md`). A spec o lista como "skill descartada, substituto `k-scan`"; aqui é um command, e o resultado é o mesmo |
| `/sync-ecc-tools` | descartado (substituto: catálogo e `k-retro`) |
| `/test-coverage` | correspondente no toolkit: `k-coverage` |
| `/toolset-retro` | correspondente no toolkit: `k-retro` |
| `/update-docs` | correspondente no toolkit: `k-update-docs` |

#### Skills (`.claude/skills/`, 27)

| Item | Classificação |
| --- | --- |
| `accessibility` | correspondente no toolkit: `accessibility` (`opcional`) |
| `agent-harness-construction` | local (lista da spec) |
| `agent-security-hardening` | local (lista da spec) |
| `api-design` | correspondente no toolkit: `k-api` |
| `coding-standards` | correspondente no toolkit: `k-coding` |
| `context-budget` | correspondente no toolkit: `k-context` |
| `contract-first` | correspondente no toolkit: `contract-first` (`opcional`) |
| `conventional-commit-review` | correspondente no toolkit: `k-commit` |
| `cost-aware-llm-pipeline` | local (lista da spec) |
| `dashboard-builder` | local (lista da spec) |
| `database-migrations` | correspondente no toolkit: `database-migrations` (via `k-postgres`) |
| `deployment-patterns` | correspondente no toolkit: `deployment-patterns` (`opcional`) |
| `design-system` | **SEM CLASSIFICAÇÃO NA SPEC.** É coberto só por "Estado não muda: os `candidato`/`rejeitado` existentes"; no catálogo é `candidato`, sem conteúdo no pacote. Proposta: local (o CRM tem design system próprio, shadcn-vue + tokens), até a `k-retro` decidir |
| `docker-patterns` | correspondente no toolkit: `docker-patterns` (`opcional`) |
| `documentation-lookup` | correspondente no toolkit: `k-docs-lookup` |
| `e2e-testing` | correspondente no toolkit: `k-e2e` |
| `error-handling` | correspondente no toolkit: `k-errors` |
| `golang-patterns` | correspondente no toolkit: `k-go` |
| `golang-testing` | correspondente no toolkit: `k-go-test` |
| `postgres-patterns` | correspondente no toolkit: `postgres-patterns` (via `k-postgres`); a variante do CRM ("adapt") é trocada pela canônica |
| `pr-body` | correspondente no toolkit: `k-pr` |
| `search-first` | correspondente no toolkit: `k-search` |
| `security-review` | correspondente no toolkit: `k-security` |
| `strategic-compact` | correspondente no toolkit: `k-compact` |
| `tdd-workflow` | correspondente no toolkit: `k-tdd` |
| `verification-loop` | correspondente no toolkit: `k-verify` |
| `vue-patterns` | correspondente no toolkit: `k-vue` |

#### Rules (`.claude/rules/common/`, 14)

Pela spec, as variantes do CRM não entram e vale a regra canônica.

| Item | Classificação |
| --- | --- |
| `code-review.md` | correspondente no toolkit: `toolkit/rules/code-review.md` |
| `coding-style.md` | correspondente no toolkit: `toolkit/rules/coding-style.md` |
| `development-workflow.md` | correspondente no toolkit: `toolkit/rules/development-workflow.md` |
| `docs-writing.md` | correspondente no toolkit: `toolkit/rules/docs-writing.md` |
| `feature-lifecycle.md` | correspondente no toolkit: `toolkit/rules/feature-lifecycle.md` |
| `git-workflow.md` | correspondente no toolkit: `toolkit/rules/git-workflow.md` |
| `patterns.md` | correspondente no toolkit: `toolkit/rules/patterns.md` |
| `security.md` | correspondente no toolkit: `toolkit/rules/security.md` |
| `testing.md` | correspondente no toolkit: `toolkit/rules/testing.md` |
| `verification.md` | correspondente no toolkit: `toolkit/rules/verification.md` |
| `model-routing.md` | perda aceita |
| `agents.md`, `hooks.md`, `performance.md` | **SEM CLASSIFICAÇÃO NA SPEC.** O repositório do toolkit tem as três em `.claude/rules/common/`, mas o instalador não as entrega: o `toolkit/rules/` instalado tem 10 regras, e o bloco do `CLAUDE.md` importa só essas 10. Proposta: incluí-las no pacote como regras só do Claude, ou declarar "perda aceita" na spec. A `agents.md` do toolkit traz o "Briefing a Clean-Context Agent", que a `k-task` usa |

#### Hooks (registrados em `.claude/settings.json`) e scripts do toolset

| Item | Classificação |
| --- | --- |
| `guard-shell.mjs` (PreToolUse Bash) | correspondente no toolkit: `guard-shell`. É preciso refazer o `VERIFY_GATES` com os portões do CRM. O do projeto tem `check` e `model-routing` |
| `suggest-compact.js` (PreToolUse Edit\|Write) | correspondente no toolkit: `suggest-compact` (`k-compact`) |
| `toolset-staleness.mjs` (SessionStart) | descartado (substituto: catálogo e `k-retro`); a metade de docs passa para o `docs-staleness` do toolkit |
| `routing-guard.mjs` (PreToolUse Agent\|Task) | perda aceita |
| `scripts/docs-check/docs-check.mjs` | correspondente no toolkit: `scripts/docs-check/docs-check.mjs` (script de portão) |
| `scripts/model-routing/model-routing.mjs` + `.claude/model-routing.json` + linha "Modelo e esforço dos agents" da tabela + passo no `ci.yml` | perda aceita. A spec cita o `model-routing.json` e a regra, mas não o script, a linha da tabela nem o passo de CI. Ao migrar, os três saem juntos |
| `scripts/ecc-sync/report.mjs` + `.claude/ecc-sync/{catalog,manifest}.json` | descartado (substituto: catálogo e `k-retro`), como o `ecc-sync` |
| `scripts/restore-test/restore-test.mjs`, `scripts/dev/*` | **SEM CLASSIFICAÇÃO NA SPEC**, mas são scripts do produto (backup/restore e ambiente local), fora do toolset. Proposta: local (do produto, não é item do toolkit) |

#### Configuração e MCP

| Item | Classificação |
| --- | --- |
| MCP `context7` (`.mcp.json`, `npx @upstash/context7-mcp@4.4.4`) | correspondente no toolkit: `context7` (`pnpm dlx @upstash/context7-mcp@4.9.6`). Conflitou: o `.mcp.json` ficou com a versão antiga via npx, e o `opencode.jsonc` com a nova. Os dois harnesses divergem |
| `settings.json › permissions.allow` (git, node, ls, find, grep, cat, diff, mkdir, mv, cp) | **SEM CLASSIFICAÇÃO NA SPEC.** O toolkit não gerencia o `allow` (no repositório do toolkit é igual). Proposta: local (configuração do projeto, preservada) |
| `settings.json › advisorModel: fable` | correspondente no toolkit: o init grava `advisorModel` `fable` como preferência (pref), e o valor do projeto é igual. Fora disso, o `model-routing` que o derivava é perda aceita |
| `.claude/README.md` (inventário do toolset) | **SEM CLASSIFICAÇÃO NA SPEC.** Proposta: descartado (substituto: `toolkit/catalog.json` + `toolkit/manifest.json`); hoje fica e passa a descrever um toolset que não é mais o instalado |
| `CLAUDE.md` (acordo de trabalho, Stack, portões) | sem item no catálogo: é o conteúdo do projeto. O init criou o `AGENTS.md` a partir do template e só acrescentou o bloco no `CLAUDE.md` (detalhe em "Problemas") |
| OpenCode | nada existe na ref (sem `.opencode/`, `opencode.json` ou `AGENTS.md`) |

#### nina-v1 (`77810ee`)

| Item | Tipo | Classificação |
| --- | --- | --- |
| `acceptance-verifier` | agent | correspondente no toolkit: `acceptance-verifier` |
| `architect` | agent | correspondente no toolkit: `architect` |
| `code-architect` | agent | correspondente no toolkit: `code-architect` |
| `code-reviewer` | agent | correspondente no toolkit: `code-reviewer` |
| `code-simplifier` | agent | correspondente no toolkit: `code-simplifier` |
| `database-reviewer` | agent | correspondente no toolkit: `database-reviewer` (stack `k-postgres`) |
| `doc-updater` | agent | correspondente no toolkit: `doc-updater` |
| `docs-lookup` | agent | correspondente no toolkit: `docs-lookup` |
| `go-build-resolver` | agent | descartado (substituto: `k-build-fix`) |
| `go-reviewer` | agent | correspondente no toolkit: `go-reviewer` (stack `k-go`) |
| `planner` | agent | correspondente no toolkit: `planner` |
| `pr-test-analyzer` | agent | correspondente no toolkit: `pr-test-analyzer` |
| `rag-pipeline-reviewer` | agent | correspondente no toolkit: `rag-pipeline-reviewer` (opcional) |
| `react-reviewer` | agent | correspondente no toolkit: `react-reviewer` (stack `k-react`) |
| `refactor-cleaner` | agent | correspondente no toolkit: `refactor-cleaner` |
| `security-reviewer` | agent | correspondente no toolkit: `security-reviewer` |
| `silent-failure-hunter` | agent | correspondente no toolkit: `silent-failure-hunter` |
| `tdd-guide` | agent | correspondente no toolkit: `tdd-guide` |
| `test-author` | agent | correspondente no toolkit: `test-author` |
| `type-design-analyzer` | agent | correspondente no toolkit: `type-design-analyzer` |
| `typescript-reviewer` | agent | correspondente no toolkit: `typescript-reviewer` |
| `/audit-docs` | command | correspondente no toolkit: `k-audit-docs` |
| `/build-fix` | command | correspondente no toolkit: `k-build-fix` |
| `/code-review` | command | correspondente no toolkit: `k-review` |
| `/feature-dev` | command | correspondente no toolkit: `k-feature` |
| `/k0d3r-task` | command | correspondente no toolkit: `k-task` |
| `/refactor-clean` | command | correspondente no toolkit: `k-refactor` |
| `/security-scan` | command | correspondente no toolkit: `k-scan` (origem `commands/security-scan.md`) |
| `/sync-ecc-tools` | command | descartado (substituto: catálogo e `k-retro`) |
| `/test-coverage` | command | correspondente no toolkit: `k-coverage` |
| `/toolset-retro` | command | correspondente no toolkit: `k-retro` |
| `/update-docs` | command | correspondente no toolkit: `k-update-docs` |
| `api-design` | skill | correspondente no toolkit: `k-api` |
| `coding-standards` | skill | correspondente no toolkit: `k-coding` |
| `context-budget` | skill | correspondente no toolkit: `k-context` |
| `contract-first` | skill | correspondente no toolkit: `contract-first` (o nina tem uma versão adaptada; vale a canônica do ECC) |
| `conventional-commit-review` | skill | correspondente no toolkit: `k-commit` |
| `dashboard-builder` | skill | local (lista "fica local" da spec) |
| `database-migrations` | skill | correspondente no toolkit: `database-migrations` |
| `deployment-patterns` | skill | correspondente no toolkit: `deployment-patterns` |
| `docker-patterns` | skill | correspondente no toolkit: `docker-patterns` (o nina tem uma versão adaptada; vale a canônica) |
| `documentation-lookup` | skill | correspondente no toolkit: `k-docs-lookup` |
| `error-handling` | skill | correspondente no toolkit: `k-errors` |
| `golang-patterns` | skill | correspondente no toolkit: `k-go` |
| `golang-testing` | skill | correspondente no toolkit: `k-go-test` |
| `postgres-patterns` | skill | correspondente no toolkit: `postgres-patterns` (a adaptação do nina, "com as práticas do Supabase", não vai; a spec fala de variantes do MN e do CRM, não do nina; proponho estender a regra "vale a canônica" ao nina) |
| `pr-body` (com `LICENSE.upstream`) | skill | correspondente no toolkit: `k-pr` |
| `react-testing` | skill | correspondente no toolkit: `k-react-test` |
| `search-first` | skill | correspondente no toolkit: `k-search` |
| `security-review` (com `cloud-infrastructure-security.md`) | skill | correspondente no toolkit: `k-security` (os 2 arquivos presentes) |
| `strategic-compact` | skill | correspondente no toolkit: `k-compact` |
| `tdd-workflow` | skill | correspondente no toolkit: `k-tdd` |
| `verification-loop` | skill | correspondente no toolkit: `k-verify` |
| `rules/common/code-review.md` | rule | correspondente no toolkit: `toolkit/rules/code-review.md` |
| `rules/common/coding-style.md` | rule | correspondente no toolkit: `toolkit/rules/coding-style.md` |
| `rules/common/development-workflow.md` | rule | correspondente no toolkit: `toolkit/rules/development-workflow.md` |
| `rules/common/docs-writing.md` | rule | correspondente no toolkit: `toolkit/rules/docs-writing.md` |
| `rules/common/feature-lifecycle.md` | rule | correspondente no toolkit: `toolkit/rules/feature-lifecycle.md` |
| `rules/common/git-workflow.md` | rule | correspondente no toolkit: `toolkit/rules/git-workflow.md` |
| `rules/common/patterns.md` | rule | correspondente no toolkit: `toolkit/rules/patterns.md` |
| `rules/common/security.md` | rule | correspondente no toolkit: `toolkit/rules/security.md` |
| `rules/common/testing.md` | rule | correspondente no toolkit: `toolkit/rules/testing.md` |
| `rules/common/verification.md` | rule | correspondente no toolkit: `toolkit/rules/verification.md` |
| `rules/common/model-routing.md` | rule | perda aceita |
| `rules/common/agents.md` | rule | **SEM CLASSIFICAÇÃO NA SPEC**. O toolkit tem a rule só no `.claude/rules/common/` do próprio repositório, fora do payload. Proponho: correspondente no toolkit, desde que o payload passe a instalá-la para o Claude; senão, local |
| `rules/common/hooks.md` | rule | **SEM CLASSIFICAÇÃO NA SPEC**. Mesmo caso; proponho o mesmo |
| `rules/common/performance.md` | rule | **SEM CLASSIFICAÇÃO NA SPEC**. A do nina aponta para o roteamento de modelo; proponho perda aceita junto com o `model-routing`, ou correspondente se o payload instalar a do toolkit |
| `guard-shell` (`scripts/hooks/guard-shell.mjs` + teste; `PreToolUse` Bash) | hook | correspondente no toolkit: `guard-shell` (conflito no init: fica a versão do nina; refazer o `VERIFY_GATES` com os portões do nina, como a spec manda) |
| `routing-guard` (`scripts/hooks/routing-guard.mjs` + teste; `PreToolUse` Agent\|Task) | hook | perda aceita |
| `suggest-compact.js` (`PreToolUse` Edit\|Write) | hook | correspondente no toolkit: `suggest-compact` (`k-compact`; conflito: fica o do nina) |
| `toolset-staleness` (`scripts/hooks/toolset-staleness.mjs` + teste; `SessionStart`) | hook | descartado (substituto: catálogo e `k-retro`). O aviso de docs que ele também dá é feito pelo `docs-staleness` do toolkit |
| `.claude/model-routing.json` | config | perda aceita |
| `scripts/model-routing/model-routing.mjs` + teste (portão "Modelo e esforço dos agents") | script/portão | **SEM CLASSIFICAÇÃO NA SPEC**. A spec lista como perda aceita só o `routing-guard`, o `model-routing.json` e a rule `model-routing`. Proponho perda aceita, com o portão saindo da tabela na migração |
| Variantes "ECC (adapt)" do nina (as skills `contract-first`, `docker-patterns`, `postgres-patterns`, `search-first`, `tdd-workflow`, `verification-loop`, `coding-standards` e outras marcadas `adapt` no `.claude/README.md`, e os agents `adapt`) | transversal | **SEM CLASSIFICAÇÃO NA SPEC**. A regra "variantes do MN e do CRM não entram" não cita o nina. Proponho estendê-la: vale a canônica do toolkit, e a adaptação do nina se perde |
| `scripts/ecc-sync/report.mjs` + teste | script | descartado (substituto: catálogo e `k-retro`) |
| `.claude/ecc-sync/catalog.json`, `.claude/ecc-sync/manifest.json` | config | descartado (substituto: `toolkit/catalog.json` e `toolkit/manifest.json`) |
| `scripts/docs-check/docs-check.mjs` + teste | script/portão | correspondente no toolkit: `scripts/docs-check/docs-check.mjs` (conflito: fica o do nina, que difere em 79 linhas de diff) |
| `.claude/settings.json › permissions.allow` (10 regras Bash) | config | **SEM CLASSIFICAÇÃO NA SPEC**. Proponho local (preferência do projeto; o instalador não mexe) |
| `.claude/settings.json › advisorModel: "fable"` | config | correspondente no toolkit: preferência `advisorModel` (mesmo valor; tratado como do projeto) |
| `.claude/README.md` | doc do toolset | **SEM CLASSIFICAÇÃO NA SPEC**. Proponho descartado (substituto: `toolkit/catalog.json` e o bloco do `AGENTS.md`), porque descreve ECC, sync e model-routing, que saem |
| MCP `context7` (`.mcp.json`, `npx @upstash/context7-mcp@4.4.4`) | MCP | correspondente no toolkit: `context7` (conflito no init; o doctor acusa deriva npx → pnpm dlx 4.9.6) |
| opencode (`.opencode/`, `opencode.json*`) | — | não existe na ref |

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
