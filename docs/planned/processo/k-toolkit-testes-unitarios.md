# Feature — Toolkit mínimo: testes unitários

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
- **Dublê nasce do contrato real.** Mock, stub ou fake usa o tipo real da dependência (linguagem tipada, sem
  conversão que apague o tipo) ou é derivado dele (`spec=`/autospec em linguagem dinâmica). Remover do contrato
  um membro usado pelo teste tem de quebrar o teste ou o typecheck. Por quê: teste escrito por IA tende a
  inventar a forma do dublê e passa validando o dublê. Origem: `schussler/ai-squad`, `workflow.md` §6.
  Aprovado pela pessoa, 2026-12-21.
- **Rejeitadas do ai-squad:** prova por mutação de todo teste novo (redundante com o teste vermelho antes do
  código), cinco repetições de cada teste novo (custo; a regra de teste instável cobre) e teste-guarda com duas
  violações (caso raro). Decisão humana, 2026-12-21.

## Fora de escopo / questões em aberto
<o que esta spec não cobre e o que ainda falta decidir.>

<!-- Seções de plano: entram quando a spec vai para in-progress/ e saem na graduação.
## Plano de build
### Escopo e fatias
### Definição de pronto
### Feito vs pendente
-->
