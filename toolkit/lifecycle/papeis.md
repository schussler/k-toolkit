# Contrato — papéis independentes

Regra normativa. Como chamar e esperar cada papel em cada harness está nas referências `claude.md` e
`opencode.md` da skill `k-task`.

Dois papéis rodam com **contexto limpo**: não veem o raciocínio, o plano nem o código pretendido da sessão que
implementa. Valem o que custam só se forem independentes.

| Papel | Quando | Recebe | Devolve |
| --- | --- | --- | --- |
| `test-author` | Nas vias editar a spec, delta e spec nova, depois da aprovação e **antes** do código que os testes cobrem; com mais de uma fatia, no começo de cada fatia que tem critério ligado | O caminho da spec aprovada; com mais de uma fatia, também o nome da fatia como está no plano | Testes que falham, a lista critério → teste, o que não virou teste e as lacunas da spec |
| `acceptance-verifier` | Em toda via, depois dos portões verdes, uma vez sobre a spec inteira (e de novo, um novo, depois de cada correção) | Com spec: o caminho da spec e a ref base do diff. Sem spec: a ref base e "sem efeito de comportamento". Correção: a ref base e "devolve o que `<doc> › <seção>` descreve". Ajuste pontual: a ref base e a seção editada da spec de `docs/implemented/` | Por critério, **visto funcionando**, **falhou** ou **não conferido**, e o que o diff muda e a spec não cobre |

## Regras

- **O brief leva só o que a tabela diz.** Nada do plano, do resumo do que foi feito nem da conclusão esperada.
- **Teste vermelho antes da implementação.** O código de uma fatia só começa depois que o `test-author` devolveu
  os testes dela; nada é escrito enquanto ele trabalha. Nas vias correção e ajuste pontual, o teste é da sessão e
  é visto falhando contra o código de antes.
- **O `acceptance-verifier` não edita.** Quem corrige é a sessão; depois da correção, portões de novo e um
  `acceptance-verifier` novo. A entrega só sai sem nenhum **falhou**.
- **Relatório de papel não é evidência.** A sessão relê o diff que o papel produziu e confere cada fato afirmado
  antes de usá-lo.
- **Ninguém substitui um papel.** O autor da implementação nunca escreve os testes no lugar do `test-author` nem
  confere os critérios no lugar do `acceptance-verifier`, nem imita o papel seguindo o arquivo dele no próprio
  contexto.
- **Harness que não consegue chamar o papel declara bloqueio.** Sem subagente, com o papel não instalado ou com a
  chamada recusada, a sessão para naquela fase e diz qual papel, em qual fase e o que falta para chamá-lo. A
  conferência própria da sessão continua valendo, mas não conta como a do papel.

## Codex

No Codex os papéis são agentes nativos de `.codex/agents/*.toml`, chamados com `fork_turns = "none"` para o
contexto limpo. O harness não impõe bloqueio técnico por papel: a proibição de editar do `acceptance-verifier` é
**instrucional**, escrita no `developer_instructions` do agente e neste contrato. Papel indisponível continua
sendo bloqueio.
