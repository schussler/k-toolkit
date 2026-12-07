# Contrato — vias da tarefa

Regra normativa. Como investigar e classificar está na referência `vias.md` da skill `k-task`.

Toda tarefa de código entra numa via **depois de investigar o estado atual e antes de entrevistar**. Vá de cima
para baixo e fique na primeira que servir: a via decide o que roda daqui em diante.

| Via | Quando | Doc | Entrevista e `test-author` |
| --- | --- | --- | --- |
| **Sem spec** | Não muda comportamento nem contrato: refactor, dependência, typo, ajuste de teste, renomeação | Nenhum | Não |
| **Correção** | Devolve um comportamento que um doc de `docs/implemented/` já descreve | Nenhum doc novo: cite o doc e a seção; se o doc também estava errado, corrija-o no mesmo commit | Não. O teste é da sessão e falha antes da correção |
| **Ajuste pontual** | Muda pouco algo que já existe (um texto, um layout, um valor, uma regra existente), sem fluxo novo, num PR só e sem decisão de produto em aberto | Edite a spec de `docs/implemented/` direto, no mesmo commit, sem arquivo em `docs/in-progress/` | Não. O teste é da sessão, quando há comportamento a testar |
| **Editar a spec** ou **delta** | Muda uma feature existente além do pontual | Pelo critério de spec × delta de `toolkit/rules/feature-lifecycle.md` | Sim |
| **Spec nova** | Comportamento novo | Spec nova, a partir de `docs/implemented/processo/feature-spec-template.md` | Sim |

- **Na dúvida, desça uma via, não mais.** Entre correção e ajuste pontual, fica no ajuste; entre ajuste pontual e
  editar a spec, fica em editar. Dúvida nunca vira spec nova.
- **Só as vias editar a spec, delta e spec nova** escrevem spec, entrevistam e chamam o `test-author`. Nas vias
  sem spec, correção e ajuste pontual, a parada mostra a via, o motivo, o doc e a seção citados, o plano curto e
  os portões que vão rodar.
- **Todas as vias** passam pela parada de aprovação (`toolkit/lifecycle/aprovacao.md`), pelos portões
  (`toolkit/lifecycle/portoes.md`), pelo `acceptance-verifier` (`toolkit/lifecycle/papeis.md`) e pela entrega
  (`toolkit/lifecycle/entrega.md`).
- **A pessoa pode trocar a via** na parada.
- **Achado fora do caminho** (um defeito, a parte de uma feature que fica para depois) vira uma linha em
  `docs/planned/backlog.md`, com a reprodução ou o que falta, e não uma spec nova.
