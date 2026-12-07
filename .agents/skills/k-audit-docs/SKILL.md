---
name: k-audit-docs
description: "Auditoria intencional de docs: escolhe pelo docs-check stale os docs desatualizados ou nunca conferidos, confere cada um contra o código num contexto independente e somente leitura, relê uma amostra, para para aprovação e só então corrige os docs e atualiza o conferido-em. Use para manter em dia os docs de docs/implemented/, fora de uma tarefa de código."
---

# k-audit-docs — auditoria de docs

Antes de tudo, leia a referência do harness em que você está rodando: ela diz como abrir o contexto independente
de cada doc e como esperar por ele.

- Claude Code: [references/claude.md](references/claude.md)
- OpenCode: [references/opencode.md](references/opencode.md)

## Entrada

A entrada da pessoa escolhe os alvos:

| Entrada | Alvos |
| --- | --- |
| vazia | os 5 docs mais desatualizados do repositório |
| `<área>` (ex.: `produto`) | os desatualizados da área, até 5 |
| `<caminho do doc>` | só aquele doc |
| `<caminho>#<seção>` | só aquela seção (para doc com mais de ~800 linhas) |
| `--limite N` | até N alvos, no máximo 10 |

O mecanismo e o significado de `codigo:` e `conferido-em:` estão em
`docs/implemented/processo/verificacao-de-docs.md`; as regras de escrita, em `toolkit/rules/docs-writing.md`.

## Limites

- **Nunca altera código.** Uma divergência que pede mudança de código vira uma linha em
  `docs/planned/backlog.md`, com o doc, a seção e o que o código faz; quem a pegar, a skill `k-task` classifica.
- **Nunca gradua** spec nenhuma.
- **Não reescreve seções `Decisões`.**
- **Não cita texto de interface que não leu no código.**
- **No máximo 10 docs por rodada.**

## Etapa 0 — Seleção (somente leitura)

Rode `node scripts/docs-check/docs-check.mjs stale` (com `--area <área>` no modo área e `--json` se precisar dos
detalhes). Mostre os alvos, cada um com o motivo ("código alterado em N commits desde AAAA-MM-DD" ou "nunca
conferido") e o tamanho em linhas.

## Etapa 1 — Conferência, um contexto independente por doc, somente leitura

Abra **um contexto independente por doc** (subagente; como, na referência do harness), para não estourar o
contexto da sessão principal. O brief manda ler o doc e o código, não editar nada, e devolver a tabela das
**afirmações de comportamento** do doc (seções `Decisões` ficam fora):

| Classe | Significado | Proposta |
| --- | --- | --- |
| Confirmada | O código faz o que o doc diz | Cita `arquivo#símbolo` e um trecho curto |
| Divergente | O código faz outra coisa | Corrigir o doc, **ou** spec em `docs/planned/` se o código contraria uma decisão registrada |
| Sem evidência | Ninguém acha onde isso acontece | Remover a frase ou apontar a âncora |
| Ainda não existe | Comportamento futuro num doc de `docs/implemented/` | Mover o trecho para uma spec em `docs/planned/` |

O subagente também sugere o `codigo:` do doc, com os arquivos que precisou abrir. Espere todos devolverem antes da
Etapa 2. Se o harness não consegue abrir o contexto independente, diga isso e confira um doc por vez na sessão
principal, declarando na tabela resumo que a conferência não foi independente.

## Etapa 2 — Checagem da sessão principal

O relatório do subagente não é evidência:

- rode `node scripts/docs-check/docs-check.mjs links` para confirmar as âncoras citadas;
- releia pessoalmente **uma afirmação "confirmada" de cada doc**, por amostragem, abrindo o arquivo e o símbolo.
  Se a amostra falhar, o doc volta para a conferência;
- confira com `git status` que a conferência não editou nada.

## Etapa 3 — Só no modo área: checagem cruzada

Compare as tabelas do lote. Um fato presente em mais de um doc vira proposta de **lar único**; contradições entre
docs viram pergunta.

## PARADA OBRIGATÓRIA — APROVAÇÃO DA AUDITORIA

Mostre a tabela resumo e as propostas:

| Doc | Confirmadas | Divergentes | Sem evidência | Ainda não existe | Proposta |
| --- | --- | --- | --- | --- | --- |

Depois:

1. Destaque as perguntas e decisões pendentes.
2. Peça explicitamente aprovação para aplicar as propostas apresentadas.
3. Encerre sua resposta e aguarde.

Não prossiga para a aplicação sem aprovação explícita. Não interprete silêncio, esclarecimentos, continuidade da
conversa ou aprovação de uma decisão isolada como autorização para aplicar. Se forem pedidos ajustes, atualize as
propostas e reapresente-as para aprovação. Esta parada é da auditoria; ela não aprova nenhuma mudança de código.

## Etapa 4 — Aplicação, depois do sim

1. Edite os docs e crie as specs aprovadas em `docs/planned/`.
2. Preencha o `codigo:` aprovado.
3. **Atualize o `conferido-em` só nos docs totalmente resolvidos.** Um doc com pergunta em aberto mantém a data e
   segue desatualizado.
4. Rode `node scripts/docs-check/docs-check.mjs links` e confirme exit 0, sem pipe.
5. Commit `docs: auditoria <alvo>`, com a tabela resumo na mensagem. PR só se a pessoa pedir.
