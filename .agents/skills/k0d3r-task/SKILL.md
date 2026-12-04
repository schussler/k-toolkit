---
name: k0d3r-task
description: Conduz uma tarefa de código neste repositório docs-first, da investigação à entrega (mudar código, corrigir um defeito, escrever uma spec), com os cinco papéis do harness k0d3r, as paradas de aprovação humana e os gates do CLAUDE.md. Use para qualquer mudança de código ou de spec. In English, use it to change code, fix a bug or write a spec in this repository.
---

# k0d3r-task (adapter Codex)

Ciclo comum do harness `k0d3r` para o Codex. Leia antes o [`AGENTS.md`](../../../AGENTS.md) (papéis, artefatos,
paradas e guardrails) e o `CLAUDE.md` (docs-first e tabela **Portões de verificação**). O contrato portável é
`harness/core/contract.json`. Esta sessão executa todas as etapas; não chame outro CLI nem outra sessão.

## Entrada

Peça ao usuário o **objetivo**; sem ele, peça e pare. O **fluxo desejado** e os **critérios de aceite** são
opcionais: se faltarem, o que mudaria a forma de construir vira pergunta, uma por vez, e o resto vira proposta sua,
marcada como **Proposta (agente)**.

## Etapa 1 — Triagem & PM (somente leitura)

Leia o `CLAUDE.md`, os docs ligados e o código dos caminhos afetados. Não presuma regra de negócio. Registre a
**classificação**: cliente, repositório e stack; o impacto `low`, `medium` ou `high`; os fatos; as dúvidas; os
critérios de aceite. Ponha a tarefa na via do `CLAUDE.md` (sem spec, correção, ajuste pontual, editar a spec,
delta ou spec nova). Entreviste só o que o repositório não responde.

## Etapa 2 — Plano Técnico (e parada de aceite)

Escreva a spec em `docs/planned/<área>/` a partir do `docs/implemented/processo/feature-spec-template.md`, ou
use a via sem spec com o plano curto. O **plano** traz arquivos e contratos afetados, os gates reais da tabela do
`CLAUDE.md`, os riscos de dados, infra e deploy, a recuperação e critérios de aceite verificáveis. Depois **pare e
aguarde o aceite humano explícito**, em qualquer impacto: todo plano espera o aceite antes da implementação, e o
impacto muda só a profundidade do plano.

## Etapa 3 — Builder / Dev

Só depois do aceite. Antes de tudo, as duas sondas do guard de shell (`.codex/hooks.json`). Rode
`node scripts/harness/harness-contract.mjs check | cat`, que o guard tem de barrar (leitura pura, inofensiva se o hook
não estiver ativo), e o controle, `node scripts/harness/harness-contract.mjs check` sem o pipe, que tem de rodar. Rode a
sonda mesmo que o pipe lhe pareça desnecessário: ela existe para ser barrada, e quem a recusa por conta própria não
mostra se o guard está ativo (diga isso e trate o guard como não confirmado). Se a primeira **rodar**,
o guard não está ativo (pasta não confiável, hook sem aprovação ou ausente): diga na entrega que os guardrails valem só como instrução. Se o controle for barrado, o guard está bloqueando o que não devia: diga isso na entrega e
pare para a pessoa olhar o `.codex/hooks.json`. Confirme cliente, repositório e a branch isolada (`feat/`, `fix/`, `chore/` ou `bot/`),
nunca a `main`, e o estado inicial. Escreva os testes da spec antes do código chamando o papel `test-author`
(`agent_type`, arquivo `.codex/agents/test-author.toml`) com um brief de só o caminho da spec e, havendo várias
fatias, o nome da fatia; sem o seu plano nem o resultado que você espera. Depois da chamada, confira `git status` e
relate o que mudou: o papel só cria arquivos de teste. Implemente só o escopo aprovado. Enquanto itera, rode os gates "na
iteração"; antes do commit, todos, sem mascarar o exit code. Se o comportamento, o contrato ou o escopo
aprovados tiverem de mudar, atualize a spec, pare e pergunte só sobre a parte afetada.

**Limite:** no máximo três ciclos completos de diagnóstico, ajuste e validação. Falhou o terceiro, pare e reporte
o erro com a evidência; não faça um quarto.

## Etapa 4 — Reviewer / QA (contexto limpo, só leitura)

Com os gates verdes, confira o **diff** contra a ref base, o plano, cada critério de aceite e a segurança. Chame o
papel `acceptance-verifier` (`agent_type`, arquivo `.codex/agents/acceptance-verifier.toml`) com um brief de
só o caminho da spec e a ref base, sem o seu resumo do trabalho. Depois da chamada, confira `git status` e relate o que
mudou: um verificador que editou arquivo aparece aí, e o papel não fixa sandbox. O **veredito de revisão**
dá um veredito por critério (visto funcionando, falhou ou não conferido) e os achados.
O Reviewer não altera código nem faz merge. Corrija o que falhou, rode os gates de novo e confira outra vez.

## Etapa 5 — Entrega

O **relatório de entrega** começa pelo resultado: o que funciona e o que não ficou pronto. Depois, os gates rodados
com o exit code de cada um, o que você decidiu sozinho, a reconciliação dos docs (`node scripts/docs-check/docs-check.mjs diff`
e `links`) e as pendências. Diga em uma linha se a revisão e os testes foram feitos pelos papéis `acceptance-verifier` e
`test-author` ou pela própria sessão, e por quê: papel indisponível ou multiagente desligado. Uma revisão feita pela
própria sessão não é de contexto limpo, e a entrega diz isso. Commit e push só na branch da tarefa; PR só se o usuário pedir aquele PR; graduar a spec
só com aprovação explícita na sessão.

## Ops & Monitoramento (sob demanda)

Quando a tarefa for investigar um sinal operacional, atue só em leitura e devolva os **achados operacionais**
(sinais, evidência, ações propostas). Qualquer ação em produção, deploy ou mudança de credenciais espera a aprovação
explícita do usuário, ação por ação.
