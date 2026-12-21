# Feature — Toolkit mínimo: monitoramento de CI/CD

> A pasta de ciclo de vida declara o estado do código; não há bloco de status aqui.

## Propósito
O CI não é o primeiro lugar onde um erro aparece: antes de abrir o PR, os testes que o CI roda já passaram na
máquina.

## Rotas e navegação
Tabela de portões do `AGENTS.md` do projeto, com uma coluna que marca o que o CI roda.

## Formato dos dados
- A tabela de portões tem, por linha: portão, comando, quando roda (iteração, antes do commit, antes do PR) e se o
  CI roda.

## Comportamento e fluxos
1. Antes de abrir o PR, a sessão roda localmente todos os portões que o CI roda, com o código de saída de cada um.
2. Qualquer um vermelho: não abre o PR; corrige ou relata.
3. A `k-pr` lista esses portões na seção Evidência, com o código de saída.

## Interface
Não se aplica.

## Privacidade e segurança (se houver)
Não se aplica.

## Critérios de aceite
1. A tabela de portões do modelo do `AGENTS.md` tem a coluna "CI".
2. Pedido de PR com algum portão do CI sem rodar localmente, ou vermelho: o PR não é aberto, e a sessão diz qual.
3. O corpo do PR lista cada portão do CI com o código de saída local.

## Decisões
- **Antes de abrir o PR, rodar localmente os testes mínimos que o CI roda.** Decisão humana, 2026-12-21.
  Alternativa rejeitada: só acompanhar o CI depois do push.
- **"rodei os portões locais" e "o CI vai passar" são afirmações diferentes.** Aprovado pela pessoa com o "pode desenvolver", 2026-12-21. Se o CI roda um
  portão que a tabela não lista, a tabela está incompleta e ganha a linha.

## Fora de escopo / questões em aberto
- Acompanhar o CI depois do push (`gh pr checks --watch`) e relatar o resultado: não decidido.

## Plano de build
Implementada junto com as outras 9 specs do toolkit mínimo; fatias, definição de pronto e andamento em
[`k-toolkit-estrutura.md` › Plano de build](../arquitetura/k-toolkit-estrutura.md#plano-de-build).
