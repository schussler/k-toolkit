---
codigo:
  - toolkit/catalog.json
  - scripts/catalog/catalog-check.mjs
  - .agents/skills/k-search/SKILL.md
  - .agents/skills/k-docs-lookup/SKILL.md
  - .agents/skills/k-compact/SKILL.md
  - .agents/skills/k-verify/SKILL.md
  - .agents/skills/k-e2e/SKILL.md
  - toolkit/stack/k-react/SKILL.md
conferido-em: 2026-12-16
---

# K Toolkit 2/5 — biblioteca `.agents/skills/k-*` e catálogo local

> Spec 2 de 5 do K Toolkit. Esta spec guarda também as **Decisões comuns**
> às cinco specs.


## Propósito

Ter uma cópia física única de cada skill do toolkit, em `.agents/skills/k-*`, que Claude Code e OpenCode leem,
e um catálogo local, `toolkit/catalog.json`, que diz de onde cada item veio, sob qual licença e o que foi
adaptado. O catálogo substitui o ECC como inventário e é o que o dia zero e a retro consultam primeiro.

## Comportamento atual e evidências

- As 12 skills vivem em `.claude/skills/<nome>/` e só o Claude as vê como `.claude/skills`; a procedência está
  em `.claude/ecc-sync/manifest.json` (`policy`, `lastSyncedRef`, `adaptation`).
- Nenhuma skill de design ou de E2E está no repositório. Fontes conferidas em 2026-12-06:
  - `frontend-design` e `web-design-guidelines`: Tech Leads Club (`tech-leads-club/agent-skills`, ref
    `dfcc75e`, `packages/skills-catalog/skills/(design)/…`). Repositório MIT, com conteúdo de skill em
    CC-BY-4.0 salvo indicação no arquivo. `frontend-design` declara origem `pbakaus/impeccable` (Apache-2.0)
    "based on Anthropic frontend-design"; `web-design-guidelines` declara autor `vercel` (licença do upstream
    ainda não confirmada: a API do GitHub devolveu 404 para `vercel-labs/agent-skills`).
  - `e2e-testing`, `golang-patterns`, `golang-testing`, `vue-patterns`: `~/projects/k0d3r/CRM-v0/.claude/skills/`
    (cópias do ECC, MIT).
  - `react-patterns`, `react-testing`, `react-performance`: `~/orca/workspaces/MN-Clinic/refactor-ui/.claude/skills/`,
    `metadata.origin: ECC`, idênticas nos sete worktrees da MN-Clinic e sem git utilizável (`git rev-parse`
    falha), então a ref é o sha256 do conteúdo.
- OpenCode 2.2.7 lê `.agents/skills/*/SKILL.md` e `.claude/skills/*/SKILL.md` do projeto
  ([spec 1](../../implemented/processo/k-toolkit-spike.md) confirma em ensaio).

## Comportamento desejado

### Biblioteca

- `.agents/skills/k-<capacidade>/` é a única cópia física de `SKILL.md`, referências e scripts. O Claude recebe
  `.claude/skills/k-<capacidade>` como **symlink relativo** para `../../.agents/skills/k-<capacidade>`; o
  OpenCode lê a canônica direto. Nenhuma cópia por simetria.
- Cada skill tem `name:` igual ao nome do diretório e `description:` que diz quando usar. Nenhuma referência
  interna aponta para `.claude/…` quando o conteúdo vale para os dois harnesses; o que é só de um harness vai
  para um arquivo de referência nomeado (`references/claude.md`, `references/opencode.md`), carregado sob demanda.
- **Conjunto padrão** (instalado em todo projeto):

| ID novo | Origem | Nota |
| --- | --- | --- |
| `k-search` | `search-first` | |
| `k-docs-lookup` | `documentation-lookup` | distingue consulta bem-sucedida de MCP ausente ou indisponível |
| `k-tdd` | `tdd-workflow` | |
| `k-verify` | `verification-loop` | |
| `k-coding` | `coding-standards` | |
| `k-errors` | `error-handling` | |
| `k-security` | `security-review` | |
| `k-api` | `api-design` | |
| `k-commit` | `conventional-commit-review` | |
| `k-pr` | `pr-body` | mantém `LICENSE.upstream` |
| `k-context` | `context-budget` | |
| `k-compact` | `strategic-compact` | o hook segue só no Claude |
| `k-e2e` | `e2e-testing` (CRM-v0) | autoria de testes Playwright versionados; converte achado do MCP em teste; navegação MCP não é evidência de aceite |

- `k-ui-design` (TLC `frontend-design`) e `k-ui-review` (TLC `web-design-guidelines`) estiveram nesta tabela até
  2026-12-16, quando saíram do pacote; o inventário do que cada uma fazia e o destino de cada verificação estão em
  [`k-toolkit-paper.md`](../../in-progress/processo/k-toolkit-paper.md#inventario).
- **Catálogo por stack** (empacotado, instalado só por escolha): `k-go` (`golang-patterns`), `k-go-test`
  (`golang-testing`), `k-vue` (`vue-patterns`), `k-react` (`react-patterns`), `k-react-test`
  (`react-testing`); desde [`k-toolkit-agents-por-stack.md`](k-toolkit-agents-por-stack.md), `k-postgres` (índice escrito no toolkit, com `dependencias`
  `postgres-patterns` e `database-migrations`, as duas skills `stack` do ECC com o nome de origem). `k-go`
  depende de `k-go-test` e `k-react` de `k-react-test`, para a stack vir com a skill de testes. Cada stack
  traz o seu revisor: `go-reviewer` (`k-go`), `react-reviewer` (`k-react`), `vue-reviewer` (`k-vue`) e
  `database-reviewer` (`k-postgres`), agents `stack` do ECC. Ficam fisicamente em `toolkit/stack/k-*/`, fora de `.agents/skills/`, para não entrarem em
  toda sessão deste repositório; a instalação por stack é da [spec 4](k-toolkit-instalador.md). O
  `react-performance` da MN-Clinic adapta o `react-best-practices` da Vercel: entra como **referência** de
  `k-react` (`references/performance.md`), não como skill própria, para não duplicar orientação.
- **Candidatos por demanda** (só no catálogo, sem conteúdo): `browser-qa`, `design-system`,
  `security-threat-model`, `harness-eval`, `a11y-architect`, `playwright-skill`,
  `make-interfaces-feel-better`, `frontend-a11y` e `web-accessibility`. A `accessibility` era candidata e virou
  `opcional` ([`k-toolkit-revisores-e-portoes.md`](../../implemented/processo/k-toolkit-revisores-e-portoes.md)). `e2e-runner` e `ux-checklist` entram com `estado: "rejeitado"` e o motivo.
- **Opcionais** (instalados só por `--with`): as skills `accessibility`, `contract-first`, `docker-patterns`,
  `deployment-patterns` e o par `k-paper` e `k-paper-to-code` ([`k-toolkit-paper.md`](../../in-progress/processo/k-toolkit-paper.md)), em `toolkit/opcional/<id>/`, e o agent `rag-pipeline-reviewer` ([`k-toolkit-agents-por-stack.md`](k-toolkit-agents-por-stack.md)). Contratos de
  agent: 21 em `toolkit/agents/`, 16 `padrao`, 4 `stack` e 1 `opcional`.

### Catálogo

`toolkit/catalog.json`, um item por entrada:

```json
{
  "id": "k-e2e",
  "tipo": "skill",
  "estado": "padrao",
  "caminho": ".agents/skills/k-e2e",
  "origem": { "fonte": "affaan-m/ECC", "ref": "76aaa77df6adc5b889e689007bf99b9a4f74af34", "nomeOriginal": "e2e-testing" },
  "licenca": "MIT",
  "atribuicao": "affaan-m/ECC (Everything Claude Code), MIT",
  "adaptacao": "o que mudou em relação à origem",
  "dependencias": []
}
```

- `estado`: `padrao`, `stack`, `opcional`, `candidato`, `rejeitado` (este com `motivo`). `tipo`: `skill`,
  `agent`, `mcp`, `regra`, `hook`. Agents, MCPs e regras entram no catálogo nas specs 3 e 5. `opcional` é skill
  de especialidade com conteúdo em `toolkit/opcional/<id>/`, instalada só por `--with`
  ([`k-toolkit-revisores-e-portoes.md`](../../implemented/processo/k-toolkit-revisores-e-portoes.md)); as
  conferências de conteúdo dela são as de `stack`. Agent pode ser `padrao`, `stack` ou `opcional` ([`k-toolkit-agents-por-stack.md`](k-toolkit-agents-por-stack.md)): o
  agent `stack` tem o campo `stack: "<id>"`, que aponta para uma skill `stack` do catálogo.
- A procedência das 12 skills sai do `manifest.json` do ECC para o catálogo **antes** de qualquer remoção
  (a máquina do ECC só sai na [spec 5](../../implemented/processo/k-toolkit-migracao.md)).
- **Nenhum conteúdo é copiado sem licença confirmada por item.** Se a licença de um upstream não se confirma
  (hoje: Vercel), o item entra como `candidato` com `motivo`, e a sessão diz isso na entrega; não para a spec.
- `scripts/catalog/catalog-check.mjs` (portão "Catálogo") falha quando: um item `padrao` ou `stack` não tem
  diretório, `SKILL.md`, `name:` igual ao diretório, `description`, `licenca` ou `origem.ref`; um link Markdown
  interno da skill está quebrado; um `SKILL.md` cita caminho específico de harness (`.claude/`, `.opencode/`,
  `CLAUDE.md`, ferramenta `Agent`/`Task`) fora de `references/<harness>.md`; uma dependência declarada não existe;
  um symlink de `.claude/skills/k-*` está quebrado, não é relativo ou não aponta para `.agents/skills/k-*`;
  existe skill em `.agents/skills/`, `toolkit/stack/` ou `toolkit/opcional/` fora do catálogo. A varredura não segue symlinks: o
  link do Claude é conferido como link, e o conteúdo, só na cópia canônica.
- **Conferências acrescentadas pela revisão da fatia 2b** (desvio técnico, sem mudar o que a skill faz): o
  marcador "ferramenta `Agent`/`Task`" pega a chamada (`Agent(`), o nome entre crases e "`Task` tool" /
  "ferramenta Agent" em prosa; os marcadores valem também dentro de bloco de código, porque um comando de
  exemplo é instrução da skill; links em estilo referência, entre `<...>` e com título entre aspas simples são
  conferidos, e a caixa do nome tem de bater; um link não sai do diretório da skill, a não ser para uma skill
  listada em `dependencias`; arquivo symlink dentro da cópia canônica é recusado. No catálogo: `id` duplicado,
  campo de texto em branco, `licenca` e `atribuicao` ausentes em **qualquer** item (critério 3), dependência que
  é candidato, rejeitado ou o próprio item, `dependencias` que não é lista, item `padrao`/`stack` de tipo que
  ainda não tem conferência de conteúdo (só `skill`, até a spec 3; `agent` também, desde a fatia 5a), cópia de candidato ou rejeitado em
  `.agents/skills/`, `toolkit/stack/`, `toolkit/opcional/`, `.claude/skills/` ou `.opencode/skills/`, e catálogo vazio. Arquivo oculto
  (`.DS_Store`) não conta como skill fora do catálogo. Desde a fatia 5a ([spec 5](../../implemented/processo/k-toolkit-migracao.md)), um `agent` é conferido pelo
  contrato em `toolkit/agents/<id>.md`: `padrao`, `stack` ou `opcional` (desde [`k-toolkit-agents-por-stack.md`](k-toolkit-agents-por-stack.md); antes, só `padrao`),
  `caminho` igual a esse arquivo, `name` igual ao `id` e `description`; agent `stack` sem `stack`, com `stack`
  inexistente ou que aponta para item que não é skill `stack` falha (agent órfão), e o campo `stack` em agent de
  outro estado também; dependência só liga skill a skill (o instalador não segue dependência de agent nem copia
  agent como skill); contrato em `toolkit/agents/` fora do catálogo também falha. Candidatos e rejeitados sem licença confirmada registram
  `licenca` como "não confirmada (…)".
- **Origem das skills do ECC** (desvio técnico da fatia 2a): o item guarda `origem.fonte`, `origem.ref` e
  `origem.nomeOriginal`, sem `origem.caminho`, que no ECC é sempre `skills/<nomeOriginal>`; assim o nome antigo
  aparece no catálogo só em `nomeOriginal` (critério 4). O catálogo é uma lista JSON no topo.
- **Licenças da fatia 2b** (conferidas no GitHub em 2026-12-06; desvio técnico, sem mudar comportamento; registro
  histórico: `k-ui-design` e `k-ui-review` saíram em 2026-12-16, e os avisos viajaram com o que foi redistribuído,
  conforme [`k-toolkit-paper.md`](../../in-progress/processo/k-toolkit-paper.md#inventario)):
  - `k-ui-design`: o `frontend-design` do TLC é de Paul Bakaus (`pbakaus/impeccable`, Apache-2.0), baseado no
    da Anthropic (Apache-2.0 no `LICENSE.txt` da skill); o CC-BY-4.0 do TLC cobre só o que os mantenedores
    escreveram. Licença `Apache-2.0`, com `LICENSE.upstream`.
  - `k-ui-review`: o `SKILL.md` da Vercel (`vercel-labs/agent-skills`) não tem licença e **não foi copiado**; as
    regras de `references/guideline.md` vêm de `vercel-labs/web-interface-guidelines` (MIT), e o `SKILL.md` é
    texto do toolkit. Por isso o item ficou `padrao`, não `candidato`.
  - `react-performance` adapta o `react-best-practices` da Vercel, que declara `license: MIT` no próprio arquivo.
  - As cópias React da MN-Clinic tinham linhas próprias do projeto (SPA em Vite, camada de dados, roteador,
    `CLAUDE.md`): viraram texto genérico; links para skills ausentes viraram o ID do toolkit em texto.
- **Candidatos e rejeitados** têm o nome de origem como `id` (sem `k-`): não são distribuídos.
- O portão "Catálogo" (`node scripts/catalog/catalog-check.mjs`, "na iteração") entra na tabela do `AGENTS.md`,
  e o `guard-shell` o lê junto com os outros portões.

### Migração sem quebrar

Num commit só: as 12 skills vão de `.claude/skills/<antigo>/` para `.agents/skills/k-*` (com `git mv`), os
links do Claude são criados, e **todas** as referências aos nomes antigos (comandos, regras, agents, README,
docs de `implemented/`, testes) passam para os novos. Nenhum nome antigo fica apontando para uma segunda cópia.
A `/k0d3r-task` continua funcionando, agora citando os IDs novos (até sair na fase 5c, `k-toolkit-migracao.md`).

## Critérios de aceite

1. [C2] Claude Code e OpenCode veem as skills `k-*` a partir de uma única cópia física: para cada item
   `padrao`, `.claude/skills/k-*` é symlink relativo cujo `realpath` é `.agents/skills/k-*`, e não há outra
   cópia de `SKILL.md` com o mesmo `name:` no repositório.
2. [C5] `node scripts/catalog/catalog-check.mjs` sai com 0 no repositório e com ≠ 0, nomeando o item, para cada
   defeito listado em "Catálogo", provado por teste com fixture.
3. O catálogo lista as 15 skills `padrao`, as 5 `stack`, os candidatos e os rejeitados, cada um com origem, ref,
   licença e atribuição; um item sem licença confirmada não tem conteúdo copiado.
4. [C7] Uma busca pelos 12 nomes antigos (`search-first`, `tdd-workflow`, …) como nome inteiro (sem letra,
   dígito ou hífen colado antes ou depois: `security-review` não casa com `security-reviewer`) em `.claude/`,
   `.agents/`, `scripts/`, `tests/`, `CLAUDE.md` e `README.md` não acha nada, fora da máquina do ECC que só sai
   na [spec 5](../../implemented/processo/k-toolkit-migracao.md) (`.claude/ecc-sync/` e `scripts/ecc-sync/`) e do
   próprio arquivo de teste que faz a busca; em `toolkit/catalog.json`, só em `origem.nomeOriginal`; os docs de `implemented/` que descrevem comportamento atual citam os IDs novos (linhas
   históricas de tabela ficam). Todos os portões saem com 0.
5. `k-docs-lookup` diz, no texto, como relatar Context7 ausente ou indisponível sem tratar isso como "biblioteca
   sem documentação".
6. `k-e2e` manda converter descoberta do MCP em teste versionado e diz que navegação MCP não é evidência de aceite.
7. Substituído em 2026-12-16: `k-ui-design` e `k-ui-review` saíram do pacote. O achado fundamentado e as
   verificações de reprodução visual (regiões e ordem por largura, colunas e intervalos no espaço útil, controles
   alcançáveis, rolagem oculta que mascara recortes) passaram à `k-paper-to-code`, opcional; ver
   [`k-toolkit-paper.md`](../../in-progress/processo/k-toolkit-paper.md#inventario).

## Estratégia de testes e verificação

`tests/library/catalog-check.test.mjs` com fixtures de cada defeito (o `test-author` escreve os testes a partir
desta spec). A descoberta em harness real é reconferida no T1 da [spec 4](k-toolkit-instalador.md).

## Objetivo e critérios da pessoa (comuns às cinco specs)

Entregar o K Toolkit funcionando e testado para Claude Code e OpenCode (Codex fora), substituindo o ECC pelo
catálogo local e removendo o roteamento de modelo. Critérios de aceite da pessoa (2026-12-06), que as cinco
specs distribuem:

| # | Critério | Specs que o entregam |
| --- | --- | --- |
| C1 | O instalador roda init, doctor, update e remove em projeto descartável, é idempotente, preserva edição local e remove só o que comprova gerenciar | 4 |
| C2 | Claude e OpenCode descobrem `/k-task` e carregam um arquivo de referência; `test-author` e `acceptance-verifier` executam em contexto limpo | 1 (protótipo), 2, 3, 4 (real), 5 |
| C3 | T1–T7 registrados com data, SO, versões e resultado; sem entrada, não há anúncio de suporte | 1 (`spike`), 4, 5 |
| C4 | Um teste versionado originado da exploração MCP passa com o MCP desligado | 1 |
| C5 | Testes automatizados do instalador e dos adaptadores passam; `docs-check diff` e `links` saem com 0 | 2, 3, 4, 5 |
| C6 | Nenhum segredo, cookie ou storage state no repositório | 1 (e cada commit) |
| C7 | O repositório atual continua funcionando durante toda a migração | todas: portões verdes em cada commit, `/k0d3r-task` presente até a fase 5c |
| C8 | Nenhum arquivo ou regra de roteamento de modelo permanece; nenhum agente, comando ou script depende de modelo fixo | 1, 5 |

**Mapa do rascunho.** Os 15 critérios do rascunho `toolkit-multiharness-curado.md` (substituído por estas specs)
foram absorvidos assim: 1, 9, 11 e 13 nas specs 3 a 5 só para Claude e OpenCode, com a parte Codex na
[`k-toolkit-codex.md`](../../implemented/processo/k-toolkit-codex.md); 2 e 12 na spec 3; 3 e 10 na spec 2; 4 na spec 5 (`k-retro`); 5, 14 e
15 na spec 4 (15 menos "sem instalação global", que vale, e `/k0d3r-task`, que sai na spec 5); 6 e 7 no contrato
da `k-task` (spec 3) e nos T2/T5; 8 nas specs 2 (`k-docs-lookup`) e 4 (nada no home).

## Decisões

- A revisão visual usa a tela executada quando o risco é de composição ou interação. O código
  sozinho não demonstra recorte ou foco visível. Para texto isolado basta conferir a região afetada.
- A verificação segue a tabela e a base da tarefa. Seis fases fixas omitiam portões locais e
  comparar com o pai de HEAD incluía trabalho alheio em uma árvore limpa.

**Decisões comuns às cinco specs** (aprovadas pela pessoa em 2026-12-06, vindas do rascunho
`toolkit-multiharness-curado.md`, commit `2f4ba60`, que estas specs substituem):

- **Nome público K Toolkit**, slug `k-toolkit`; o `K` não é expandido nem associado à empresa. Nomes antigos saem
  das superfícies que migram; histórico Git não é reescrito; atribuições e licenças são preservadas.
- **Curadoria inicial:** as 12 skills atuais, as duas de design adaptadas e `/k-e2e` em todo projeto; Go, Vue e
  React no catálogo por stack. Context7 permanece. Playwright MCP integrado.
- **IDs `k-<capacidade>`** para tudo que o toolkit distribui e mantém; agents têm nome de papel, não `/k-*`.
- **Uma skill canônica de tarefa com adaptadores finos.**
- **Liberação Claude Code + OpenCode juntos; Codex depois** ([`k-toolkit-codex.md`](../../implemented/processo/k-toolkit-codex.md)).
- **macOS e Linux** na primeira versão; Windows fora, com falha explícita.
- **Stack instalável por escolha, inclusive React** (decisão da pessoa, 2026-12-06): fonte React na MN-Clinic.
- **Um PR para as cinco specs, executadas em sequência pelo roadmap** (decisão da pessoa, 2026-12-06).

**Desta spec:**

- **Biblioteca física em `.agents/skills/`, link só para o Claude**: é o único caminho lido nativamente pelos
  dois harnesses sem link (OpenCode) ou com link aceito (Claude). Rejeitado: cópia por harness, que diverge.
- **Stack em `toolkit/stack/`** (proposta do agente): fora da descoberta deste repositório, instalada sob escolha.
- **`react-performance` como referência de `k-react`** (proposta do agente): evita duas skills de performance React.

## Fora de escopo / questões em aberto

- Instalação por stack e em outros projetos: [spec 4](k-toolkit-instalador.md).
- Pesquisa em fontes externas (TLC, Matt Pocock, ECC) na retro: [spec 5](../../implemented/processo/k-toolkit-migracao.md) (`/k-retro`).
