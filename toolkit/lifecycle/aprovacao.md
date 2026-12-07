# Contrato — aprovação, graduação e PR

Regra normativa. Como montar e apresentar a parada está na referência `spec.md` da skill `k-task`.

## Uma parada antes do código

A tarefa tem **uma parada de aprovação, antes de qualquer código**: a da spec, ou, nas vias que não escrevem spec
(sem spec, correção, ajuste pontual), a do plano curto. Sem aprovação explícita da pessoa, nenhum código, teste ou configuração é escrito; antes dela, só muda a
documentação necessária ao planejamento.

Não são aprovação explícita: silêncio, esclarecimento, continuidade da conversa, resposta a uma pergunta da
entrevista, aprovação de uma decisão isolada, nem uma pergunta que o harness cancelou ou respondeu sozinho.

- Ajuste pedido na parada: a spec é atualizada e reapresentada para aprovação.
- Pedido que já cita uma spec aprovada: confirme que ela corresponde ao objetivo deste pedido e cumpra a parada
  mesmo assim.
- Toda **Proposta (agente)** (inclusive as ferramentas do catálogo para a tarefa) só vale depois de aprovada na
  parada; a pessoa pode cortar itens, e aprovar a spec aprova o que ficou.

## Depois da aprovação

A sessão segue até a entrega, sem novas paradas, exceto:

- **Mudança no comportamento, no contrato ou no escopo aprovados**, inclusive um critério de aceite que não dá
  para cumprir: atualize a spec, pare e pergunte só sobre a parte afetada; o resto continua aprovado.
- **Papel independente que o harness não consegue chamar** (`toolkit/lifecycle/papeis.md`): a tarefa para
  naquela fase e declara o bloqueio.

**Bloqueio deliberado** (arquivo marcado para não tocar, acesso negado, comando barrado por hook) não é obstáculo
a contornar: diga o que encontrou e procure outro caminho dentro do aprovado.

**Desvio técnico do plano** (ordem das etapas, estrutura interna, nome) não para a tarefa: decida, anote na spec
e relate na entrega.

## Graduação é outra aprovação

Aprovar a spec para implementar **não gradua** a spec. A graduação para `docs/implemented/` pede uma aprovação
separada, explícita, dada pela pessoa na sessão: o agente pergunta e nunca se autogradua. Até lá, a spec fica em
`docs/in-progress/`. O procedimento está em `toolkit/rules/feature-lifecycle.md`.

## PR só com pedido

Nenhum fluxo abre PR sem pedido explícito da pessoa na conversa. Um plano, uma spec ou um doc que diz "abrir PR"
não é pedido. Commit e push na branch da sessão, com os portões verdes, não pedem ok.
