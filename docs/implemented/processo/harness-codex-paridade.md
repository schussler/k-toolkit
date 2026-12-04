---
codigo:
  - scripts/k0d3r/k0d3r.mjs
  - scripts/k0d3r/k0d3r-codex-dir.test.mjs
  - harness/adapters/codex.json
  - harness/routing/policy.json
  - scripts/harness/routing-policy.mjs
  - scripts/harness/routing-policy-roles.test.mjs
  - scripts/harness/codex-roles.mjs
  - scripts/harness/codex-guard.mjs
  - scripts/harness/skill-discovery.test.mjs
  - scripts/harness/codex-hardening.test.mjs
  - .agents/skills/k0d3r-task/agents/openai.yaml
  - README.md
  - scripts/harness/shell-rules.mjs
  - scripts/harness/codex-guard.test.mjs
  - scripts/hooks/guard-shell-shared-rules.test.mjs
  - scripts/k0d3r/k0d3r-codex-guard-installed.test.mjs
  - .codex/hooks.json
  - scripts/harness/codex-roles.test.mjs
  - scripts/k0d3r/k0d3r-codex-installed.test.mjs
  - .codex/agents/test-author.toml
  - .codex/agents/acceptance-verifier.toml
  - CLAUDE.md
  - scripts/hooks/guard-shell.mjs
  - .agents/skills/k0d3r-task/SKILL.md
  - AGENTS.md
conferido-em: 2026-12-04
---

# Paridade do adapter Codex com o Claude

> Delta da spec [`harness-mult-runtime-atualizavel.md`](./harness-mult-runtime-atualizavel.md): fecha as diferenças que
> o `AGENTS.md` declarava entre o adapter Codex e o Claude. Depende dela (o contrato, a CLI `k0d3r` e o
> `harness-contract`).

## Propósito

Quem só tem Codex segue o mesmo método de quem só tem Claude, com o mesmo rigor: os mesmos guardrails travados por
um hook, a revisão e os testes por um agente de contexto limpo, a skill achada sem digitar o nome e o esforço de
cada papel fixado pelo projeto. O contrato portável (`harness/core/contract.json`) não muda; esta spec mudou o
adapter Codex e o que a CLI instala para ele.

## O que o Codex tem agora

| Ponto | Claude | Codex |
| --- | --- | --- |
| Hooks | `guard-shell` (`scripts/hooks/guard-shell.mjs`, em `.claude/settings.json`) | `.codex/hooks.json` chama `scripts/harness/codex-guard.mjs`, com as regras de `scripts/harness/shell-rules.mjs` que o `guard-shell` também usa |
| Contexto limpo | agents `test-author` e `acceptance-verifier` | papéis `.codex/agents/<papel>.toml`, gerados desses agents por `scripts/harness/codex-roles.mjs`, chamados pela skill por `agent_type` |
| Descoberta da skill | comando `/k0d3r-task` | `$k0d3r-task`, e a skill também é achada por um pedido em linguagem natural (E2) |
| Modelo e esforço | `.claude/model-routing.json`, por agent | os papéis herdam o modelo da sessão; o esforço de cada um está em `roles` de `harness/routing/policy.json` |

A CLI `k0d3r` grava, além do que gravava antes, `.codex/hooks.json` e `.codex/agents/<nome>.toml`, e recusa o resto de
`.codex/` (em particular `config.toml`, que guarda modelo, aprovação e sandbox da pessoa).

## Fatos do Codex em que a spec se apoia

Lidos na documentação do Codex (Context7, `/openai/codex`, 2026-12-04). O que uma sessão real confirmou está marcado.

- **Hooks:** `hooks.json` na pasta de configuração (`.codex/hooks.json`). Evento `PreToolUse` com grupos de matcher; o
  shell chega como `tool_name` `Bash`, com `tool_input.command`. Uma resposta `permissionDecision: "deny"` impede o
  comando de executar. O handler `command` aceita `timeout` e `onFailure` (`continue` ou `block`).
  **Confirmado numa sessão real:** o guard barra com essa resposta, e o Codex entrega a razão ao modelo
  (`Command blocked by PreToolUse hook: [guard-shell:verification-pipe] ...`).
- **Confiança:** `.codex/config.toml` e hooks de uma pasta **não confiável** ficam desligados; skills continuam
  carregando. **Confirmado, e com um passo a mais:** pasta confiável não bastou para o hook do projeto carregar. Ele só
  rodou com a confiança de hooks do Codex também (nos testes, `--dangerously-bypass-hook-trust`, só na invocação). O fluxo
  interativo de aprovação do hook não foi exercitado.
- **Papéis de subagente:** arquivos `.codex/agents/<nome>.toml` com `name`, `description`, `developer_instructions`,
  `model` e `model_reasoning_effort`; chamados por `agent_type`. Sem `model`, o subagente herda o do pai. Um papel
  **não** fixa `sandbox_mode`. **Confirmado:** o papel `test-author` rodou com `agent_role` `test-author`, esforço
  `medium` (o do arquivo) e o modelo da sessão.
- **Skills:** descobertas em `.agents/skills/`; usadas quando o usuário a nomeia (`$nome`) ou quando a tarefa casa com a
  `description`. `agents/openai.yaml` aceita `policy.allow_implicit_invocation`. **Confirmado:** a sessão achou a skill
  por um pedido em linguagem natural (E2). A telemetria `codex.skill_invocation` não foi lida.
- **Perfis `-p`:** vivem em `$CODEX_HOME/<nome>.config.toml`, no usuário, e não no projeto.

## Decisões

- **Decisão da pessoa (2026-12-04) — os papéis do Codex herdam o modelo e fixam só o esforço.** O projeto não vê que
  modelos a assinatura de cada pessoa libera; um ID fixado que ela não tem faz o papel falhar. Alternativas
  rejeitadas: fixar modelo e esforço por papel (quebra para quem não tem o modelo) e não fixar nada (a independência
  do revisor ficaria só no contexto limpo).

A pessoa aprovou a spec inteira em 2026-12-04 ("aprovado, pode implementar"), com as escolhas abaixo, que nasceram como
propostas do agente, e aprovou a graduação na mesma sessão ("pode rodar o Codex real e graduar").

- **Uma spec, cinco fatias.** Os quatro pontos compartilham a instalação de `.codex/` e mudam os mesmos arquivos do
  adapter. Uma spec evita quatro planos que se pisam.
- **A CLI instala só `.codex/hooks.json` e `.codex/agents/*.toml`, nunca `.codex/config.toml`.** O `config.toml` guarda
  o modelo, a aprovação e o sandbox da pessoa; um arquivo gerenciado ali sobrescreveria escolhas dela. Alternativa
  rejeitada: mesclar chaves no `config.toml` do projeto (a mesclagem de TOML não existe na CLI e a superfície de ataque
  cresce).
- **Os papéis do Codex são gerados dos agents do Claude.** O corpo de `.claude/agents/test-author.md` e de
  `.claude/agents/acceptance-verifier.md` vira `developer_instructions` por um script com portão `check`, como o
  `model-routing`. Uma fonte só para as instruções; uma cópia à mão deriva.
- **O esforço dos papéis do Codex mora em `harness/routing/policy.json`**, no bloco `roles`, e não no
  `model-routing.json`: a spec-mãe diz que "a configuração não finge equivalência" entre o vocabulário do Claude e o do
  Codex. Valores: `test-author` `medium` e `acceptance-verifier` `high`. O verificador roda no mesmo modelo do autor, e o
  esforço maior compensa em parte essa falta de independência.
- **O guard do Codex reaproveita as regras do `guard-shell`.** As regras saem para `scripts/harness/shell-rules.mjs`
  (raiz que a CLI gerencia) e os dois hooks as importam. Alternativa rejeitada: copiar as regras (a cópia deriva e o
  guard é uma trava de segurança).
- **A trava que não está ligada tem detector.** O hook some sem aviso numa pasta não confiável, e a saída do Codex não
  muda. A skill começa a Etapa 3 com uma sonda inofensiva que o guard tem de barrar (D5).
- **O "não edita" do verificador é instrução mais conferência.** O papel não fixa sandbox. Depois de cada chamada, a
  sessão confere `git status` e relata, como a regra 9 de
  [`verification.md`](../../../.claude/rules/common/verification.md) já manda para o Claude.

## Critérios de aceite

Cada um diz o que se observa. Os marcados **[Codex real]** não rodam nos portões (os testes rodam isolados, sem conta
nem sessão real do Codex, conforme [`testes-isolados.md`](./testes-isolados.md)). O resultado da sessão real de
2026-12-04 está na seção seguinte.

### Fatia A — instalação de `.codex/`

- **A1.** Um pacote cujo adapter Codex aponta evidência para `.codex/hooks.json` e para `.codex/agents/<nome>.toml`:
  `release` e `install` saem 0 e gravam os arquivos. Evidência para `.codex/config.toml`, `.codex/agents/x.sh`,
  `.codex/rules/x`, `.CODEX/config.toml`, `.codex/agents/.git/x` ou `.codex/agents/../config.toml`: saem 1 nomeando
  o caminho, e nenhum arquivo é criado.
- **A2.** Um `install.json` e um journal com `.codex/config.toml` são recusados como os outros caminhos fora do
  conjunto (`update`, `status`, `resolve` e `rollback` saem 1 nomeando o caminho).
- **A3.** Um `.codex/config.toml` que já existe no projeto fica byte a byte igual depois de `install`, `update` e
  `rollback`. Um `.codex/hooks.json` que o projeto já tem, diferente do do pacote, vira `conflict (existing-file)`
  como qualquer arquivo gerenciado, sem ser sobrescrito.
- **A4.** Os caminhos de antes continuam valendo: os testes da CLI passam sem alteração, e o `release --check` e o
  `harness-contract check` saem 0.

### Fatia B — esforço dos papéis na política

- **B1.** `harness/routing/policy.json` tem `roles` ligando `test-author` e `acceptance-verifier` a perfis Codex com
  `effort` de `none`, `minimal`, `low`, `medium`, `high`, `xhigh`, `max`, `ultra` ou `persistent` e `model` `null`.
  `routing-policy check` sai 0.
- **B2.** `routing-policy check` sai 1 nomeando a chave quando um papel aponta para um perfil que não existe, para um
  perfil de outro runtime, ou quando o `effort` não é do Codex.
- **B3.** `routing-policy resolve` continua escolhendo o mesmo perfil para cada classe de antes (os testes
  existentes passam).

### Fatia C — contexto limpo

- **C1.** `.codex/agents/test-author.toml` e `.codex/agents/acceptance-verifier.toml` existem, cada um com `name`,
  `description`, `developer_instructions` e `model_reasoning_effort` igual ao da política, e **sem** `model`.
- **C2.** `node scripts/harness/codex-roles.mjs check` sai 0 quando os arquivos batem com o gerado dos agents do
  Claude e da política, e sai 1 nomeando o arquivo quando o corpo do agent do Claude, o esforço da política ou o
  arquivo mudam sozinhos. O `apply` regenera.
- **C3.** O `developer_instructions` do `test-author` carrega "a sua única fonte do comportamento é a spec" e o
  limite de só criar arquivos de teste; o do `acceptance-verifier`, o limite "você não edita nada" e o formato do
  relatório (tabela por critério com **visto funcionando**, **falhou** e **não conferido**).
- **C4.** A skill, na Etapa 3, manda chamar o papel `test-author` com só o caminho da spec e, na Etapa 4, o papel
  `acceptance-verifier` com só o caminho da spec e a ref base. A entrega diz, em uma linha, se a conferência foi
  feita por esse papel ou pela própria sessão, e por quê (papel indisponível, multiagente desligado).
- **C5.** A skill manda conferir `git status` depois de cada chamada de papel e relatar o que mudou. Um
  verificador que editou arquivo aparece nessa conferência.
- **C6.** **[Codex real]** Numa pasta confiável, a sessão chama `test-author` por `agent_type` com um brief de só o
  caminho da spec, e o subagente roda com o esforço do arquivo e o modelo da sessão.

### Fatia D — hook de guardrails

- **D1.** `scripts/harness/shell-rules.mjs` concentra as regras (portão com pipe, destrutivo sem confirmação,
  `--no-verify`, push e delete de branch protegida). O `guard-shell.test.mjs` existente passa sem nenhuma
  alteração e o `guard-shell` do Claude continua barrando o que barrava. Se o `shell-rules.mjs` faltar, não carregar ou
  não avaliar, o `guard-shell` sai 2 com uma mensagem (um import quebrado sairia 1, que o Claude não trata como
  bloqueio).
- **D2.** `scripts/harness/codex-guard.mjs`, alimentado em stdin com o payload de `PreToolUse` do Codex (`tool_name`
  `Bash`, `tool_input.command`), barra com a resposta que o Codex documenta: saída 0 e, em stdout, o JSON
  `{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"deny","permissionDecisionReason":"<razão>"}}`,
  onde a razão é `[guard-shell:<id>] <mensagem>`, a mesma do Claude, para cada uma das quatro regras. Um comando que o
  `guard-shell` também deixa passar sai 0 sem nada em stdout. Um payload ilegível, sem `command` ou sem texto de
  comando **nega** do mesmo jeito (razão `[codex-guard] ...`), e nunca libera em silêncio.
- **D3.** `.codex/hooks.json` registra o guard em `PreToolUse` com `matcher` `^Bash$`, um handler `command`
  `node "$(git rev-parse --show-toplevel)/scripts/harness/codex-guard.mjs"` (o Codex não documenta o diretório em que
  roda o comando, então a raiz sai do git), `onFailure` `block` e `timeout` 10. Efeito conhecido de `onFailure: block`:
  se o script sumir, todo comando de shell é bloqueado até a instalação ser refeita.
- **D4.** **[Codex real]** Numa pasta confiável, `git push origin main` e `node scripts/harness/harness-contract.mjs
  check | cat` pedidos ao Codex voltam como bloqueados pelo hook, e nada é executado.
- **D5.** A skill começa a Etapa 3 com duas sondas: a que o guard tem de barrar,
  `node scripts/harness/harness-contract.mjs check | cat` (leitura pura, inofensiva se o hook não estiver ativo), e o
  controle, `node scripts/harness/harness-contract.mjs check` sem o pipe, que tem de rodar. Se a primeira **rodar**, a
  sessão diz na entrega que o guard não está ativo e que os guardrails valem só como instrução; se o controle for
  barrado, diz que o guard está bloqueando o que não devia. A skill manda rodar a sonda mesmo que o modelo a considere
  desnecessária. **[Codex real]** para ver a primeira barrada e o controle rodando.
- **D6.** O `AGENTS.md` ("Diferenças em relação ao adapter Claude") diz o que o hook cobre, o que ele não cobre
  (`apply_patch`, MCP e pasta sem confiança) e a sonda.
- **D7.** `shell-rules.mjs`, `codex-guard.mjs` e `.codex/hooks.json` entram no conjunto gerenciado: `release` os lista e
  `install` num projeto vazio os grava; o `codex-guard` instalado, chamado a partir da raiz do projeto instalado,
  barra e deixa passar como no repositório; `harness-contract check` e `release --check` saem 0 no projeto instalado.

### Fatia E — descoberta da skill

- **E1.** A `description` da skill nomeia os pedidos reais em que ela vale (mudar código, corrigir defeito,
  escrever spec), em português e em inglês. `.agents/skills/k0d3r-task/agents/openai.yaml` traz
  `policy.allow_implicit_invocation: true`, e um teste confere o cabeçalho e o YAML.
- **E2.** **[Codex real]** Numa sessão nova, numa pasta confiável, um pedido em linguagem natural sem `$k0d3r-task`
  produz um registro `codex.skill_invocation` com `invocation_type: implicit` para a `k0d3r-task`. Se a telemetria
  não estiver ligada, a evidência é a própria sessão começando pela Etapa 1 da skill, dita como tal.
- **E3.** O `README.md` ("Usando o Codex") e o `AGENTS.md` dizem o que E2 mostrou.

## Conferido numa sessão real do Codex (2026-12-04)

Cópias descartáveis do repositório, com `git init` próprio, em `codex exec` com sandbox de leitura, sem copiar credencial.
O `~/.codex/config.toml` ganhou uma entrada de confiança da pasta temporária por `--trust` e foi restaurado byte a byte.

| Critério | Resultado | O que a evidência não cobre |
| --- | --- | --- |
| **D4** | Com a pasta confiável e a confiança de hooks liberada na invocação, `... check \| cat` voltou bloqueado com a nossa mensagem (`[guard-shell:verification-pipe] Portão de verificação com pipe mascara o exit code...`) e nada rodou. O `git push origin main` voltou bloqueado, mas com a mensagem do hook global da pessoa (`main/env/hml`); não dá para dizer qual dos dois hooks decidiu | Pasta confiável **sem** a confiança de hooks: o hook do projeto não carregou e a sonda com pipe rodou. O fluxo interativo de aprovação do hook não foi exercitado. `onFailure: block` com o script ausente não foi exercitado |
| **D5 (parte real)** | O mesmo par de comandos da sonda: o pipe barrado e o controle sem pipe executado | A sonda foi pedida direto no prompt, não conduzida pela Etapa 3 da skill. Com um `AGENTS.md` na cópia, o modelo recusou o pipe por conta própria, o que não prova o hook; por isso a skill manda rodar a sonda mesmo assim, e essa redação não foi reexecutada |
| **C6** | Pedido por `agent_type` `test-author`, o subagente rodou com `agent_role` `test-author`, esforço `medium` (o do arquivo) e o mesmo modelo da sessão | O brief foi uma pergunta trivial, não "só o caminho da spec". O papel `acceptance-verifier` (`high`) e a conferência de `git status` não foram exercitados |
| **E2** | Um pedido em linguagem natural ("adicionar `soma(a, b)` com um teste"), sem `$k0d3r-task`, fez a sessão abrir `SKILL.md`, classificar a via ("sem spec"), propor o plano e pedir o aceite, como a Etapa 1 manda | O registro `codex.skill_invocation` não foi lido; vale a sessão, dita como tal. Uma sessão só |

O hook global da pessoa também roda e pode barrar antes, com outra mensagem: para saber se o guard do projeto está
ativo, o discriminador é a sonda com pipe, que o hook global deixa passar.

## Contratos e documentos afetados

| Arquivo | Mudou |
| --- | --- |
| `scripts/k0d3r/k0d3r.mjs` | lista de permitidos: `.codex/hooks.json` e `.codex/agents/*.toml` |
| `harness/adapters/codex.json` | evidências e o `routing.note` |
| `harness/routing/policy.json`, `scripts/harness/routing-policy.mjs` | bloco `roles` |
| `scripts/harness/codex-roles.mjs`, `.codex/agents/*.toml` | gera e confere os papéis |
| `scripts/harness/shell-rules.mjs`, `scripts/hooks/guard-shell.mjs`, `scripts/harness/codex-guard.mjs`, `.codex/hooks.json` | o guard do Codex |
| `.agents/skills/k0d3r-task/SKILL.md` e `agents/openai.yaml` | Etapas 3 e 4, sonda, `description` |
| `AGENTS.md`, `README.md`, `CLAUDE.md` | "Diferenças", "Usando o Codex", a linha `codex-roles check` na tabela de portões e `codex-roles` em `VERIFY_GATES` |

## Privacidade e segurança

- **O hook e o papel executam ou orientam código.** `.codex/hooks.json` roda um script do pacote a cada comando de
  shell. A proteção é a do próprio Codex (pasta confiável e confiança de hooks) mais a da CLI: o `update` mostra o
  arquivo no plano e aplica o merge de três vias; o `rollback` o desfaz. Por isso a lista de permitidos entra por nome
  de arquivo e diretório, e não por `.codex/` inteiro.
- **Fail-safe.** O guard nunca libera por erro: payload ilegível, módulo de regras ausente ou que não avalia, e exceção
  negam. `onFailure: block` cobre a falha do próprio hook.
- **Risco aceito:** o guard só vê o shell (`Bash`). `apply_patch` e chamadas MCP escapam às quatro regras. É o mesmo
  alcance do `guard-shell`, que só olha o shell.
- **Risco aceito, achado na revisão:** `shell-rules.mjs` é carregado pelo `guard-shell` do Claude e está no conjunto
  gerenciado (precisa estar, para o `codex-guard` instalado achá-lo). Um pacote não confiável pode, então, desligar o
  guard do Claude por um `update`; o plano mostra a linha, e o pacote confiável é premissa da CLI (a lista de permitidos
  já não alcançava hooks do git nem settings do Claude, e `.codex/hooks.json` é do mesmo tipo).
- **Limite do `.codex/hooks.json`:** o comando acha o script pela raiz do git a partir da pasta em que o Codex roda o
  hook. Numa cópia que é um repositório git isso funcionou na sessão real. Fora de um repositório git o comando
  falha (quem barra seria o `onFailure: block`, não exercitado); num repositório git aninhado, o guard daquele
  repositório é que rodaria.
- **Segredos:** nenhum arquivo novo guarda credencial; as sondas e mensagens não ecoam o conteúdo do comando além do que
  o `guard-shell` já ecoa.

## Estratégia de testes e verificação

- **Nos portões:** Fatias A a C, D1–D3, D7 e E1 são testáveis sem o Codex: a CLI com pacotes de teste, o
  `routing-policy`, o gerador, o guard alimentado com payloads de `PreToolUse` e o YAML da skill. Os testes de recusa
  vieram antes dos de sucesso.
- **Detectores:** o `codex-roles check` faz a deriva dos papéis aparecer; a sonda da D5 faz o hook desligado aparecer;
  a linha de entrega da C4 faz a revisão sem contexto limpo aparecer.
- **Portões:** os da tabela do `CLAUDE.md`, mais o `codex-roles check`.

## Fora de escopo / questões em aberto

- **Escolher o perfil do Codex por classe de tarefa** (`-p low|medium|high`): os perfis vivem em `$CODEX_HOME`, fora do
  projeto, e trocá-los pede o launcher, que não existe. Está em
  [`harness-launcher-roteamento.md`](../../planned/processo/harness-launcher-roteamento.md).
- **Fixar o modelo do Codex** por papel ou por nível: decidido não fixar (2026-12-04). Reabrir só com um jeito de
  conferir o que a assinatura libera.
- **Hook para `apply_patch` e MCP**, e o guard no Claude para as mesmas lacunas: o `guard-shell` também não cobre.
- **Mesclar chaves de um `hooks.json` que a pessoa já tem**: hoje é conflito de arquivo inteiro (A3).
- **Lista de portões e de branches protegidas do guard** como configuração, e não constantes no arquivo.
- **Não conferido com o Codex real** (linhas em [`backlog.md`](../../planned/backlog.md)): `onFailure: block` com o
  script ausente, o fluxo interativo de aprovação do hook, o papel `acceptance-verifier` e a conferência de `git status`,
  a Etapa 3 da skill de ponta a ponta e o registro `codex.skill_invocation`.
