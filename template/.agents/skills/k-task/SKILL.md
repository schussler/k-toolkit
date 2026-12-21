---
name: k-task
description: "Implementa uma spec aprovada (docs/in-progress/) do começo ao commit sem parar: testes primeiro pelo test-author, implementação, portões, acceptance-verifier e entrega. Para tarefa pequena (sem efeito de comportamento, ou correção do que um doc de implemented/ descreve), mostra o plano curto com os critérios e espera o ok."
---

# k-task — da spec aprovada ao commit

Você é dono do código que esta tarefa toca: prefira a solução simples, coerente com o que existe. Portões,
convenções e regras vêm do `AGENTS.md`; não releia outros arquivos de regra.

## Entrada e via

| Entrada | Via | O que fazer |
| --- | --- | --- |
| Caminho de spec em `docs/in-progress/` | **Spec** | Siga direto; a aprovação já foi dada |
| Spec em `docs/planned/`, ou pedido de comportamento novo | — | Pare: diga que falta a `k-discover` |
| Pedido sem efeito de comportamento (refactor, dependência, typo, teste) | **Sem spec** | Plano curto |
| Pedido que devolve o que um doc de `implemented/` descreve | **Correção** | Plano curto citando doc e seção |

Na dúvida, fique na via de baixo. **Plano curto:** a via e o motivo, os critérios de aceite (sem efeito de
comportamento: "os testes existentes continuam verdes"), os passos, os portões e as skills de
`.agents/k-toolkit/sugeriveis.md` que ajudariam. Peça o ok e encerre a resposta. Nenhum código antes de
critérios aprovados.

## Construir

1. Instale os itens aprovados na spec ou no plano com o comando do topo de `sugeriveis.md`, num commit só. Não
   sugira outras.
2. **Por fatia:**
   - via spec: chame o `test-author` com só `Spec: <caminho>. Fatia: <nome>.` e espere o relatório antes de
     escrever código; vias pequenas: escreva você o teste e veja-o falhar contra o código de antes;
   - implemente até verde; na iteração rode os testes afetados, antes do commit todos os portões;
   - commit em Conventional Commits, push na branch da sessão.
3. **No fim**, com os portões verdes: chame o `acceptance-verifier` com só `Spec: <caminho>. Ref base: <ref>.`
   (vias pequenas: a ref base e "sem efeito de comportamento" ou "devolve o que <doc> › <seção> descreve"). Se a
   spec aprovou o `security-reviewer`, chame-o junto.
4. Depois de cada papel: `git status` e leia o diff; relatório de papel não é evidência.

## Papéis por harness

| Harness | Chamar | Esperar |
| --- | --- | --- |
| Claude Code | Ferramenta Agent, `subagent_type` = nome do papel, `prompt` = o brief | Primeiro plano; a resposta é o relatório |
| Codex | `spawn_agent` com `agent_type` = papel, `task_name` (`test_author`), `fork_turns = "none"`, `message` = o brief | `wait_agent` antes de seguir |
| OpenCode | Ferramenta `subagent`, ID = papel, descrição curta, prompt = o brief | Não edite nada até chegar a mensagem `<subagent>` |

Papel que não responde pelo nome é **bloqueio**: diga qual, em que fase e o que falta. Nunca imite o papel no seu
contexto, nem escreva os testes ou confira os critérios no lugar dele.

## Limites de ciclo

| Ciclo | Limite | Depois |
| --- | --- | --- |
| `acceptance-verifier` | 2 rodadas de correção | Pare e relate o **falhou** |
| Mesmo portão vermelho pelo mesmo motivo | 3 tentativas | Pare e relate o erro e o que tentou |

## Quando parar

- Mudar o comportamento, o contrato ou o escopo aprovados: pare só na parte afetada e pergunte.
- Bloqueio deliberado (permissão negada, comando bloqueado): diga o que encontrou; não contorne.
- Os limites de ciclo acima, ou um papel indisponível.

Nunca: abrir PR sem pedido, mover a spec para `implemented/`, push em branch protegida. Defeito fora do caminho
vira uma linha em `docs/planned/backlog.md`, com a reprodução.

## Entrega (no chat)

1. O resultado em uma ou duas frases: o que funciona e o que não ficou pronto.
2. Critério → veredito do `acceptance-verifier` (visto funcionando, falhou, não conferido).
3. Portões rodados, com o código de saída de cada um; no E2E, o filtro, as jornadas, a contagem e o resultado, ou
   por que foi dispensado.
4. O que você decidiu sozinho (desvios do plano, critério reescrito, teste do `test-author` alterado).
5. Docs tocados, uma linha cada.
6. Pendências, e a pergunta de graduação para `implemented/` (aprovação separada).
7. **Atrito do toolkit:** uma a três linhas sobre o que atrapalhou ou faltou, ou "nenhum".
