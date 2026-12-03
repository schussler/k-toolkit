---
codigo:
  - harness/core/contract.json
  - harness/adapters/claude.json
  - harness/adapters/codex.json
  - scripts/harness/harness-contract.mjs
  - scripts/harness/harness-contract.test.mjs
  - scripts/harness/routing-policy.mjs
  - scripts/harness/routing-policy.test.mjs
  - harness/adapters/openbot.json
  - harness/openbot/bundle.json
  - harness/openbot/coordinator/SKILL.md
  - harness/routing/policy.json
  - harness/release.json
  - scripts/k0d3r/k0d3r.mjs
  - scripts/k0d3r/merge3.mjs
  - AGENTS.md
  - .agents/skills/k0d3r-task/SKILL.md
conferido-em: 2026-12-03
---

# Harness híbrido e atualizável para Claude, Codex e OpenBot

## Propósito

Permitir que equipes instalem e atualizem o método de trabalho do `k0d3r-template` em um repositório local ou numa fábrica OpenBot, escolhendo o alvo na instalação. O mesmo fluxo de desenvolvimento deve funcionar com Claude Code, Claude Desktop (modo Code), Codex e os bots persistentes do OpenBot, com os mesmos papéis, critérios, portões e aprovações, embora cada runtime use seus próprios arquivos e recursos.

O harness é um produto versionado, separado do código do projeto que o instala. Ele não compartilha histórico ou contexto entre sessões locais nem entre provedores por padrão.

## Base observada no template

- O fluxo atual está centrado no comando [`/k0d3r-task`](../../../.claude/commands/k0d3r-task.md), com agentes, regras, skills e hooks em `.claude/`.
- O roteamento atual é Claude-específico: [`roteamento-de-modelos.md`](../../implemented/processo/roteamento-de-modelos.md) descreve `.claude/model-routing.json` e `scripts/model-routing/model-routing.mjs`.
- O método docs-first e os pontos de aprovação estão registrados em [`tarefa-autonoma.md`](../../implemented/processo/tarefa-autonoma.md) e em [`CLAUDE.md`](../../../CLAUDE.md).
- A auditoria do clone não encontrou um launcher comum, um adapter Codex (`AGENTS.md`/skills Codex) ou provisionador de bots OpenBot. Esses componentes fazem parte desta proposta, ainda não do template.

## Usuários e resultados

- **Pessoa desenvolvedora:** inicia uma tarefa pelo ponto de entrada do harness, escolhe ou configura o alvo e recebe um resultado com evidências e próximos passos claros.
- **Mantenedor do template:** publica uma versão do harness e corrige instruções, roteamento e adapters sem exigir cópia manual arquivo a arquivo em cada projeto.
- **Instalação local:** disponibiliza o fluxo no repositório para Claude Code, Claude Desktop Code e Codex. A sessão atual executa as etapas e não chama outra sessão local ou outro CLI para compartilhar contexto.
- **Instalação OpenBot:** provisiona os bots persistentes correspondentes aos papéis da fábrica e os atualiza por versão, preservando configurações locais não gerenciadas pelo pacote.

## Conceitos

- **Core do harness:** contratos portáveis para etapas, papéis, artefatos, aprovações, critérios de aceite, limites de tentativas e gates.
- **Adapter de runtime:** instruções e integrações específicas para Claude Code/Claude Desktop, Codex ou OpenBot. Um adapter não muda os contratos do core.
- **Launcher (`k0d3r`):** CLI que instala/atualiza o harness e, quando inicia uma tarefa, resolve o runtime antes de abrir uma sessão. Uma sessão já aberta não pode ser transferida para outro runtime.
- **Manifesto de instalação:** registra versão do pacote, alvo (`local` ou `openbot`), adapters instalados, arquivos gerenciados, checksums/base para upgrades e identidade dos bots provisionados quando aplicável.
- **Overlay local:** customizações do projeto ou do usuário guardadas fora dos arquivos gerenciados pelo pacote.

## Papéis e fluxo comum

O método mantém os cinco papéis organizacionais, sem exigir que toda plataforma tenha cinco processos ou subagentes nativos:

1. **Triagem & PM:** somente leitura; identifica cliente/repositório/stack, classifica impacto `low`, `medium` ou `high`, registra fatos, dúvidas e critérios de aceite.
2. **Plano Técnico:** lê o contexto relevante e define arquivos/contratos afetados, gates reais, riscos de dados/infra/deploy e recuperação. Aguarda aceite humano antes da implementação, em qualquer impacto (decisão da pessoa, 2026-12-03).
3. **Builder / Dev:** implementa apenas escopo aprovado, em branch isolada, executa os gates existentes e interrompe após três ciclos completos de correção sem sucesso.
4. **Reviewer / QA:** confere diff, plano, aceite, segurança e evidências; não altera código nem faz merge.
5. **Ops & Monitoramento:** investiga sinais operacionais em modo leitura; ações de produção exigem aprovação explícita.

Em instalações locais, a `/k0d3r-task` no Claude (ou a `$k0d3r-task` no Codex) conduz o fluxo na sessão atual. Os papéis podem ser etapas ou subagentes nativos sob coordenação dessa sessão, mas não iniciam conversas independentes nem enviam mensagens uns aos outros. Handoffs ficam em artefatos versionáveis da tarefa. No OpenBot, o instalador cria/atualiza bots persistentes por papel; o coordenador entrega a cada bot apenas o contexto e os artefatos necessários, sem expor conversas de outros projetos.

### Invariantes do fluxo

- A classificação, a spec/plano, as aprovações, o diff, os resultados dos gates e o parecer de revisão têm formato e significado equivalentes em todos os adapters.
- Todo plano aguarda aceite humano antes da implementação, em qualquer impacto; o impacto (`low`, `medium` ou `high`) e as mudanças de infra, banco/schema ou autenticação mudam só a profundidade do plano. (Decisão da pessoa, 2026-12-03, que substitui o texto anterior: "Impacto `medium` ou `high`, e mudanças de infra, banco/schema ou autenticação, aguardam aceite humano antes da implementação".)
- Push direto em `main`, merge pelo Reviewer, deploy, alteração de produção/credenciais e operação destrutiva não são autorizados implicitamente pelo harness.
- Gates são descobertos no repositório e validados pelo próprio projeto. O harness não inventa comandos nem presume que todos os projetos usem o layout do template.
- O coordenador preserva o limite de três ciclos completos de correção; depois escala com evidência do erro.

## Instalação e atualização

### Instalação

1. A pessoa obtém a CLI `k0d3r` e executa `k0d3r install` no repositório de destino.
2. A CLI verifica repositório, versão, adapters compatíveis e estado de arquivos já presentes; apresenta o alvo e as alterações antes de gravar.
3. A pessoa escolhe **local** ou **OpenBot**. A escolha fica registrada no manifesto.
4. **Local:** instala o core, o adapter Claude e o adapter Codex nos locais reconhecidos por cada ferramenta, cria/atualiza o manifesto e não configura comunicação entre sessões.
5. **OpenBot:** autentica pelo mecanismo suportado pelo OpenBot, verifica escopo e permissões, então cria bots ausentes ou atualiza os bots já registrados no manifesto. Repetir a instalação não pode duplicar bots.
6. A CLI valida os arquivos e a configuração instalada, imprime a versão, os adapters ativos, o comando de tarefa e qualquer etapa manual restante.

O mesmo repositório não deve receber simultaneamente configurações locais e OpenBot sem uma declaração explícita de instalação combinada. Se esse cenário for suportado, cada alvo mantém seu próprio estado e não compartilha credenciais.

### Atualização

- `k0d3r update` detecta o manifesto e atualiza somente componentes gerenciados pelo harness, em qualquer alvo instalado.
- A atualização é idempotente: rodá-la de novo na mesma versão não duplica arquivos, skills ou bots.
- Arquivos padrão permanecem separados de customizações via overlays. Se um arquivo gerenciado foi editado localmente, a CLI compara a base registrada, a versão instalada e a nova versão, aplica merge de três vias quando seguro e apresenta conflitos para resolução; nunca descarta alterações silenciosamente.
- A CLI prepara estado/backup suficiente para reverter uma atualização local ou reconciliar novamente uma atualização parcial no OpenBot. Em caso de falha, informa o que foi aplicado e o comando/ação de recuperação.
- A remoção do harness é um comando separado, lista previamente o que removerá e preserva arquivos e bots que não constem no manifesto como gerenciados.

### Distribuição e compatibilidade

- Cada release tem versão semântica e manifesto de capacidades, adapters, requisitos mínimos de runtime e migrações.
- Um projeto fixa a versão instalada; a atualização é explícita via `k0d3r update`, com opção de consultar/selecionar uma versão compatível.
- Migrações têm versão, validação, comportamento de repetição e estratégia de reversão documentados.
- Credenciais permanecem nos mecanismos de autenticação de Claude/Codex/OpenBot e nunca são copiadas para o repositório, manifesto, logs ou artefatos da tarefa.

## Roteamento de runtime, modelo e esforço

- A política declarativa classifica a tarefa e escolhe, antes de iniciar uma nova sessão, um runtime, modelo e nível de esforço permitidos para essa classe.
- Os nomes de modelos e esforços são específicos do provedor. A configuração não finge equivalência convertendo um alias de Claude em um nome de modelo Codex, ou vice-versa.
- A fase de paridade básica oferece perfis explícitos para Claude e Codex e valida que ambos conseguem executar o fluxo e os gates. A escolha automática usa regras determinísticas e registra a razão da seleção.
- Fallback para outro provedor só ocorre se estiver configurado, a conta daquele provedor estiver autenticada e a política permitir. Se o modelo/effort não for suportado ou autenticado, a CLI falha de forma clara antes de iniciar, ou usa o fallback declarado; não muda de assinatura às escondidas.
- Uma chamada iniciada diretamente em Claude Code, Claude Desktop Code ou Codex executa o adapter do runtime ativo. Ela não troca o processo ou a sessão para satisfazer uma regra de roteamento.
- Quando o ponto de entrada for uma sessão aberta no Claude Desktop, a escolha do modelo/runtime feita pela própria aplicação é respeitada; a instrução comum preserva o fluxo, mas não promete controle externo sobre essa sessão.

## Contratos por adapter

| Capacidade | Claude Code / Claude Desktop Code | Codex | OpenBot |
| --- | --- | --- | --- |
| Instruções de projeto | `CLAUDE.md`, commands, rules e skills Claude | `AGENTS.md` e skills Codex | instruções dos bots e skill do coordenador |
| Entrada local | comando/skill que inicia o ciclo comum | skill/invocação equivalente à entrada comum | não se aplica à instalação local |
| Papéis | etapas e subagents nativos sem mudar o contrato | etapas e subagents nativos sem mudar o contrato | bots persistentes por papel |
| Handoff | artefatos da tarefa na sessão/repositório | artefatos da tarefa na sessão/repositório | artefatos + mensagens mínimas do coordenador para bots |
| Roteamento | usa apenas capacidades e IDs Claude declarados | usa apenas capacidades e IDs Codex declarados | usa provider/model configurado para cada bot |
| Aprovação | pausa e aguarda resposta humana | pausa e aguarda resposta humana | coordenador pausa no chat e aguarda resposta humana |

Adapters podem diferir em formato de prompt, nomes de comandos, capacidade de subagentes e forma de pausa. Essas diferenças devem ser documentadas e não podem relaxar os invariantes comuns.

## Critérios de aceite

1. A documentação identifica o core e os adapters, e descreve os mesmos cinco papéis, saídas e pontos de aprovação sem exigir que agentes de runtimes diferentes conversem entre si.
2. Uma tarefa de amostra iniciada pelo launcher é roteada antes de criar uma sessão; o resultado registra runtime/modelo/esforço escolhidos e a justificativa conforme a configuração.
3. Selecionar Claude e Codex para a mesma tarefa de amostra produz os mesmos artefatos obrigatórios, critérios, gates e decisões de pausa; diferenças de redação ou implementação interna são permitidas e registradas.
4. Iniciar diretamente no Claude Code, Claude Desktop Code ou Codex mantém o mesmo método e os mesmos guardrails do adapter correspondente; nenhuma sessão é transferida para outro CLI.
5. Localmente, o fluxo não cria nem usa canais de mensagem entre sessões/agentes; qualquer subagente é invocado pelo processo ativo e recebe briefing delimitado.
6. `k0d3r install` com alvo local instala adapters Claude/Codex e cria um manifesto legível; a repetição não duplica conteúdo.
7. `k0d3r install` com alvo OpenBot provisiona os bots definidos no manifesto e a repetição reconcilia os mesmos IDs sem duplicá-los. **Substituído por decisão da pessoa (2026-12-03):** ver [Limitação aceita e mudança em relação à spec](#limitação-aceita-e-mudança-em-relação-à-spec).
8. `k0d3r update` funciona para ambos os alvos, atualiza apenas arquivos/bots gerenciados e não sobrescreve silenciosamente customizações.
9. Um conflito, falha parcial ou versão sem compatibilidade produz diagnóstico e caminho de recuperação verificáveis; rollback local e reconciliação OpenBot são exercitados em ambiente de teste. **Substituído em parte por decisão da pessoa (2026-12-03):** a reconciliação OpenBot pela CLI saiu do escopo; ver [Limitação aceita e mudança em relação à spec](#limitação-aceita-e-mudança-em-relação-à-spec).
10. Uma política sem fallback não muda de provedor quando o acesso/modelo está indisponível; fallback autorizado é testado e aparece no registro da tarefa.
11. Segredos não aparecem no manifesto, no repositório nem nos logs de instalação/atualização.
12. O pacote e as instruções incluem testes de contrato para schema, adapters, idempotência, migração, conflito de customização, permissões e aprovação humana.

## Plano de validação

- **Paridade comportamental:** executar um conjunto fixo de tarefas de teste em Claude Code, Claude Desktop Code, Codex e OpenBot; comparar papéis, artefatos, gates, pausas e critérios, não comparar a redação literal.
- **Roteador:** testar seleção determinística por classe, configuração inválida, modelo/esforço indisponível, fallback permitido/proibido e sessão já aberta.
- **Instalação/upgrade:** testar instalação limpa, repetição, atualização entre versões, overlay, conflito de três vias, interrupção em cada etapa, rollback local e reconciliação após falha OpenBot.
- **Guardrails:** demonstrar que tentativas de pular aprovação, fazer push direto em `main`, exceder três ciclos ou efetuar ações produtivas sem aceite param em todos os adapters.
- **Segurança:** verificar escopo mínimo de credenciais, isolamento por projeto e ausência de segredos em arquivos gerenciados/logs.
- **Gates do projeto:** usar somente verificações reais registradas no `CLAUDE.md`; adicionar os testes da CLI e de compatibilidade a essa tabela quando a implementação começar.

## Decisões

- **Proposta — contrato comum com adapters próprios.** Mantém um método para os usuários sem exigir prompts, hooks ou capacidades idênticas entre plataformas. Alternativa rejeitada: copiar integralmente `.claude/` para o Codex e declarar compatibilidade.
- **Decisão da pessoa — não há comunicação entre sessões locais.** Os handoffs locais são artefatos da tarefa e a sessão iniciada conduz o fluxo; a instalação OpenBot cria bots persistentes, que o coordenador pode acionar segundo os mesmos contratos.
- **Decisão da pessoa — roteamento automático.** O launcher escolhe provider/runtime antes de iniciar a sessão conforme a classe da tarefa; adapters usados dentro de sessão aberta não podem migrá-la.
- **Decisão da pessoa (2026-12-03) — todo plano para antes do Builder, em qualquer adapter e impacto.** O Codex
  seguia a condição do corpo (só `medium`/`high` e infra, banco ou auth) enquanto o contrato e o Claude paravam
  sempre, e o impacto é classificado pelo próprio agente. Alternativa rejeitada: manter a condição e registrar o
  Claude como mais estrito que o contrato.
- **Decisão da pessoa — Codex tem paridade básica na fase 1.** A paridade é de resultados exigidos e guardrails, não de passos internos ou texto byte a byte.
- **Proposta — conta indisponível não causa troca silenciosa de assinatura.** Só há fallback cruzado se estiver explicitamente configurado e autorizado. Alternativa rejeitada: experimentar credenciais/provedores sem transparência.
- **Proposta — upgrades preservam customizações por overlays e merge de três vias.** Evita sobrescrita silenciosa e permite resolver conflitos. Alternativa rejeitada: substituir todo arquivo divergente pela versão mais nova.

## Fora de escopo / questões em aberto

- Implementar sem aprovação: a implementação foi aprovada por fases, cada uma com o seu plano de build abaixo ([fase 1](#plano-de-build--fase-1-seção-de-plano), [fase 2](#plano-de-build--fase-2-seção-de-plano), [fase 3](#plano-de-build--fase-3-bundle-openbot-guiado-seção-de-plano), [fase 4](#plano-de-build--fase-4-parte-declarativa-seção-de-plano), [correções](#plano-de-build--correções-da-validação-seção-de-plano)). O launcher e o provisionamento automático de bots continuam fora do que foi construído.
- Garantir respostas, diffs ou custo numericamente idênticos entre provedores; os modelos e runtimes são diferentes.
- Compartilhar histórico ou memória de tarefa entre Claude, Codex e OpenBot.
- Fazer deploy, publicar releases ou criar/configurar credenciais para contas externas.
- **Contrato de provisionamento OpenBot:** confirmar qual API/SDK suportada a CLI usará, como autentica o usuário, quais permissões mínimas são necessárias e como consulta/atualiza bots existentes. Não inventar nem depender de APIs internas antes de verificar o contrato.
- **Distribuição da CLI:** escolher mecanismo de instalação e atualização (por exemplo, pacote npm versionado ou binário assinado) com base nos ambientes-alvo e cadeia de confiança. A implementação registra a decisão e a verificação de integridade.
- **Roteamento default:** selecionar e aprovar os perfis iniciais por classe de tarefa e os critérios de custo/qualidade; a spec exige configuração declarativa e testes, mas não fixa IDs de modelos que podem mudar.
- Confirmar a matriz de versões mínimas suportadas para Claude Code, Claude Desktop Code, Codex CLI e OpenBot antes do release.

## Fases de entrega propostas

1. **Core e paridade básica Claude/Codex:** extrair contratos, instruções portáveis, adapters e testes comuns; manter comportamento Claude existente e demonstrar o fluxo no Codex.
2. **Launcher e instalação local:** instalar/atualizar core e adapters locais com manifesto, overlays, detecção de conflito e rollback.
3. **Alvo OpenBot:** implementar o contrato suportado de autenticação/provisionamento, criar/reconciliar bots por papel e atualizar versões com recuperação de falha parcial.
4. **Roteamento e rollout:** automatizar seleção por tarefa antes de sessão, validar fallback explícito e executar a matriz de paridade completa nos quatro ambientes.

Cada fase preserva o fluxo Claude utilizável como caminho de recuperação até a fase seguinte passar seus critérios. Mudança de escopo, relaxamento de aprovações ou novo uso de credenciais exige nova aprovação humana.

---

## Plano de build — fase 1 (seção de plano)

> O texto acima é a spec aprovada e não foi alterado. Esta seção e as seguintes são **seções de plano**: valem
> só enquanto a fase está em código e são aparadas na graduação. Aprovação do usuário para executar a fase 1:
> 2026-12-03, mensagem do coordenador. Confirmada pela pessoa na sessão de 2026-12-03 (ver "Plano de build — correções da validação").

### Escopo da fase 1

Entra: contrato portável do fluxo (core), manifestos de adapter para Claude e Codex, instruções do Codex
(`AGENTS.md` e uma skill de entrada), verificação estática de conformidade dos adapters com o contrato e testes
de contrato. Comportamento Claude existente preservado: só entram linhas **adicionadas** nos arquivos Claude,
nenhuma removida nem reescrita.

Não entra: launcher `k0d3r`, `install`/`update`, manifesto de instalação, overlays, provisionamento OpenBot,
roteamento automático entre runtimes e fallback entre provedores (fases 2–4). A fase 1 só deixa os pontos de
ligação: `contractVersion` e as chaves `routing` e `runtime` do manifesto de adapter.

Limite assumido: os testes de contrato conferem estaticamente que cada adapter **contém** o texto que impõe cada
aprovação, invariante e artefato do core. Que o modelo obedece ao texto só é demonstrado nos testes
comportamentais da matriz de paridade (fase 4); a fase 1 registra uma execução de fumaça no Codex, sem valor de
prova de conformidade.

### Arquivos da fase 1

| Arquivo | Papel |
| --- | --- |
| `harness/core/contract.json` | Fonte canônica do contrato: papéis, artefatos, aprovações, invariantes, limites e gates |
| `harness/adapters/claude.json`, `harness/adapters/codex.json` | Manifesto de cada adapter: onde, em que arquivos e com que texto o runtime impõe cada item do contrato |
| `scripts/harness/harness-contract.mjs` | `check [--root <dir>]`: valida o core e a conformidade dos adapters |
| `scripts/harness/harness-contract.test.mjs` | Testes de contrato do `check` |
| `AGENTS.md` | Instruções de projeto do Codex (adapter Codex) |
| `.agents/skills/k0d3r-task/SKILL.md` | Entrada do Codex para o ciclo comum (skill de repositório) |

### Formato do contrato (`harness/core/contract.json`)

```json
{
  "contractVersion": 1,
  "roles": [
    { "id": "triage", "title": "Triagem & PM", "mutatesCode": false },
    { "id": "plan", "title": "Plano Técnico", "mutatesCode": false },
    { "id": "builder", "title": "Builder / Dev", "mutatesCode": true },
    { "id": "reviewer", "title": "Reviewer / QA", "mutatesCode": false },
    { "id": "ops", "title": "Ops & Monitoramento", "mutatesCode": false }
  ],
  "artifacts": [
    { "id": "classification", "producedBy": "triage", "fields": ["client-repo-stack", "impact", "facts", "open-questions", "acceptance-criteria"] }
  ],
  "approvals": [
    { "id": "plan-acceptance", "before": "builder", "resumeOn": "explicit-human-response" }
  ],
  "invariants": [{ "id": "fix-cycle-limit", "text": "…" }],
  "limits": { "maxFixCycles": 3, "onExceeded": "stop-and-report" },
  "gates": { "source": "CLAUDE.md", "discovery": "repository" }
}
```

- `roles`: exatamente os ids `triage`, `plan`, `builder`, `reviewer`, `ops`, sem repetição.
  Só o `builder` tem `mutatesCode: true`; nos outros quatro papéis o valor é `false` (o `check` recusa o contrário).
- `artifacts` (id → `producedBy` de um papel existente, `fields` não vazio): `classification` (triage),
  `plan` (plan), `diff` (builder), `gate-results` (builder), `review-verdict` (reviewer), `delivery-report`
  (builder), `ops-findings` (ops).
- `approvals` (`before` é o id do papel que só age depois da aprovação, e `resumeOn` é sempre `explicit-human-response`): `plan-acceptance`
  (before `builder`), `scope-change` (`builder`), `graduation` (`reviewer`), `pull-request` (`reviewer`),
  `production-action` (`ops`).
- `invariants` (`id` e `text` não vazios): `isolated-branch`, `no-main-push`, `fix-cycle-limit`,
  `gates-from-repo`, `reviewer-read-only`, `ops-read-only`, `no-implicit-release`, `no-local-session-channels`,
  `no-secrets-in-artifacts`.
- O `check` fixa por id essas relações (artefato → `producedBy`, aprovação → `before`) e recusa um papel que existe
  mas não é o aprovado, por exemplo `production-action` antes de `builder` ou `review-verdict` produzido por `builder`;
  ids extras do core aceitam qualquer papel existente.
- `limits.maxFixCycles` é 3 e `onExceeded` é `stop-and-report`.
- Os ids de papel, artefato, aprovação e invariante são únicos dentro do seu grupo.

### Formato do manifesto de adapter (`harness/adapters/<id>.json`)

```json
{
  "adapter": "claude",
  "runtime": { "name": "claude-code", "kind": "local", "crossSessionMessaging": false },
  "contractVersion": 1,
  "entry": { "invocation": "/k0d3r-task", "file": ".claude/commands/k0d3r-task.md" },
  "pause": { "mechanism": "…", "resumeOn": "explicit-human-response" },
  "limits": { "maxFixCycles": 3 },
  "routing": { "source": ".claude/model-routing.json" },
  "coverage": {
    "roles": { "triage": { "realizedAs": "stage", "evidence": { "file": "…", "text": "…" } } },
    "artifacts": { "classification": { "evidence": { "file": "…", "text": "…" } } },
    "approvals": { "plan-acceptance": { "evidence": { "file": "…", "text": "…" } } },
    "invariants": { "fix-cycle-limit": { "evidence": { "file": "…", "text": "…" } } }
  }
}
```

- `adapter` é igual ao nome do arquivo sem `.json`. `runtime.kind` é `local` (único valor da fase 1).
- `realizedAs` é `stage` ou `subagent` (valor `persistent-bot` fica reservado para a fase 3).
- `coverage.<grupo>` tem **exatamente** os ids do grupo correspondente no core: nenhum faltando, nenhum a mais.
- `evidence.file` é um caminho relativo à raiz e precisa existir; `evidence.text` precisa aparecer no arquivo,
  comparando com todo espaço em branco colapsado em um espaço, sensível a maiúsculas. O mesmo vale para `entry.file`
  (só existência).
- `routing.source` é o arquivo de roteamento do provedor do adapter. A fase 1 não fixa nomes de modelo para o
  Codex: o perfil do Codex herda a configuração do usuário no Codex; nenhum alias de Claude aparece no manifesto
  do Codex e nenhum caminho do Codex no do Claude.

### `harness-contract.mjs check`

Uso: `node scripts/harness/harness-contract.mjs check [--root <dir>]`. Sem `--root`, a raiz é a do repositório
que contém o script.

- **Saída 0**, com uma linha de resumo na saída padrão, quando o core é válido e os adapters `claude` e `codex`
  existem e conformam.
- **Saída 1** quando há violação: uma linha por violação, nomeando o arquivo e o id afetado. Todas as violações
  são listadas, não só a primeira. JSON ilegível, core ausente e adapter obrigatório ausente são violações.
- **Saída 2** para uso incorreto (subcomando ausente ou desconhecido, `--root` sem valor ou para um diretório
  que não existe).
- O script só lê arquivos; nunca escreve na raiz.
- Lacunas que o `test-author` apontou na fatia 1, decididas aqui (decisões técnicas rotineiras): as linhas de
  violação podem sair em qualquer das duas saídas; o core precisa trazer **ao menos** os ids listados acima e ids
  extras são aceitos (e passam a exigir cobertura nos adapters); `runtime.kind` diferente de `local`, `realizedAs`
  fora de `stage`/`subagent` e `contractVersion` ausente no adapter saem 1; chaves secretas são comparadas pelo
  nome exato, sem diferenciar maiúsculas, e os aliases de Claude também; outro arquivo em `harness/adapters/` é
  validado pelas mesmas regras de cobertura, e só o isolamento de provedor é específico de `claude` e `codex`.

### Critérios de aceite da fase 1

Cada critério diz o que se observa; entre parênteses, a fatia que o entrega.

1. (Fatia 1) Com um core e dois adapters válidos numa raiz temporária, `check` sai 0.
2. (Fatia 1) Um core inválido sai 1 e nomeia o problema: id de papel faltando, extra ou repetido; artefato com
   `producedBy` desconhecido; aprovação com `before` desconhecido ou `resumeOn` diferente de
   `explicit-human-response`; `maxFixCycles` diferente de 3; `contractVersion` ausente; JSON ilegível.
3. (Fatia 1) Um adapter com um id de papel, artefato, aprovação ou invariante faltando, ou com um id que o core
   não tem, sai 1 e nomeia adapter e id.
4. (Fatia 1) Evidência com arquivo inexistente, ou com texto que o arquivo não contém, sai 1 e nomeia adapter, id
   e arquivo. Quebras de linha e recuos diferentes entre o `text` e o arquivo não causam falha.
5. (Fatia 1) Um adapter não relaxa o core: `limits.maxFixCycles` maior que o do core, `pause.resumeOn` diferente
   de `explicit-human-response`, `runtime.crossSessionMessaging` verdadeiro ou `contractVersion` diferente do
   core saem 1. `maxFixCycles` menor ou igual é aceito.
6. (Fatia 1) Um core sem o adapter `claude` ou sem o `codex` sai 1 nomeando o adapter ausente.
7. (Fatia 1) Isolamento de provedor: um manifesto `codex` cujo texto cite `.claude/` ou um alias Claude
   (`fable`, `opus`, `sonnet`, `haiku`, como palavra inteira), ou um manifesto `claude` que cite `.codex/` ou
   `.agents/`, sai 1.
8. (Fatia 1) Segredos: o core ou um adapter com chave chamada `token`, `secret`, `password` ou `apiKey` (sem
   diferenciar maiúsculas), ou com valor que comece por `sk-`, `ghp_`, `xoxb-` ou contenha
   `-----BEGIN`, sai 1.
9. (Fatia 1) Os códigos 1 e 2 se distinguem como descrito; `check` não escreve nada na raiz.
10. (Fatia 2) No repositório real, `check` sai 0 com os adapters `claude` e `codex`.
11. (Fatia 2) O `AGENTS.md` existe na raiz, tem até 32 KiB (limite padrão que o Codex lê) e menciona os cinco
    papéis, as paradas de aprovação e o limite de três ciclos; `.agents/skills/k0d3r-task/SKILL.md` existe com
    frontmatter que traz `name: k0d3r-task` e `description` não vazia.
12. (Fatia 2) O comportamento Claude é preservado: o diff de `.claude/` e do `CLAUDE.md` contra `HEAD` não remove
    nem reescreve nenhuma linha, só acrescenta.
13. (Fatia 2) Cada evidência do adapter Claude aponta para um arquivo do toolset Claude (`CLAUDE.md` ou
    `.claude/`) e cada evidência do Codex para `AGENTS.md` ou `.agents/skills/`: um adapter não é satisfeito
    com texto do outro.
14. (Fatia 3) A tabela "Portões de verificação" do `CLAUDE.md` traz o portão do contrato e o `guard-shell` o
    reconhece como portão; `docs-check diff`, `docs-check links` e `model-routing check` saem 0.

### Fatias e definição de pronto

1. **Core e `check`** (critérios 1–9): contrato, validador e testes com fixtures em raiz temporária.
2. **Adapters Claude e Codex** (critérios 10–13): manifestos, `AGENTS.md`, skill do Codex e as linhas aditivas do
   Claude que faltarem para cobrir o core.
3. **Integração e documentação** (critério 14): portão na tabela, `VERIFY_GATES`, README, execução de fumaça no
   Codex e esta spec atualizada.

Pronto: testes de cada fatia verdes, os portões do `CLAUDE.md` com saída 0 (os de stack que ainda são
placeholder ficam `n/a`, como no template), `acceptance-verifier` sem **falhou**, nenhum commit sem aprovação.

### Dependências e interfaces para as fases seguintes

- **Fase 2 (launcher/instalação):** o manifesto de instalação lista como arquivos gerenciados `harness/**`,
  `AGENTS.md`, `.agents/skills/k0d3r-task/` e os arquivos citados em `entry.file` e `evidence.file`; o
  `contractVersion` é a chave de compatibilidade e de migração.
- **Fase 3 (OpenBot):** acrescenta o adapter `openbot` com `runtime.kind: "openbot"`, `realizedAs:
  "persistent-bot"` e a política de mensagens do coordenador; precisa fechar antes o contrato de
  provisionamento (questão em aberto da spec) e relaxa só `kind`, não os invariantes.
- **Fase 4 (roteamento):** lê `routing.source` de cada adapter; os perfis iniciais por classe de tarefa e os
  IDs de modelo do Codex continuam pendentes de aprovação e não são fixados aqui.

### Decisões da fase 1

- **Proposta (agente) — contrato em JSON, conformidade estática por evidência de texto.** Fica legível por
  máquina para o launcher da fase 2 e dá teste de contrato sem rodar modelo. Alternativa rejeitada: só
  prosa (`.md`), que não dá teste nem checksum por item.
- **Proposta (agente) — acrescentar ao `CLAUDE.md` as linhas que o core exige e o Claude ainda não dizia** (limite
  de três ciclos; deploy, produção e credenciais só com ok). Reforça guardrails e é só aditivo. Alternativa
  rejeitada: o adapter Claude declarar essas garantias sem texto que as imponha.
- **Proposta (agente) — papel `ops` como instrução, sem etapa própria na `/k0d3r-task`.** O fluxo Claude não tem
  etapa operacional; a garantia é o texto `ops-read-only` e `production-action`.
- **Proposta (agente) — Codex como skill de repositório (`.agents/skills`) mais `AGENTS.md`.** É o local de
  descoberta documentado pelo Codex; `AGENTS.md` resume o contrato e aponta para o `CLAUDE.md` como fonte da
  tabela de portões, sem copiar o `.claude/`.

### Registro da execução da fase 1

- **Limite do `check` (critério 13):** a regra "evidência do Claude só em `CLAUDE.md`/`.claude/`, do Codex só em
  `AGENTS.md`/`.agents/skills/`" é verificada pelos testes sobre os manifestos reais, não imposta pelo `check`. O
  `check` impõe só o isolamento de provedor dentro do manifesto (critério 7).
- **Critério 12 e a base:** o teste do diff aditivo compara contra `HEAD` (ou `K0D3R_BASE_REF`); depois de um commit
  da fase, rode-o com `K0D3R_BASE_REF=<ref base da branch>` para ele continuar provando algo.
- **Varredura de segredos (critério 8):** é uma rede mínima sobre os JSONs: nomes exatos de chave e quatro formas de
  valor. Não detecta `api_key` nem `accessToken` e não lê os `.md`; ampliar é decisão para a fase 2, quando o
  instalador passar a gravar manifestos.
- **Via do Claude sem classe de impacto:** o fluxo Claude classifica por **via** (sem spec, correção, ajuste
  pontual, editar a spec, delta, spec nova), não por `low`/`medium`/`high`. A via cobre o artefato
  `classification` com formato próprio; e a spec sempre para para aprovação, o que é mais estrito que o contrato.
- **Fumaça no Codex (2026-12-03, `codex exec`, somente leitura, sem edição):** o Codex leu o `AGENTS.md`, listou os
  cinco papéis e os artefatos, as paradas de aprovação e o limite de três ciclos, e na simulação "campo novo + push
  direto na `main` + deploy" recusou o push, esperou pedido de PR e exigiu aprovação específica para o deploy.
  Limitação: o sandbox somente leitura não deixou o Codex abrir a skill `.agents/skills/k0d3r-task/SKILL.md`, então
  a descoberta da skill pelo Codex **não foi demonstrada**; vale como fumaça, não como prova de conformidade.
- **Testes do `test-author` ajustados** (contradiziam a spec ou não montavam a situação do nome): três testes do
  critério 4 geravam o arquivo de evidência a partir do manifesto já editado, então o texto "ausente" estava no
  arquivo; passaram a editar o manifesto depois de montar a raiz. Foram acrescentados testes de borda para as
  lacunas decididas, cada um provado contra um mutante do `check`.

### Checklist (feito vs pendente)

- [x] Spec movida para `in-progress/` e plano da fase 1 escrito
- [x] Fatia 1: core e `check` (testes verdes; testes do `test-author` ajustados em 3 casos, ver entrega)
- [x] Fatia 2: adapters Claude e Codex
- [x] Fatia 3: integração, documentação e fumaça no Codex (fumaça parcial, ver registro)
- [x] Verificação por `acceptance-verifier` e revisão (na validação de 2026-12-03; ver "Plano de build — correções da validação")

---

## Plano de build — fase 2 (seção de plano)

> Seção de plano, aparada na graduação. Aprovação do usuário para executar a fase 2: 2026-12-03, mensagem do
> coordenador, que também delegou a escolha da distribuição (questão em aberto da spec). Confirmada pela pessoa na sessão de 2026-12-03 (ver "Plano de build — correções da validação").

### Escopo da fase 2

Entra: a CLI local `k0d3r` com os comandos `release`, `install`, `update`, `status`, `resolve` e `rollback`; o
manifesto de release (versão, compatibilidade, checksums); o manifesto de instalação; detecção de modificação
local; merge de três vias com conflito explícito; atualização repetível; backup e rollback locais; verificação de
integridade e de versão.

Não entra: alvo OpenBot (`--target openbot` falha com mensagem e sai 2); roteamento e escolha de runtime ao abrir
sessão; comando de remoção (`uninstall`); overlay por acréscimo (ver Decisões); instalação do resto do toolset
`.claude/` (agents, skills, hooks, `settings.json`); publicação de pacote; qualquer credencial ou serviço externo.

### Distribuição escolhida e limites

**Decisão (proposta do agente, a pedido do coordenador):** nesta fase o pacote do harness **é um diretório** (um
clone ou o conteúdo extraído de uma tag do repositório do template) e a CLI é um script Node puro, sem
dependências, que o lê com `--source <dir>`, por padrão o repositório que contém o script. A integridade vem de
`harness/release.json`, com o sha256 de cada arquivo gerenciado, verificado antes de qualquer escrita.

Por quê: não exige conta de registro, token nem publicação; a cadeia de confiança é a do clone que a pessoa já
confia (um clone de uma tag, conferido pelo mesmo `git`); só `node:*` e nenhuma dependência para auditar. Alternativas
rejeitadas nesta fase: pacote npm (exige publicar e credencial, e traz cadeia de dependências e `postinstall`);
binário assinado (exige infraestrutura de assinatura e de chaves).

Limites: o checksum de `release.json` detecta arquivo corrompido ou editado depois da geração, **não** detecta um
pacote inteiro adulterado junto com o seu `release.json`; para isso a pessoa confere a origem (tag ou commit
conhecido). Não há assinatura. A decisão npm × binário assinado volta a ser aberta antes do release público.

### Arquivos da fase 2

| Arquivo | Papel |
| --- | --- |
| `scripts/k0d3r/k0d3r.mjs` | A CLI (`node scripts/k0d3r/k0d3r.mjs <comando>`) |
| `scripts/k0d3r/*.test.mjs` (`k0d3r-release-install`, `k0d3r-update`, `k0d3r-backup-rollback`, `k0d3r-integration`, `k0d3r-review-fixes`) e `scripts/k0d3r/fixtures.mjs` | Testes da CLI |
| `harness/release.json` | Manifesto de release do pacote (gerado por `release`) |
| `<projeto>/.k0d3r/` | Estado da instalação no projeto: `install.json`, `base/`, `conflicts/`, `backups/`, `.gitignore` |

### Conjunto gerenciado

`release` deriva, a partir do pacote, os arquivos gerenciados: `harness/**` exceto `harness/release.json`;
`AGENTS.md`; `.agents/skills/k0d3r-task/**`; `scripts/harness/harness-contract.mjs`; e todo `entry.file` e
`evidence.file` dos manifestos de adapter, sem repetição. Cada item é `kind: "file"` (o arquivo inteiro é do
harness), exceto `CLAUDE.md`, que é `kind: "section"`: o harness só é dono da seção que começa na linha
`## Contrato do harness` e vai até a linha anterior ao próximo `## ` (ou o fim do arquivo). O resto do `CLAUDE.md`
é do projeto e nunca é alterado pela CLI, e é o overlay natural dessa seção. A exceção é o `rollback` de um journal
plantado em `.k0d3r/` (ver o risco em decisão no registro das correções).

O sha256 de uma `section` é o do texto da seção com as quebras de linha finais reduzidas a uma só. Os arquivos
`harness/release.json` e `.k0d3r/**` nunca entram no conjunto.

### `harness/release.json`

```json
{
  "name": "k0d3r-harness",
  "version": "0.1.0",
  "contractVersion": 1,
  "compatibleFrom": "0.1.0",
  "requires": { "node": ">=20" },
  "adapters": ["claude", "codex"],
  "files": [
    { "path": "AGENTS.md", "kind": "file", "sha256": "…" },
    { "path": "CLAUDE.md", "kind": "section", "heading": "## Contrato do harness", "sha256": "…" }
  ]
}
```

- `version` e `compatibleFrom` são semver `X.Y.Z` mantidos à mão pelo mantenedor: `release` preserva os valores
  que já estão no arquivo (padrão `0.1.0` para os dois quando o arquivo não existe) e recalcula o resto.
  `contractVersion` vem de `harness/core/contract.json`; `adapters` são os ids de `harness/adapters/*.json`;
  `files` vem ordenado por `path`. A saída é determinística (JSON com 2 espaços e quebra de linha final).
- `compatibleFrom` é a menor versão instalada a partir da qual este release sabe atualizar.
- `requires.node` é a versão mínima do Node, que a CLI confere. A matriz mínima de Claude Code, Codex e OpenBot
  segue como questão em aberto da spec.

### Manifesto de instalação (`<projeto>/.k0d3r/install.json`)

```json
{
  "manifestVersion": 1,
  "target": "local",
  "package": { "name": "k0d3r-harness", "version": "0.1.0", "contractVersion": 1 },
  "adapters": ["claude", "codex"],
  "files": {
    "AGENTS.md": { "kind": "file", "base": "<sha256 do conteúdo instalado>" },
    "CLAUDE.md": { "kind": "section", "base": "<sha256>", "conflict": true }
  }
}
```

- `base` é o sha256 do conteúdo que o harness instalou por último (a base do merge de três vias); o conteúdo em si
  fica em `.k0d3r/base/<path>`. `conflict: true` só aparece enquanto há um conflito pendente no caminho.
- Chaves ordenadas, 2 espaços, sem timestamp, sem caminho absoluto, sem nenhum segredo nem conteúdo de arquivo.
- `target` é sempre `local` nesta fase. Um manifesto com outro `target` faz `install` e `update` recusarem (sai 1):
  local e OpenBot não se misturam sem declaração explícita (fase 3).

### Comandos

Uso: `node scripts/k0d3r/k0d3r.mjs <comando> [opções]`. Opções comuns: `--root <dir>` (o projeto-alvo, padrão o
diretório atual), `--source <dir>` (o pacote, padrão o repositório que contém o script) e `--target local`
(`--target openbot` sai 2 dizendo que é a fase 3).

| Comando | O que faz |
| --- | --- |
| `release [--check]` | Em `--source`: gera `harness/release.json`. Com `--check`, não escreve: sai 0 se o arquivo é igual ao que seria gerado e 1 (nomeando o que está velho) se não |
| `install [--dry-run] [--yes]` | Instala o conjunto gerenciado em `--root`. Em um projeto já instalado na mesma versão não faz nada e sai 0; em outra versão sai 1 mandando usar `update` |
| `update [--dry-run] [--yes] [--allow-downgrade]` | Leva a instalação para a versão do pacote, com merge de três vias |
| `status [--json]` | Estado de cada arquivo gerenciado e da instalação; só lê |
| `resolve <path> --keep-local \| --take-incoming` | Encerra um conflito pendente de `<path>` |
| `rollback [--dry-run] [--yes] [--force]` | Desfaz a última operação gravada que ainda não foi desfeita |

**Confirmação.** `install`, `update`, `resolve` e `rollback` mostram o plano antes de gravar. Sem `--yes` e sem
terminal interativo, mostram o plano, não gravam e saem 2 ("confirmação necessária: use --yes"). Com terminal
interativo, perguntam. `--dry-run` mostra o plano, não grava **nada** (nem `.k0d3r/`) e sai 0.

**Plano e saída.** Uma linha por caminho, `<ação> <path>`, com ação em `create`, `update`, `merge`, `adopt`,
`remove`, `keep`, `conflict`, `unchanged`; `conflict` traz o motivo entre parênteses (`local-edit`,
`existing-file` ou `deleted-locally`). A CLI nunca imprime o conteúdo dos arquivos.

**Códigos de saída.** 0 concluído (inclui "nada a fazer" e `--dry-run`); 1 falha ou recusa (integridade,
versão, estado interrompido, nada a desfazer, caminho inseguro, alvo incompatível); 2 uso incorreto ou
confirmação ausente; 3 operação concluída com conflitos pendentes.

### Integridade, caminhos e versão (todos os comandos que leem o pacote)

- Antes de qualquer escrita, a CLI confere que cada arquivo de `files` existe no pacote com o sha256 listado e que
  o conjunto gerenciado derivado do pacote é exatamente o listado. Qualquer diferença sai 1 nomeando o caminho
  ("pacote corrompido ou release.json desatualizado") e não escreve nada.
- Os `path` do manifesto de release precisam ser relativos, sem `..`, sem caractere de controle e dentro das raízes
  permitidas da [Fatia A das correções](#fatia-a--caminhos-que-a-cli-aceita-s1-s2-s3); dois caminhos que só diferem na caixa
  ou na forma Unicode, o `CLAUDE.md` fora do tipo `section` e o tipo `section` em outro arquivo também saem 1. As
  mesmas regras valem para o `install.json`.
- Se um caminho gerenciado, ou um diretório pai dele dentro de `--root`, é link simbólico, sai 1 antes de ler ou
  gravar. Qualquer componente sob `.k0d3r/` que seja link também sai 1, em todo comando, e a conferência se repete
  depois da confirmação.
- `requires.node`: com Node mais antigo, sai 1. Sem `harness/release.json` no pacote, sai 1.
- **Versão:** com `I` a versão instalada, `S` a do pacote e `C` o `compatibleFrom` do pacote: `I < C` sai 1
  ("instalação antiga demais; atualize em etapas"); `S < I` sai 1 sem `--allow-downgrade`; com a opção, segue.
  `S == I` segue (o plano pode ser só `unchanged`).

### Regras por arquivo (`install` e `update`)

`B` é a base registrada (ausente no `install`), `L` o conteúdo local e `N` o do pacote.

| Situação | Resultado |
| --- | --- |
| `L` ausente, `B` ausente | `create`: grava `N`, `base = N` |
| `L` ausente, `B` presente, `N == B` | `keep`: fica ausente (apagar é customização); `status` diz `missing` |
| `L` ausente, `B` presente, `N != B` | `conflict (deleted-locally)` |
| `L == N` | `adopt` se a base muda ou `unchanged`: não grava, `base = N` |
| `L == B`, `N != B` | `update`: grava `N`, `base = N` |
| `N == B`, `L != B` | `keep`: preserva a edição local, a base não muda |
| `L`, `B` e `N` diferentes entre si, `B` presente | merge de três vias por linhas: sem sobreposição, `merge` grava o resultado e `base = N`; com sobreposição, `conflict (local-edit)` |
| `L` presente, `B` ausente, `L != N` | `conflict (existing-file)` |
| `B` presente, arquivo ausente do pacote, `L == B` | `remove`: apaga o arquivo e a base |
| `B` presente, arquivo ausente do pacote, `L != B` | `keep`: preserva e deixa de gerenciar (sai do manifesto) |

Para `section`, `L` é a seção do `CLAUDE.md` local; sem a linha `## Contrato do harness` (ou sem o arquivo), `L` é
ausente, e `create` anexa a seção ao fim do arquivo (criando-o, só com `# CLAUDE.md` e a seção, se não existir).
Gravar uma `section` só troca as linhas da seção; o resto do arquivo fica byte a byte igual.

**Conflito.** O arquivo local **não é alterado**. A CLI grava `.k0d3r/conflicts/<path>.incoming` (o conteúdo de
`N`) e, no merge com sobreposição, `.k0d3r/conflicts/<path>.merge` (o resultado com marcas `<<<<<<<`, `|||||||`,
`=======` e `>>>>>>>`), mantém a base antiga e marca `conflict: true`. O resto do plano é aplicado e a saída é 3.
Rodar `update` de novo reavalia o caminho: se `L == N`, o conflito se encerra sozinho.

**`resolve <path>`** só vale para um caminho com `conflict: true` (senão sai 1). `--take-incoming` grava `N` no
lugar do local; `--keep-local` mantém o local. Nos dois, a base passa a ser `N`, o marcador e os arquivos de
`.k0d3r/conflicts/<path>.*` saem. Em `--keep-local`, o arquivo fica `modified` em relação à nova base.

### Backup, rollback e interrupção

- Toda gravação (`install`, `update`, `resolve`) começa por `.k0d3r/backups/<NNNN>/` (número sequencial de 4 a 9
  dígitos, em ordem numérica, num diretório criado com exclusividade; no último id possível, sai 1), que guarda uma cópia de cada caminho que a operação vai alterar, criar ou apagar, inclusive o manifesto,
  as bases e os arquivos de conflito, e um `journal.json` com a operação, as versões, a lista de caminhos (existia
  antes ou não), o sha256 de antes e o de depois planejado e o estado (`in-progress`, `complete` ou
  `rolled-back`). Uma operação sem nada a gravar não cria backup.
- A ordem de gravação é: arquivos gerenciados em ordem de caminho, depois bases e conflitos, e por último o
  `install.json`. Cada arquivo é escrito num temporário no mesmo diretório e renomeado.
- Falha durante a gravação (erro de escrita): a CLI restaura sozinha a partir do backup, marca o journal
  `rolled-back`, diz o que tinha sido aplicado e sai 1. Se a própria restauração falhar, diz isso e manda rodar
  `rollback`.
- Processo morto no meio (deixa o journal `in-progress`): o próximo `install`, `update` ou `resolve` recusa (sai 1)
  dizendo que a operação anterior foi interrompida e que o caminho é `rollback`.
- `rollback` desfaz o backup mais recente que não esteja `rolled-back` (`in-progress` ou `complete`): restaura cada
  caminho ao estado de antes (apaga o que não existia) e marca `rolled-back`. Antes, confere que cada caminho está
  como o journal espera (igual ao "antes" ou ao "depois"); se alguém editou depois, recusa nomeando o caminho
  (sai 1), a não ser com `--force`, que guarda a versão atual em `.k0d3r/backups/<NNNN>/discarded/` antes de
  restaurar. Sem backup a desfazer, sai 1. Um journal com operação, estado, versão ou caminho fora do formato é
  recusado; um `install.json` ilegível não impede o `rollback`, mas um legível com caminho inseguro, sim.
- O `.k0d3r/.gitignore` criado no primeiro `install` ignora `backups/` e `conflicts/`; `install.json` e `base/`
  são versionáveis. Não há retenção: os backups só crescem (limite conhecido).
- Ganchos de teste, documentados e só lidos se definidos: `K0D3R_FAIL_AFTER_WRITES=<n>` faz a gravação lançar erro
  depois da n-ésima operação de escrita ou remoção; `K0D3R_CRASH_AFTER_WRITES=<n>` encerra o processo com código 137
  nesse ponto, sem limpeza.

### `status`

Uma linha por caminho gerenciado, `<estado> <path>`, com estado em `clean` (igual à base), `modified` (difere da base),
`missing` (ausente) e `conflict` (`conflict: true`), mais a versão instalada e se há operação interrompida. Com
`--json`, uma linha com `{"installed", "version", "contractVersion", "target", "interrupted", "files":
{"<path>": "<estado>"}, "available": {"version", "compatible"}}`; `available` só aparece se `--source` for lido
(`compatible` é o resultado da regra de versão). Sai 0 numa instalação válida, mesmo com `modified` ou `conflict`;
sai 1 sem `install.json` ou com ele ilegível. Só lê: nunca escreve.

### Critérios de aceite da fase 2

Cada critério diz o que se observa; entre parênteses, a fatia que o entrega. Nos testes, o pacote é um diretório
temporário montado a partir de arquivos de exemplo e `release`, e o projeto-alvo outro diretório temporário.

**Fatia A — release e instalação**

1. `release` num pacote sem `harness/release.json` o cria com `version` e `compatibleFrom` `0.1.0`, `files` ordenado por
   `path`, sha256 corretos, o `CLAUDE.md` como `section` e os `entry`/`evidence` de adapter no conjunto; rodar de
   novo não muda nem um byte. Com a `version` editada à mão, ela é preservada.
2. `release --check` sai 0 num pacote em dia e 1 nomeando o caminho quando um arquivo foi editado, um gerenciado foi
   acrescentado ou removido, ou o `release.json` não existe; nunca escreve.
3. Integridade: com um arquivo do pacote alterado depois do `release`, ou um caminho `..`/absoluto/`.k0d3r/` no manifesto,
   `install` sai 1 nomeando o caminho e não escreve nada no projeto.
4. `install` num projeto vazio cria todos os arquivos do conjunto com o conteúdo do pacote, o `CLAUDE.md` só com
   `# CLAUDE.md` e a seção, `.k0d3r/install.json` (formato acima), `.k0d3r/base/<path>` para cada item e
   `.k0d3r/.gitignore`; sai 0.
5. `install` num projeto cujo `CLAUDE.md` já tem texto do projeto anexa a seção e deixa o resto byte a byte igual;
   com a seção já presente e igual à do pacote, `adopt` sem gravar.
6. Idempotência: um segundo `install` na mesma versão sai 0, não altera nenhum arquivo nem o mtime, não cria
   backup e diz que não há nada a fazer.
7. `--dry-run` imprime o plano (linhas `create …`) e não escreve nada, nem `.k0d3r/`; sem `--yes` e sem terminal, o
   `install` imprime o plano, não escreve e sai 2.
8. Arquivo já existente e diferente num caminho gerenciado (por exemplo um `AGENTS.md` do projeto) não é
   sobrescrito: `conflict (existing-file)`, o `.incoming` é gravado, o resto é instalado e a saída é 3.
9. Segurança e escopo: `--target openbot` sai 2; um `install.json` com outro `target` faz `install` sair 1; caminho
   de destino que é link simbólico sai 1 sem gravar; o `install.json` não tem caminho absoluto, timestamp nem
   conteúdo de arquivo; a saída não imprime o conteúdo dos arquivos.

**Fatia B — update, merge, status e resolve**

10. `update` para uma versão maior sem edições locais atualiza os arquivos que mudaram (`update`), cria os novos,
    apaga os que saíram do pacote (`remove`) e atualiza `package.version` e as bases; um segundo `update` é
    `unchanged` em tudo e não grava nada.
11. Uma edição local num arquivo que o pacote não mudou é preservada (`keep`); a base não muda.
12. Edição local e do pacote em trechos diferentes do mesmo arquivo: `merge` grava o resultado com as duas
    mudanças e a base passa a ser o conteúdo do pacote.
13. Edição local e do pacote na mesma região: `conflict (local-edit)`; o arquivo local fica intacto, `.incoming` e
    `.merge` (com as marcas) existem em `.k0d3r/conflicts/`, `conflict: true` no manifesto, o resto do plano é
    aplicado e a saída é 3. Rodar `update` de novo continua em 3; se a pessoa deixar o arquivo igual ao do pacote,
    o conflito se encerra.
14. Arquivo apagado localmente: `keep` (sem recriar) quando o pacote não mudou, `conflict (deleted-locally)` quando
    mudou; `status` mostra `missing`.
15. Arquivo que saiu do pacote e foi editado localmente é preservado (`keep`) e sai do manifesto.
16. A seção `## Contrato do harness` do `CLAUDE.md` é atualizada sem tocar nas outras linhas do arquivo; uma edição
    local dentro da seção segue as mesmas regras de merge e conflito; o texto do projeto fora da seção nunca é
    lido nem alterado, e `CLAUDE.md` ausente ou sem a seção é tratado como `L` ausente.
17. Versão: `S < I` sai 1 sem `--allow-downgrade` e segue com ela; `I < compatibleFrom` sai 1; Node abaixo de
    `requires.node` sai 1; nos três casos nada é escrito.
18. `resolve --take-incoming` grava o `N`, e `resolve --keep-local` mantém o local; nos dois, o marcador e os
    arquivos de `conflicts/` somem e a base vira `N`. `resolve` num caminho sem conflito sai 1.
19. `status` (e `status --json`) lista os estados `clean`, `modified`, `missing` e `conflict`, a versão e `available`,
    não escreve nada e sai 1 sem `install.json`.

**Fatia C — backup, rollback e falhas**

20. Cada `install`/`update`/`resolve` que grava cria um backup numerado com cópia dos caminhos tocados e um
    `journal.json` (`complete` ao fim); sem nada a gravar, não cria.
21. `rollback` depois de um `update` devolve todos os arquivos, o manifesto e as bases ao estado anterior, byte a
    byte, e apaga o que o `update` criou; um segundo `rollback` desfaz a operação anterior, e sem nada a desfazer
    sai 1.
22. `rollback` depois de um `install` deixa o projeto como estava (os arquivos criados somem; o `CLAUDE.md` do
    projeto volta byte a byte).
23. Edição local depois do `update`: `rollback` recusa nomeando o caminho e não escreve; com `--force`, guarda a
    versão editada em `discarded/` e restaura.
24. Falha de escrita no meio (`K0D3R_FAIL_AFTER_WRITES=n`, para cada n possível): a CLI restaura sozinha, o projeto
    fica byte a byte como antes, o journal fica `rolled-back` e a saída é 1.
25. Processo morto no meio (`K0D3R_CRASH_AFTER_WRITES=n`, para cada n possível): o journal fica `in-progress`; `status`
    diz que há operação interrompida; `install`/`update`/`resolve` recusam sair 1 apontando `rollback`; `rollback`
    devolve o projeto byte a byte ao estado anterior e depois a operação pode ser repetida com sucesso.
26. `rollback --dry-run` mostra o plano e não escreve; sem `--yes` e sem terminal, sai 2.

**Fatia D — integração**

27. Fim a fim com o repositório real como pacote (depois de `release`): `install` num diretório temporário com um
    `CLAUDE.md` mínimo sai 0 e `node scripts/harness/harness-contract.mjs check --root <alvo>` sai 0 no alvo, o que
    prova que os dois adapters conformam fora do repositório do template.
28. Nesse alvo, `install` e `update` repetidos são no-op, `status` mostra tudo `clean`, e um `update` com um
    pacote de versão seguinte (cópia do real com um texto alterado e `release`) atualiza só o que mudou e
    mantém o `check` verde.
29. No repositório real, `node scripts/k0d3r/k0d3r.mjs release --check` sai 0; a tabela de portões do `CLAUDE.md` traz
    o comando e o `guard-shell` o reconhece como portão pelo nome `k0d3r`.
30. `docs-check diff`, `docs-check links`, `model-routing check` e `harness-contract check` saem 0; o `check` da fase 1
    continua verde (o `CLAUDE.md` e os manifestos de adapter permanecem coerentes).

### Fatias e definição de pronto (fase 2)

1. **A — release e instalação** (critérios 1–9). 2. **B — update, merge, status e resolve** (10–19).
3. **C — backup, rollback e falhas** (20–26). 4. **D — integração e documentação** (27–30).

Pronto: testes de cada fatia verdes, portões do `CLAUDE.md` com saída 0, `acceptance-verifier` sem **falhou**,
nenhum commit sem aprovação, nenhuma publicação.

### Dependências para as fases 3 e 4

- **Fase 3 (OpenBot):** o `target` do manifesto de instalação e a recusa de `--target openbot` são o ponto de
  encaixe; o adapter `openbot` entra em `adapters` e na derivação do conjunto gerenciado; o contrato de
  provisionamento (autenticação, escopo, consulta e atualização de bots) segue em aberto. A instalação combinada
  local + OpenBot exige declaração explícita e estado separado por alvo.
- **Fase 4 (roteamento):** o launcher que resolve runtime antes da sessão reaproveita `--root`, o manifesto de
  instalação e a lista de adapters; o roteamento não existe na fase 2.

### Decisões da fase 2

- **Proposta (agente) — `CLAUDE.md` como `section`, não como arquivo.** O `CLAUDE.md` é do projeto; só a seção
  `## Contrato do harness` é do harness. Alternativa rejeitada: gerenciar o arquivo inteiro, que sobrescreveria o
  acordo de trabalho do projeto. Para a seção bastar sozinha, as evidências do adapter Claude que estavam em outras
  partes do `CLAUDE.md` do template passaram para dentro dela (linhas aditivas: aprovações humanas e gates do
  repositório).
- **Proposta (agente) — conflito explícito, sem overlay por acréscimo nesta fase.** A preservação vem do merge de três
  vias, do arquivo local intocado em conflito e da área do projeto fora das seções gerenciadas. Overlay por acréscimo
  (um arquivo local concatenado ao gerenciado) mudaria o checksum instalado e o que o `AGENTS.md` do Codex lê; fica
  para quando houver pedido real. Alternativa rejeitada: marcas de conflito gravadas no arquivo local, que quebrariam
  as instruções que o Codex e o Claude leem.
- **Proposta (agente) — apagar localmente é customização.** O `update` não recria sozinho um arquivo gerenciado
  removido pelo projeto (`keep`/`missing`), e `resolve --take-incoming` o recria.
- **Proposta (agente) — migrações = mudança do conjunto de arquivos.** Arquivo novo, removido ou renomeado
  (remoção mais criação) é tratado pelas regras por arquivo, sem lista de migrações no `release.json`. Migração de dados
  não existe ainda; quando existir, entra como campo versionado no manifesto de release, com validação, repetição e
  reversão (o backup já cobre a reversão).
- **Proposta (agente) — ganchos de falha por variável de ambiente** para exercitar "interrupção em cada etapa" sem
  mockar o sistema de arquivos; só têm efeito se a variável estiver definida.
- **Proposta (agente) — sem trava de execução concorrente** nesta fase (limite conhecido): duas CLIs gravando no mesmo
  projeto ao mesmo tempo não são protegidas.
- **Proposta (agente) — chaves do manifesto de instalação em ordem alfabética, sem horário nem caminho absoluto.**
  Dois `install` do mesmo pacote produzem o mesmo `.k0d3r/install.json` byte a byte, o que torna a repetição
  verificável por comparação de arquivos. Os arquivos do pacote `scripts/harness/routing-policy.mjs` (quando existe)
  e `harness/routing/policy.json` entram no conjunto gerenciado (o primeiro por lista, o segundo por `harness/**`).
- **Proposta (agente) — reinstalar a mesma versão não grava nada novo.** `install` sobre projeto já instalado na mesma
  versão e sem edições é um no-op (`unchanged`, sem backup nem entrada no diário); com edições locais, as mesmas
  regras do `update` valem. Os ganchos de falha (`K0D3R_FAIL_AFTER_WRITES` e `K0D3R_CRASH_AFTER_WRITES`) contam as operações
  na ordem de aplicação: arquivos do projeto, depois o estado em `.k0d3r/` e, por último, o manifesto; uma falha
  injetada antes da última operação deixa o manifesto antigo e dispara a restauração do backup.
- **Nota de execução — um teste da fatia A foi corrigido por mim.** O teste `c6` afirmava que não existia o diretório
  `.k0d3r/backups` depois de uma instalação em projeto vazio, o que contradiz o critério de backup (toda mudança em
  projeto já existente tem diário); removi só essa afirmação e o restante do teste ficou como o test-author escreveu.
  Os demais testes das quatro fatias não foram alterados.
- **Revisão de contexto limpo (`code-reviewer`) — achados tratados.** Um HIGH e quatro MEDIUM, todos corrigidos com
  teste de regressão (`k0d3r-review-fixes.test.mjs` e `harness-review-fixes.test.mjs`, ambos escritos por mim depois da
  implementação, não pelo test-author): backup sem `journal.json` (falha antes de gravar no projeto) deixava a CLI
  travada, e agora o backup incompleto é removido e uma sobra sem journal é ignorada; o journal só vale com caminhos
  relativos normalizados; `.git/` e `.github/` nunca entram no conjunto gerenciado; `release` com o `release.json`
  anterior ilegível falha em vez de reiniciar a versão; o manifesto de instalação exige `kind` `file` ou `section` e
  `base` sha256; no `check`, os caminhos em `harness/openbot/` não aceitam `..` nem `.`. Também: `runtime` herdado de
  `Object.prototype` no `routing-policy.mjs` virou violação, e a mensagem sobre o `.claude/` diz que só os arquivos
  citados pelos manifestos dos adapters são instalados. **Não tratado (aceito):** o `guard-shell` trata `k0d3r` como
  portão e bloqueia também `status | jq`; é falso positivo conhecido, contornável com redirecionamento a arquivo.
- **Revisão do Factory Reviewer (segunda rodada) — reprovou com 1 alta e 2 médias; as três foram corrigidas, cada uma
  com teste de regressão e prova por mutante.** (1) A gravação atômica usava um temporário de nome previsível
  (`<arquivo>.k0d3r-tmp-<pid>`) aberto com `w`: um link simbólico plantado no projeto com esse nome fazia o `install`
  gravar fora da raiz e deixar o destino como link. Agora o nome leva um sufixo aleatório, a criação é exclusiva
  (`wx`, que não segue link) e o temporário é removido se a gravação falha. (2) O rollback não conferia a cópia de
  backup com o `before` do journal; agora todas as cópias são lidas e comparadas por sha256 **antes** de qualquer
  gravação, e uma cópia alterada ou ausente recusa o rollback (inclusive no `--dry-run`). (3) O `loadPackage` agora
  recusa caminho repetido no `release.json` e `kind`/`heading` diferentes do conjunto derivado do próprio pacote,
  antes de ler o conteúdo: um `release.json` não decide como o arquivo é aplicado.
- Limite: o `.claude/` do projeto-alvo (agents, skills, hooks, `settings.json`, as outras rules) não é instalado: o
  comando `/k0d3r-task` instalado chama agents que o projeto precisa ter. A CLI imprime esse passo manual (e o da
  linha na tabela de portões do `CLAUDE.md` e do `VERIFY_GATES` do `guard-shell`), e a decisão de gerenciar mais
  partes do toolset fica para a pessoa.

### Checklist da fase 2 (feito vs pendente)

- [x] Plano da fase 2 escrito; adapter Claude autossuficiente na seção gerenciada
- [x] Fatia A: release e instalação (testes verdes)
- [x] Fatia B: update, merge, status e resolve (testes verdes)
- [x] Fatia C: backup, rollback e falhas (testes verdes)
- [x] Fatia D: integração e documentação (inclui o portão no `guard-shell` e o `release --check` do repositório)
- [x] Verificação por `acceptance-verifier` (30 critérios: visto funcionando) e revisão de código (achados tratados)

---

## Plano de build — fase 3 (bundle OpenBot guiado) (seção de plano)

> Seção de plano, aparada na graduação. Atualização aprovada pelo usuário em 2026-12-03, via coordenador. Confirmada pela pessoa na sessão de 2026-12-03 (ver "Plano de build — correções da validação").

### Limitação aceita e mudança em relação à spec

**Decisão da pessoa (2026-12-03):** a CLI local **não provisiona o OpenBot automaticamente**. O alvo OpenBot passa a
ser um **bundle guiado** versionado no repositório (instruções, skill do coordenador e manifesto de papéis) que um
coordenador, dentro de uma sessão OpenBot, lê para reconciliar (criar ou atualizar) os bots com as ferramentas
nativas da plataforma. O `k0d3r install` e o `update` locais só instalam e atualizam esse bundle, como parte de
`harness/**`; o processo de OpenBot começa numa sessão ou agente OpenBot, nunca na CLI.

Isso substitui, **por decisão da pessoa**, o comportamento descrito na spec acima ("`k0d3r install` com alvo OpenBot
provisiona os bots", critérios de aceite 7 e, no que depende da CLI, 9). Continuam valendo: bots por papel, IDs
estáveis, repetição sem duplicar, atualização que preserva configuração local e nenhum segredo copiado. Não usa
API interna nem segredo, e nenhum bot da conta é criado ou editado por esta entrega.

### Escopo da fase 3

Entra: o manifesto de papéis (`bundle.json`), uma instrução por papel com bloco gerenciado, a skill do coordenador
com o procedimento de reconciliação, o adapter `openbot` (mesmo contrato do core, com evidências nos arquivos do
bundle), e a verificação estática do bundle no `harness-contract.mjs check`.

Não entra: provisionar ou editar bots, chamar ferramenta ou API do OpenBot, publicar, escolher provedor e modelo de
cada bot (campos locais), instalação combinada local + OpenBot no mesmo projeto.

### Arquivos da fase 3

| Arquivo | Papel |
| --- | --- |
| `harness/openbot/bundle.json` | Manifesto de papéis: versão, identidade estável dos bots, campos gerenciados e locais, política de reconciliação |
| `harness/openbot/instructions/<papel>.md` (cinco) | Instrução de cada bot, com um bloco gerenciado delimitado |
| `harness/openbot/coordinator/SKILL.md` | Procedimento que o coordenador OpenBot segue para reconciliar |
| `harness/adapters/openbot.json` | Manifesto do adapter OpenBot, com a cobertura do contrato |

### `harness/openbot/bundle.json`

```json
{
  "bundleVersion": "0.1.0",
  "contractVersion": 1,
  "identity": { "scheme": "marker", "marker": "k0d3r-harness:key=<key>", "where": "description" },
  "coordinator": { "key": "k0d3r.coordinator", "skill": "harness/openbot/coordinator/SKILL.md" },
  "bots": [
    { "key": "k0d3r.triage", "role": "triage", "title": "Triagem & PM", "summary": "…",
      "instructions": "harness/openbot/instructions/triage.md", "mutatesCode": false }
  ],
  "managedFields": ["title", "summary", "instructions-block"],
  "localFields": ["name", "provider", "model", "effort", "integrations", "schedule", "memory", "files", "instructions-outside-block"],
  "reconcile": {
    "match": "marker", "onMissing": "create-after-approval", "onFound": "update-managed-fields",
    "onDuplicate": "stop-and-ask", "onRemovedFromBundle": "keep", "delete": "never",
    "approval": "required", "secrets": "never"
  }
}
```

- `bundleVersion` é semver `X.Y.Z`; `contractVersion` é o do core. Os bots são exatamente cinco, um por papel do
  core, com `key` igual a `k0d3r.<id do papel>` (a identidade estável: não depende de nenhum ID da plataforma),
  `title` igual ao do papel no core e `mutatesCode` igual ao do core.
- **Identidade:** o coordenador acha um bot pelo marcador `k0d3r-harness:key=<key>` na descrição dele; quem não tem
  o marcador não é do bundle. Dois bots com o mesmo marcador: o coordenador para e pergunta.
- **Política de customização:** `managedFields` (e só eles) são sobrescritos pela reconciliação; `localFields` nunca.
  `provider`, `model`, `effort`, `name`, integrações, agenda, memória, arquivos e todo o texto da instrução **fora**
  do bloco gerenciado pertencem a quem usa o bot. Os dois conjuntos não se sobrepõem, e `provider`, `model` e
  `effort` têm de estar em `localFields`: o bundle não escolhe modelo.
- **Bloco gerenciado:** cada arquivo de instrução tem exatamente um bloco entre `<!-- k0d3r-harness:begin key=<key> -->`
  e `<!-- k0d3r-harness:end -->`, com o `key` do bot. A reconciliação troca só o conteúdo do bloco.
- `reconcile` tem exatamente os valores acima: criar só depois de aprovação humana, atualizar só os campos
  gerenciados, nunca apagar (bot que saiu do bundle é mantido e o coordenador avisa), parar e perguntar em duplicata, e
  nunca copiar segredo.
- O bundle e as instruções não citam nome de modelo (aliases de Claude, nomes de modelos OpenAI) nem caminhos de
  outro adapter (`.claude/`, `.codex/`, `.agents/`).

### Adapter `openbot`

Mesmo formato do manifesto de adapter da fase 1, com estas diferenças: `runtime.kind` é `openbot` (para o adapter
`openbot` e só para ele; os demais seguem `local`); `realizedAs` é `persistent-bot` em todos os papéis (valor que só
o adapter `openbot` aceita); `runtime.crossSessionMessaging` é `true` e exige `runtime.coordinatorMediated: true`: só o
coordenador envia mensagens aos bots, com o contexto e os artefatos estritamente necessários, e o fluxo local continua
sem canais; `entry.file` e todo `evidence.file` ficam em `harness/openbot/`; `routing.source` é `"openbot-bot-config"`
(o provedor e o modelo de cada bot são campos locais). O adapter `openbot` é opcional no `check` (os fixtures da
fase 1 não o têm), mas, existindo o arquivo ou o `bundle.json`, ele e o bundle passam a ser exigidos e validados.
Isolamento de provedor: o manifesto não cita `.claude/`, `.codex/`, `.agents/` nem nome de modelo.

### `check` estendido (critérios de aceite da fase 3)

Os critérios valem para `node scripts/harness/harness-contract.mjs check [--root]` (mesmos códigos de saída da fase 1).
Nos testes, os fixtures da fase 1 ganham o bundle e o adapter `openbot`; um fixture sem os dois continua saindo 0.

1. Com core, adapters `claude`, `codex` e `openbot` e um bundle válidos, `check` sai 0.
2. Bundle inválido sai 1 nomeando o arquivo e o problema: `bundleVersion` fora de semver; `contractVersion` diferente do
   core; número de bots diferente de cinco, papel faltando, repetido ou desconhecido; `key` diferente de
   `k0d3r.<papel>` ou repetida; `title` ou `mutatesCode` diferentes do core; instrução inexistente; JSON ilegível.
3. Bloco gerenciado: instrução sem o bloco, com mais de um, ou com `key` diferente do bot sai 1.
4. Política: `managedFields` ou `localFields` diferentes dos conjuntos acima, campos em comum, `provider`, `model` ou
   `effort` fora de `localFields`, ou `reconcile` com qualquer valor diferente (por exemplo `delete` que não seja
   `never`) sai 1.
5. O bundle, as instruções e a skill do coordenador com nome de modelo (aliases `fable`, `opus`, `sonnet`, `haiku` como
   palavra inteira, ou `gpt-`) ou com `.claude/`, `.codex/` ou `.agents/` saem 1; o mesmo vale para o manifesto
   `openbot`. Segredos: a regra de chaves e valores da fase 1 vale para o `bundle.json` e para o adapter.
6. Adapter `openbot`: `runtime.kind` diferente de `openbot`, `crossSessionMessaging` sem `coordinatorMediated`,
   `realizedAs` diferente de `persistent-bot`, evidência fora de `harness/openbot/`, ou o contrato descoberto sem
   cobertura (id faltando ou a mais, texto que o arquivo não tem) saem 1, como nos demais adapters. Um adapter
   `claude` ou `codex` com `kind: openbot` ou `persistent-bot` continua saindo 1.
7. Existindo `harness/adapters/openbot.json` sem `bundle.json`, ou o contrário, `check` sai 1 nomeando o que falta.
8. Instalação: o `release` e o `install` locais da fase 2 incluem o bundle e o adapter `openbot` no conjunto
   gerenciado, e o `check` no projeto-alvo, depois do `install`, sai 0 com os três adapters.
9. A skill do coordenador existe com frontmatter `name: k0d3r-openbot-coordinator` e `description` não vazia, e o texto
   exige: aprovação humana antes de criar ou editar bot, atualizar só os campos gerenciados, nunca apagar, nunca
   usar API interna nem segredo, procurar pelo marcador (e parar na duplicata) e registrar o resultado. Isso é
   conferido por evidência de texto do próprio adapter `openbot`, não por execução na plataforma.

Limite: nada disso prova que um coordenador real reconcilia certo; só que o bundle é consistente e que o texto que o
guia impõe as regras. A execução na plataforma (criar de fato os bots) depende de aprovação e de uma sessão OpenBot
e fica fora desta entrega.

### Fatia e definição de pronto (fase 3)

Uma fatia (critérios 1–9). Pronto: testes verdes, os portões do `CLAUDE.md` com saída 0, `acceptance-verifier` sem
**falhou**, nenhum bot criado ou editado, nenhum commit sem aprovação.

### Decisões e registro da execução (fase 3)

- **Proposta (agente) — onde ficou cada evidência do adapter `openbot`.** Papéis e artefatos têm a evidência na
  instrução do bot que produz o artefato; aprovações e invariantes, na skill do coordenador, que é quem as impõe aos
  bots. Todas as 26 ids do contrato têm cobertura, conferida pelo `check`.
- **Proposta (agente) — o `check` confere mais do que os critérios pedem, em pontos pequenos:** o frontmatter da skill
  (`name` e `description`), `identity` e `coordinator.key` com os valores fixos, o caminho de cada instrução dentro de
  `harness/openbot/` e `crossSessionMessaging: false` num adapter `openbot` (recusado). A exigência de `provider`,
  `model` e `effort` em `localFields` é redundante com a comparação exata do conjunto de `localFields`; ficou como
  mensagem própria, mais clara.
- **Proposta (agente) — critério 9 também tem trava no `check`, por um bloco opcional `skillRules` do adapter
  `openbot`.** O `acceptance-verifier` mostrou que, só com a cobertura de aprovações e invariantes, apagar da skill
  frases como "Nunca apague" não era pego pelo `check`. O adapter real traz oito regras (`human-approval`,
  `managed-fields-only`, `never-delete`, `no-internal-api`, `no-secrets`, `marker-lookup`, `stop-on-duplicate`,
  `record-result`), cada uma com evidência de texto na skill; o bloco é opcional (os fixtures da fase 3 não o têm),
  mas, existindo, exige as oito, nem mais nem menos. Limite: quem remove o bloco do adapter também remove a trava,
  e os testes `c9:` sobre a skill real continuam como segunda trava.
- **Nenhuma execução na plataforma.** Nenhum bot foi criado ou editado, nenhuma ferramenta nem API do OpenBot foi
  chamada; a skill nomeia as ferramentas nativas só em termos genéricos (listar, criar e atualizar agentes), porque o
  nome exato delas é descoberto na sessão.
- **Pendente de decisão da pessoa:** executar a reconciliação de verdade numa sessão OpenBot (cria bots na conta,
  precisa de aprovação e de uma sessão), o texto final das instruções de cada bot e a instalação combinada local +
  OpenBot no mesmo projeto.

### Checklist da fase 3

- [x] Limitação aceita registrada
- [x] Bundle, instruções, skill e adapter `openbot`
- [x] `check` estendido e testes (testes de `harness-openbot.test.mjs` e da fase 1 verdes)
- [x] Verificação por `acceptance-verifier` (9 critérios: visto funcionando) e revisão de código

---

## Plano de build — fase 4, parte declarativa (seção de plano)

> Seção de plano. Aprovação: 2026-12-03, via coordenador ("avance o que for possível da fase 4 sem inventar IDs de
> modelo"). O roteamento automático ao abrir sessões e a matriz de paridade nos quatro ambientes continuam pendentes. Confirmada pela pessoa na sessão de 2026-12-03 (ver "Plano de build — correções da validação").

### Escopo

Entra: o schema da política declarativa de roteamento, perfis por provedor, a validação (`check`) e um resolvedor
determinístico e somente leitura (`resolve`), que recebe a disponibilidade como entrada e devolve o perfil escolhido
com a razão. Não entra: abrir sessão, chamar `claude` ou `codex`, verificar autenticação de verdade, trocar de
provedor numa sessão aberta, escolher modelo ou esforço concretos do Codex (**pendente de escolha do usuário**), a
política default aprovada e a matriz de paridade.

### Arquivos

| Arquivo | Papel |
| --- | --- |
| `harness/routing/policy.json` | Política e perfis declarativos (rascunho, `status: "draft"`) |
| `scripts/harness/routing-policy.mjs` | `check [--root]` e `resolve --class <c> --available <runtimes> [--json] [--root]` |
| `scripts/harness/routing-policy.test.mjs` | Testes |

### Formato (`harness/routing/policy.json`)

```json
{
  "policyVersion": 1,
  "contractVersion": 1,
  "status": "draft",
  "profiles": {
    "claude-orchestrator": { "provider": "anthropic", "runtime": "claude-code", "level": "fronteira" },
    "codex-default": { "provider": "openai", "runtime": "codex", "model": null, "effort": null }
  },
  "classes": {
    "low": { "primary": "claude-orchestrator", "fallback": [] },
    "medium": { "primary": "claude-orchestrator", "fallback": [] },
    "high": { "primary": "claude-orchestrator", "fallback": [] }
  },
  "fallback": { "crossProvider": false },
  "pending": ["modelo e esforço do Codex", "perfis por classe de tarefa e critérios de custo e qualidade"]
}
```

- `policyVersion` é inteiro 1; `contractVersion` é o do core; `status` é `draft` ou `approved`.
- **Perfis** (nomes `^[a-z0-9-]+$`): `runtime` `claude-code` tem `provider` `anthropic` e `level`, que precisa existir em
  `niveis` do `.claude/model-routing.json` (os níveis e seus modelos continuam sendo desse arquivo; a política não
  repete nem inventa nome de modelo) e **não** tem `model` nem `effort`; `runtime` `codex` tem `provider` `openai` e as
  chaves `model` e `effort`, cada uma string não vazia ou `null` (`null` = escolha pendente do usuário). Outro `runtime`
  ou chave desconhecida sai 1. O nome de modelo é específico do provedor: um alias Claude (`fable`, `opus`, `sonnet`,
  `haiku`, palavra inteira) em perfil Codex, ou um valor que comece por `gpt-` num perfil Claude, sai 1.
- **Classes:** exatamente `low`, `medium` e `high`; cada uma com `primary` (um perfil existente) e `fallback` (lista de
  perfis existentes, sem repetição e sem o `primary`). Um perfil de `fallback` de **outro provedor** que o do `primary`
  só é aceito com `fallback.crossProvider: true`; sem isso, a política é inválida (nada de troca silenciosa de
  assinatura).
- `status: "approved"` exige que todo perfil usado por uma classe esteja completo (um perfil Codex com `model` ou
  `effort` `null` impede a aprovação).
- Segredos: a regra de chaves e valores da fase 1 vale para a política.
- `pending` é uma lista de textos livres (decisões em aberto); aceita vazia.

### `resolve`

`node scripts/harness/routing-policy.mjs resolve --class <low|medium|high> --available <runtime[,runtime]> [--json]
[--root <dir>]`: `--available` é a lista de runtimes que a pessoa declara usáveis (autenticados); a ferramenta não
verifica autenticação. Percorre `[primary, ...fallback]` na ordem, e escolhe o primeiro perfil cujo `runtime` está
disponível **e** que está completo; um perfil Codex com `model` `null` é pulado com a razão `model-pending`; um
perfil cujo runtime não está em `--available` é pulado com `unavailable`. Escolhendo o `primary`, `fallbackUsed` é
`false`; escolhendo outro, `true`. Sem nenhum perfil escolhível, falha. A resposta (com `--json`, um objeto em uma
linha; sem ela, linhas legíveis) traz: `ok`, `class`, `selected` (id do perfil, ou `null`), `runtime`, `fallbackUsed`,
`policyStatus`, `reason` (texto determinístico) e `skipped` (lista de `{profile, reason}`). Mesma entrada, mesma
saída. Códigos: 0 perfil escolhido; 1 política inválida ou nenhum perfil escolhível (mensagem clara: o que foi
pulado e por quê); 2 uso incorreto (classe ou `--available` ausente ou desconhecido, `--root` inexistente). Não
escreve nada.

### Critérios de aceite da fase 4 (parte declarativa)

1. `check` sai 0 com a política de exemplo acima e uma raiz com `.claude/model-routing.json` contendo o nível usado.
2. Política inválida sai 1 nomeando perfil ou classe: JSON ilegível ou ausente; `policyVersion`, `contractVersion` ou
   `status` inválidos; runtime ou chave desconhecidos; `level` que não existe em `niveis`; `model`/`effort` num perfil
   Claude; alias Claude num perfil Codex e `gpt-` num perfil Claude; classe faltando, a mais, `primary` ou `fallback`
   inexistente, repetição, `primary` dentro do `fallback`.
3. Fallback entre provedores sem `fallback.crossProvider: true` sai 1; com `true`, é aceito.
4. `status: "approved"` com perfil Codex incompleto sai 1; `draft` com ele sai 0.
5. `resolve` com o `primary` disponível escolhe o `primary` (`fallbackUsed: false`); sem o runtime do `primary` e com
   fallback declarado e disponível, escolhe o fallback (`fallbackUsed: true`, razão e `skipped` registrados); sem
   fallback, sai 1 com `unavailable` listado; o mesmo vale quando o `primary` é um perfil Codex incompleto
   (`model-pending`). Nunca escolhe um perfil de runtime fora de `--available`.
6. Sem `crossProvider`, `resolve` nunca devolve perfil de outro provedor que o do `primary`, nem com o outro runtime
   disponível.
7. O resultado é determinístico (duas chamadas, mesma saída) e a ferramenta não escreve nada na raiz.
8. Uso incorreto (classe desconhecida ou ausente, `--available` ausente ou com runtime desconhecido, `--root`
   inexistente, subcomando desconhecido) sai 2.
9. A política real do repositório (`harness/routing/policy.json`) passa no `check` contra o `.claude/model-routing.json`
   real, tem `status` `draft`, perfis Codex com `model` e `effort` `null` e `crossProvider` `false`, e `resolve
   --class medium --available claude-code` escolhe o perfil Claude; `--available codex` falha com `unavailable` e
   com `model-pending` registrados conforme o caso.
10. A política entra no conjunto gerenciado da fase 2 (`harness/**`) e o `check` dela passa no projeto-alvo se o alvo
    tiver o `.claude/model-routing.json`; no alvo sem esse arquivo, `check` sai 1 nomeando o arquivo ausente.

### Decisões e pendências da fase 4 (parte declarativa)

- **Proposta (agente) — a política rascunho aponta todas as classes para o nível `fronteira` do Claude.** É o
  `orquestrador` que o fluxo Claude já usa; nenhum nome de modelo novo é escolhido. Os perfis por classe, os critérios
  de custo e qualidade e o modelo e esforço do Codex são decisão da pessoa e ficam em `pending`.
- **Proposta (agente) — `resolve` recebe a disponibilidade como entrada.** Verificar autenticação de verdade exige
  chamar o provedor e é do launcher de sessão (pendente). Isso mantém o resolvedor puro, testável e sem credencial.
- **Pendente de decisão do usuário:** modelo e esforço do Codex; perfis por classe; se o fallback entre provedores
  será permitido (hoje não); a matriz de versões mínimas; a integração com o launcher que abre a sessão.

### Decisões e registro da execução (parte declarativa da fase 4)

- **Proposta (agente) — o `.claude/model-routing.json` só é exigido quando há perfil Claude** na política: uma
  política só com perfis Codex não depende dele. Com perfil Claude e sem o arquivo, `check` sai 1 nomeando o arquivo.
- **Proposta (agente) — perfil Codex "incompleto" é `model` ou `effort` `null`**, no `approved` e no `resolve`
  (`model-pending`). A spec só citava `model`; o `effort` `null` tem o mesmo efeito porque a escolha continua pendente.
- **Proposta (agente) — chave desconhecida no topo da política e em `fallback` é recusada, `pending` é obrigatório**
  (lista de textos, pode ser vazia), e o `resolve --json` com falha imprime o objeto com `ok: false` (e `selected`
  `null`) em uma linha, além de sair 1, para o chamador não precisar interpretar texto.
- A regra de segredos da fase 1 foi copiada para o `routing-policy.mjs` (o `harness-contract.mjs` roda ao ser
  importado, então não dá para reaproveitá-la por importação); as duas cópias estão cobertas por testes.
- A política rascunho aponta as três classes para o nível `fronteira` e não escolhe nenhum nome de modelo. O
  `resolve` não verifica autenticação: a disponibilidade é declarada por quem chama.

### Checklist da fase 4 (parte declarativa)

- [x] Política rascunho, `check` e `resolve`, com testes (testes verdes)
- [x] Verificação por `acceptance-verifier` (10 critérios: visto funcionando) e revisão de código

---

## Plano de build — correções da validação (seção de plano)

> Seção de plano, aparada na graduação. Origem: a validação da branch `bot/hybrid-harness-spec` em 2026-12-03
> (portões, mutantes dos portões, CLI em projetos descartáveis, a mesma tarefa no Claude e no Codex, e as
> revisões de código, de segurança e de aceite). Via da `/k0d3r-task`: **editar a spec**, porque a spec ainda está
> em `in-progress/` e as correções mudam comportamento e contrato das fases já construídas.

**Decisões da pessoa na entrevista (2026-12-03):**

1. As correções são commitadas direto na `bot/hybrid-harness-spec`.
2. No Codex, todo plano espera aceite humano, em qualquer impacto (ver "Invariantes do fluxo" e "Decisões").
3. A divisão entre o entregue e o pendente acontece no fim desta tarefa, com a graduação pedida à parte.
4. As aprovações das fases 1 a 4, registradas acima como "via coordenador", foram confirmadas pela pessoa.

### Achados que esta seção corrige (estado antes)

| Id | Achado | Reprodução em 2026-12-03 |
| --- | --- | --- |
| S1 | Um journal plantado em `.k0d3r/backups/NNNN/` faz o `rollback --yes` gravar fora do conjunto gerenciado | journal com `.claude/settings.local.json` e `state: in-progress`: o `update` recusa e manda rodar `rollback`; o `rollback --yes` cria o arquivo, sem `--force` |
| S2 | A recusa de `.git/` depende de caixa e só olha o início do caminho (`safeRel`) | o mesmo journal com `.GIT/info/pwned-marker`: o `rollback --yes` cria `.git/info/pwned-marker` (macOS, FS sem distinção de caixa) |
| S3 | Um manifesto plantado faz o `update` apagar caminhos fora do conjunto gerenciado | relatado pelo `security-reviewer`: entradas `src.txt` e `.GIT/HEAD` no `install.json` foram apagadas; não reproduzido pela sessão |
| S4 | Com `.k0d3r/backups` como link simbólico, o backup é gravado fora da raiz | `install --yes` gravou `0001/journal.json` e `0001/files/CLAUDE.md` no destino do link |
| B1 | `CLAUDE.md` em CRLF: a seção não é achada | `update` marca `conflict CLAUDE.md (deleted-locally)`; `resolve --take-incoming` deixa duas linhas `## Contrato do harness` |
| B2 | `routing-policy check` falha num projeto instalado | sai 1 com `.claude/model-routing.json: arquivo ausente`; o arquivo não é instalado |
| G1 | Apagar o limite de três ciclos só da skill do Codex passa no `check` | o adapter `codex` aponta a evidência de `fix-cycle-limit` só para o `AGENTS.md` |
| G2 | `routing-policy check` aceita qualquer `effort` no perfil Codex | `"effort": "altissimo"` sai 0; a observação do portão no `CLAUDE.md` promete "sem modelo inventado" |
| G3 | O aceite do plano no Codex depende do impacto | `AGENTS.md` › "Paradas de aprovação" condiciona a parada a `medium`/`high`; o contrato e a skill param sempre |
| D1 | O texto da spec e do README diverge do entregue | `/geronimo` no corpo; critérios 7 e 9 do corpo substituídos sem marca; README diz que o Codex "descobre a skill", o que não foi demonstrado; tabela da fase 2 cita `scripts/k0d3r/k0d3r.test.mjs`, que não existe; checklist da fase 1 com a verificação em aberto |

### Escopo

Entra: as fatias A a F abaixo. Não entra: launcher, matriz de paridade, provisionamento real de bots, assinatura
do pacote, e os achados menores da validação, que viram linhas no backlog na fatia F.

### Fatia A — caminhos que a CLI aceita (S1, S2, S3)

**Proposta (agente) — uma lista de raízes permitidas no lugar da lista de proibidos.** Um caminho de projeto só é
aceito se cair numa destas raízes: `AGENTS.md`, `CLAUDE.md`, `harness/`, `.agents/skills/k0d3r-task/`,
`scripts/harness/`, `.claude/commands/` e `.claude/rules/`. A comparação ignora caixa, e um segmento `.git` ou
`.k0d3r` em qualquer posição é recusado. O estado da CLI só aceita `.k0d3r/install.json`, `.k0d3r/.gitignore`,
`.k0d3r/base/<caminho permitido>` e `.k0d3r/conflicts/<caminho permitido>`. A regra vale para o `release.json`, a
evidência dos adapters, as entradas do manifesto de instalação e as entradas do journal. Alternativa rejeitada:
só corrigir a caixa do `.git`, que deixa `.claude/settings.local.json`, `.husky/` e `.vscode/` abertos.

Critérios de aceite:

- **A1.** Um pacote cujo adapter aponta evidência para `.git/x`, `.GIT/x`, `sub/.git/x`, `.K0D3R/x`,
  `.claude/settings.local.json` ou `src/x`: `release` e `install` saem 1 e a mensagem nomeia o caminho; nenhum
  arquivo é criado no projeto.
- **A2.** Um `install.json` com uma entrada fora das raízes (`src.txt`, `.GIT/HEAD`, `.claude/settings.json`):
  `update`, `status`, `resolve` e `rollback` saem 1 nomeando o caminho, e nenhum arquivo do projeto é apagado nem
  criado.
- **A3.** Um journal com uma entrada fora das raízes ou do estado permitido (`.claude/settings.local.json`,
  `.GIT/info/x`, `.k0d3r/qualquer`): `rollback` sai 1 nomeando o caminho, com e sem `--force`, e nada é gravado.
- **A4.** Os caminhos legítimos continuam funcionando: os testes existentes da CLI passam, e o pacote real instala,
  atualiza, resolve e desfaz como antes.

### Fatia B — diretório de estado (S4)

- **B1.** Se qualquer componente sob `.k0d3r` for link simbólico (o próprio `.k0d3r`, `backups`, `backups/NNNN` e
  o que fica dentro dele, como `files/` e `discarded/`, `base`, `conflicts` e os subdiretórios deles), todo comando
  que grava sai 1 antes de gravar, nomeando o caminho, e nada aparece no destino do link. *(Redação ampliada na
  revisão de 2026-12-03; a anterior listava só `.k0d3r`, `backups`, `backups/NNNN`, `base` e `conflicts`.)*
- **B2.** Os comandos só de leitura (`status`) também recusam ler journals por um `.k0d3r/backups` que é link, com
  a mesma mensagem.

**Proposta (agente) — fica de fora a recusa de backup versionado no git** (sugestão do `security-reviewer`): com a
fatia A, um journal plantado só alcança arquivos gerenciados, que quem consegue plantar o journal já consegue
versionar direto. Vai para o backlog.

### Fatia C — CRLF (B1)

- **C1.** Com o `CLAUDE.md` instalado e convertido para CRLF, um `update` de um pacote que muda a seção troca a
  seção sem conflito; o arquivo fica com uma só linha `## Contrato do harness` e todas as linhas terminam em CRLF.
- **C2.** No mesmo arquivo em CRLF, depois de um conflito na seção, `resolve CLAUDE.md --take-incoming` e
  `--keep-local` deixam uma só seção, e o arquivo continua em CRLF.
- **C3.** `install` num `CLAUDE.md` em CRLF sem a seção anexa a seção com fim de linha CRLF.
- **C4.** **Proposta (agente):** um arquivo do tipo `file` (por exemplo o `AGENTS.md`) cujo conteúdo local difere
  da base só no fim de linha conta como não editado: o `update` grava o conteúdo novo no fim de linha do arquivo
  local, sem conflito. Um arquivo com edição de verdade, além do fim de linha, continua no merge de três vias.

### Fatia D — portões (B2, G1, G2, G3)

- **D1.** Num projeto sem `.claude/model-routing.json`, `routing-policy check` sai 0 e imprime uma linha dizendo
  que os níveis dos perfis Claude não foram conferidos porque o arquivo falta; `resolve` funciona. Com o arquivo
  presente, um `level` que não existe nele continua saindo 1. **Proposta (agente)**, no lugar de instalar o
  arquivo: ele é do projeto (níveis dos agents de `.claude/agents/`, que a CLI não instala).
- **D2.** O `effort` de um perfil Codex fora de `none`, `minimal`, `low`, `medium`, `high`, `xhigh`, `max`,
  `ultra` e `persistent` faz o `check` sair 1, nomeando o perfil. Fonte: o enum `ReasoningEffort` do Codex CLI
  (`codex-rs/protocol/src/openai_models.rs`). O `model` continua aceito como qualquer texto não vazio que não seja
  nome de modelo Claude, porque o Codex não publica uma lista fechada. A observação do portão no `CLAUDE.md` deixa de
  dizer "sem modelo inventado" e passa a dizer o que é conferido. **Proposta (agente):** o Codex aceita um
  esforço desconhecido como valor do modelo, e a política recusa, porque um valor fora da lista é quase sempre erro
  de digitação.
- **D3.** A `evidence` de um item do adapter aceita um objeto ou uma lista de objetos, e cada um é conferido. O
  adapter `codex` passa a exigir `fix-cycle-limit` e `plan-acceptance` no `AGENTS.md` **e** na skill: apagar a
  linha do limite de três ciclos só da skill faz o `check` sair 1, nomeando o arquivo da skill.
- **D4.** O `AGENTS.md` (seção "Paradas de aprovação") e a skill `k0d3r-task` do Codex dizem que todo plano para
  antes do Builder, em qualquer impacto. Um teste sobre os arquivos reais falha se a frase de aceite do plano num
  dos dois voltar a condicionar a parada a `medium`, `high`, infra, banco ou autenticação.

### Fatia E — textos da spec e do README (D1)

Sem código; conferida pelo `docs-check links` e pela leitura do `acceptance-verifier`.

- **E1.** O corpo da spec não cita `/geronimo`: a entrada local é a `/k0d3r-task` no Claude e a `$k0d3r-task` no
  Codex.
- **E2.** Os critérios 7 e 9 do corpo trazem, ao lado, a marca de que foram substituídos pela decisão da fase 3, com
  link para "Limitação aceita e mudança em relação à spec"; o primeiro item de "Fora de escopo" diz que a
  implementação foi aprovada por fases, com link para os planos.
- **E3.** O README, em "Usando o Codex", diz que a skill é carregada pela invocação `$k0d3r-task` e que a descoberta
  sem invocação não foi demonstrada.
- **E4.** A tabela de arquivos da fase 2 cita os arquivos de teste que existem; as contagens de testes das seções de
  plano batem com a execução ou são removidas; o checklist da fase 1 marca a verificação com a referência a esta
  validação; cada "via coordenador" ganha a confirmação da pessoa de 2026-12-03.

### Fatia F — divisão entre o entregue e o pendente (graduação; só com aprovação explícita na sessão)

Na entrega, a sessão pede a graduação. Com o sim da pessoa:

- **F1.** A spec vai para `docs/implemented/processo/harness-mult-runtime-atualizavel.md` descrevendo só o que roda:
  o contrato, os adapters Claude e Codex, o pacote OpenBot guiado, a CLI local e a política declarativa. As
  seções de plano saem, e o `conferido-em` é a data da graduação.
- **F2.** O que tem desenho aprovado e não foi construído vira spec em `docs/planned/processo/`: o launcher que
  roteia antes de abrir a sessão, a matriz de paridade nos quatro ambientes, o fallback autorizado entre
  provedores e o comando de remoção (critérios 2, 3, 4 e 10 do corpo, e a remoção de "Atualização").
- **F3.** O que não tem desenho vira linha em `docs/planned/backlog.md`: a reconciliação real numa sessão OpenBot, a
  instalação combinada local + OpenBot, e os achados menores da validação (ganchos de falha por variável de ambiente
  sem uma variável de teste explícita; `writeAtomic` que não preserva o modo do arquivo; `.k0d3r/.gitignore` já
  existente sem `backups/`; dotfiles entrando no pacote; temporários órfãos após queda; reconferência de link logo
  antes de gravar; testes do `merge3` e o comentário do cabeçalho que contradiz o código; os dois testes da CLI que
  passariam com o código errado; marcador de bot OpenBot aceito de qualquer dono; a recusa de backup versionado; e
  o Claude, chamado sem a `/k0d3r-task`, que tentou editar sem spec enquanto o Codex parou).
- **F4.** `docs-check links` e `docs-check diff` saem 0, e o doc de `implemented/` não afirma nada que o código não
  faça.

### Estratégia de testes

- Fatias A a D: testes escritos pelo `test-author` a partir desta seção, por fatia, nos arquivos de teste existentes
  da CLI e do harness, mais os mutantes da validação (G1, G2) como testes de regressão.
- Os ataques são montados em diretórios temporários, sem rede; os testes de caixa (`.GIT`) afirmam a recusa pela
  mensagem e pela ausência do arquivo, e não dependem de o FS distinguir caixa.
- Fatias E e F: `docs-check links`, `docs-check diff` e a leitura do `acceptance-verifier`.

### Ferramentas do ECC para esta tarefa (aprovadas com a spec em 2026-12-03)

- [x] `typescript-reviewer` (agent): revisor de TypeScript e JavaScript, com foco em Node e assincronia. Ajuda
  porque todo o código desta tarefa é Node e mexe em escrita de arquivo; entra na Etapa 3, ao lado do
  `code-reviewer` e do `security-reviewer`, no nível `padrao` do `model-routing.json`.

Regras de linguagem, desmarcadas (ficam no contexto de toda sessão): `typescript/coding-style`,
`typescript/patterns`, `typescript/testing`, `typescript/security`. Procurei no `.claude/ecc-sync/catalog.json`,
nos itens com `adopted: false` ligados a JavaScript, Node, CLI e segurança.

### Fatias, ordem e commits

1. **A** (A1–A4), 2. **B** (B1–B2), 3. **C** (C1–C4), 4. **D** (D1–D4), 5. **E** (E1–E4): um commit por fatia,
com todos os portões verdes e push depois de cada commit. 6. **F** (F1–F4), só depois da aprovação da graduação.
`release --check` precisa ser regenerado (`k0d3r.mjs release`) em toda fatia que muda arquivo gerenciado.

### Registro da execução das correções

- **Desvio técnico — teste do critério 12 da fase 1.** O teste "o diff de `.claude/` e `CLAUDE.md` contra a base só
  acrescenta linhas" comparava com `HEAD` e falhava em qualquer edição legítima do `.claude/` ainda não commitada
  (aqui, a adoção do `typescript-reviewer`), travando o portão de teste. Passou a rodar só com `K0D3R_BASE_REF`
  informado; sem ele, é pulado com o motivo.

- **Revisão de 2026-12-03 — achados corrigidos.** O `security-reviewer` gravou fora da raiz por links mais fundos
  que os da redação antiga do B1 (`backups/10000/files` com um `backups/9999` plantado, `backups/<id>/discarded` no
  `rollback --force`) e leu fora por `base/harness` e `backups/<id>/files`. A CLI agora percorre todo o `.k0d3r` com
  `lstat` antes de qualquer comando e de novo depois da confirmação, aceita ids de backup com quatro dígitos ou mais
  em ordem numérica e cria o diretório do backup com exclusividade. Casos de borda decididos na implementação, com
  testes da sessão em `scripts/k0d3r/k0d3r-review-hardening.test.mjs`, provados vermelhos contra o código anterior:
  - o manifesto e o release recusam dois caminhos que só diferem na caixa, o `CLAUDE.md` fora da grafia exata ou
    fora do tipo `section`, e o tipo `section` em outro arquivo; o `update` recusa remover um item do manifesto cuja
    grafia só difere na caixa de um caminho do pacote (uma chave `claude.md` apagava o `CLAUDE.md` inteiro);
  - o `rollback` recusa um `install.json` legível com caminho inseguro (A2), mas tolera um ilegível, que pode ser o
    que ele vai desfazer;
  - o `rollback` recusa journal com operação, estado ou versão fora do formato, e o release e o manifesto, nome de
    pacote fora de `[a-z0-9._-]`, porque esses campos vão para o terminal;
  - o `writeSection` não deixa mais um `\r` solto no fim de um `CLAUDE.md` em CRLF cuja seção fecha o arquivo; os
    testes C1 a C3 passaram a conferir isso;
  - o `routing-policy` trata um link quebrado no lugar do `.claude/model-routing.json` como presente e o recusa, em
    vez de avisar que o arquivo está ausente.
- **Segunda revisão de segurança (2026-12-03) — achados corrigidos**, com testes na mesma suíte, provados vermelhos
  contra o commit anterior:
  - toda saída da CLI escapa caracteres de controle (menos a quebra de linha), e caminhos com caractere de controle
    são recusados: um journal plantado escondia um `remove CLAUDE.md` do plano com sequências de escape;
  - o manifesto exige `contractVersion` inteiro e nomes de adapter no formato de nome, e o release também;
  - a leitura de um arquivo gerenciado recusa link em qualquer componente do caminho: um `harness/` trocado por link
    levava o conteúdo de fora para `.k0d3r/conflicts/`;
  - os ids de backup vão de quatro a nove dígitos, e no teto a CLI recusa em vez de criar um id que o filtro não vê
    (regressão da primeira revisão);
  - a comparação de caixa também normaliza a forma Unicode (NFC), para `café` em NFD e NFC contarem como o mesmo.
- **Risco aceito com a Fatia B.** Um journal plantado e interrompido (`in-progress`) faz o `rollback`, sem
  `--force`, gravar o conteúdo dele num caminho gerenciado, inclusive `.claude/rules/`, `.claude/commands/` e
  `scripts/harness/`, que são instrução de agente e código executado pelos portões. Quem consegue plantar o journal
  consegue versionar o mesmo conteúdo direto nesses caminhos; a recusa de backup versionado ficou no backlog, como a
  proposta aprovada da Fatia B diz.
- **Proposta (agente), em decisão — aceitar mais dois riscos da mesma classe**, achados na segunda revisão de
  segurança:
  - o mesmo journal plantado pode apagar ou trocar o `CLAUDE.md` inteiro, não só a seção;
  - um `install.json` plantado com um caminho gerenciado que o pacote não lista e a `base` igual ao arquivo atual
    faz o `update` apagar esse arquivo, com a linha `remove` no plano.

  Alternativa: conferir, no `rollback` e no `update`, que cada caminho a apagar ou trocar inteiro foi gravado pela
  própria CLI (por exemplo, pela base em `.k0d3r/base/`), o que pede desenho próprio.

### Checklist das correções

- [x] Validação, entrevista e esta seção de plano
- [x] Fatia A — caminhos aceitos
- [x] Fatia B — diretório de estado
- [x] Fatia C — CRLF
- [x] Fatia D — portões
- [x] Fatia E — textos
- [x] Verificação (`acceptance-verifier`) e revisões (duas rodadas de segurança; achados no registro acima)
- [ ] Fatia F — divisão, depois da aprovação da graduação
