# Mapa da documentação

Este é um repositório **docs-first**: a spec lidera, e a **pasta de ciclo de vida** de cada spec declara a
distância entre spec e código (diretiva principal do `AGENTS.md` na raiz).

## Organizado por ciclo de vida × área

A própria árvore de pastas é o índice. O primeiro nível é o estado do código; o segundo, a área:

| Estado | Significado |
| --- | --- |
| `implemented/` ✅ | Verdadeiro e alcançável agora, mais o corpus estável que o sustenta (decisões aceitas, runbooks, templates). |
| `in-progress/` 🚧 | **Vazia entre sprints**; guarda uma spec só enquanto a feature está em código. |
| `planned/` 🔲 | Spec à frente do código: o backlog docs-first (inclui o construído mas não alcançável). |

| Área | O que entra |
| --- | --- |
| `arquitetura/` | Sistema, stack, dados, infraestrutura e decisões técnicas. |
| `produto/` | Features, regras de negócio, telas e fluxos. |
| `processo/` | Workflow, configuração dos harnesses, runbooks e contribuição. |

As três pastas de estado têm sempre as mesmas áreas, cada uma com um `README.md` que diz o que entra e o que não
entra. Um doc mantém o mesmo caminho relativo ao trocar de estado: a graduação é sempre
`git mv docs/<estado>/<área>/x.md docs/<novo-estado>/<área>/x.md`.

Uma área extra (ex.: `conformidade/`) nasce nas três pastas de estado ao mesmo tempo, cada uma com o seu
`README.md`, para o caminho relativo continuar estável.

## Para onde vai um doc novo?

- **Spec de feature** → comece pelo template `docs/implemented/processo/feature-spec-template.md` e coloque-a
  pelo estado do código: não construída ou não alcançável → `planned/produto/`; em código agora →
  `in-progress/produto/`; entregue de ponta a ponta → `implemented/produto/`.
- **Mudança na forma do sistema** (serviço novo ou aposentado, fronteira, protocolo, banco) → o doc de
  `arquitetura/` correspondente, no mesmo PR.
- **Decisão técnica** → a seção **Decisões** do doc de arquitetura ou de produto que ela afeta, no mesmo PR
  (o quê, por quê, alternativa rejeitada; 2 a 6 linhas). Sem ADRs, sem ledger, sem numeração.
- **Processo e runbook** → `processo/`.
- **Convenções e workflow** → o `AGENTS.md` da raiz.

> Quando o estado do código de uma feature muda, **mova a spec para a pasta correspondente** no mesmo PR. O
> processo completo está em `toolkit/rules/feature-lifecycle.md`.
