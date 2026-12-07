# Fase 5 — entrega final

Leia antes `toolkit/lifecycle/entrega.md`: as condições da entrega e o que conta como doc resolvido estão lá.

Comece pelo resultado, em uma ou duas frases: o que funciona agora e o que não ficou pronto. Escreva para quem não
viu as chamadas de ferramenta nem os arquivos abertos. Depois, de forma objetiva:

1. **O que mudou** e, por critério de aceite, o veredito do `acceptance-verifier`: visto funcionando, ou não
   conferido e por quê.
2. **As verificações** rodadas, com o código de saída de cada uma, e as limitações. Quando a tarefa muda algo que
   roda dentro de um harness, uma linha por harness com `passou`, `falhou` ou `não testado` e a evidência.
3. **O que você decidiu sozinho**: desvios do plano, código reorganizado, mudanças que o diff traz e a spec não
   cobre, testes do `test-author` alterados, e cada critério cuja redação você corrigiu, com o texto antigo, o
   novo e por que o comportamento entregue é o aprovado.
4. **A reconciliação documental**, com **todo doc listado pelo `docs-check diff`**, cada um com "atualizado" ou
   "conferido, sem mudança: <o que foi olhado>", mais os docs que você achou além da lista:

   | Comportamento ou contrato | Documento e seção | Atualização ou conferência realizada | Evidência |
   | --- | --- | --- | --- |

5. **Pendências**, divergências relevantes fora do escopo e decisões humanas necessárias. Diga quais ferramentas
   do catálogo foram adotadas, quais a pessoa cortou, e cada revisão ou papel que o harness não conseguiu chamar.
6. **O estado da spec** e, quando cabe, o pedido de graduação, que é uma aprovação separada. No caso "editar a
   spec de `docs/implemented/`", o conteúdo da spec da tarefa foi incorporado ao doc de `docs/implemented/` e o
   arquivo temporário de `docs/in-progress/` foi apagado, no mesmo PR. PR só se a pessoa pedir.

A tarefa só está concluída quando há coerência entre o comportamento aprovado, a implementação e a documentação
afetada, dentro do alcance verificado. Código compilando e "documentação atualizada" genérica não são prova.
