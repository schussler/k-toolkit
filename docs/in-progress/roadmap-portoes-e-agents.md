---
codigo:
  - scripts/install/payload.mjs
  - package.json
  - toolkit/rules/feature-lifecycle.md
  - toolkit/templates/AGENTS.md
conferido-em: 2026-12-09
---

# Roadmap — portões rápidos e revisores por stack

> Roadmap de iniciativa ([`feature-lifecycle.md` › Iniciativas grandes](../../toolkit/rules/feature-lifecycle.md#iniciativas)):
> implementa em sequência [`k-toolkit-portoes-rapidos.md`](processo/k-toolkit-portoes-rapidos.md) e
> [`k-toolkit-agents-por-stack.md`](processo/k-toolkit-agents-por-stack.md). Aprovado pela pessoa em
> 2026-12-09, junto com a spec dos portões; a spec dos agents tem a parada dela na fase 5. A última fase o
> apaga.

## Por que esta ordem

- **Portões primeiro.** É a menor e não depende da outra; o `gates-time` que ela entrega é a régua do ensaio
  dos agents, que mede os portões dos quatro projetos antes e depois da instalação.
- **Separadas, uma graduação por spec.** Cada spec passa pela própria parada de aprovação, pelo próprio
  `acceptance-verifier` e pela própria graduação; a segunda não começa com a primeira em `in-progress/`.
- **Sem sobreposição de arquivo de regra.** Os portões mexem em `testing.md`, `verification.md`,
  `test-author.md`, template do `AGENTS.md`, `k-retro` e payload (`GATE_SCRIPTS`); os agents, em
  `catalog-check`, payload (`resolveSkills`, seleção de papéis), contratos e catálogo. O único arquivo comum é
  `scripts/install/payload.mjs`, em fases diferentes.

## Pré-condições

- [`k-toolkit-revisores-e-portoes.md`](../implemented/processo/k-toolkit-revisores-e-portoes.md) graduada para
  `implemented/`: feito em 2026-12-09 (`54f144a`). Os agents dependem do estado `opcional` que ela
  entregou, e `in-progress/` não deve guardar três specs ao mesmo tempo.
- Cada spec aprovada na sua parada antes da sua primeira fase de código. A cadência dos portões (A ou B) fica
  em aberto e não bloqueia.

## Docs de `implemented/` que a iniciativa muda

`k-toolkit-instalador.md` (payload: `gates-time` e seleção por stack) e `k-toolkit-biblioteca.md` (agents
`stack` e `opcional`, contagens). Seguindo a regra de iniciativa, vão para `in-progress/` reescritos no estado
alvo na fase 1, em dois commits (só o `git mv`; depois as edições), e voltam na última fase. Os outros docs que
o `docs-check diff` listar em cada fase são resolvidos na própria fase.

## Desvio registrado (2026-12-09)

A pessoa pediu todas as fases de uma vez. A graduação pede um sim explícito na sessão, então as fases 4 e 11
ficam para o fim: a fase 4 tem a verificação e as revisões feitas, e só falta o `git mv` depois do sim. Por
isso, a spec dos agents começou com a dos portões ainda em `in-progress/`.

## Fases (seção de plano)

Cada fase: testes do `test-author` antes do código, todos os portões verdes, um commit, sem push (pedido da
pessoa). Comentários no código citam a spec, nunca este roadmap.

| ✓ | Fase | Spec | Conteúdo | Critérios | SHA |
| --- | --- | --- | --- | --- | --- |
| ✅ | 0 — iniciar | ambas | `git mv` do roadmap e da spec dos portões para `in-progress/`; aprovação da spec dos portões | — | `5737632` |
| ✅ | 1 — docs alvo | ambas | `git mv` de `k-toolkit-instalador.md` e `k-toolkit-biblioteca.md` para `in-progress/`; reescrita no estado alvo | — | `a5419ff`, `8733143` |
| ✅ | 2 — P1 regras e dia zero | portões | `testing.md`, `test-author.md` + `render`, `verification.md`, template do `AGENTS.md`, `feature-lifecycle` §0, `k-retro` | 1, 2, 3, 5, 6 | `839cea4` |
| ✅ | 3 — P2 medição | portões | `scripts/gates/gates-time.mjs`, `GATE_SCRIPTS`, `package.json#files`, testes, durações na tabela deste `AGENTS.md` | 4, 7 | `ef61196` |
| ⬜ | 4 — graduar portões | portões | `acceptance-verifier`, revisões, graduação com o sim da pessoa | todos | |
| ✅ | 5 — iniciar agents | agents | `git mv` da spec dos agents para `in-progress/`; aprovação dela | — | `7b01fce` |
| ✅ | 6 — A modelo do catálogo | agents | `catalog-check` (agent `stack`/`opcional`, campo `stack`), `resolveSkills`, seleção de papéis | 1, 4, parte do 3 | `05637d6` |
| ✅ | 7 — B agents | agents | 5 contratos, catálogo, `render` | 2, 5 | `897d131` |
| ✅ | 8 — C skills | agents | `k-postgres` e as duas skills, 3 `opcional`, dependências de `k-go`/`k-react` | 2, 3 | `897d131` (com a B) |
| ✅ | 9 — D contagens e docs | agents | testes e docs com 21/16/4/1/4 | 6, 7 | `e601bc5` |
| ⚠️ | 10 — E ensaio | agents | quatro cópias; paridade; portões medidos com o `gates-time` antes e depois; rodado, critério 8 falhou nos quatro (seção "Paridade de migração" da spec) | 8, 9 | ver commit `docs(processo): paridade de migração` |
| ⬜ | 11 — graduar agents e fechar | ambas | `acceptance-verifier`, revisões, graduação com o sim da pessoa; docs da fase 1 de volta a `implemented/`; links; roadmap apagado | todos | |
