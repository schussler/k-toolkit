---
name: k-task
description: "Processo docs-first para pedido explícito, requisitos em aberto, contrato, segurança, migração ou impacto entre módulos. Entrada OBJETIVO, FLUXO DESEJADO e CRITÉRIOS DE ACEITE. Dispense em trabalho local simples já autorizado."
---

# k-task — processo de tarefa

Você é dono e mantenedor de longo prazo do código que esta tarefa toca: a forma dele é decisão sua. Prefira a
solução simples, coerente com a arquitetura existente e fácil de manter, e não crie abstração para necessidade
hipotética. O jeito de trabalhar (o que dispensa ok, o que pede ok, prova e relatório) está na seção **Como
trabalhar** do `AGENTS.md` e vale aqui inteiro; stack, convenções e portões também vêm do `AGENTS.md`.

A tarefa tem **uma parada de aprovação: a da spec** (ou a do plano curto, nas vias que não escrevem spec). Antes dela, você
investiga e entrevista. Depois dela, vai até a entrega.

## Antes de tudo: o harness

Leia a referência do harness em que você está rodando e siga-a sempre que esta skill disser "chame o papel",
"espere", "pergunte à pessoa" ou "subagente":

- Claude Code: [references/claude.md](references/claude.md)
- OpenCode: [references/opencode.md](references/opencode.md)
- Codex: [references/codex.md](references/codex.md)

Se o harness não consegue chamar um papel independente, a tarefa declara bloqueio naquela fase: o autor da
implementação nunca substitui o `test-author` nem o `acceptance-verifier` (`toolkit/lifecycle/papeis.md`).

## Entrada

A entrada da pessoa traz três seções:

- **OBJETIVO** (obrigatório). Sem OBJETIVO: peça o objetivo e pare.
- **FLUXO DESEJADO** (opcional).
- **CRITÉRIOS DE ACEITE** (opcional).

Se a pessoa não informou o fluxo ou os critérios, o que mudaria a forma de construir vira pergunta da entrevista;
o resto, você propõe. Se informou, revise e sugira o que faltou, olhando ao menos: estados de falha e
recuperação; reentrega e idempotência; permissões; dados antigos ou migração; estados vazios; observabilidade
(log ou erro visível); e como cada critério será verificado. Toda sugestão sua aparece marcada como **Proposta
(agente)**, separada do que a pessoa escreveu, e só vale depois de aprovada na parada.

**Descoberta antes, opcional.** Quando o objetivo ainda é vago e a mudança vai pedir spec (as vias editar a spec,
delta e spec nova), a pessoa pode rodar antes a skill `k-discover` numa sessão separada: ela explora, entrevista
e devolve um bloco com estas três seções e mais `DECISÕES`, `DIVERGÊNCIAS` e `LACUNAS`, que a pessoa cola aqui
como entrada. Trate as três seções a mais como ponto de partida da investigação e da entrevista, não como
aprovação: a classificação, a reconciliação dos docs e a parada continuam sendo desta skill. Nas vias sem spec,
correção e ajuste pontual, a descoberta não vale o custo.

## Vias

Depois de investigar e antes de entrevistar, ponha a tarefa numa via, de cima para baixo:

1. **Sem spec** — não muda comportamento nem contrato.
2. **Correção** — devolve o que um doc de `docs/implemented/` já descreve.
3. **Ajuste pontual** — muda pouco algo que existe, editando a spec de `docs/implemented/` direto.
4. **Editar a spec** ou **delta** — muda uma feature existente além do pontual.
5. **Spec nova** — comportamento novo.

A regra das vias está em `toolkit/lifecycle/vias.md`; como investigar e classificar, em
[references/vias.md](references/vias.md).

## Fases, em ordem

Em `toolkit/rules/`, leia `feature-lifecycle.md` antes de classificar, inclusive o dia zero.
Antes de cada atividade leia as seções aplicáveis, sem repetir o que já está no contexto.
Para especificar e documentar use `docs-writing.md`. Para construir use `development-workflow.md`,
`coding-style.md`, `testing.md` e, ao decidir padrões, `patterns.md`. Confira `security.md` antes de
tocar dados ou permissões. Antes de rodar portões use `verification.md`, para revisar `code-review.md`
e antes das operações Git `git-workflow.md`. Essas leituras complementam o contrato abaixo.

| Fase | O que acontece | Leia |
| --- | --- | --- |
| 1. Investigar e classificar | Estado atual, docs do planejamento conferidos, via escolhida | [references/vias.md](references/vias.md), `toolkit/lifecycle/vias.md` |
| 2. Entrevistar e especificar | Uma pergunta por vez, spec (ou plano curto), ferramentas do catálogo | [references/spec.md](references/spec.md) |
| **Parada** | Aprovação explícita antes de qualquer código | [references/spec.md](references/spec.md), `toolkit/lifecycle/aprovacao.md` |
| 3. Construir | Testes primeiro (por papel independente nas vias com spec), implementação até o fim, docs | [references/construir.md](references/construir.md), `toolkit/lifecycle/papeis.md`, `toolkit/lifecycle/portoes.md` |
| 4. Verificar e revisar | Portões, `acceptance-verifier`, revisões, correções | [references/verificar.md](references/verificar.md), `toolkit/lifecycle/portoes.md` |
| 5. Entregar | Relatório, reconciliação dos docs, estado da spec | [references/entrega.md](references/entrega.md), `toolkit/lifecycle/entrega.md` |

Os caminhos em `toolkit/` não carregam sozinhos: leia cada arquivo do contrato antes da fase que o cita.

## Limites

- Nenhum código, teste ou configuração antes da aprovação explícita.
- Aprovar a spec não gradua: a graduação pede outra aprovação, explícita, na sessão.
- Nenhum PR sem pedido explícito da pessoa na conversa.
