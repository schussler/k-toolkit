# Fase 3 — testes primeiro e implementação

Comece só depois da aprovação explícita (`toolkit/lifecycle/aprovacao.md`). A partir daqui, siga até a entrega.
Leia antes `toolkit/lifecycle/papeis.md` e `toolkit/lifecycle/portoes.md`.

## Adote as ferramentas aprovadas

Se a parada aprovou itens de "Ferramentas do catálogo para esta tarefa", adote-os antes do primeiro
`test-author`, num commit só (`chore(toolset): adota <itens> do catálogo`):

- item `stack` já tem conteúdo no toolkit (o `caminho` dele em `toolkit/catalog.json`); a adoção instala a
  cópia no projeto como o toolkit instala os itens por stack;
- item `candidato` ou fonte externa só entra depois de conferidos conteúdo, caminhos e licença, com o item
  atualizado no catálogo. Se essa conferência não couber nesta tarefa, diga na entrega e registre em
  `docs/planned/backlog.md`.

A confirmação é a da parada: não pergunte de novo. Se o harness só reconhece o item numa sessão nova, a
referência dele diz o que fazer.

## Testes por papel independente

- **Vias editar a spec, delta e spec nova:** chame o `test-author` antes de escrever o código que os testes dele
  cobrem. O brief leva **só o caminho da spec aprovada**; com mais de uma fatia, o caminho da spec e o nome da
  fatia como está no plano, no começo de cada fatia que tem critério ligado. Testes de todas as fatias de uma vez
  deixam o portão de teste vermelho até a última e travam o commit de cada fatia.
- **Espere ele devolver antes de escrever o código da fatia.** Código escrito enquanto ele trabalha tira dele a
  prova de que os testes falham antes do comportamento existir, e ele pode ler esse código. Como chamar e esperar
  está na referência do harness; se o harness não consegue chamá-lo, declare bloqueio.
- **Vias correção e ajuste pontual:** o teste é seu; prove que ele falha contra o código de antes
  (`toolkit/rules/verification.md`, regra 6).
- Releia o diff dos testes antes de usá-los: relatório de papel não é evidência.
- Um critério que não virou teste é verificado de outro jeito na fase 4; diga qual.
- Só altere um teste do `test-author` quando ele contradiz a spec ou não monta a situação que o nome anuncia, e
  diga qual e por quê na entrega.
- Um caso de borda que a spec não dizia e você decidiu na implementação ganha teste seu e entra na spec. Como ele
  nasce depois do código, prove que falha contra o código errado (reverta a mudança ou mute a condição).

## Implemente até o fim

- Siga a spec aprovada e as regras do projeto até os testes e os portões ficarem verdes.
- Reutilize componentes, contratos e padrões existentes. Reorganize o que está no caminho da tarefa quando isso
  deixa o resultado mais simples que um remendo; o que está fora do caminho, registre.
- Na iteração, rode só os portões marcados "na iteração"; antes de qualquer commit, todos. Commit por fatia, com
  todos verdes, e push depois de cada commit.
- Mantenha a spec coerente com o andamento.

Quando o plano não serve, a seção "Depois da aprovação" de `toolkit/lifecycle/aprovacao.md` decide: desvio
técnico (ordem, estrutura interna, nome) você resolve e anota na spec; mudança de comportamento, contrato ou
escopo para a tarefa só na parte afetada; bloqueio deliberado não se contorna. Em qualquer caso, a anotação vai
para a spec na hora, não só para a entrega.

## Atualize a documentação afetada

- Atualize as seções relacionadas junto com o código e corrija descrições que a mudança tornou incompatíveis.
- Rode `node scripts/docs-check/docs-check.mjs diff` e resolva cada doc listado (atualize-o ou confira-o, mudando
  o `conferido-em`, conforme `toolkit/rules/docs-writing.md`). Depois, procure além da lista os docs que
  descrevem o comportamento sem citar o código.
- Preserve a fonte canônica de cada contrato; prefira referência a cópia.
- Diferencie comportamento entregue de planejado. Não reescreva doc para legitimar um possível bug.
- Resolva divergências preexistentes que impeçam implementar ou validar a tarefa; quando a intenção não estiver
  comprovada, apresente a decisão necessária.
