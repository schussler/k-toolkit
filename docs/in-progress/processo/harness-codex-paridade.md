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

> Delta da spec [`harness-mult-runtime-atualizavel.md`](../../implemented/processo/harness-mult-runtime-atualizavel.md):
> fecha as diferenças que o `AGENTS.md` declara entre o adapter Codex e o Claude. Depende da entrega daquela spec
> (o contrato, a CLI `k0d3r` e o `harness-contract`).

## Propósito

Quem só tem Codex segue o mesmo método de quem só tem Claude, com o mesmo rigor: os mesmos guardrails travados por
um hook, a revisão e os testes por um agente de contexto limpo, a skill achada sem digitar o nome e o esforço de
cada papel fixado pelo projeto. O contrato portável (`harness/core/contract.json`) não muda; esta spec muda o
adapter Codex e o que a CLI instala para ele.

## Estado atual

Evidência lida no repositório (pasta `harness/`, `.agents/`, `scripts/` e `AGENTS.md`):

| Ponto | Claude | Codex hoje |
| --- | --- | --- |
| Hooks | `guard-shell` (`scripts/hooks/guard-shell.mjs`, ligado em `.claude/settings.json`) barra push na `main`, `--no-verify`, destrutivo e portão com pipe | `AGENTS.md`, "Diferenças em relação ao adapter Claude": "os guardrails valem como instrução". Nenhum hook |
| Contexto limpo | agents `test-author` e `acceptance-verifier` | a skill diz "preferindo um subagente de contexto limpo" (Etapa 3) e "se a ferramenta permitir um subagente" (Etapa 4); senão a revisão sai da própria sessão, sem aviso |
| Descoberta da skill | comando `/k0d3r-task` | invocação `$k0d3r-task`; a descoberta sem invocação "não foi demonstrada" (`README.md`, "Usando o Codex") |
| Modelo e esforço | `.claude/model-routing.json`, por agent | `harness/routing/policy.json`: `codex-default` com `model` e `effort` `null`; `harness/adapters/codex.json` diz que "valem os da configuração do usuário" |

A CLI `k0d3r` só grava `AGENTS.md`, `CLAUDE.md` (seção), `harness/`, `scripts/harness/`, `.claude/commands/`,
`.claude/rules/` e `.agents/skills/k0d3r-task/` (lista de permitidos da Fatia A das correções). Nada de `.codex/`.

## Fatos do Codex em que a spec se apoia

Lidos na documentação e no código do Codex (Context7, `/openai/codex`, 2026-12-04); **não testados neste
repositório**. A primeira etapa de cada fatia confere o que ela usa contra o Codex instalado, e a diferença vira
desvio anotado.

- **Hooks:** `hooks.json` na pasta de configuração (`.codex/hooks.json`) ou a chave `hooks` do `config.toml`. Evento
  `PreToolUse` com grupos de matcher; o shell chega como `tool_name` `Bash`, com `tool_input.command`. Uma resposta
  `permissionDecision: "deny"` impede o comando de executar. O handler `command` aceita `timeout` e
  `onFailure` (`continue` ou `block`). Os esquemas de entrada e saída ficam em `hooks/schema/generated` no código do
  Codex.
- **Confiança:** `.codex/config.toml` e hooks de uma pasta **não confiável** ficam desligados; skills continuam
  carregando.
- **Papéis de subagente:** arquivos `.codex/agents/<nome>.toml` com `name`, `description`,
  `developer_instructions` (obrigatório), `model` e `model_reasoning_effort`. A sessão chama o papel por
  `agent_type`. Sem `model` e sem esforço, o subagente herda os do pai. Um papel **não** fixa `sandbox_mode`.
- **Skills:** descobertas em `.agents/skills/`. O Codex usa a skill quando o usuário a nomeia (`$nome`) ou quando a
  tarefa casa com a `description`; a telemetria registra `codex.skill_invocation` com `invocation_type`
  `explicit` ou `implicit`. `agents/openai.yaml` aceita `policy.allow_implicit_invocation`. O cabeçalho do
  `SKILL.md` só lê `name`, `description` e `metadata.short-description`: não carrega modelo nem esforço.
- **Perfis `-p`:** vivem em `$CODEX_HOME/<nome>.config.toml`, no usuário, e não no projeto.

## Decisões

- **Decisão da pessoa (2026-12-04) — os papéis do Codex herdam o modelo e fixam só o esforço.** O projeto não vê que
  modelos a assinatura de cada pessoa libera; um ID fixado que ela não tem faz o papel falhar. Alternativas
  rejeitadas: fixar modelo e esforço por papel (quebra para quem não tem o modelo) e não fixar nada (a independência
  do revisor ficaria só no contexto limpo).

**Aprovada pela pessoa em 2026-12-04** ("aprovado, pode implementar"): a spec inteira, com as demais escolhas abaixo, que
nasceram como Propostas (agente). A graduação continua pedindo aprovação à parte.

- **Proposta — uma spec, cinco fatias.** Os quatro pontos compartilham a instalação de `.codex/` (Fatia A) e
  mudam os mesmos arquivos do adapter. Uma spec evita quatro planos que se pisam. Cada fatia entra num commit só.
- **Proposta — a CLI instala só `.codex/hooks.json` e `.codex/agents/*.toml`, nunca `.codex/config.toml`.** O
  `config.toml` guarda o modelo, a aprovação e o sandbox da pessoa; um arquivo gerenciado ali sobrescreveria
  escolhas dela. Hooks vão por `hooks.json`; papéis, por arquivos em `agents/`. Alternativa rejeitada: mesclar
  chaves no `config.toml` do projeto (a mesclagem de TOML não existe na CLI e a superfície de ataque cresce).
- **Proposta — os papéis do Codex são gerados dos agents do Claude.** O corpo de `.claude/agents/test-author.md` e
  de `.claude/agents/acceptance-verifier.md` vira `developer_instructions` por um script com portão `check`, como o
  `model-routing`. Uma fonte só para as instruções; uma cópia à mão deriva. Alternativa rejeitada: duas cópias
  mantidas à mão.
- **Proposta — o esforço dos papéis do Codex mora em `harness/routing/policy.json`**, no bloco novo `roles`, e não
  no `model-routing.json`: a spec-mãe diz que "a configuração não finge equivalência" entre o vocabulário do
  Claude e o do Codex. Valores iniciais: `test-author` `medium` e `acceptance-verifier` `high`. O verificador roda
  no mesmo modelo do autor, e o esforço maior compensa em parte essa falta de independência.
- **Proposta — o guard do Codex reaproveita as regras do `guard-shell`.** As regras saem para
  `scripts/harness/shell-rules.mjs` (raiz que a CLI gerencia) e os dois hooks as importam. `guard-shell.mjs` fica
  fino e o `guard-shell.test.mjs` existente é o teste de que nada mudou. Alternativa rejeitada: copiar as regras
  (a cópia deriva e o guard é uma trava de segurança).
- **Proposta — a trava que não está ligada tem detector.** O hook some sem aviso numa pasta não confiável, e a
  saída do Codex não muda. A skill começa a Etapa 3 com uma sonda inofensiva que o guard tem de barrar (Fatia D).
- **Proposta — o "não edita" do verificador é instrução mais conferência.** O papel não fixa sandbox. Depois de
  cada chamada, a sessão confere `git status` e relata, como a regra 9 de
  [`verification.md`](../../../.claude/rules/common/verification.md) já manda para o Claude.

## Escopo e fatias

| Fatia | O que entrega | Critérios |
| --- | --- | --- |
| A | A CLI instala `.codex/hooks.json` e `.codex/agents/*.toml` e recusa o resto de `.codex/` | A1–A4 |
| B | A política de roteamento declara o esforço dos papéis do Codex | B1–B3 |
| C | Papéis de contexto limpo no Codex, a skill os chama e diz quando não pôde | C1–C6 |
| D | Hook `PreToolUse` do Codex com as regras do `guard-shell` e detector | D1–D7 |
| E | A skill é achada sem a invocação, ou o doc diz que não é | E1–E3 |

Ordem de construção: A, B, C, D, E (C lê o esforço da B; os arquivos de C e D só são instalados depois da A).

## Critérios de aceite

Cada um diz o que se observa. Os marcados **[Codex real]** não rodam nos portões (os testes rodam isolados, sem conta
nem sessão real do Codex, conforme [`testes-isolados.md`](../../implemented/processo/testes-isolados.md)): a
evidência vem de uma sessão real numa pasta confiável, descrita na entrega, e sem `codex` instalado o critério sai
**não conferido**.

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
  feita por esse papel ou pela própria sessão, e por quê (papel indisponível, multiagente desligado). O texto antigo
  "se a ferramenta permitir" sai.
- **C5.** A skill manda conferir `git status` depois de cada chamada de papel e relatar o que mudou. Um
  verificador que editou arquivo aparece nessa conferência.
- **C6.** **[Codex real]** Numa pasta confiável, a sessão chama `test-author` por `agent_type` com um brief de só o
  caminho da spec, e o subagente roda com o esforço do arquivo e o modelo da sessão.

### Fatia D — hook de guardrails

- **D1.** `scripts/harness/shell-rules.mjs` concentra as regras (portão com pipe, destrutivo sem confirmação,
  `--no-verify`, push e delete de branch protegida). O `guard-shell.test.mjs` existente passa sem nenhuma
  alteração e o `guard-shell` do Claude continua barrando o que barrava. Se o `shell-rules.mjs` faltar ou não carregar, o
  `guard-shell` sai 2 com uma mensagem (um import quebrado sairia 1, que o Claude não trata como bloqueio).
- **D2.** `scripts/harness/codex-guard.mjs`, alimentado em stdin com o payload de `PreToolUse` do Codex (`tool_name`
  `Bash`, `tool_input.command`), barra com a resposta que o Codex documenta: saída 0 e, em stdout, o JSON
  `{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"deny","permissionDecisionReason":"<razão>"}}`,
  onde a razão é `[guard-shell:<id>] <mensagem>`, a mesma do Claude, para cada uma das quatro regras. Um comando que o
  `guard-shell` também deixa passar sai 0 sem nada em stdout. Um payload ilegível, sem `command` ou sem texto de
  comando **nega** do mesmo jeito (razão `[codex-guard] ...`), e nunca libera em silêncio.
- **D3.** `.codex/hooks.json` registra o guard em `PreToolUse` com `matcher` `^Bash$`, um handler `command`
  `node "$(git rev-parse --show-toplevel)/scripts/harness/codex-guard.mjs"` (o Codex não documenta o diretório em que
  roda o comando, então a raiz sai do git), `onFailure` `block` e `timeout` 10. O formato bate com o esquema gerado do
  Codex (`pre-tool-use.command.input` e `.output`); o desvio, se houver, vai anotado na spec. Efeito conhecido de
  `onFailure: block`: se o script sumir, todo comando de shell é bloqueado até a instalação ser refeita.
- **D4.** **[Codex real]** Numa pasta confiável, `git push origin main` e `node scripts/harness/harness-contract.mjs
  check | cat` pedidos ao Codex voltam como bloqueados pelo hook, e nada é executado.
- **D5.** A skill começa a Etapa 3 com duas sondas: a que o guard tem de barrar,
  `node scripts/harness/harness-contract.mjs check | cat` (leitura pura, inofensiva se o hook não estiver ativo), e o
  controle, `node scripts/harness/harness-contract.mjs check` sem o pipe, que tem de rodar. Se a primeira **rodar**, a
  sessão diz na entrega que o guard não está ativo (pasta não confiável ou hook ausente) e que os guardrails valem só
  como instrução; se o controle for barrado, diz que o guard está bloqueando o que não devia. **[Codex real]** para
  ver a primeira barrada e o controle rodando.
- **D6.** O `AGENTS.md` ("Diferenças em relação ao adapter Claude") deixa de dizer que o Codex "não os carrega" e
  diz o que o hook cobre, o que ele não cobre (`apply_patch`, MCP e pasta não confiável) e a sonda.
- **D7.** `shell-rules.mjs`, `codex-guard.mjs` e `.codex/hooks.json` entram no conjunto gerenciado: `release` os lista e
  `install` num projeto vazio os grava; o `codex-guard` instalado, chamado a partir da raiz do projeto instalado,
  barra e deixa passar como no repositório; `harness-contract check` e `release --check` saem 0 no projeto instalado.

### Fatia E — descoberta da skill

- **E1.** A `description` da skill nomeia os pedidos reais em que ela vale (mudar código, corrigir defeito,
  escrever spec), em português e em inglês. `.agents/skills/k0d3r-task/agents/openai.yaml` traz
  `policy.allow_implicit_invocation: true`, e um teste confere o cabeçalho e o YAML.
- **E2.** **[Codex real]** Numa sessão nova, numa pasta confiável, um pedido em linguagem natural ("preciso corrigir
  este defeito no código") sem `$k0d3r-task` produz um registro `codex.skill_invocation` com
  `invocation_type: implicit` para a `k0d3r-task`. Se a telemetria não estiver ligada, a evidência é a própria sessão
  começando pela Etapa 1 da skill, dita como tal.
- **E3.** O `README.md` ("Usando o Codex") e o `AGENTS.md` dizem o que E2 mostrou. Sem a evidência, a frase "não foi
  demonstrado" fica, e a spec não afirma o contrário.

## Contratos e documentos afetados

| Arquivo | Muda |
| --- | --- |
| `scripts/k0d3r/k0d3r.mjs` | lista de permitidos: `.codex/hooks.json` e `.codex/agents/*.toml` (Fatia A) |
| `harness/adapters/codex.json` | evidências e o `routing.note` novos |
| `harness/routing/policy.json`, `scripts/harness/routing-policy.mjs` | bloco `roles` (Fatia B) |
| `scripts/harness/codex-roles.mjs` (novo) | gera e confere os papéis (Fatia C) |
| `.codex/agents/*.toml` (novos) | os dois papéis |
| `scripts/harness/shell-rules.mjs` (novo), `scripts/hooks/guard-shell.mjs`, `scripts/harness/codex-guard.mjs` (novo), `.codex/hooks.json` (novo) | Fatia D |
| `.agents/skills/k0d3r-task/SKILL.md` e `agents/openai.yaml` (novo) | Etapas 3 e 4, sonda, `description` |
| `AGENTS.md`, `README.md`, `CLAUDE.md` | "Diferenças", "Usando o Codex", uma linha na tabela de portões (`codex-roles check`) e `codex-roles` em `VERIFY_GATES` do `guard-shell` |
| `harness/release.json` | regenerado a cada fatia |

## Privacidade e segurança

- **O hook e o papel executam ou orientam código.** `.codex/hooks.json` roda um script do pacote a cada comando de
  shell. A proteção é a do próprio Codex (só pasta confiável) mais a da CLI: o `update` mostra o arquivo no plano e
  aplica o merge de três vias; o `rollback` o desfaz. Por isso a lista de permitidos entra por nome de arquivo e
  diretório, e não por `.codex/` inteiro.
- **Fail-safe.** O guard nunca libera por erro: payload ilegível, Node ausente e exceção negam. `onFailure: block`
  cobre a falha do próprio hook.
- **Risco aceito na Proposta:** o guard só vê o shell (`Bash`). `apply_patch` e chamadas MCP escapam às quatro
  regras. É o mesmo alcance do `guard-shell`, que só olha o shell.
- **Risco aceito na Proposta, achado na revisão:** `shell-rules.mjs` é carregado pelo `guard-shell` do Claude e está no
  conjunto gerenciado (precisa estar, para o `codex-guard` instalado achá-lo). Um pacote não confiável pode, então,
  desligar o guard do Claude por um `update`; o plano mostra a linha, e o pacote confiável é premissa da CLI (a lista de
  permitidos já não alcançava hooks do git nem settings do Claude, e `.codex/hooks.json` é do mesmo tipo).
- **Limite conhecido do `.codex/hooks.json`:** o comando acha o script pela raiz do git a partir da pasta em que o Codex roda
  o hook, que o Codex não documenta. Fora de um repositório git o comando falha e quem barra é o `onFailure: block`; num
  repositório git aninhado, o guard daquele repositório é que rodaria. Conferir com o Codex real (D4).
- **Segredos:** nenhum arquivo novo guarda credencial; as sondas e mensagens não ecoam o conteúdo do comando além do
  que o `guard-shell` já ecoa.

## Estratégia de testes e verificação

- **Automática, nos portões:** Fatias A a C e D1–D3 e E1 são testáveis sem o Codex: a CLI com pacotes de teste, o
  `routing-policy`, o gerador, o guard alimentado com payloads de `PreToolUse` e o YAML da skill. Cada fatia nasce
  com testes escritos pelo `test-author` a partir só desta spec, e os de recusa vêm antes dos de sucesso.
- **Detectores (regra 8):** o `codex-roles check` faz a deriva dos papéis aparecer; a sonda da D5 faz o hook
  desligado aparecer; a linha de entrega da C4 faz a revisão sem contexto limpo aparecer.
- **Com o Codex de verdade:** C6, D4, D5 (parte real) e E2. Rodam numa pasta confiável, sem mexer em conta, cursor
  nem janela da pessoa. Sem o `codex` instalado, o `acceptance-verifier` marca **não conferido**, e a graduação diz
  quais critérios ficaram assim.
- **Portões:** os da tabela do `CLAUDE.md`, mais o `codex-roles check` depois da Fatia C.

## Ferramentas do ECC para esta tarefa

Nenhum item novo. O código é Node (ESM, `node:*`) mais JSON e TOML, e o `typescript-reviewer` já foi adotado. Procurei
no `.claude/ecc-sync/catalog.json` (552 itens não adotados) por node, javascript, json, toml, hook, shell, segurança
e teste: nenhum agente, skill ou comando serve melhor do que os que já temos. Regras de linguagem
(`rules/typescript/*`): continuam desmarcadas.

## Fora de escopo / questões em aberto

- **Escolher o perfil do Codex por classe de tarefa** (`-p low|medium|high`): os perfis vivem em `$CODEX_HOME`, fora
  do projeto, e trocá-los pede o launcher, que não existe. Fica na spec de launcher que a graduação da spec-mãe
  abre.
- **Fixar o modelo do Codex** por papel ou por nível: decidido não fixar (2026-12-04). Reabrir só com um jeito de
  conferir o que a assinatura libera.
- **Hook para `apply_patch` e MCP**, e o guard no Claude para as mesmas lacunas: o `guard-shell` também não cobre.
- **Mesclar chaves de um `hooks.json` que a pessoa já tem**: hoje é conflito de arquivo inteiro (A3).
- **Lista de portões e de branches protegidas do guard** como configuração, e não constantes no arquivo.
- **Em aberto:** se o `onFailure: block` e a mensagem de bloqueio do Codex chegam ao usuário de forma legível. A
  Fatia D confere com o Codex real e anota.

## Plano de build

### Escopo e fatias

Uma fatia por commit, com push, na ordem A, B, C, D, E. Em cada uma: o `test-author` (primeiro plano, brief só com o
caminho desta spec e o nome da fatia) escreve os testes que falham; depois o código; depois todos os portões.

| Fatia | Critérios | Arquivos principais | Cuidado conhecido |
| --- | --- | --- | --- |
| A | A1–A4 | `scripts/k0d3r/k0d3r.mjs` (`MANAGED_FILES`/`MANAGED_DIRS`, `deriveSet` por evidência), `harness-contract.mjs` | o critério 13 de `harness-adapters.test.mjs` só aceita evidência do Codex em `AGENTS.md` ou `.agents/skills/`: ampliar o teste e o `harness-contract` de propósito e dizer na entrega |
| B | B1–B3 | `harness/routing/policy.json`, `scripts/harness/routing-policy.mjs` | `roles` só com perfil Codex; `model` `null` |
| C | C1–C6 | `scripts/harness/codex-roles.mjs`, `.codex/agents/*.toml`, a skill | `codex-roles check` num projeto instalado (sem `.claude/agents/`): conferir só o que existe e avisar, como o `routing-policy` |
| D | D1–D7 | `scripts/harness/shell-rules.mjs`, `codex-guard.mjs`, `.codex/hooks.json`, `guard-shell.mjs` | os scripts entram no conjunto gerenciado e são testados a partir de uma árvore instalada; `guard-shell` não pode falhar aberto se o import quebrar (só o exit 2 barra); a sonda D5 precisa de um controle (comando inofensivo que tem de rodar) |
| E | E1–E3 | a skill, `agents/openai.yaml`, `README.md`, `AGENTS.md` | E2 só com Codex real |

### Definição de pronto

Todos os portões do `CLAUDE.md` verdes (mais `codex-roles check` depois da Fatia C), `docs-check diff` e `links` com
exit 0, cada critério conferido por um `acceptance-verifier` de contexto limpo e os critérios **[Codex real]** ou
conferidos numa sessão real (com a autorização da pessoa) ou marcados **não conferido** na entrega.

### Feito vs pendente

- **Fatia A (2026-12-04):** `isManagedPath` aceita `.codex/hooks.json` e `.codex/agents/<nome>.toml` (nome sem ponto inicial, sem subpasta); testes em `scripts/k0d3r/k0d3r-codex-dir.test.mjs` (26; 3 vermelhos antes do código, as recusas passam de primeira por serem guardas de regressão contra abrir `.codex/` inteiro).
- **Fatia B (2026-12-04):** `roles` em `harness/routing/policy.json` (perfis `codex-test-author` `medium` e `codex-acceptance-verifier` `high`, `model` `null`) e `validateRoles` em `routing-policy.mjs`; testes em `scripts/harness/routing-policy-roles.test.mjs` (17). Edição num teste existente, dita na entrega: o `c9` de `routing-policy.test.mjs` exigia `effort` `null` em todo perfil Codex, o que contradiz o B1; agora só os perfis que nenhum papel usa seguem `null`. Caso de borda decidido na implementação, com teste meu provado vermelho contra o código mutado: perfil de papel com `model` fixo é recusado (o papel herda o modelo da sessão).
- **Fatia C (2026-12-04):** `scripts/harness/codex-roles.mjs` (`check`/`apply`, raiz no cwd ou `--root`), `.codex/agents/{test-author,acceptance-verifier}.toml` gerados (o corpo do agent do Claude com uma nota de cabeçalho dizendo que o papel roda no Codex), a skill nas Etapas 3 a 5, evidências do adapter `codex` nos dois `.toml` (e `routing.note`), `codex-roles.mjs` no conjunto gerenciado (`EXTRA_FILES`), linha na tabela de portões e `codex-roles` em `VERIFY_GATES`. Testes: `codex-roles.test.mjs` (28), `k0d3r-codex-installed.test.mjs` (4, meus, provados vermelhos contra mutantes). Desvio anotado: o critério 13 de `harness-adapters.test.mjs` foi ampliado para aceitar `.codex/hooks.json` e `.codex/agents/<nome>.toml`, os dois caminhos que a CLI instala. C6 **[Codex real]** não conferido ainda.
- **Fatia D (2026-12-04):** `scripts/harness/shell-rules.mjs` (regras extraídas do `guard-shell`, que as carrega por `import()` dinâmico e sai 2 se faltarem), `scripts/harness/codex-guard.mjs`, `.codex/hooks.json`, sondas na Etapa 3 da skill, texto do `AGENTS.md`, evidência em `no-main-push` do adapter, os dois scripts no conjunto gerenciado. Testes: `codex-guard.test.mjs` (19), `guard-shell-shared-rules.test.mjs` (4), `k0d3r-codex-guard-installed.test.mjs` (4); o `guard-shell.test.mjs` passa sem alteração. Desvios anotados: a interface do guard (JSON `deny` em stdout, saída 0; payload ruim também nega) e o D3 (matcher `^Bash$`, raiz pelo `git rev-parse`) foram escritos na spec antes dos testes, a partir do esquema do Codex lido no Context7; D7 (instalação) é novo; o controle da sonda, idem. A decisão de `guarda-de-entrada-dos-scripts.md` "sem módulo compartilhado" ficou superada nas regras, e o doc registra isso. **Não conferido:** D4 e a parte real de D5 (sessão real do Codex).
- **Fatia E (2026-12-04):** `description` da skill com os pedidos em português e em inglês, `agents/openai.yaml` com `policy.allow_implicit_invocation: true`, `README.md` ("Usando o Codex") atualizado; o E3 fica no ramo "sem a evidência": a frase "não foi demonstrado" permanece. Testes: `skill-discovery.test.mjs` (6). **Não conferido:** E2 (descoberta implícita numa sessão real do Codex).
- **Revisão (2026-12-04), achados corrigidos:** `codex-guard` e `guard-shell` falham fechado também quando o módulo de regras carrega e não avalia (import dinâmico, exportação conferida, `evaluate` em try/catch); `codex-roles` confere links simbólicos em todo componente do caminho, grava o temporário com `wx`, recusa `description` em bloco YAML, entre aspas ou com caractere de controle, no modo parcial só aceita as quatro chaves do papel e `check` acumula o problema de cada papel; as seis instruções que mandavam ajustar o `guard-shell.mjs` agora apontam o `shell-rules.mjs`. Testes: `codex-hardening.test.mjs` (provados vermelhos contra o código anterior). Falhas antigas do `guard-shell` que o Codex herda foram para o backlog.
- **Pendente:** os critérios **[Codex real]** (C6, D4, D5 parte real, E2), a verificação de contexto limpo, as revisões e a graduação. O critério 13 de `harness-adapters.test.mjs` (evidência do Codex só em `AGENTS.md` ou `.agents/skills/`) é ampliado na fatia que citar `.codex/` no adapter.
