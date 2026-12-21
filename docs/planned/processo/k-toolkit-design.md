# Feature — Toolkit mínimo: design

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
- **"0", vazio ou "nenhum" só depois da consulta concluída com sucesso.** Carregando e erro têm estado próprio. A
  tela que a mudança cria, ou cuja exibição de resultado ela altera, ganha testes de carregando, erro e sucesso
  vazio, que falham se "0", vazio ou "nenhum" aparecer em carregando ou erro. Por quê: o bug é comum e engana
  quem usa (por exemplo "0 pacientes" enquanto carrega). Origem: `schussler/ai-squad`, `workflow.md` §6.
  Aprovado pela pessoa, 2026-12-21.

## Fora de escopo / questões em aberto
<o que esta spec não cobre e o que ainda falta decidir.>

<!-- Seções de plano: entram quando a spec vai para in-progress/ e saem na graduação.
## Plano de build
### Escopo e fatias
### Definição de pronto
### Feito vs pendente
-->
