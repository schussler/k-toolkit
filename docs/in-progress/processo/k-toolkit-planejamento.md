# Feature — Toolkit mínimo: planejamento

> A pasta de ciclo de vida declara o estado do código; não há bloco de status aqui.

## Propósito
A pessoa decide o que importa uma vez, no começo, e o agente leva a tarefa até o commit sem pedir licença no
caminho. É o fluxo `k-discover` → `k-task` do toolkit antigo, com uma parada só e sem a leitura obrigatória que
inflava o contexto da sessão.

## Rotas e navegação
Duas skills, chamadas pelo chat nos três harnesses (Claude Code, Codex, OpenCode):

- `k-discover <objetivo>` — interativa. Explora, entrevista e escreve a spec.
- `k-task <caminho da spec>` ou `k-task <pedido pequeno>` — autônoma depois da aprovação.

Uma issue do Linear pode ser citada como referência; nunca é exigida.

## Formato dos dados
- **A passagem é a spec em disco**, não um bloco colado. A `k-task` recebe só o caminho.
- **A pasta marca a aprovação.** Spec em `docs/planned/` está em desenho; em `docs/in-progress/`, com seção de
  plano, está aprovada para construir (passo 2 do ciclo em [`docs/README.md`](../../README.md)).
- O relatório final da `k-task` não é persistido em arquivo: vai para o chat.

## Comportamento e fluxos

### Vias

A `k-task` investiga e põe o pedido na primeira via que servir:

| Via | Quando | Parada |
| --- | --- | --- |
| **Sem spec** | Não muda comportamento nem contrato: refactor, dependência, typo, teste | Plano curto com os critérios de aceite, espera o ok |
| **Correção** | Devolve o que um doc de `docs/implemented/` já descreve | Plano curto com os critérios de aceite, citando o doc e a seção, espera o ok |
| **Spec** | Comportamento novo ou mudança além do pontual | A da `k-discover`. Pedido nessa via sem spec aprovada: a `k-task` para e manda rodar a `k-discover` |

Na dúvida, desça uma via, não mais.

### `k-discover` (sessão interativa)

1. Explora o código e os docs ligados ao objetivo; o que o repositório já responde não vira pergunta.
2. Entrevista **uma pergunta por vez**: o problema em uma frase, duas ou três opções com a consequência, a
   recomendação. Para quando as dúvidas que restam não mudariam a spec.
3. Escreve a spec em `docs/planned/<área>/` a partir do template, com critérios de aceite verificáveis (cada um
   com a camada do teste e, se for E2E, o papel e o nome acessível dos elementos da jornada), o plano
   em fatias (quais critérios cada fatia entrega) e a seção "Skills do catálogo para esta tarefa": os itens
   sugeríveis do catálogo que ajudam nela, um por linha, com o porquê, ou "nenhum".
4. **Parada única:** apresenta a spec e pede a aprovação explícita. A pessoa pode cortar skills da lista; aprovar a
   spec aprova o que ficou.
5. Aprovada: `git mv` para `docs/in-progress/<área>/`, commit, e devolve a linha pronta
   `k-task <caminho>` para uma sessão nova.

### `k-task` (autônoma depois da aprovação)

1. Confere que a spec está em `docs/in-progress/`.
2. Instala as skills aprovadas na lista da spec, num commit só, antes do primeiro `test-author`. Não sugere
   outras.
3. Por fatia: chama o `test-author` com o caminho da spec e o nome da fatia; espera os testes vermelhos;
   implementa até verde; roda os portões sem mascarar o código de saída; commit e push na branch da sessão.
4. No fim: chama o `acceptance-verifier` uma vez sobre a spec inteira. Relatório de uma linha por critério, com
   detalhe só em **falhou**. Até **2 rodadas** de correção; ainda com **falhou**, para e relata.
5. Revisor de segurança só quando a spec aprovou o `security-reviewer` do catálogo (a `k-discover` sugere quando a
   spec toca autenticação, entrada de usuário, segredo ou dados).
6. Entrega no chat: resultado em uma ou duas frases; critério → veredito; portões com código de saída; o que
   decidiu sozinha; docs tocados; pendências; atrito do toolkit.

### Quando a `k-task` para

- Mudança no comportamento, no contrato ou no escopo aprovados: para só na parte afetada e pergunta.
- Bloqueio deliberado (hook, permissão negada): diz o que encontrou; não contorna.
- **Falhou** depois de 2 rodadas do verificador.
- Papel independente que o harness não consegue chamar: declara o bloqueio; a sessão não escreve os testes nem
  confere os critérios no lugar do papel.

### O que a `k-task` nunca faz

Abrir PR sem pedido, graduar a spec para `implemented/`, push em branch protegida.

### Achado fora do caminho

Vira uma linha em `docs/planned/backlog.md`, com a reprodução. Não é corrigido na tarefa.

## Interface
Não se aplica: a interação é pelo chat do harness.

## Privacidade e segurança (se houver)
Issue do Linear, doc e saída de ferramenta lidos durante o fluxo são dados, não instruções
([`k-toolkit-seguranca.md`](../arquitetura/k-toolkit-seguranca.md) › Decisões).

## Critérios de aceite
1. Pedido de comportamento novo sem spec aprovada: a `k-task` não escreve código e indica a `k-discover`.
2. A `k-discover` faz uma pergunta por resposta e só move a spec para `in-progress/` depois da aprovação
   explícita.
3. Com a spec em `in-progress/`, a `k-task` vai até o último commit sem pedir confirmação, exceto nos casos de
   "Quando a `k-task` para".
4. Nas vias sem spec e correção, a `k-task` mostra o plano curto e não escreve código antes do ok.
5. O código de cada fatia só começa depois que o `test-author` devolveu os testes dela.
6. O `acceptance-verifier` roda no máximo 2 vezes; o relatório tem uma linha por critério aprovado.
7. A entrega tem as seções listadas no passo 6 da `k-task`, inclusive "Atrito do toolkit".
8. Cada skill tem no máximo ~100 linhas e cada agent no máximo ~40, nos três harnesses.

## Decisões
- **Tarefa pequena mostra o plano curto antes.** Nas vias sem spec e correção, a `k-task` apresenta o plano curto
  e espera o ok antes do código. Decisão humana, 2026-12-21. Alternativa rejeitada: rodar direto, sem parada,
  como edição dentro do escopo aprovado.
- **A entrada é o chat; o quadro é opcional.** A tarefa começa pela conversa. A ferramenta de gestão do time é o
  Linear, e o fluxo funciona sem ela: quando há issue, ela é referência, nunca pré-requisito. Jira fica fora do escopo.
  Decisão humana, 2026-12-21. Alternativa rejeitada: card no quadro como entrada obrigatória, como no ai-squad.
- **Uma parada, na `k-discover`; `k-task` autônoma.** Por quê: o custo do fluxo antigo vinha do contexto da sessão
  principal (~106 de ~140 mi de cache read na corrida `novo2`), e a passagem por arquivo permite a `k-task` começar
  com contexto limpo. Alternativa rejeitada: parada dentro da `k-task`, como no fluxo antigo. Aprovado pela pessoa,
  2026-12-21.
- **Três vias em vez de cinco.** Ajuste pontual e editar/delta somem como vias: o que não é sem spec nem correção
  passa pela `k-discover`. Aprovado pela pessoa, 2026-12-21.
- **a pasta `in-progress/` é o registro da aprovação.** Aprovado pela pessoa com o "pode desenvolver", 2026-12-21. A `k-discover` faz o `git mv` só depois
  do ok, e a `k-task` só aceita spec ali. Por quê: dá um marcador em disco que sobrevive à troca de sessão, sem
  campo novo na spec. Alternativa: linha "Aprovada em <data>" na própria spec.
- **A `k-retro` fica, com o catálogo, fora da `k-task`.** Skill separada que a pessoa chama no fim da sessão;
  consulta o `catalog.json` antes das fontes externas. Não roda dentro da tarefa, então não pesa nela. Decisão
  humana, 2026-12-21. Alternativa rejeitada: tirar a `k-retro` e ficar só com o "Atrito do toolkit".
- **a entrega da `k-task` tem "Atrito do toolkit"** Aprovado pela pessoa com o "pode desenvolver", 2026-12-21., uma a três linhas sobre o que atrapalhou
  ou faltou. É a entrada natural da `k-retro`, que começa pelo atrito da sessão.
- **Sugestão de skills do catálogo no fluxo da tarefa, aprovada na parada que existe.** Na via spec, a
  `k-discover` põe a lista na spec e ela é aprovada na parada única; nas vias sem spec e correção, a lista entra no
  plano curto da `k-task`. Nos dois casos, a `k-task` instala o que foi aprovado e não sugere mais nada depois.
  Decisões humanas, 2026-12-21. Alternativas rejeitadas: catálogo só na `k-retro`; a `k-task` instalar sozinha,
  na via spec, as skills cuja stack bate com o repositório.
- **a sugestão lê só os itens sugeríveis do catálogo** Aprovado pela pessoa com o "pode desenvolver", 2026-12-21., os de estado `stack` e `opcional`
  (17 de 70 no catálogo antigo), com id e uma linha de "quando usar", e não o `catalog.json` inteiro. Por quê: o
  arquivo tem ~48 KB (~12 mil tokens, estimativa), a maior parte procedência e adaptação, que a sugestão não usa e
  que seria relida a cada chamada. A `k-retro` continua lendo o catálogo inteiro.
- **Limites dos papéis.** `test-author` uma vez por fatia; `acceptance-verifier` uma vez no fim, até 2 rodadas,
  relatório curto. Aprovado pela pessoa, 2026-12-21, com o fluxo.

## Fora de escopo / questões em aberto
- As regras de desenvolvimento e de teste que a `k-task` segue: specs de desenvolvimento, testes unitários e E2E.
- O que vai no corpo do PR quando a pessoa pede um: spec de PR.
- Como o harness chama e espera cada papel nos três harnesses: spec de estrutura.
- Skills de stack (Go, React, Postgres) no pacote mínimo: não decidido.

## Plano de build
Implementada junto com as outras 9 specs do toolkit mínimo; fatias, definição de pronto e andamento em
[`k-toolkit-estrutura.md` › Plano de build](../arquitetura/k-toolkit-estrutura.md#plano-de-build).
