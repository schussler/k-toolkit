# Contrato — entrega

Regra normativa. A forma do relatório final está na referência `entrega.md` da skill `k-task`.

## Quando há entrega

Só com os portões verdes (`toolkit/lifecycle/portoes.md`) e sem nenhum **falhou** do `acceptance-verifier`
(`toolkit/lifecycle/papeis.md`). Critério **não conferido** e mudança que o diff traz e a spec não cobre vão para a
entrega com esses nomes.

## Docs resolvidos

- **Cada doc listado pelo `docs-check diff` é resolvido**: atualizado, ou conferido contra o código com o
  `conferido-em` mudado para a data da conferência (`toolkit/rules/docs-writing.md`). Mudar a data sem olhar o
  código é falsificar o registro.
- **Além da lista**, a sessão procura os docs que descrevem o comportamento alterado sem citar o código que o
  script alcança.
- `docs-check diff` e `docs-check links` saem com 0.
- **Uma linha por doc** na tabela de reconciliação, com "atualizado" ou "conferido, sem mudança: <o que foi
  olhado>". Nenhum doc listado fica fora da tabela; declaração genérica de "documentação atualizada" não conta.
- A manutenção dos docs que ficaram para trás não é parte da tarefa: `docs-check stale` e a skill `k-audit-docs`
  seguem disponíveis fora dela.

## Resultado por harness

Quando a tarefa muda algo que roda dentro de um harness (skill, papel, comando, hook, MCP, instrução), a entrega
relata o resultado **por harness**, com uma destas palavras: `passou` (visto rodando naquele harness, com a
evidência), `falhou` (o que se viu) ou `não testado` (não rodou naquele harness). O resultado de um harness nunca
vale para o outro; o que não foi exercitado é `não testado`.

## O que a entrega diz

- Começa pelo resultado, em uma ou duas frases: o que funciona agora e o que não ficou pronto.
- O veredito do `acceptance-verifier` por critério, as verificações rodadas com o código de saída, o que a sessão
  decidiu sozinha e as pendências.
- O estado da spec e, quando cabe, o pedido de graduação, que é uma aprovação separada
  (`toolkit/lifecycle/aprovacao.md`). Nenhum PR sem pedido.
