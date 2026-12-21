# Feature — Toolkit mínimo: estrutura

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
- **Distribuição por npm** (`@schussler/k-toolkit`, GitHub Packages). Decisão humana, 2026-12-21. Alternativa
  rejeitada: distribuir como template do GitHub.
- **Três harnesses mantidos:** Claude Code, Codex e OpenCode. Decisão humana, 2026-12-21. Alternativa rejeitada:
  um harness principal só.
- **Sem roteamento de modelo.** Os agents saem sem `model:` e herdam o modelo da sessão nos três harnesses; o
  README só recomenda um modelo forte na `k-discover`. Por quê: na corrida medida `novo2` (~140 mi de cache read),
  a sessão principal gastou ~106 mi e os subagentes, a menor parte; o ganho de rotear nunca foi medido; o toolkit
  já teve roteamento (níveis, script, hook e portão) e o removeu em 2026-12-06. Decisão humana, 2026-12-21.
  Alternativa rejeitada: níveis por função (`forte`/`padrao`/`rapido`), por apelido no Claude Code ou com IDs
  gravados pelo instalador. Reabrir pelo item do backlog.

## Fora de escopo / questões em aberto
<o que esta spec não cobre e o que ainda falta decidir.>

<!-- Seções de plano: entram quando a spec vai para in-progress/ e saem na graduação.
## Plano de build
### Escopo e fatias
### Definição de pronto
### Feito vs pendente
-->
