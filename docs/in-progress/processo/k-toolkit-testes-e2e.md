# Feature — Toolkit mínimo: testes E2E

> A pasta de ciclo de vida declara o estado do código; não há bloco de status aqui.

## Propósito
O critério de aceite que é uma jornada de usuário na tela ganha um E2E escrito antes do código, sem as duas causas
que deixavam o E2E lento: escrever às cegas e esperar o timeout de elementos que ainda não existem.

## Rotas e navegação
Não se aplica. As regras vivem no `test-author`, no `AGENTS.md` e na configuração E2E do projeto. A skill
`k-e2e` é item opcional do catálogo.

## Formato dos dados
- **Na spec**, o critério de camada E2E traz o **papel e o nome acessível** de cada elemento da jornada (por
  exemplo, botão "Salvar", campo "Peso"). A `k-discover` escreve isso; o `test-author` não inventa seletor.

## Comportamento e fluxos

### Escrita (`test-author`, antes do código da fatia)
1. Um E2E por critério de jornada, localizando elementos só pelo papel e pelo nome acessível da spec.
2. Fase vermelha com espera curta por asserção (por exemplo, 2 s), para não esperar o padrão do Playwright
   (5 s por asserção, 30 s por teste) por elementos que ainda não existem.
3. Confere que cada E2E falha porque a jornada não existe, não por servidor fora do ar ou erro de montagem.

### Execução
| Momento | O que roda |
| --- | --- |
| Iteração e antes do commit | Só as jornadas afetadas pelo diff da tarefa, incluindo commits anteriores dela; o relato diz filtro, jornadas, contagem e resultado |
| `acceptance-verifier` | Os E2E ligados aos critérios de jornada |
| Antes de abrir o PR | Tudo o que o CI roda, inclusive a suíte E2E inteira se o CI a roda ([`k-toolkit-monitoramento-ci.md`](k-toolkit-monitoramento-ci.md)) |
| CI | A suíte E2E inteira |

- Sem jornada afetada, o E2E local é dispensado e a entrega diz por quê.
- Seleção vazia para jornada afetada não é verde: corrige o filtro ou registra a lacuna.
- A saída do Playwright vai para arquivo; o agente lê o resumo e a falha, não trace e screenshot inteiros.

### Configuração E2E que o projeto adota
Documentada no `AGENTS.md` do projeto; não é imposta por script.

- Servidor reaproveitado localmente (`reuseExistingServer: !process.env.CI`).
- Só Chromium localmente; outros navegadores, se houver, só no CI.

## Interface
Não se aplica. O papel e o nome acessível na spec também deixam a tela acessível.

## Privacidade e segurança (se houver)
E2E não usa conta real de pessoa nem dado de produção; roda contra ambiente local com dados fictícios.

## Critérios de aceite
1. Critério de jornada na spec traz papel e nome acessível dos elementos que o E2E usa.
2. O E2E escrito pelo `test-author` não usa seletor que a spec não deu.
3. Na fase vermelha, o E2E falha dentro da espera curta configurada.
4. A entrega relata filtro, jornadas, contagem e resultado do E2E local, ou por que foi dispensado.
5. O CI roda a suíte E2E inteira.

## Decisões
- **E2E escrito antes do código pelo `test-author` (opção A).** Por quê: mantém o vermelho antes do verde e a
  independência de quem confere. Com os nomes na spec e a espera curta, somem as duas causas principais da lentidão.
  Alternativas rejeitadas: a sessão escrever depois (perde a independência); sem E2E por tarefa, com o verificador
  percorrendo a tela pelo Playwright MCP (não sobra teste para as próximas mudanças). Aprovado pela pessoa,
  2026-12-21.
- **E2E local só das jornadas afetadas; suíte inteira no CI.** Aprovado pela pessoa, 2026-12-21.
- **`k-e2e` vira item opcional do catálogo** (page objects, configuração), sugerido pela `k-discover` quando a
  tarefa tem tela. Aprovado pela pessoa, 2026-12-21.
- **Configuração local** (servidor reaproveitado, só Chromium) é recomendação ao projeto, não regra imposta.
  Aprovado pela pessoa, 2026-12-21.

## Fora de escopo / questões em aberto
- **Plano B, se uma corrida real mostrar o E2E ainda lento:** o `test-author` escreve o E2E depois que a fatia fica
  verde, contra a tela rodando. Ganha velocidade; perde o vermelho prévio só no E2E.
- O valor da espera curta da fase vermelha (2 s é exemplo) se decide na primeira corrida.
- Nenhuma economia do formato novo foi medida.

## Plano de build
Implementada junto com as outras 9 specs do toolkit mínimo; fatias, definição de pronto e andamento em
[`k-toolkit-estrutura.md` › Plano de build](../arquitetura/k-toolkit-estrutura.md#plano-de-build).
