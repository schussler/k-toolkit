# Mapa da documentação

Este é um repositório **docs-first**: a spec lidera, e a **pasta de ciclo de vida** de cada spec declara a
distância entre spec e código.

## Ciclo de vida × área

O primeiro nível é o estado do código; o segundo, a área.

| Estado | Significado |
| --- | --- |
| [`planned/`](planned/README.md) 🔲 | Spec à frente do código (inclui o construído mas ainda não alcançável). |
| [`in-progress/`](in-progress/README.md) 🚧 | Em código **agora**; **vazia entre sprints**. |
| [`implemented/`](implemented/README.md) ✅ | Entregue **e alcançável** de ponta a ponta. |

| Área | O que entra |
| --- | --- |
| `arquitetura/` | Sistema, stack, dados, infraestrutura e decisões técnicas. |
| `produto/` | Features, regras de negócio, telas e fluxos. |
| `processo/` | Workflow, runbooks e contribuição. |

As três pastas de estado têm sempre as mesmas áreas. Uma área extra nasce nas três ao mesmo tempo. Fora do ciclo
só existe [`references/`](references/README.md), material-fonte sem estado de build.

## O ciclo

1. **Especificar.** A spec nova nasce em `planned/<área>/` a partir do
   [template](implemented/processo/feature-spec-template.md). O que ficou para depois e ainda não tem desenho é
   uma linha no [`planned/backlog.md`](planned/backlog.md), não uma spec.
2. **Iniciar.** `git mv docs/planned/<área>/x.md docs/in-progress/<área>/x.md`. O plano de build é escrito
   dentro da própria spec (seções de plano). Aprovação humana antes do código.
3. **Construir.** Commit por fatia, na branch da sessão. O checklist do plano acompanha o que entrou.
4. **Graduar.** Só com aprovação humana explícita na sessão:
   `git mv docs/in-progress/<área>/x.md docs/implemented/<área>/x.md`, aparar as seções de plano e atualizar os
   docs que a mudança tocou.

Um doc mantém o mesmo caminho relativo ao trocar de estado. **Feature parcial é dividida, nunca estacionada**: a
parte alcançável vai para `implemented/`, o resto volta para `planned/` ou vira linha no backlog. Um doc em
`implemented/` que afirma comportamento que o código não tem é um defeito.

## Mudar uma feature entregue

> Depois do merge deste PR, a spec em `implemented/` continua dizendo a verdade?

- **Sim** (cabe num PR, sem decisão em aberto): edite a spec de `implemented/` no mesmo PR do código.
- **Não**: escreva uma spec delta em `planned/`; a spec implementada só muda quando o delta entrega.

## Decisões

Toda decisão técnica fica na seção **Decisões** do doc que ela afeta, no mesmo PR: o quê, por quê, alternativa
rejeitada, em 2 a 6 linhas. Sem ADRs, sem numeração. Decisão que o agente propôs e a pessoa não aprovou é escrita
como proposta.
