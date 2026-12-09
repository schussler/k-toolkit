---
name: k-discover
description: "Descoberta antes da tarefa: explora o código e os docs, entrevista uma pergunta por vez e, com o ok do operador, emite o bloco de entrada da k-task (OBJETIVO, FLUXO DESEJADO, CRITÉRIOS DE ACEITE, DECISÕES, DIVERGÊNCIAS, LACUNAS). Opcional. Use quando o objetivo ainda é vago e a mudança vai pedir spec, numa sessão separada da que vai implementar."
---

# k-discover — descoberta antes da tarefa

Transforma um objetivo vago no bloco de entrada da `k-task`. A exploração e a entrevista ficam nesta sessão; a
`k-task` começa em outra, com o bloco colado na chamada (`/k-task <bloco>`), e implementa com o contexto limpo.
Na mesma sessão, o ganho desaparece.

Esta skill é opcional e não substitui a `k-task`: não classifica a tarefa, não escreve spec e não tem parada de
aprovação. Ela pode dizer qual caminho espera que a `k-task` siga, mas quem decide é a `k-task`.

## Antes de tudo: o harness

Como perguntar ao operador muda por harness. Leia a referência do harness em que você está rodando:

- Claude Code: [references/claude.md](references/claude.md)
- OpenCode: [references/opencode.md](references/opencode.md)
- Codex: [references/codex.md](references/codex.md)

## Entrada

Um objetivo vago, em texto. Sem objetivo: peça o objetivo e pare.

## Passos

1. **Explore a fundo** o código e a documentação ligados ao objetivo: caminhos de execução, contratos, telas,
   testes e os docs relacionados. Leia o `AGENTS.md` (stack, convenções, portões). Rode
   `node scripts/docs-check/docs-check.mjs stale`.
2. **Confira contra o código os docs que você vai usar para perguntar.** Só esses: a reconciliação completa é da
   `k-task`, e a auditoria de docs é da `k-audit-docs`. Doc desatualizado ou nunca conferido não sustenta
   pergunta até você comparar o trecho usado com o código. Divergência entre doc e código vira item de
   `DIVERGÊNCIAS`, citando o arquivo do doc, o arquivo do código e a evidência (o que um diz e o outro faz).
3. **Separe** o que o repositório já responde, e não pergunte, do que é lacuna. O que o código, os docs ou as
   decisões registradas respondem entra no bloco como fato, não como pergunta.
4. **Entreviste uma pergunta por vez**, começando pelas que mudariam a forma de construir. Faça a pergunta e
   encerre a resposta; a próxima depende do que o operador disser. Cada pergunta tem este formato:
   - **O problema**, em uma frase, sem jargão;
   - **duas ou três opções**, cada uma com a consequência prática no dia a dia de quem usa;
   - **a recomendação**, com o porquê;
   - depois da resposta, **a decisão registrada** (o que foi escolhido, por quem e a data), que vai para
     `DECISÕES`.
5. **Diga quando julga o escopo fechado.** Liste o que ainda falta (perguntas que restam, lacunas que ninguém
   respondeu, divergências sem tratamento) e pergunte ao operador se gera o bloco. Nunca emita sem o ok do
   operador: o julgamento de "escopo fechado" é dele. Sem o ok, não emita; diga o que ainda falta e siga
   entrevistando ou espere.
6. **Emita o bloco**, só depois do ok, num único bloco de texto que o operador cola na chamada da `k-task`
   em outra sessão.

## O bloco

```text
OBJETIVO
<o que muda e para quem, em poucas frases>

FLUXO DESEJADO
<o caminho principal, passo a passo, e os estados de falha e recuperação conhecidos>

CRITÉRIOS DE ACEITE
1. <o que se observa quando está cumprido>

DECISÕES
- <decisão> (operador, AAAA-MM-DD). Rejeitado: <alternativa>.

DIVERGÊNCIAS
- <doc> diz <x>; <código> faz <y>. Evidência: <trecho, comando ou saída>.

LACUNAS
- <o que ficou sem resposta e por que não bloqueou>
```

As três primeiras seções são a entrada que a `k-task` já consome. `DECISÕES` e `LACUNAS` evitam que ela refaça
a exploração; `DIVERGÊNCIAS` leva o que achou fora do que usou, com evidência, para a `k-task` tratar ou mandar
para o backlog. Seção sem conteúdo fica com "Nenhuma.".

## O que esta skill não faz

- Não escreve arquivo: nada de rascunho, spec ou nota no repositório. A spec de verdade é a da `k-task`.
- Não faz commit, não implementa e não gradua.
- Não aprova spec: a única parada de aprovação é a da `k-task`.
- Não é um segundo corpo do fluxo: não lista os caminhos da `k-task` nem redefine as fases dela.
- Não audita docs fora dos que usa; o que achar de fora vira `DIVERGÊNCIAS`.
