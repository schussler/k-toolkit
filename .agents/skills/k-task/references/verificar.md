# Fase 4 — verificação e revisão

Leia antes `toolkit/lifecycle/portoes.md` e `toolkit/lifecycle/papeis.md`.

## Sua conferência

- Verifique você mesmo os critérios de aceite com evidência adequada: testes, verificação de contrato, análise do
  caminho de execução ou execução da jornada. O `acceptance-verifier` é a segunda conferência, não a única.
- Rode os portões da tabela "Portões de verificação" do `AGENTS.md`, sem pipe que mascare o código de saída, e
  mais `docs-check diff` e `docs-check links`, ambos com 0 (a skill `k-verify` ajuda).

## Papel independente e revisões

Com os portões verdes, chame juntos, em paralelo quando o harness permitir:

- o `acceptance-verifier`, com o brief da tabela de `toolkit/lifecycle/papeis.md` para a via da tarefa, e nada
  além: nem o resumo do que você fez, nem o que espera que ele conclua;
- as revisões do diff: qualidade geral; segurança quando tocar auth, entrada de usuário ou segredo; erros
  engolidos e fallbacks ruins; e as da stack, se o projeto tiver. Quais revisores existem em cada harness está na
  referência dele; revisão que o harness não tem é dita na entrega como não feita.

Se o harness não consegue chamar o `acceptance-verifier`, declare bloqueio: a sua conferência não toma o lugar
dele.

## Depois dos vereditos

- Corrija cada critério que voltou **falhou** e os achados dos revisores, rode os portões de novo e chame um
  `acceptance-verifier` novo. A tarefa só é entregue sem nenhum **falhou**.
- Um **falhou** pode apontar um critério mal escrito, e não um trabalho errado. Quando o comportamento entregue é
  o aprovado e é o texto do critério que não o descreve, corrija a redação na spec e siga; na entrega, mostre o
  texto antigo, o novo e por que o comportamento entregue é o aprovado. Se o que teria de mudar é o comportamento
  aprovado, pare e pergunte só sobre esse critério.
- Defeito que a revisão acha em código que você não tocou, fora do caminho da tarefa, vai para a entrega e para
  uma linha em `docs/planned/backlog.md`, com a reprodução. Não o corrija aqui.
- Os critérios **não conferido** e as mudanças que o diff traz e a spec não cobre vão para a entrega, com esses
  nomes.
- Confira nos dois sentidos: o código cumpre o comportamento aprovado, e a documentação descreve o resultado
  entregue. Diga exatamente quais docs e seções foram conferidos; revisão parcial não valida um doc inteiro.
- Se a tarefa muda algo que roda dentro de um harness, anote o resultado por harness (`passou`, `falhou` ou
  `não testado`, conforme `toolkit/lifecycle/entrega.md`).
- A aprovação para implementar não autoriza a graduação.
