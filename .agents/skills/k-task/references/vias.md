# Fase 1 — investigar e classificar

Leia antes `toolkit/lifecycle/vias.md`: a tabela das vias e as regras de dúvida estão lá, não aqui.

## Entenda o estado atual

- Leia o `AGENTS.md`, as regras de `toolkit/rules/` que a tarefa toca e a documentação relacionada.
- Investigue a implementação antes de propor mudanças: os caminhos reais de execução, os contratos, os
  componentes e as integrações afetados.
- Procure no projeto soluções que possam ser reutilizadas.
- Não presuma regras de negócio, comportamento de integrações ou decisões de produto. Investigue as fontes
  disponíveis; o que continuar indefinido vai para a entrevista ou para a spec, como dúvida.

## Reconcilie a documentação necessária ao planejamento

- Identifique a spec principal e os docs que descrevem os comportamentos e contratos afetados.
- Rode `node scripts/docs-check/docs-check.mjs stale` e trate como **não confiável** qualquer doc usado no
  planejamento que apareça como desatualizado ou nunca conferido: confira-o contra o código antes de apoiar
  decisões nele.
- Compare as seções relevantes com o código atual, distinguindo comportamento confirmado, mudança pretendida,
  divergência preexistente e intenção que precisa de esclarecimento.
- Não trate o código existente como prova da intenção: use requisitos aprovados e decisões registradas para
  avaliar divergências, e proponha o tratamento das que interferem na tarefa.
- Não faça auditoria de outros docs nem do repositório; o que achar de relevante fora do escopo, registre.

## Classifique

Com o estado atual entendido, escolha a via pela tabela do contrato.

- **Correção** exige citar o doc de `docs/implemented/` e a seção que o código deixou de cumprir. Sem doc que
  descreva o comportamento, não é correção.
- **Ajuste pontual** exige as quatro condições juntas: pouco, sem fluxo novo, num PR só, sem decisão de produto
  em aberto. Faltou uma, desça para editar a spec.
- **Editar a spec ou delta** se decide pela pergunta de `toolkit/rules/feature-lifecycle.md` (spec × delta):
  depois do merge, a spec em `docs/implemented/` continua dizendo a verdade? Sim, edite-a; não, abra um delta em
  `docs/planned/`.
- **Nas vias sem spec, correção e ajuste pontual**, não entreviste e não escreva spec: siga para a parada com o
  plano curto ([spec.md](spec.md), seção "Parada").
- O que você achar fora do caminho vira linha em `docs/planned/backlog.md`, com a reprodução ou o que falta.
