# Feature — Toolkit mínimo: design

> A pasta de ciclo de vida declara o estado do código; não há bloco de status aqui.

## Propósito
Tela feita pelo agente segue o design que o projeto já tem e não engana quem usa. O núcleo leva só quatro regras;
o ofício de UI/UX fica em skills opcionais do catálogo.

## Rotas e navegação
- **Núcleo:** quatro linhas no `AGENTS.md`.
- **Catálogo (opcional):** `k-ui-design`, `k-ui-review` e `accessibility`, sugeridas pela `k-discover` quando a
  tarefa tem tela e instaladas só com a aprovação da spec.

## Formato dos dados
Não se aplica.

## Comportamento e fluxos

### Regras do núcleo (no `AGENTS.md`)
1. **O que existe vence o gosto:** design system, componentes, tokens e telas vizinhas, nessa ordem. Nada de
   estética, fonte ou paleta nova sem decisão da pessoa.
2. **Todo estado desenhado:** carregando, erro e vazio; "0", vazio ou "nenhum" só depois da consulta concluída
   com sucesso (Decisões).
3. **Acessível pelo teclado:** foco visível e nome acessível em todo controle.
4. **Conferido em duas larguras:** uma estreita e uma larga, com texto longo.

### Skills do catálogo
| Skill | Quando a `k-discover` sugere |
| --- | --- |
| `k-ui-design` | Tela nova ou mudança de layout |
| `k-ui-review` | Revisão de UI pedida pela pessoa; não roda sozinha dentro da `k-task` |
| `accessibility` | Critério de aceite que pede acessibilidade além das regras do núcleo |

## Interface
Não se aplica.

## Privacidade e segurança (se houver)
Não se aplica.

## Critérios de aceite
1. O `AGENTS.md` do núcleo tem as quatro regras em no máximo quatro linhas.
2. Nenhuma skill de UI é instalada por padrão; as três aparecem no catálogo como `opcional`.
3. A `k-task` não chama revisão de UI por conta própria.
4. As skills de UI mantêm o `LICENSE.upstream` (Apache-2.0 e MIT).

## Decisões
- **"0", vazio ou "nenhum" só depois da consulta concluída com sucesso.** Carregando e erro têm estado próprio. A
  tela que a mudança cria, ou cuja exibição de resultado ela altera, ganha testes de carregando, erro e sucesso
  vazio, que falham se "0", vazio ou "nenhum" aparecer em carregando ou erro. Por quê: o bug é comum e engana
  quem usa (por exemplo "0 pacientes" enquanto carrega). Origem: `schussler/ai-squad`, `workflow.md` §6.
  Aprovado pela pessoa, 2026-12-21.
- **Design bem enxuto: quatro regras no núcleo, ofício no catálogo.** `k-ui-design` e `k-ui-review` saem do
  núcleo e viram `opcional`, como a `accessibility`. A `k-ui-review` só roda quando a pessoa pede. Por quê: no
  benchmark cada revisor custou ~3 min, e as referências da `k-ui-design` (~810 linhas) só servem em tarefa de
  tela. Decisão humana, 2026-12-21 ("quero bem enxuto"). Alternativas rejeitadas: `k-ui-design` no núcleo;
  `k-ui-review` automática quando o diff toca UI.

## Fora de escopo / questões em aberto
- Candidatos `design-system` e `web-accessibility` continuam candidatos, para a `k-retro`.
- Projeto sem design system: a `k-ui-design` propõe uma direção e pergunta; sem ela instalada, a decisão visual vira
  pergunta na `k-discover`.

## Plano de build
Implementada junto com as outras 9 specs do toolkit mínimo; fatias, definição de pronto e andamento em
[`k-toolkit-estrutura.md` › Plano de build](../arquitetura/k-toolkit-estrutura.md#plano-de-build).
