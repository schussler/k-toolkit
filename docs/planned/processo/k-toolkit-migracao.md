# K Toolkit 5/5 — migração dos agents e comandos restantes, saída do ECC e de `/k0d3r-task`

> Spec 5 de 5 do K Toolkit ([roadmap](k-toolkit-roadmap.md)). Decisões comuns em
> [`k-toolkit-biblioteca.md` › Decisões](k-toolkit-biblioteca.md#decisões).

## Propósito

Terminar a troca: todo agent e todo comando que o toolkit mantém passa a ter contrato comum e adaptador nos dois
harnesses, a máquina de sincronização com o ECC sai, e `/k-task` vira a única entrada do processo.

## Comportamento atual e evidências

- 13 agents além dos dois papéis do lifecycle existem só no formato do Claude: `planner`, `architect`,
  `code-architect`, `tdd-guide`, `code-reviewer`, `security-reviewer`, `silent-failure-hunter`,
  `code-simplifier`, `type-design-analyzer`, `pr-test-analyzer`, `refactor-cleaner`, `doc-updater`, `docs-lookup`.
  As descrições de 7 deles mandam delegar sempre ("Use PROACTIVELY", "MUST BE USED"), registrado no
  [`toolset-backlog.md`](toolset-backlog.md).
- 7 comandos vindos do ECC (`/feature-dev`, `/code-review`, `/build-fix`, `/test-coverage`, `/refactor-clean`,
  `/update-docs`, `/security-scan`), mais `/toolset-retro` e `/sync-ecc-tools`, existem só em `.claude/commands/`.
- A máquina do ECC: `/sync-ecc-tools`, `scripts/ecc-sync/report.mjs` e testes, `.claude/ecc-sync/catalog.json`
  e `manifest.json`, a linha de sync do `scripts/hooks/toolset-staleness.mjs` e o doc
  [`ecc-sync.md`](../../implemented/processo/ecc-sync.md).

## Comportamento desejado

### Agents

Os 13 ganham contrato em `toolkit/agents/<papel>.md` e adaptadores Claude e OpenCode pelo render da
[spec 3](k-toolkit-task.md), sem campo de modelo, com descrições que dizem **quando** usar (sem ordem de
delegar sempre). Nenhum papel novo. `compatibility.md` declara, por harness, quais papéis foram exercitados de
fato; os não exercitados aparecem como `não testado`, não como suportados.

### Comandos viram skills `k-*`

| Antes | Depois |
| --- | --- |
| `/feature-dev` | `k-feature` |
| `/code-review` | `k-review` (o modo PR continua exigindo o `gh`) |
| `/build-fix` | `k-build-fix` |
| `/test-coverage` | `k-coverage` |
| `/refactor-clean` | `k-refactor` |
| `/update-docs` | `k-update-docs` |
| `/security-scan` | `k-scan` (AgentShield com versão exata; o que ele audita é a configuração do Claude, e a skill diz isso) |
| `/toolset-retro` | `k-retro`: parte da fricção observada, consulta `toolkit/catalog.json` primeiro e só então propõe candidatos das três fontes externas (TLC, Matt Pocock, ECC) com licença, ref e conflito; não adota sem aprovação |

Todas entram como `padrao` no catálogo, na biblioteca `.agents/skills/` e no instalador. Os nomes propostos são
**Proposta (agente)**, na convenção `k-<capacidade>` aprovada.

### Saída do ECC

Saem `/sync-ecc-tools`, `scripts/ecc-sync/` (script e testes), `.claude/ecc-sync/` (catálogo e manifesto, cuja
procedência já está em `toolkit/catalog.json` desde a [spec 2](k-toolkit-biblioteca.md)) e a linha de sync do
hook de abertura, que passa a se chamar `scripts/hooks/docs-staleness.mjs` e só avisa dos docs desatualizados.
`docs/implemented/processo/ecc-sync.md` sai, com a troca de contrato nas **Decisões** desta spec; o
[`toolset-backlog.md`](toolset-backlog.md) deixa de mandar consultar o catálogo do ECC. O ECC continua como
**fonte de pesquisa** da `k-retro`, não como dependência.

### Saída de `/k0d3r-task`

Só depois de `/k-task` ter T1–T7 `passou` nos dois harnesses ([spec 4](k-toolkit-instalador.md)): sai
`.claude/commands/k0d3r-task.md`, sem shim, e todas as referências (README, `AGENTS.md`, regras, docs de
`implemented/`, [`tarefa-autonoma.md`](../../implemented/processo/tarefa-autonoma.md)) passam a `/k-task`. Se
algum ensaio da spec 4 não passou, esta parte não roda e a sessão pergunta.

### README

O `README.md` passa a ser o do K Toolkit: o que é, pré-requisitos (Node ≥ 22, Claude Code e/ou OpenCode ≥ 2.0,
Playwright no projeto), instalação local pelo tarball, os quatro comandos, os harnesses suportados conforme o
`compatibility.md`, a troca `/k0d3r-task` → `/k-task` e a limitação de Windows.

### Reconferência

Depois desta spec, T1, T2 e T6 rodam de novo sobre um projeto instalado (a biblioteca e o payload mudaram) e
entram no `compatibility.md`.

## Ferramentas do ECC para esta tarefa

Não se aplica (instrução da pessoa, 2026-12-06).

## Critérios de aceite

1. [C2] Os 15 agents têm contrato em `toolkit/agents/` e adaptadores Claude e OpenCode iguais ao render;
   nenhum tem campo de modelo; nenhuma descrição diz "PROACTIVELY", "MUST BE USED" ou "Automatically activated".
2. Os 8 comandos da tabela existem como skills `k-*` na biblioteca e no catálogo, com link do Claude, e não
   existem mais em `.claude/commands/`.
3. Não existem `/sync-ecc-tools`, `scripts/ecc-sync/`, `.claude/ecc-sync/` nem `ecc-sync.md`; uma busca por
   `ecc-sync`, `sync-ecc-tools` e `catalog.json` do ECC fora de seções **Decisões** e do catálogo
   (`origem.fonte`) não acha nada.
4. [C7] `/k0d3r-task` sai só no commit em que `compatibility.md` já tem T1–T7 `passou` para `/k-task` nos dois
   harnesses; depois dele, nenhuma referência a `k0d3r-task` fora de **Decisões** e do changelog do README.
5. [C3] `compatibility.md` tem as linhas de reconferência T1, T2 e T6 depois desta spec, com data e versões.
6. [C8] Uma busca por `model:` e `effort:` em `.claude/agents/`, `.opencode/agents/` e `toolkit/agents/` não
   acha nada; nenhum script lê modelo.
7. [C5, C7] Todos os portões saem com 0 em cada commit.

## Estratégia de testes e verificação

Os testes de render e de catálogo das specs 2 e 3 passam a cobrir os 15 agents e as skills novas; um teste
confere que `.claude/commands/` não tem mais comando que o catálogo declara como skill. A remoção de
`/k0d3r-task` é conferida contra o `compatibility.md` no mesmo commit.

## Decisões

- **Comandos do ECC migram para `k-*`** (decisão da pessoa, 2026-12-06: opção "Completo").
- **A máquina do ECC sai; o ECC fica como fonte de pesquisa** (rascunho e decisão da pessoa, 2026-12-06).
  Substitui o desenho de `ecc-sync.md`. Rejeitado: manter `report.mjs` como ferramenta opcional.
- **`/k0d3r-task` sai sem shim, depois dos ensaios** (rascunho, decisão G, com o pedido da pessoa de manter a
  entrada antiga até `/k-task` passar).

## Fora de escopo / questões em aberto

Publicação no npm; Codex ([`k-toolkit-codex.md`](k-toolkit-codex.md)).
