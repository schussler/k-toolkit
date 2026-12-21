# Feature — Toolkit mínimo: PR

> A pasta de ciclo de vida declara o estado do código; não há bloco de status aqui.

## Propósito
Quando a pessoa pede um PR, o corpo sai pela skill `k-pr`, em pt-BR, com evidência e risco do merge.

## Rotas e navegação
Skill `k-pr`, chamada só depois de a pessoa pedir o PR na conversa.

## Formato dos dados
O corpo do PR segue o template da `k-pr`: Resumo (o menor visual da mudança), Evidência (antes/depois e portões
com código de saída), Risco do merge (porta de mão única ou dupla, raio de impacto), Deploy, Docs e decisões,
Pendências.

## Comportamento e fluxos
1. A pessoa pede o PR.
2. Antes de abrir, os portões que o CI roda já passaram localmente
   ([`k-toolkit-monitoramento-ci.md`](k-toolkit-monitoramento-ci.md)).
3. A `k-pr` escreve o corpo; portão não rodado aparece como "não rodado", nunca omitido.

Nenhum fluxo abre PR sem pedido explícito da pessoa.

## Interface
Não se aplica.

## Privacidade e segurança (se houver)
O corpo não leva segredo, token nem dado pessoal (ids são aceitos).

## Critérios de aceite
1. A `k-pr` está no núcleo, com o `LICENSE.upstream` (mattpocock/skills, MIT).
2. A `k-pr` não cita script que o toolkit mínimo não tem; "Docs e decisões" tem uma linha por doc tocado.
3. A `k-pr` tem no máximo ~100 linhas.

## Decisões
- **Manter a `k-pr`.** Por quê: já resolve o corpo do PR; simplificar o PR é não criar nada além dela. Decisão
  humana, 2026-12-21. Alternativa rejeitada: levar as seções para o `pull_request_template.md` e tirar a skill.
- **`k-pr` enxuta.** Cabe em ~100 linhas (a antiga tinha 132) e troca o `docs-check diff` por "uma linha por doc
  tocado". Ficam as seis seções do template; sai o detalhe que o modelo já faz sozinho. Decisão humana,
  2026-12-21. Alternativa rejeitada: exceção ao limite de tamanho.

## Fora de escopo / questões em aberto
- O `pull_request_template.md` atual pode ficar como está ou sair, já que a `k-pr` escreve o corpo inteiro.

## Plano de build
Implementada junto com as outras 9 specs do toolkit mínimo; fatias, definição de pronto e andamento em
[`k-toolkit-estrutura.md` › Plano de build](../arquitetura/k-toolkit-estrutura.md#plano-de-build).
