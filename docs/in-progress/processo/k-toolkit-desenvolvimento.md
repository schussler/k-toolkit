# Feature — Toolkit mínimo: desenvolvimento

> A pasta de ciclo de vida declara o estado do código; não há bloco de status aqui.

## Propósito
A `k-task` implementa do começo ao fim sem parar e sem ciclos longos, porque os critérios de aceite estão fechados
antes de ela começar.

## Rotas e navegação
Skill `k-task`; o fluxo completo está em [`k-toolkit-planejamento.md`](k-toolkit-planejamento.md).

## Formato dos dados
Os critérios de aceite vêm da spec aprovada (via spec) ou do plano curto aprovado (vias sem spec e correção).

## Comportamento e fluxos

### Critérios antes de começar
- Nenhuma linha de código antes de os critérios de aceite estarem escritos e aprovados.
- Via spec: os critérios estão na spec que a `k-discover` escreveu.
- Vias sem spec e correção: o plano curto traz os critérios; sem efeito de comportamento, o critério é "os testes
  existentes continuam verdes".

### Sem muitos loops
| Ciclo | Limite | Depois do limite |
| --- | --- | --- |
| `acceptance-verifier` | Uma vez no fim; até 2 rodadas de correção | Para e relata o **falhou** |
| Mesmo portão vermelho pelo mesmo motivo | 3 tentativas | Para e relata o erro e o que tentou |
| Verificador por fatia | Não existe | — |

### Regras de verificação (no `AGENTS.md`)
1. Nunca mascarar o código de saída: nada de pipe num portão; a saída vai para arquivo e o código é impresso.
2. Commit só com todos os portões verdes, condicionado ao código de saída de cada um.
3. Relatório de agente não é evidência: reler o diff antes de usar.

### Branch e commit
Uma branch por sessão; commit por fatia, em Conventional Commits; push depois de cada commit; nunca na `main`,
nunca `--no-verify`, nunca force-push.

## Interface
Não se aplica.

## Privacidade e segurança (se houver)
Ver [`k-toolkit-seguranca.md`](../arquitetura/k-toolkit-seguranca.md).

## Critérios de aceite
1. A `k-task` recusa começar código sem critérios de aceite aprovados.
2. O plano curto das vias sem spec e correção lista critérios de aceite.
3. A `k-task` para depois de 2 rodadas do verificador ou de 3 falhas do mesmo portão pelo mesmo motivo, e relata.
4. As regras de verificação ocupam no máximo 3 linhas no `AGENTS.md`.

## Decisões
- **`k-task` limpa, sem muitos loops, com os critérios definidos antes de começar.** Por quê: com os critérios
  fechados na aprovação, a tarefa não precisa parar no meio. Decisão humana, 2026-12-21.
- **teto de 3 tentativas para o mesmo portão vermelho pelo mesmo motivo.** Aprovado pela pessoa com o "pode desenvolver", 2026-12-21. Por quê: o toolkit
  antigo não tinha teto para correção de portão, e ciclos de correção entravam no contexto da sessão a cada
  chamada.

## Fora de escopo / questões em aberto
- A tabela de portões de cada projeto é preenchida no próprio projeto; o toolkit traz o modelo vazio.

## Plano de build
Implementada junto com as outras 9 specs do toolkit mínimo; fatias, definição de pronto e andamento em
[`k-toolkit-estrutura.md` › Plano de build](../arquitetura/k-toolkit-estrutura.md#plano-de-build).
