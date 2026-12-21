# Feature — Toolkit mínimo: planejamento

> A pasta de ciclo de vida declara o estado do código; não há bloco de status aqui.

## Propósito
<1–2 frases: o que o usuário realiza com esta feature.>

## Rotas e navegação
<caminhos, onde fica na navegação, como é alcançada.>

## Formato dos dados
<entidades e campos, onde ficam persistidos. Marque os valores derivados que NÃO são persistidos.>

## Comportamento e fluxos
<passo a passo: entrada, edição, salvar, validação, casos de borda, mensagens de erro.>

## Interface
<layout, componentes reaproveitados, estados (vazio, carregando, erro).>

## Privacidade e segurança (se houver)
<dados sensíveis que a feature toca; quem pode ler e escrever; o que nunca pode ir para log, URL ou erro.>

## Critérios de aceite
<lista verificável do que precisa funcionar para a feature estar entregue.>

## Decisões
- **Tarefa pequena mostra o plano curto antes.** Nas vias sem spec e correção, a `k-task` apresenta o plano curto
  e espera o ok antes do código. Decisão humana, 2026-12-21. Alternativa rejeitada: rodar direto, sem parada,
  como edição dentro do escopo aprovado.
- **A entrada é o chat; o quadro é opcional.** A tarefa começa pela conversa. A ferramenta de gestão do time é o
  Linear, e o fluxo funciona sem ela: quando há issue, ela é referência, nunca pré-requisito. Jira fica fora do escopo.
  Decisão humana, 2026-12-21. Alternativa rejeitada: card no quadro como entrada obrigatória, como no ai-squad.

## Fora de escopo / questões em aberto
<o que esta spec não cobre e o que ainda falta decidir.>

<!-- Seções de plano: entram quando a spec vai para in-progress/ e saem na graduação.
## Plano de build
### Escopo e fatias
### Definição de pronto
### Feito vs pendente
-->
