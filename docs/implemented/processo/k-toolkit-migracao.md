---
codigo:
  - scripts/render/plan.mjs
  - scripts/render/render.mjs
  - toolkit/catalog.json
  - scripts/hooks/docs-staleness.mjs
conferido-em: 2026-12-09
---

# K Toolkit 5/5 — migração dos agents e comandos restantes, saída do ECC e de `/k0d3r-task`

> Spec 5 de 5 do K Toolkit. Decisões comuns em
> [`k-toolkit-biblioteca.md` › Decisões](../../in-progress/processo/k-toolkit-biblioteca.md#decisões).

## Propósito

Terminar a troca: todo agent e todo comando que o toolkit mantém passa a ter contrato comum e adaptador nos dois
harnesses, a máquina de sincronização com o ECC sai, e `/k-task` vira a única entrada do processo.

## Comportamento atual e evidências

- 13 agents além dos dois papéis do lifecycle existem só no formato do Claude: `planner`, `architect`,
  `code-architect`, `tdd-guide`, `code-reviewer`, `security-reviewer`, `silent-failure-hunter`,
  `code-simplifier`, `type-design-analyzer`, `pr-test-analyzer`, `refactor-cleaner`, `doc-updater`, `docs-lookup`.
  As descrições de 7 deles mandam delegar sempre ("Use PROACTIVELY", "MUST BE USED"), registrado no
  [`toolset-backlog.md`](../../planned/processo/toolset-backlog.md).
- 7 comandos vindos do ECC (`/feature-dev`, `/code-review`, `/build-fix`, `/test-coverage`, `/refactor-clean`,
  `/update-docs`, `/security-scan`), mais `/toolset-retro` e `/sync-ecc-tools`, existem só em `.claude/commands/`.
- A máquina do ECC: `/sync-ecc-tools`, `scripts/ecc-sync/report.mjs` e testes, `.claude/ecc-sync/catalog.json`
  e `manifest.json`, a linha de sync do `scripts/hooks/toolset-staleness.mjs` e o doc
  `ecc-sync.md`.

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
| `/toolset-retro` | `k-retro`: parte da fricção observada, consulta `toolkit/catalog.json` primeiro e só então propõe candidatos das três fontes externas ([Tech Leads Club](https://github.com/tech-leads-club/agent-skills), [Matt Pocock](https://github.com/mattpocock/skills/tree/main), [ECC](https://github.com/affaan-m/ECC)) com licença e ref por item, atribuição e conflito; não adota sem aprovação e não sobrescreve personalização |

Todas entram como `padrao` no catálogo, na biblioteca `.agents/skills/` e no instalador. Os nomes propostos são
**Proposta (agente)**, na convenção `k-<capacidade>` aprovada.

### Saída do ECC

Saem `/sync-ecc-tools`, `scripts/ecc-sync/` (script e testes), `.claude/ecc-sync/` (catálogo e manifesto, cuja
procedência já está em `toolkit/catalog.json` desde a [spec 2](../../in-progress/processo/k-toolkit-biblioteca.md)) e a linha de sync do
hook de abertura, que passa a se chamar `scripts/hooks/docs-staleness.mjs` e só avisa dos docs desatualizados.
`docs/implemented/processo/ecc-sync.md` sai, com a troca de contrato nas **Decisões** desta spec; o
[`toolset-backlog.md`](../../planned/processo/toolset-backlog.md) deixa de mandar consultar o catálogo do ECC. O ECC continua como
**fonte de pesquisa** da `k-retro`, não como dependência.

Docs de `implemented/` que esta spec atualiza: [`README.md` da área](../../implemented/processo/README.md)
(ponto de entrada do sync), [`testes-isolados.md`](../../implemented/processo/testes-isolados.md) (nota do
manifest), [`guarda-de-entrada-dos-scripts.md`](../../implemented/processo/guarda-de-entrada-dos-scripts.md)
(`report.mjs`), [`verificacao-de-docs.md`](../../implemented/processo/verificacao-de-docs.md) (hook renomeado,
sem linha de sync) e [`tarefa-autonoma.md`](../../implemented/processo/tarefa-autonoma.md) (`/k-task`). Linhas
históricas de tabela ficam, com a nota "removido em 2026-12 (`k-toolkit-migracao.md`)".

### Saída de `/k0d3r-task`

Só depois de `/k-task` ter T1–T7 `passou` nos dois harnesses ([spec 4](../../in-progress/processo/k-toolkit-instalador.md)): sai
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

## Critérios de aceite

1. [C2] Os 15 agents têm contrato em `toolkit/agents/` e adaptadores Claude e OpenCode iguais ao render;
   nenhum tem campo de modelo; nenhuma descrição diz "PROACTIVELY", "MUST BE USED" ou "Automatically activated".
2. Os 8 comandos da tabela existem como skills `k-*` na biblioteca e no catálogo, com link do Claude, e não
   existem mais em `.claude/commands/`.
3. Não existem `/sync-ecc-tools`, `scripts/ecc-sync/`, `.claude/ecc-sync/` nem `ecc-sync.md`; uma busca por
   `ecc-sync` e `sync-ecc-tools` em `.claude/`, `.agents/`, `scripts/`, `tests/`, `toolkit/`, `AGENTS.md`,
   `CLAUDE.md` e `README.md` não acha nada; em `docs/implemented/`, fora das specs do K Toolkit (que descrevem a
   saída), só nas linhas históricas marcadas. (Até a graduação, em 2026-12-07, o critério não tinha a exceção: as
   specs ainda estavam em `in-progress/`.)
4. [C7] `/k0d3r-task` sai só no commit em que `compatibility.md` já tem T1–T7 `passou` para `/k-task` nos dois
   harnesses; depois dele, uma busca por `k0d3r-task` nos mesmos caminhos do critério 3 só acha a nota de troca
   do README e a procedência da `k-task` (`origem.nomeOriginal` em `toolkit/catalog.json` e o teste da spec 3
   que a confere). Antes de 2026-12-07 o critério dizia "só acha a nota de troca do README" (ver Decisões).
5. [C3] `compatibility.md` tem as linhas de reconferência T1, T2 e T6 depois desta spec, com data e versões.
6. [C8] Nenhum frontmatter em `.claude/agents/`, `.opencode/agents/` e `toolkit/agents/` tem chave `model` ou
   `effort`; nenhum script em `scripts/` escolhe, fixa ou recomenda modelo. Ficam as duas exceções do critério 2
   da [spec 1](k-toolkit-spike.md), que não escolhem modelo: `scripts/hooks/suggest-compact.cjs` lê o id do modelo
   da sessão só para estimar a janela de contexto, e o instalador copia `advisorModel` como valor do adaptador
   Claude (decisões da pessoa, 2026-12-06).
7. [C5, C7] Todos os portões saem com 0 em cada commit.

## Notas de implementação

### Desvios técnicos decididos antes dos testes da 5a

- **Papel com MCP.** O `docs-lookup` usa o Context7, e o contrato de papéis da spec 3 só conhece `ler`,
  `editar`, `shell` e `web`. O contrato ganha o campo opcional `mcp` (servidores de `toolkit/mcp.json`,
  separados por vírgula). No Claude, o render acrescenta `mcp__<servidor>__*` às `tools` (forma da
  documentação de subagents do Claude Code, conferida em 2026-12-07). No OpenCode, os agents alcançam os MCPs
  pelo `execute` sem permissão a mais (visto nos ensaios da spec 4), então o adaptador não muda; restringir os
  MCPs dos outros papéis no OpenCode fica `não testado` no `compatibility.md`. Servidor fora de
  `toolkit/mcp.json` é recusado pelo render.
- **Ferramentas por capacidade.** O render dá `Read, Grep, Glob` a quem lê: `tdd-guide` e `docs-lookup`, que hoje
  não têm `Glob`, passam a ter. Os outros 11 já batem com as capacidades.

### Desvios técnicos da implementação da 5a

- **Agents no catálogo.** Os 15 entram em `toolkit/catalog.json` como `tipo: "agent"`, `estado: "padrao"`,
  `caminho: "toolkit/agents/<id>.md"`, com a procedência que estava no `.claude/ecc-sync/manifest.json` (fonte,
  ref, caminho de origem, adaptação) e a nota das descrições reescritas; os dois papéis do lifecycle têm origem
  local. O `catalog-check` passa a conferir agent `padrao` (caminho, arquivo, `name` igual ao id e
  `description`), recusa agent `stack`, contrato em `toolkit/agents/` fora do catálogo e candidato com contrato
  copiado. Rejeitado: deixar a procedência só no manifesto do ECC, que sai na 5c.
- **Campo `mcp`, bordas.** O render recusa `mcp` sem valor, com servidor vazio ou repetido; os servidores
  saem em ordem alfabética nas `tools` do Claude.
- **Instalador.** O payload lê os papéis de `toolkit/agents/`, então o `k-toolkit` passa a instalar os 15 agents
  nos dois harnesses, não só os dois papéis.
- **Descrições.** As sete que mandavam delegar sempre foram reescritas pelo sentido, em inglês (idioma de origem),
  inclusive a do `code-reviewer` ("Proactively reviews… Use immediately after"), que o teste de caixa exata não
  pegaria; a do `doc-updater` perdeu o `/update-docs`, que a 5b renomeia.
- **Critério 6, redação.** O texto aprovado dizia "nenhum script em `scripts/` lê modelo", o que contradiz as
  exceções que a pessoa aprovou na spec 1; a redação agora cita essas exceções.

### Desvios técnicos da implementação da 5b

- **Nomes.** Os 8 nomes da tabela ficaram como propostos; a aprovação da spec os aprovou.
- **Conteúdo.** Cada skill porta o comando com o mínimo de mudança: `$ARGUMENTS` vira "o que a pessoa deu"; o que é
  de um harness (subagent `Explore`, ferramenta `Agent`, caminhos de `.claude/`) vai para
  `references/claude.md` e `references/opencode.md`, como o portão "Catálogo" exige. Na `k-review`, o contexto vem
  do `AGENTS.md`, das instruções do harness e da spec nas pastas do ciclo de vida (não de `.claude/prds` e afins),
  o relatório fica na resposta e só vira arquivo se a pessoa pedir, e o caso de borda "sem `gh`" passou a parar,
  como o modo PR já dizia. A `k-scan` diz que não audita o OpenCode. A `k-retro` foi reescrita pela tabela e
  perdeu o lembrete de sync com o ECC (que segue no hook até a 5c). A procedência de cada uma está no catálogo.
- **Referências.** As citações dos 8 comandos em `toolkit/rules/feature-lifecycle.md`, `CLAUDE.md`, `README.md`,
  `.claude/README.md`, `.claude/rules/common/performance.md`, no backlog do toolset e em `ecc-sync.md` passaram aos
  nomes `k-*`; o hook de abertura manda rodar só o `/sync-ecc-tools`; as 8 entradas do manifesto do ECC saíram com os
  arquivos.
- **Instalador.** O payload já instala toda skill `padrao` do catálogo; nada mudou nele.

### Desvios técnicos da implementação da 5c

- **Hook renomeado.** `git mv` de `scripts/hooks/toolset-staleness.mjs` para `docs-staleness.mjs`, sem a linha
  do sync: ficam `docsMessage`, `docsLine` e a guarda de entrada. O teste foi reescrito sobre o que ficou (linha
  de docs, nunca quebra a sessão, link simbólico, import). `.claude/settings.json`, o `files` do `package.json`
  e o payload do instalador apontam o nome novo. Conferido em 2026-12-07: num projeto instalado pelo pacote de
  `78d990c`, o `update` do pacote novo remove `toolset-staleness.mjs` e a entrada dele no `SessionStart`, escreve
  `docs-staleness.mjs` com a entrada nova, e o `doctor` sai com 0.
- **`extractStackSection`.** O teste `tests/lifecycle/instrucoes.test.mjs` importava a função do `report.mjs`;
  ela foi copiada para dentro do teste.
- **`/k0d3r-task` sem o catálogo do ECC.** Enquanto convive com a `k-task`, a seção "Ferramentas do ECC" do
  comando passou a "Ferramentas do catálogo" e a adoção segue a da `k-task` (`toolkit/catalog.json`), porque o
  catálogo e o `/sync-ecc-tools` que ele citava saíram (critérios 3 e 7).
- **Agents de stack.** `.claude/rules/common/agents.md` e `toolkit/rules/code-review.md` dizem que eles entram
  pelo catálogo e pela `k-retro`, não mais pelo sync.
- **Backlog.** A linha do `parseArgs` do `report.mjs` ficou, marcada "Obsoleto" (regra de não apagar linha de
  tabela do `docs-writing.md`).
- **Revisão da 5c, parte 1 (2026-12-07).** `code-reviewer` e `silent-failure-hunter` sobre `83505db..ba7ee65`.
  Corrigidos: o `update` apagava o script de um hook retirado cuja entrada editada ficava (exceção nova na
  spec 4, com teste); o rótulo da prévia cortava o comando do hook; a citação entre aspas do gatilho da `## Stack`
  em `tarefa-autonoma.md` tinha sido reescrita e deixou de ser citação; linha histórica sem a nota em
  `guarda-de-entrada-dos-scripts.md`; "if adopted from ECC" em `performance.md`; código morto no teste do
  critério 4 da spec 2; a linha das descrições dos agents no backlog. Foram ao backlog os dois achados anteriores
  no `docs-staleness` (erro engolido, subdiretório).
- **README.** Reescrito como o do K Toolkit na parte 1; a nota de troca dizia que `/k0d3r-task` e `/k-task`
  conviviam até os ensaios do OpenCode passarem. Na parte 2, com a matriz completa, ele anuncia os dois harnesses
  e a nota diz que a `/k0d3r-task` saiu.
- **Saída de `/k0d3r-task` (parte 2, 2026-12-07).** Saiu no mesmo commit das linhas que completaram T1–T7
  `passou` no OpenCode. Fora dos caminhos do critério 4, as menções de `docs/implemented/` e `docs/planned/` que
  descrevem o presente passaram a `k-task`; em `tarefa-autonoma.md`, por decisão da pessoa (2026-12-07), as menções passaram
  a `k-task`, cada uma conferida contra ela; ficaram com o nome antigo, marcadas como saídas, as que descrevem o
  estado anterior, um fato da época ou algo que só a `/k0d3r-task` tinha (conferência por fatia, ECC, implementador
  delegado). O que o resto do doc ainda diz do fluxo anterior foi ao backlog. `.claude/commands/` ficou vazio e saiu.

## Estratégia de testes e verificação

Os testes de render e de catálogo das specs 2 e 3 passam a cobrir os 15 agents e as skills novas; um teste
confere que `.claude/commands/` não tem mais comando que o catálogo declara como skill. A remoção de
`/k0d3r-task` é conferida contra o `compatibility.md` no mesmo commit.

## Decisões

- **Comandos do ECC migram para `k-*`** (decisão da pessoa, 2026-12-06: opção "Completo").
- **A máquina do ECC sai; o ECC fica como fonte de pesquisa** (rascunho e decisão da pessoa, 2026-12-06).
  Substitui o desenho de `ecc-sync.md`. Rejeitado: manter `report.mjs` como ferramenta opcional.
- **Reconferência do Claude com o Opus 5.5** (decisão da pessoa, 2026-12-07): T1 e T2 do Claude rodam com
  `--model claude-opus-5-5`, registrado na linha, porque o limite do Fable (modelo padrão do harness) acabou até
  13/12. Rejeitado: esperar o Fable, que adiaria a saída de `/k0d3r-task` e a remoção do roadmap.
- **A procedência da `k-task` fica no catálogo** (decisão da pessoa, 2026-12-07): `origem.nomeOriginal:
  "k0d3r-task"` em `toolkit/catalog.json`, e o teste da spec 3 que o confere, são exceção do critério 4, cuja
  redação mudou. Por quê: o catálogo diz de onde cada item veio, e a `k-task` veio da `/k0d3r-task`. Rejeitado:
  tirar o nome original do catálogo.
- **`tarefa-autonoma.md` passa a `k-task`** (decisão da pessoa, 2026-12-07): as menções à `/k0d3r-task` viram
  `k-task`, conferidas contra ela, e só ficam com o nome antigo as que não teriam verdade com o novo. Rejeitado:
  manter todas como registro histórico, com uma nota no topo.
- **`/k0d3r-task` sai sem shim, depois dos ensaios** (rascunho, decisão G, com o pedido da pessoa de manter a
  entrada antiga até `/k-task` passar).

## Fora de escopo / questões em aberto

Publicação no npm. Codex saiu daqui: o adaptador está em [`k-toolkit-codex.md`](./k-toolkit-codex.md), com a matriz T1–T7 verde.
