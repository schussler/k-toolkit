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
2. A `k-pr` não cita script que o toolkit mínimo não tem.
3. A `k-pr` cabe no limite de tamanho do portão (~100 linhas).

## Decisões
- **Manter a `k-pr`.** Por quê: já resolve o corpo do PR; simplificar o PR é não criar nada além dela. Decisão
  humana, 2026-12-21. Alternativa rejeitada: levar as seções para o `pull_request_template.md` e tirar a skill.

## Fora de escopo / questões em aberto
- A `k-pr` antiga tem 132 linhas e cita `scripts/docs-check/docs-check.mjs diff` na seção "Docs e decisões".
  Manter pede dois ajustes: trocar o docs-check por "uma linha por doc tocado" e caber em ~100 linhas, ou abrir
  exceção ao limite de tamanho para ela.
- O `pull_request_template.md` atual pode ficar como está ou sair, já que a `k-pr` escreve o corpo inteiro.

<!-- Seções de plano: entram quando a spec vai para in-progress/ e saem na graduação.
## Plano de build
### Escopo e fatias
### Definição de pronto
### Feito vs pendente
-->
