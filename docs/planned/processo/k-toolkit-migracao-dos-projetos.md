# K Toolkit — migração dos quatro projetos

> Referência para migrar, por prompt, os quatro projetos que já tinham um toolset próprio (Extractor-webdiet,
> mn-clinic, CRM-v0, nina-v1). Projeto novo nasce com o `k-toolkit init` e não passa por aqui. Saiu da
> [`k-toolkit-agents-por-stack.md`](../../implemented/processo/k-toolkit-agents-por-stack.md) na graduação
> (decisão da pessoa, 2026-12-09): o instalador não ganha modo de migração; cada projeto migra uma vez, com o
> prompt abaixo e o inventário do ensaio. As perdas aceitas e os itens locais estão na spec de origem, seção
> [Perdas aceitas e itens que ficam locais](../../implemented/processo/k-toolkit-agents-por-stack.md#perdas-aceitas-e-itens-que-ficam-locais-decisão-da-pessoa-2026-12-08).

## Prompt de migração

Rode numa sessão do próprio projeto, numa branch nova, com `<toolkit>` trocado pelo caminho do clone do K Toolkit
e `<projeto>` pelo nome da seção do inventário abaixo:

```text
Migre este projeto do toolset próprio para o K Toolkit. Referência: o doc
<toolkit>/docs/planned/processo/k-toolkit-migracao-dos-projetos.md (inventário de <projeto> e lista de defeitos)
e a seção "Perdas aceitas e itens que ficam locais" de
<toolkit>/docs/implemented/processo/k-toolkit-agents-por-stack.md.

1. Antes de mudar nada: rode os portões do projeto e guarde o código de saída de cada um. Leia o inventário de
   <projeto> e confira cada linha contra o estado atual do repositório; item novo, que o inventário não tem,
   vira uma linha a mais na sua tabela, classificada do mesmo jeito.
2. Retire o que tem correspondente no toolkit ou foi descartado: os agents de .claude/agents, as skills e
   commands antigos (inclusive os renomeados para k-*), os scripts docs-check, guard-shell e suggest-compact,
   os hooks que eles registram no .claude/settings.json, o toolset-staleness e as rules de
   .claude/rules/common que repetem as de toolkit/rules. Fica tudo que é local; o permissions.allow fica.
   Para um item SEM CLASSIFICAÇÃO NA SPEC, use a proposta do inventário e diga isso na entrega.
3. Rode `k-toolkit init . --harness claude,opencode --with <ids do inventário>` e depois `k-toolkit doctor`,
   que precisa sair com 0.
4. Leve a tabela de portões do CLAUDE.md para o AGENTS.md, um comando por célula, e meça com
   `node scripts/gates/gates-time.mjs`. O `guard-shell` lê essa tabela, então não edite o
   scripts/hooks/guard-shell.mjs: ele é gerenciado, e a edição deixa o `doctor` em 1. Tire da tabela os
   portões que perderam a razão de ser (model-routing). Leve também a lista de `PROTECTED_BRANCHES` do guard
   antigo para a seção `## Branches protegidas` do `AGENTS.md`, uma branch por bullet; sem a seção, o guard
   protege só `main`.
5. Se um teste do projeto varre os arquivos do git e quebra com EISDIR nos links de .claude/skills/, ajuste o
   teste para pular links de diretório.
6. Rode os portões de novo: o resultado de cada um tem de ser igual ao do passo 1. Resolva os docs que o
   docs-check diff listar.
7. Um commit de migração. Na entrega: a tabela item a item (correspondente, local, descartado ou perda
   aceita), os portões antes e depois e o que você não conferiu. Sem push e sem PR.
```

## Como o ensaio foi feito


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

## Ensaio de 2026-12-09 (`b4c63b8`)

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

1. **`scripts/hooks/suggest-compact.js` quebrava em projeto com `"type": "module"`**, inclusive no repositório
   do toolkit (`require is not defined in ES module scope`); no mn-clinic era ele que derrubava o `lint`.
   Corrigido em `75b1fa7`: o hook virou `suggest-compact.cjs`, e o `update` troca o arquivo e o registro.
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
| `PreToolUse Bash` → `guard-shell.mjs` (+ teste) | correspondente no toolkit: `guard-shell`, que lê a tabela do `AGENTS.md`; nada a editar no script |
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
| PreToolUse Bash `guard-shell.mjs` | correspondente no toolkit: `guard-shell` (lê a tabela do `AGENTS.md`; nada a editar no script) |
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
| `a11y-architect` | **SEM CLASSIFICAÇÃO NA SPEC.** A spec só diz "Estado não muda: os `candidato`/`rejeitado` existentes", e no catálogo ele é `candidato`, sem conteúdo no pacote. Isso fixa o estado no catálogo, não a linha de paridade. Proposta: "local (o CRM o usa na revisão de interface; não tem correspondente instalável)" até a `k-retro` promovê-lo, ou "descartado (substituto: `accessibility`; a `k-ui-review` citada aqui saiu do pacote em 2026-12-16)" |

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
| `guard-shell.mjs` (PreToolUse Bash) | correspondente no toolkit: `guard-shell`, que lê a tabela do `AGENTS.md`; nada a editar no script. O `check` e o `model-routing` do projeto não entram na tabela |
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
| `guard-shell` (`scripts/hooks/guard-shell.mjs` + teste; `PreToolUse` Bash) | hook | correspondente no toolkit: `guard-shell` (conflito no init: fica a versão do nina; lê a tabela do `AGENTS.md`, nada a editar no script) |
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
