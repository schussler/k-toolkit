---
codigo:
  - scripts/install/payload.mjs
  - scripts/catalog/catalog-check.mjs
  - package.json
  - toolkit/catalog.json
  - toolkit/opcional/accessibility/SKILL.md
  - toolkit/agents/typescript-reviewer.md
  - toolkit/rules/code-review.md
  - toolkit/templates/AGENTS.md
  - .agents/skills/k-task/references/spec.md
  - .agents/skills/k-task/references/construir.md
  - .github/workflows/pull-request.yml
  - scripts/docs-check/docs-check.mjs
conferido-em: 2026-12-08
---

# K Toolkit — itens sob demanda, revisor de TypeScript e portões em PR

> Spec nova, a partir da migração real de um projeto com o template antigo
> (`Extractor-webdiet`, branch `schussler/migration-k-toolkit`). Fecha três lacunas que a migração
> expôs, sem mudar o lifecycle.
> Spec aprovada pela pessoa em 2026-12-08, com as correções do agente (conteúdo `opcional` em
> `toolkit/opcional/`, `fetch-depth: 0` no PR, paridade das três listas, adaptador Codex).

## Propósito

Permitir que um projeto adote uma ferramenta do catálogo **sob demanda**, dar ao toolkit um revisor de
TypeScript e fazer os portões rodarem **antes** do merge, para que a `main` deixe de ser o primeiro lugar
onde um erro aparece.

## Comportamento atual e evidências

- **`--with` só aceita stack.** `scripts/install/payload.mjs#resolveSkills` recusa qualquer item que não seja
  `tipo: skill` com `estado: stack`; `scripts/catalog/catalog-check.mjs` só permite conteúdo em `padrao` e
  `stack`. Não existe caminho para instalar uma skill de conteúdo no pacote fora desses dois estados.
- **O dia zero promete o que não entrega.** `toolkit/templates/AGENTS.md` (gatilho da `## Stack`) e
  `.agents/skills/k-task/references/spec.md` mandam propor itens `candidato` ou `stack`. Mas `candidato` é
  justamente o estado **sem conteúdo no pacote** ("conteúdo não copiado"), e a adoção descrita em
  `construir.md` exige conferir conteúdo, caminhos e licença **e atualizar o catálogo** — trabalho do
  repositório do toolkit, impossível no projeto consumidor.
- **Acessibilidade existe só como candidato.** `accessibility` e `a11y-architect` estão em
  `toolkit/catalog.json` como `candidato`, origem `affaan-m/ECC` (MIT). Nenhum dos dois pode ser instalado.
- **Não há revisor de TypeScript no toolkit.** `toolkit/rules/code-review.md` cita `typescript-reviewer`
  apenas como exemplo do que a `k-retro` pode propor. O projeto migrado manteve o agent como cópia própria,
  sem `model:` nem `effort:`.
- **Nenhum portão roda em PR.** O único workflow é `.github/workflows/publish-package.yml`, com
  `on: push` na `main` e `workflow_dispatch`. A PR #5 abriu sem nenhum check. As execuções 48054578563 e
  48055029440 falharam já na `main` (pnpm duplicado e Chromium ausente), e uma versão pendente bloqueia o
  incremento seguinte até a recuperação manual.

## Comportamento desejado

### Estado `opcional`

- `toolkit/catalog.json` ganha o estado `opcional`: item com conteúdo no pacote, instalado **apenas** quando
  pedido por `--with <id>`, e nunca pelo `init` sem flag.
- O conteúdo de um `opcional` mora em `toolkit/opcional/<id>/` no pacote, como o de `stack` mora em
  `toolkit/stack/<id>/`, e é instalado em `.agents/skills/<id>/` no projeto alvo, com o link
  `.claude/skills/<id>` quando o harness inclui o Claude. Fora de `.agents/skills/` deste repositório, a skill
  não fica ativa aqui nem no Codex, que lê essa pasta direto. O `package.json` passa a publicar `toolkit/opcional/`.
  Proposta do agente aprovada em 2026-12-08, corrigindo o texto anterior desta spec, que punha o conteúdo em `.agents/skills/`.
- `catalog-check` inclui `opcional` em `ESTADOS` e em `WITH_CONTENT`; as regras de conteúdo (links internos da
  skill, marcadores de harness fora de `references/<harness>.md`), `name` igual ao diretório, `description`,
  `licenca` e `origem.ref` valem como para `stack`, com `caminho` igual a `toolkit/opcional/<id>`. Como `stack`,
  `opcional` não tem link `.claude/skills/` neste repositório: o link é criado pelo instalador no alvo. A
  varredura de órfãos e a de cópias de candidato/rejeitado passam a olhar também `toolkit/opcional/`. Agent
  continua só `padrao`.
- `resolveSkills` aceita `opcional` em `--with`, com a mesma expansão de dependências e o mesmo erro
  explicativo para id desconhecido.
- O manifesto registra o item como qualquer skill: `update` mantém, `remove` apaga só o que não foi editado,
  `doctor` confere. O estado não aparece no manifesto — o manifesto registra o que foi instalado, não por quê:
  os ids `opcional` entram no campo `stack` que já existe (a lista dos ids de `--with`), sem mudar o schema.

### Skill de acessibilidade

- `accessibility` (ECC, `ref 76aaa77`, MIT) passa de `candidato` a `opcional`, com o SKILL.md portado para
  `toolkit/opcional/accessibility/` e a atribuição no catálogo. O conteúdo upstream (6,5 KB) não cita caminho de
  harness nem link relativo; entra sem adaptação além da atribuição, exceto "Related Skills", que citava skills
  fora do toolkit e passa a citar `k-ui-review` e `k-ui-design` (desvio técnico da revisão, 2026-12-08).
- Instalável por `k-toolkit init --with accessibility`; idempotente como as demais.

### Revisor de TypeScript

- `typescript-reviewer` (ECC, `ref 76aaa77`, MIT) entra como agent `padrao`: contrato em
  `toolkit/agents/typescript-reviewer.md`, capacidades que cubram leitura e execução de `tsc`/lint
  (`ler` e `shell`), adaptadores Claude, OpenCode e Codex pelo render (o render gera os três para todo papel),
  sem `model:` nem `effort:`. A descrição segue a adaptação do `code-reviewer`: diz quando usar, sem o
  "MUST BE USED" do upstream. O corpo é o do upstream, com dois trechos trocados: a nota que mandava ao
  `react-reviewer` (fora do toolkit) e a seção "Reference", que citava skills que o toolkit não tem, passam a
  apontar para `k-react`, `k-ui-review`, `accessibility`, `k-coding` e `k-api` (desvio técnico, 2026-12-08).
- Os textos que contam "15 agents" (testes, `toolkit/compatibility.md`, `.claude/README.md`) passam a 16, e a
  tabela de `.claude/rules/common/agents.md` ganha a linha do `typescript-reviewer`.
- `toolkit/rules/code-review.md` passa a nomear o `typescript-reviewer` como o revisor de JS/TS do toolkit,
  em vez de deixá-lo como exemplo genérico.

### Proposição no dia zero e em cada `k-task`

- `toolkit/templates/AGENTS.md`, `toolkit/rules/feature-lifecycle.md`,
  `.agents/skills/k-task/references/spec.md` e `construir.md` passam a citar `opcional` e `stack` — nunca
  `candidato` — como o conjunto proponível na spec.
- A adoção de `opcional` é `k-toolkit init --with <id>` (ou `update`, se já instalado), num commit
  `chore(toolset): adota <itens do catálogo>`, como já acontece com `stack`.
- Ao propor `accessibility`, a spec diz **por que a `k-ui-review` não cobre** o critério daquela tarefa; sem
  essa justificativa, a skill não é proposta.
- `candidato` continua significando "não está no pacote"; a `k-retro` segue como o lugar de propor fontes
  externas e de promover candidato a item do catálogo. Na spec da tarefa, um `candidato` ou uma fonte externa que
  cobriria uma lacuna vira nota, com origem e licença, e na construção uma linha do backlog para a `k-retro`
  (desvio técnico, 2026-12-08: o `construir.md` antes mandava conferir e adotar o candidato na própria tarefa).

### Portões em PR

- Novo `.github/workflows/pull-request.yml`, com `on: pull_request`, rodando os mesmos portões do job
  `validate`: `pnpm test`, `pnpm run e2e` (com `pnpm exec playwright install chromium --with-deps`),
  `pnpm audit --audit-level=high`, `catalog-check`, `render --check`, `docs-check diff` e `docs-check links`.
- O workflow de PR não incrementa versão, não publica e não usa `contents: write` nem `packages: write`.
- O checkout do PR usa `fetch-depth: 0`, para que exista `origin/main`: com ele, o `docs-check diff` acha a base
  sozinho (`resolveBase`) e o comando fica literalmente igual ao do `validate`. No checkout raso padrão de
  `pull_request`, o `merge-base` falharia.
- Um teste estático compara a lista de portões do `pull-request.yml` com a do `publish-package.yml` e falha
  se divergirem, para que a duplicação não vire deriva silenciosa. A lista é a sequência de comandos `run:` dos
  steps do job (do `pnpm exec playwright install` em diante); no `publish-package.yml`, valem as **duas**
  listas que ele tem — os steps do `validate` e o script "Revalidate refreshed main" do `release` — e as três
  têm de coincidir. O extrator recebe o texto do YAML, para a mutação do critério 10 rodar dentro do teste;
  sem parser YAML novo nas dependências.

### `docs-check diff` sem depender do dia

Decisão da pessoa, 2026-12-08, depois que a revisão achou o defeito. O `docs-check diff` considerava resolvido o
doc com `conferido-em` igual a hoje. No CI de PR, o mesmo PR passava num dia e falhava no seguinte (ou depois
das 21h no Brasil, com o runner em UTC), sem mudança de código. Reproduzido com `TZ=Pacific/Kiritimati`: esta
branch saía com 1 e 10 docs sem resolver.

- Um doc ligado ao código alterado está resolvido quando:
  - o `conferido-em` é **igual** à **data de autor** (`%as`) do último commit da branch, desde o
    merge-base, que tocou um dos arquivos ligados alterados ("último" é o de maior data, para um rebase que
    reordena commits não mudar a resposta); se algum desses arquivos está alterado no working tree (inclusive
    não rastreado, e inclusive depois de commitado), a data de referência é hoje, no fuso local; ou
  - o doc mudou no diff e o `conferido-em` mudou em relação à base (regra que já existe).
- Igual, e não "igual ou posterior" (decisão da pessoa, 2026-12-08, depois da revisão): com "posterior", um doc
  conferido na `main` depois do commit da branch (uma auditoria que não viu a mudança) saía resolvido depois do
  merge da `main`, e um `commit --amend` ou squash, que guarda a data de autor antiga com conteúdo novo, também.
  Quem confere num dia posterior muda a data no diff, a regra que já existe.
- Data de autor, e não de commit, para o resultado sobreviver a rebase, como o `conferido-em` sobrevive.
- O diff e o log que dá as datas ignoram renomeação: um `git mv` liga também o doc do caminho antigo. No log,
  um merge conta só pelo que mudou além do merge automático (`--diff-merges=remerge`, git ≥ 2.36, registrado no
  `README.md`): o merge limpo da base não data os arquivos da branch, e o conflito resolvido à mão data. Um
  arquivo alterado sem data no log usa hoje, o lado que não resolve à toa. Exceção registrada: o git não faz
  remerge de merge octopus, e uma edição à mão dentro dele não data o arquivo (rara, porque o octopus recusa
  conflito). Um `conferido-em` que não é data (o placeholder
  `AAAA-MM-DD` do template) nunca resolve. (Achados da revisão, 2026-12-08, cada um com teste.)
- Para commits já feitos, a resposta não depende do dia nem do fuso em que o portão roda.
- O custo documentado continua: mudança de código no mesmo dia da conferência não é detectada.
- Muda o contrato de [`verificacao-de-docs.md`](../../implemented/processo/verificacao-de-docs.md), editado no
  mesmo PR.

## Ferramentas do catálogo para esta tarefa

Aprovadas pela pessoa em 2026-12-08. Esta spec adota duas:

- `accessibility` — hoje `candidato`, vira `opcional`; é o objeto da fatia B.
- `typescript-reviewer` — item novo, de origem ECC; é o objeto da fatia C.

E registra duas alternativas avaliadas como `candidato`, para a pesquisa não se perder (caminho e licença
conferidos no upstream em 2026-12-08):

- `frontend-a11y` (ECC, `ref 76aaa77`, `skills/frontend-a11y`, MIT no LICENSE do repositório; frontmatter diz
  `origin: community`) — padrões React/Next; não serve como padrão do toolkit, que é agnóstico de framework,
  mas serve a projeto React que queira profundidade.
- `web-accessibility` (Tech Leads Club, `ref dfcc75e`,
  `packages/skills-catalog/skills/(quality)/web-accessibility`, `license: MIT` no frontmatter; `name:
  accessibility` no upstream) — WCAG 2.1 com `references/WCAG.md` de 10,7 KB; candidata para quem precisa da
  referência normativa. No catálogo, `nomeOriginal` é o diretório upstream (`web-accessibility`), como nos
  outros itens; o `name: accessibility` do upstream fica no `motivo`, porque colidiria com a skill `opcional`.

Nada de fonte externa nova além dessas.

## Critérios de aceite

1. `k-toolkit init --with accessibility` instala `.agents/skills/accessibility/` e o link do Claude, registra
   no manifesto, e um segundo `init` não muda byte.
2. `k-toolkit update` mantém a skill instalada; um arquivo dela editado à mão é preservado e relatado.
3. `k-toolkit init` sem `--with` **não** instala `accessibility`.
4. `--with` de id desconhecido, ou de item que não é `skill`, sai com 2 e mensagem explícita; `--with` de
   `candidato` continua recusado.
5. `catalog-check` aceita `opcional` com conteúdo em `toolkit/opcional/<id>` e recusa `opcional` sem
   `origem.ref`, sem `licenca`, com link quebrado na skill, com `caminho` fora de `toolkit/opcional/<id>` ou como
   agent, como já faz com `padrao` e `stack`; um diretório em `toolkit/opcional/` fora do catálogo é órfão.
6. `typescript-reviewer` existe como contrato, tem adaptadores Claude, OpenCode e Codex iguais ao render, sem
   `model:` nem `effort:`, e aparece no `doctor` como instalado.
7. A regra `code-review` nomeia o `typescript-reviewer`; uma busca por "stack reviewer" genérico não sobra.
8. Template do `AGENTS.md`, `feature-lifecycle`, `spec.md` e `construir.md` citam `opcional` e `stack`, e não
   mandam adotar `candidato` no projeto consumidor.
9. `pull-request.yml` dispara em `pull_request`, faz checkout com `fetch-depth: 0`, roda os sete portões,
   instala o Chromium antes do E2E e não tem permissão de escrita nem passo de versão/publicação. O workflow não
   roda nesta tarefa: a prova é estática, mais o `docs-check diff` rodado num clone destacado com `origin/main`.
10. O teste de paridade falha quando se remove um portão de um dos dois workflows (de qualquer das três listas),
    provado por mutação em memória dentro do próprio teste.
11. Todos os portões do `AGENTS.md` verdes, incluindo `catalog-check` e `render --check`.
12. `docs-check diff` dá o mesmo resultado para os mesmos commits em qualquer dia e fuso:
    - rodado com um `TZ` em que já é o dia seguinte, sobre uma branch sem working tree alterado, a saída é igual
      à de hoje;
    - um doc com `conferido-em` diferente da data de autor do último commit da branch que tocou o código ligado
      (anterior ou posterior) e sem mudança de data no diff continua sem resolver;
    - com o arquivo ligado alterado só no working tree, um `conferido-em` de hoje resolve.

## Decisões

- **Acessibilidade sob demanda, não padrão** (decisão da pessoa, 2026-12-08): skill de especialidade não
  entra em projeto que não tem UI. Rejeitado instalar em todo projeto pelo custo de contexto sem uso.
- **Estado novo `opcional`, em vez de reusar `stack`** (proposta do agente, aprovada pela pessoa em 2026-12-08): `stack` significa stack de
  linguagem e o `--with k-react` deve continuar sendo isso. Rejeitado marcar acessibilidade como `stack`,
  que funcionaria sem código mas mentiria no vocabulário do catálogo.
- **`typescript-reviewer` como agent padrão** (proposta do agente, aprovada pela pessoa em 2026-12-08): é papel do lifecycle, não especialidade,
  e o toolkit já instala todos os papéis e todas as skills em todo projeto. Rejeitado torná-lo `opcional`,
  que exigiria seleção de papéis no payload — mecanismo novo para economia pequena.
- **Workflow de PR separado, com teste de paridade** (proposta do agente, aprovada pela pessoa em 2026-12-08): o `validate` da `main` faz o
  refresh do checkout e não roda em `pull_request`. Rejeitado duplicar as etapas sem o teste, que permite
  os dois arquivos divergirem.
- **Dia zero propõe `opcional` e `stack`, não `candidato`** (proposta do agente, aprovada pela pessoa em 2026-12-08): fecha a promessa que o
  template já faz e que o instalador não cumpre. Rejeitado manter `candidato` na lista de propostas.

## Contratos e documentos afetados

- Código: `scripts/install/payload.mjs#resolveSkills` (e a origem da cópia por estado),
  `scripts/catalog/catalog-check.mjs`, `package.json#files`, `toolkit/catalog.json`.
- Conteúdo novo: `toolkit/opcional/accessibility/SKILL.md`, `toolkit/agents/typescript-reviewer.md` e os
  adaptadores gerados (`.claude/agents/`, `.opencode/agents/`, `.codex/agents/`),
  `.github/workflows/pull-request.yml`.
- Texto: `toolkit/rules/code-review.md`, `toolkit/templates/AGENTS.md`, `toolkit/rules/feature-lifecycle.md`,
  `.agents/skills/k-task/references/spec.md` e `construir.md`, o "Ferramentas do catálogo" do
  `feature-spec-template.md`, `.claude/rules/common/agents.md`, `.claude/README.md`, `toolkit/compatibility.md`.
- Testes existentes que contam 15 agents ou citam a mensagem "não é skill de estado stack".
- Docs de `implemented/` que passam a mentir sem ajuste: `k-toolkit-biblioteca.md` (lista de estados, regras do
  `catalog-check`) e `k-toolkit-instalador.md` (`--with` só aceita `stack`; payload). São editados no mesmo PR.

## Estratégia de testes e verificação

Testes de `node:test` escritos pelo `test-author` por fatia, sobre fixtures de pacote e de alvo como os de
`tests/install/` e `tests/library/`. A fatia A usa um item `opcional` de fixture, porque o item real só chega
na fatia B. Paridade e forma do workflow de PR são testes estáticos sobre o texto dos YAMLs. O
`acceptance-verifier` confere todos os critérios no fim.

- **`docs-check diff` sem depender do dia, com igualdade** (decisão da pessoa, 2026-12-08, depois da
  revisão): resolvido quando o `conferido-em` é igual à data de autor de referência, ou mudou no diff. Rejeitados:
  tirar o `diff` do PR; manter o atalho de hoje e registrar; "igual ou posterior". O porquê e o mecanismo
  (`remerge`, `--no-renames`) estão em [`verificacao-de-docs.md`](../../implemented/processo/verificacao-de-docs.md).
- **`candidato` e fonte externa viram nota na tarefa** (desvio do agente na fatia D, 2026-12-08, a confirmar na
  graduação): o `construir.md` antes mandava conferir e adotar o candidato na própria tarefa; agora a spec só
  anota a lacuna e a `k-retro` a leva ao toolkit. Muda o processo, não só o texto.

## Fora de escopo / questões em aberto

- `a11y-architect` como agent: continua `candidato`, com o motivo atual.
- Copiar a referência WCAG do Tech Leads Club: fica como candidata.
- Qualquer mudança no fluxo de publicação (`publish-package.yml`) além de compartilhar a lista de portões
  pelo teste de paridade.
- Seleção de papéis no instalador: com o `opcional` para skills, papéis continuam todos instalados.
- Windows, Codex e publicação no npm seguem fora, como nas specs anteriores.

## Plano de build (seção de plano)

### Escopo e fatias

| Fatia | Conteúdo | Critérios |
| --- | --- | --- |
| A — estado `opcional` | `catalog-check`, `resolveSkills`, `package.json#files`, mensagem de erro, docs do instalador e da biblioteca | 4, 5 |
| B — `accessibility` | conteúdo em `toolkit/opcional/`, item do catálogo, os dois `candidato` novos | 1, 2, 3 |
| C — `typescript-reviewer` | contrato, render, contagens, regra `code-review` e tabelas de agents | 6, 7 |
| D — proposição no dia zero | template do `AGENTS.md`, `feature-lifecycle`, `spec.md`, `construir.md`, template de spec | 8 |
| E — portões em PR | `pull-request.yml` e teste de paridade | 9, 10 |
| F — `docs-check diff` sem depender do dia | `isResolved` e `runDiff` pela data de autor do último commit; `verificacao-de-docs.md` | 12 |

O critério 11 vale em cada fatia: commit e push só com todos os portões verdes.

### Definição de pronto

Todos os portões do `AGENTS.md` verdes, os testes de cada fatia verdes, o `acceptance-verifier` com cada
critério "visto funcionando" ou explicado, e os docs de `implemented/` afetados atualizados.

### Feito vs pendente

- [x] A — estado `opcional`
- [x] B — `accessibility`
- [x] C — `typescript-reviewer`
- [x] D — proposição no dia zero
- [x] E — portões em PR
- [x] F — `docs-check diff` sem depender do dia
