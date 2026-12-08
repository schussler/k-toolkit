# K Toolkit — itens sob demanda, revisor de TypeScript e portões em PR

> Spec nova, a partir da migração real de um projeto com o template antigo
> (`Extractor-webdiet`, branch `schussler/migration-k-toolkit`). Fecha três lacunas que a migração
> expôs, sem mudar o lifecycle.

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
- `catalog-check` inclui `opcional` em `ESTADOS` e em `WITH_CONTENT`; as regras de conteúdo, link do Claude,
  `name` igual ao diretório, `description`, `licenca` e `origem.ref` valem como para `padrao` e `stack`.
- `resolveSkills` aceita `opcional` em `--with`, com a mesma expansão de dependências e o mesmo erro
  explicativo para id desconhecido.
- O manifesto registra o item como qualquer skill: `update` mantém, `remove` apaga só o que não foi editado,
  `doctor` confere. O estado não aparece no manifesto — o manifesto registra o que foi instalado, não por quê.

### Skill de acessibilidade

- `accessibility` (ECC, `ref 76aaa77`, MIT) passa de `candidato` a `opcional`, com o SKILL.md portado para
  `.agents/skills/accessibility/` e a atribuição no catálogo.
- Instalável por `k-toolkit init --with accessibility`; idempotente como as demais.

### Revisor de TypeScript

- `typescript-reviewer` (ECC, `ref 76aaa77`, MIT) entra como agent `padrao`: contrato em
  `toolkit/agents/typescript-reviewer.md`, capacidades que cubram leitura e execução de `tsc`/lint
  (`ler` e `shell`), adaptadores Claude e OpenCode pelo render, sem `model:` nem `effort:`.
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
  externas e de promover candidato a item do catálogo.

### Portões em PR

- Novo `.github/workflows/pull-request.yml`, com `on: pull_request`, rodando os mesmos portões do job
  `validate`: `pnpm test`, `pnpm run e2e` (com `pnpm exec playwright install chromium --with-deps`),
  `pnpm audit --audit-level=high`, `catalog-check`, `render --check`, `docs-check diff` e `docs-check links`.
- O workflow de PR não incrementa versão, não publica e não usa `contents: write` nem `packages: write`.
- Um teste estático compara a lista de portões do `pull-request.yml` com a do `publish-package.yml` e falha
  se divergirem, para que a duplicação não vire deriva silenciosa.

## Ferramentas do catálogo para esta tarefa

**Proposta (agente).** Esta spec adota duas:

- `accessibility` — hoje `candidato`, vira `opcional`; é o objeto da fatia B.
- `typescript-reviewer` — item novo, de origem ECC; é o objeto da fatia C.

E registra duas alternativas avaliadas como `candidato`, para a pesquisa não se perder:

- `frontend-a11y` (ECC, MIT) — padrões React/Next; não serve como padrão do toolkit, que é
  harness-agnóstico, mas serve a projeto React que queira profundidade.
- `web-accessibility` (Tech Leads Club, `ref dfcc75e`, MIT) — WCAG 2.1 com `references/WCAG.md` de 10,7 KB;
  candidata para quem precisa da referência normativa.

Nada de fonte externa nova além dessas.

## Critérios de aceite

1. `k-toolkit init --with accessibility` instala `.agents/skills/accessibility/` e o link do Claude, registra
   no manifesto, e um segundo `init` não muda byte.
2. `k-toolkit update` mantém a skill instalada; um arquivo dela editado à mão é preservado e relatado.
3. `k-toolkit init` sem `--with` **não** instala `accessibility`.
4. `--with` de id desconhecido, ou de item que não é `skill`, sai com 2 e mensagem explícita; `--with` de
   `candidato` continua recusado.
5. `catalog-check` aceita `opcional` com conteúdo e recusa `opcional` sem `origem.ref`, sem `licenca` ou com
   link quebrado, como já faz com `padrao` e `stack`.
6. `typescript-reviewer` existe como contrato, tem adaptador Claude e OpenCode iguais ao render, sem `model:`
   nem `effort:`, e aparece no `doctor` como instalado.
7. A regra `code-review` nomeia o `typescript-reviewer`; uma busca por "stack reviewer" genérico não sobra.
8. Template do `AGENTS.md`, `feature-lifecycle`, `spec.md` e `construir.md` citam `opcional` e `stack`, e não
   mandam adotar `candidato` no projeto consumidor.
9. `pull-request.yml` dispara em `pull_request`, roda os sete portões, instala o Chromium antes do E2E e não
   tem permissão de escrita nem passo de versão/publicação.
10. O teste de paridade falha quando se remove um portão de um dos dois workflows, provado por mutação.
11. Todos os portões do `AGENTS.md` verdes, incluindo `catalog-check` e `render --check`.

## Decisões

- **Acessibilidade sob demanda, não padrão** (decisão da pessoa, 2026-12-08): skill de especialidade não
  entra em projeto que não tem UI. Rejeitado instalar em todo projeto pelo custo de contexto sem uso.
- **Estado novo `opcional`, em vez de reusar `stack`** (proposta do agente): `stack` significa stack de
  linguagem e o `--with k-react` deve continuar sendo isso. Rejeitado marcar acessibilidade como `stack`,
  que funcionaria sem código mas mentiria no vocabulário do catálogo.
- **`typescript-reviewer` como agent padrão** (proposta do agente): é papel do lifecycle, não especialidade,
  e o toolkit já instala todos os papéis e todas as skills em todo projeto. Rejeitado torná-lo `opcional`,
  que exigiria seleção de papéis no payload — mecanismo novo para economia pequena.
- **Workflow de PR separado, com teste de paridade** (proposta do agente): o `validate` da `main` faz o
  refresh do checkout e não roda em `pull_request`. Rejeitado duplicar as etapas sem o teste, que permite
  os dois arquivos divergirem.
- **Dia zero propõe `opcional` e `stack`, não `candidato`** (proposta do agente): fecha a promessa que o
  template já faz e que o instalador não cumpre. Rejeitado manter `candidato` na lista de propostas.

## Fora de escopo / questões em aberto

- `a11y-architect` como agent: continua `candidato`, com o motivo atual.
- Copiar a referência WCAG do Tech Leads Club: fica como candidata.
- Qualquer mudança no fluxo de publicação (`publish-package.yml`) além de compartilhar a lista de portões
  pelo teste de paridade.
- Seleção de papéis no instalador: com o `opcional` para skills, papéis continuam todos instalados.
- Windows, Codex e publicação no npm seguem fora, como nas specs anteriores.
