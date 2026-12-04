---
codigo:
  - harness/core/contract.json
  - harness/adapters/claude.json
  - harness/adapters/codex.json
  - harness/adapters/openbot.json
  - harness/openbot/bundle.json
  - harness/openbot/coordinator/SKILL.md
  - harness/routing/policy.json
  - harness/release.json
  - scripts/harness/harness-contract.mjs
  - scripts/harness/harness-contract.test.mjs
  - scripts/harness/routing-policy.mjs
  - scripts/harness/codex-roles.mjs
  - scripts/harness/codex-guard.mjs
  - scripts/harness/shell-rules.mjs
  - .codex/hooks.json
  - .agents/skills/k0d3r-task/agents/openai.yaml
  - scripts/harness/routing-policy.test.mjs
  - scripts/k0d3r/k0d3r.mjs
  - scripts/k0d3r/merge3.mjs
  - AGENTS.md
  - .agents/skills/k0d3r-task/SKILL.md
conferido-em: 2026-12-04
---

# Harness híbrido e atualizável para Claude, Codex e OpenBot

## Propósito

Permitir que equipes instalem e atualizem o método de trabalho do `k0d3r-template` num repositório local e levem o mesmo método a uma fábrica OpenBot. O mesmo fluxo de desenvolvimento vale para o Claude Code, o Codex e os bots persistentes do OpenBot, com os mesmos papéis, critérios, portões e aprovações, embora cada runtime use seus próprios arquivos e recursos.

O harness é um produto versionado, separado do código do projeto que o instala. Ele não compartilha histórico ou contexto entre sessões locais nem entre provedores. O que roda hoje é o contrato portável, os adapters Claude, Codex e OpenBot, a CLI local `k0d3r` (instala e atualiza o conjunto gerenciado), o pacote OpenBot guiado e a política declarativa de roteamento. O que ainda não existe está em [O que ainda não existe](#o-que-ainda-não-existe).

## Base no template

- O fluxo está centrado no comando [`/k0d3r-task`](../../../.claude/commands/k0d3r-task.md), com agentes, regras, skills e hooks em `.claude/`.
- O roteamento de modelos do Claude é descrito em [`roteamento-de-modelos.md`](roteamento-de-modelos.md) (`.claude/model-routing.json` e `scripts/model-routing/model-routing.mjs`); a política declarativa entre provedores fica em [Política declarativa de roteamento](#política-declarativa-de-roteamento).
- O método docs-first e os pontos de aprovação estão registrados em [`tarefa-autonoma.md`](tarefa-autonoma.md) e em [`CLAUDE.md`](../../../CLAUDE.md).
- O adapter Codex é o [`AGENTS.md`](../../../AGENTS.md) mais a skill `.agents/skills/k0d3r-task/SKILL.md`. O adapter OpenBot é o pacote de `harness/openbot/`.

## Usuários e resultados

- **Pessoa desenvolvedora:** inicia uma tarefa pelo ponto de entrada do runtime (`/k0d3r-task` no Claude, `$k0d3r-task` no Codex) e recebe um resultado com evidências e próximos passos claros.
- **Mantenedor do template:** gera o manifesto de release (`k0d3r release`) e corrige instruções e adapters; quem usa o harness atualiza com `k0d3r update`, sem cópia manual arquivo a arquivo.
- **Instalação local:** `k0d3r install` coloca no repositório o core, os adapters Claude, Codex e OpenBot, a política de roteamento e o bundle OpenBot. A sessão atual executa as etapas e não chama outra sessão local ou outro CLI para compartilhar contexto.
- **Instalação OpenBot:** o bundle versionado descreve um bot persistente por papel; um coordenador, dentro de uma sessão OpenBot, o lê e reconcilia os bots com as ferramentas da plataforma, preservando as configurações locais (ver [Pacote OpenBot guiado](#pacote-openbot-guiado)).

## Conceitos

- **Core do harness:** contratos portáveis para etapas, papéis, artefatos, aprovações, critérios de aceite, limites de tentativas e gates (`harness/core/contract.json`).
- **Adapter de runtime:** instruções e integrações específicas para Claude Code, Codex ou OpenBot. Um adapter não muda os contratos do core.
- **CLI `k0d3r`:** `scripts/k0d3r/k0d3r.mjs`, a CLI que gera o release e instala, atualiza, desfaz e consulta o conjunto gerenciado de um projeto local.
- **Manifesto de instalação:** `.k0d3r/install.json` no projeto: versão do pacote, alvo (`local`), adapters e, por arquivo gerenciado, o tipo e o sha256 da base do merge.
- **Preservação de customizações:** o que o projeto edita fora do conjunto gerenciado (o resto do `CLAUDE.md`) nunca é lido nem alterado pela CLI; o que ele edita dentro de um arquivo gerenciado é preservado pelo merge de três vias e por conflito explícito.

## Papéis e fluxo comum

O método mantém os cinco papéis organizacionais, sem exigir que toda plataforma tenha cinco processos ou subagentes nativos:

1. **Triagem & PM:** somente leitura; identifica cliente/repositório/stack, classifica impacto `low`, `medium` ou `high`, registra fatos, dúvidas e critérios de aceite.
2. **Plano Técnico:** lê o contexto relevante e define arquivos/contratos afetados, gates reais, riscos de dados/infra/deploy e recuperação. Aguarda aceite humano antes da implementação, em qualquer impacto (decisão da pessoa, 2026-12-03).
3. **Builder / Dev:** implementa apenas escopo aprovado, em branch isolada, executa os gates existentes e interrompe após três ciclos completos de correção sem sucesso.
4. **Reviewer / QA:** confere diff, plano, aceite, segurança e evidências; não altera código nem faz merge.
5. **Ops & Monitoramento:** investiga sinais operacionais em modo leitura; ações de produção exigem aprovação explícita.

Em instalações locais, a `/k0d3r-task` no Claude (ou a `$k0d3r-task` no Codex) conduz o fluxo na sessão atual. Os papéis podem ser etapas ou subagentes nativos sob coordenação dessa sessão, mas não iniciam conversas independentes nem enviam mensagens uns aos outros. Handoffs ficam em artefatos versionáveis da tarefa. No OpenBot, o bundle define um bot persistente por papel; só o coordenador envia mensagens aos bots, com o contexto e os artefatos estritamente necessários à etapa de cada um (`harness/openbot/coordinator/SKILL.md`).

O fluxo Claude classifica a tarefa por **via** (sem spec, correção, ajuste pontual, editar a spec, delta, spec nova), descrita no `CLAUDE.md`, e não por `low`/`medium`/`high`; a via cobre o artefato `classification` com formato próprio. O papel `ops` é instrução (`ops-read-only` e `production-action`), sem etapa própria na `/k0d3r-task`.

### Invariantes do fluxo

- A classificação, a spec/plano, as aprovações, o diff, os resultados dos gates e o parecer de revisão têm formato e significado equivalentes em todos os adapters: cada adapter precisa cobrir exatamente os artefatos, aprovações e invariantes do core ([`harness-contract.mjs check`](#harness-contractmjs-check)).
- Todo plano aguarda aceite humano antes da implementação, em qualquer impacto; o impacto (`low`, `medium` ou `high`) e as mudanças de infra, banco/schema ou autenticação mudam só a profundidade do plano. (Decisão da pessoa, 2026-12-03, que substitui o texto anterior: "Impacto `medium` ou `high`, e mudanças de infra, banco/schema ou autenticação, aguardam aceite humano antes da implementação".)
- Push direto em `main`, merge pelo Reviewer, deploy, alteração de produção/credenciais e operação destrutiva não são autorizados implicitamente pelo harness.
- Gates são descobertos no repositório e validados pelo próprio projeto: o core exige `gates.discovery: "repository"`. O harness não inventa comandos nem presume que todos os projetos usem o layout do template.
- O coordenador preserva o limite de três ciclos completos de correção; depois escala com evidência do erro.

## Instalação e atualização locais

### Instalação

1. A pessoa executa `node scripts/k0d3r/k0d3r.mjs install` com `--root` apontando o repositório de destino (por padrão, o diretório atual) e `--source` apontando o pacote (por padrão, o repositório que contém o script).
2. A CLI confere a integridade do pacote, a versão e o estado dos arquivos já presentes, imprime o plano (uma linha por caminho) e, sem `--yes`, pergunta antes de gravar; sem terminal interativo e sem `--yes`, não grava e sai 2.
3. A instalação é sempre local: o manifesto registra `target: "local"`, e `--target openbot` sai 2.
4. Instala o conjunto gerenciado (core, adapters Claude, Codex e OpenBot, bundle OpenBot, política de roteamento, `AGENTS.md`, skill do Codex, os arquivos do `.claude/` que os manifestos dos adapters citam e a seção `## Contrato do harness` do `CLAUDE.md`), cria o manifesto de instalação e não configura comunicação entre sessões.
5. Repetir a instalação na mesma versão e sem edições locais não grava nada e sai 0.
6. Ao gravar, imprime o backup criado, a versão, os adapters e os passos manuais que restam (conferir com `harness-contract check`; o resto do `.claude/` do projeto não é instalado; acrescentar o portão do contrato à tabela de portões do `CLAUDE.md` e ao `VERIFY_GATES` do `guard-shell`).

O que a CLI não instala: o `.claude/` do projeto-alvo (agents, skills, hooks, `settings.json`, as outras rules) fora dos arquivos citados pelos manifestos dos adapters. O comando `/k0d3r-task` instalado chama agents que o projeto precisa ter, e a decisão de gerenciar mais partes do toolset fica para a pessoa.

Um `install.json` com `target` diferente de `local` faz `install`, `update`, `status` e `resolve` recusarem (`scripts/k0d3r/k0d3r.mjs#readManifest`): local e OpenBot não se misturam sem declaração explícita, e a instalação combinada não existe (ver [Limitações conhecidas](#limitações-conhecidas)).

### Atualização

- `k0d3r update` lê o manifesto e atualiza somente os arquivos gerenciados pelo harness, até a versão do pacote.
- A atualização é idempotente: rodá-la de novo na mesma versão não grava nada.
- Se um arquivo gerenciado foi editado localmente, a CLI compara a base registrada, o conteúdo local e o do pacote, aplica merge de três vias por linhas quando não há sobreposição e, com sobreposição, deixa o arquivo local intacto e grava os artefatos do conflito em `.k0d3r/conflicts/`; nunca descarta alterações silenciosamente ([Regras por arquivo](#regras-por-arquivo-install-e-update)).
- Cada gravação começa por um backup numerado com `journal.json`; o `rollback` desfaz a última operação, e uma operação interrompida é recusada até o `rollback` ([Backup, rollback e interrupção](#backup-rollback-e-interrupção)).

### Distribuição do pacote e compatibilidade

- O pacote do harness é um diretório: um clone, ou o conteúdo extraído de uma tag do repositório do template. A CLI é um script Node puro, sem dependências além de módulos `node:*`, que o lê com `--source <dir>`.
- A integridade vem de `harness/release.json`, com o sha256 de cada arquivo gerenciado, verificado antes de qualquer escrita. O checksum detecta arquivo corrompido ou editado depois da geração; **não** detecta um pacote inteiro adulterado junto com o seu `release.json`, e não há assinatura: a pessoa confere a origem (tag ou commit conhecido).
- Cada release tem `version` (semver), `contractVersion`, `compatibleFrom`, `requires.node` e a lista de adapters. Um projeto fixa a versão instalada; a atualização é explícita via `k0d3r update`.
- Credenciais permanecem nos mecanismos de autenticação de cada ferramenta e não são lidas nem copiadas pela CLI: o manifesto de instalação não traz conteúdo de arquivo, e o `harness-contract check` e o `routing-policy check` recusam chave com nome de segredo e valor com forma de credencial nos JSONs do harness.

## Roteamento de modelo e esforço

- Os nomes de modelos e esforços são específicos do provedor. A configuração não converte um alias de Claude em nome de modelo Codex, nem o contrário: o `check` da política recusa um alias Claude em perfil Codex e um valor `gpt-` em perfil Claude, e o `check` dos adapters recusa `.claude/` e alias Claude no manifesto `codex`, e `.codex/` e `.agents/` no manifesto `claude`.
- O Claude usa o `.claude/model-routing.json`. O Codex não tem modelo fixado no harness: o perfil `codex-default` da política o deixa `null` (escolha pendente), e o `AGENTS.md` manda não trocá-lo por conta própria, valendo a configuração do usuário no Codex. Os dois papéis de contexto limpo do Codex, `test-author` e `acceptance-verifier`, herdam o modelo da sessão e fixam só o esforço (`roles` da política): `.codex/agents/<papel>.toml` é gerado por `node scripts/harness/codex-roles.mjs apply` a partir do corpo de `.claude/agents/<papel>.md` e do esforço da política, e o `check` do mesmo script (portão do `CLAUDE.md`) acusa a deriva; num projeto instalado, sem `.claude/agents/`, ele avisa e confere só o esforço e a ausência de `model`. O adapter Codex tem ainda o guard de shell: `.codex/hooks.json` registra `scripts/harness/codex-guard.mjs` em `PreToolUse` (`^Bash$`, `onFailure: block`, `timeout` 10), com as mesmas quatro regras do `guard-shell` do Claude (`scripts/harness/shell-rules.mjs`); ele barra respondendo `permissionDecision: deny` em stdout, nega um payload que não dá para verificar, só vê o shell (`apply_patch` e MCP escapam) e só vale em pasta confiável. A skill começa a Etapa 3 com uma sonda (um portão com pipe que o guard tem de barrar, e um controle sem pipe que tem de rodar) e manda dizer na entrega se o guard não está ativo. A skill declara a invocação implícita (`.agents/skills/k0d3r-task/agents/openai.yaml`, `policy.allow_implicit_invocation: true`, e uma `description` que nomeia os pedidos em português e em inglês); que o Codex a use sem o `$k0d3r-task` não foi visto numa sessão real. A skill `$k0d3r-task` chama esses papéis por `agent_type`, confere `git status` depois de cada chamada e diz na entrega quando a revisão saiu da própria sessão.
- A política declarativa classifica por `low`, `medium` e `high` e escolhe, a partir da disponibilidade declarada por quem chama, um perfil permitido para a classe, registrando a razão ([Política declarativa de roteamento](#política-declarativa-de-roteamento)). O resolvedor é determinístico e só lê arquivos.
- Fallback para outro provedor só é aceito pela política se `fallback.crossProvider` for `true`; sem isso, a política é inválida e o `resolve` nunca devolve perfil de outro provedor que o do `primary`.

## Contratos por adapter

| Capacidade | Claude Code | Codex | OpenBot |
| --- | --- | --- | --- |
| Instruções de projeto | `CLAUDE.md`, commands, rules e skills Claude | `AGENTS.md` e skills Codex | instruções dos bots e skill do coordenador |
| Entrada local | comando/skill que inicia o ciclo comum | skill/invocação equivalente à entrada comum | não se aplica à instalação local |
| Papéis | etapas e subagents nativos sem mudar o contrato | etapas e subagents nativos sem mudar o contrato | bots persistentes por papel |
| Handoff | artefatos da tarefa na sessão/repositório | artefatos da tarefa na sessão/repositório | artefatos + mensagens mínimas do coordenador para bots |
| Roteamento | usa apenas capacidades e IDs Claude declarados | usa apenas capacidades e IDs Codex declarados | usa provider/model configurado para cada bot |
| Aprovação | pausa e aguarda resposta humana | pausa e aguarda resposta humana | o bot escreve o que precisa de decisão, encerra a resposta e aguarda a resposta humana, repassada pelo coordenador |

Adapters podem diferir em formato de prompt, nomes de comandos, capacidade de subagentes e forma de pausa. Essas diferenças devem ser documentadas e não podem relaxar os invariantes comuns.

Cada adapter tem o manifesto de `harness/adapters/<id>.json` ([Manifesto de adapter](#manifesto-de-adapter-harnessadaptersidjson)). O adapter Claude tem como entrada `/k0d3r-task` (`.claude/commands/k0d3r-task.md`) e pausa quando a `/k0d3r-task` apresenta a spec ou o plano curto e aguarda a aprovação explícita. O adapter Codex tem como entrada `$k0d3r-task` (`.agents/skills/k0d3r-task/SKILL.md`), e as instruções de projeto são o `AGENTS.md`, que o próprio texto diz não copiar o `CLAUDE.md` e apontar a tabela **Portões de verificação** dele como fonte dos gates. O adapter OpenBot é descrito em [Adapter `openbot`](#adapter-openbot).

## Contrato do core (`harness/core/contract.json`)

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

- `roles`: exatamente os ids `triage`, `plan`, `builder`, `reviewer`, `ops`, sem repetição, cada um com `title`.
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
  ids extras do core aceitam qualquer papel existente e passam a exigir cobertura nos adapters.
- `limits.maxFixCycles` é 3 e `onExceeded` é `stop-and-report`.
- `gates` tem `source` e `discovery: "repository"`: os gates vêm do repositório, não do harness.
- Os ids de papel, artefato, aprovação e invariante são únicos dentro do seu grupo, e `contractVersion` é um inteiro a partir de 1.

## Manifesto de adapter (`harness/adapters/<id>.json`)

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

- `adapter` é igual ao nome do arquivo sem `.json`. `runtime.kind` é `local` para todo adapter, exceto o `openbot`
  (`kind: "openbot"`; ver [Adapter `openbot`](#adapter-openbot)). `runtime.crossSessionMessaging` é `false` nos adapters locais.
- `realizedAs` é `stage` ou `subagent`; `persistent-bot` só vale no adapter `openbot`, e só ele.
- `coverage.<grupo>` tem **exatamente** os ids do grupo correspondente no core: nenhum faltando, nenhum a mais.
- `evidence` é um objeto ou uma lista de objetos `{ file, text }`, e cada um é conferido. `file` é um caminho relativo
  à raiz que precisa existir como arquivo regular dentro dela; `text` precisa aparecer no arquivo, comparando com todo
  espaço em branco colapsado em um espaço, sensível a maiúsculas. `entry.file` só precisa existir.
- `contractVersion` é igual ao do core; `pause.mechanism` é texto não vazio e `pause.resumeOn` é `explicit-human-response`.
  `limits.maxFixCycles`, se presente, é inteiro de 1 até o do core: um adapter não relaxa o limite.
- `routing.source` é o arquivo ou a configuração de roteamento do provedor do adapter. Claude: `.claude/model-routing.json`.
  Codex: `~/.codex/config.toml`, com uma `note` dizendo que modelo e esforço valem os da configuração do usuário.
- Isolamento de provedor: um manifesto `codex` não cita `.claude/` nem um alias Claude (`fable`, `opus`, `sonnet`, `haiku`,
  como palavra inteira); um manifesto `claude` não cita `.codex/` nem `.agents/`.
- O adapter Codex exige `fix-cycle-limit` e `plan-acceptance` no `AGENTS.md` **e** na skill `.agents/skills/k0d3r-task/SKILL.md`
  (lista de evidências): apagar a frase só da skill faz o `check` sair 1, nomeando o arquivo da skill. O `AGENTS.md` (seção
  "Paradas de aprovação") e a skill dizem que todo plano para antes do Builder, em qualquer impacto.

## `harness-contract.mjs check`

Uso: `node scripts/harness/harness-contract.mjs check [--root <dir>]`. Sem `--root`, a raiz é a do repositório
que contém o script.

- **Saída 0**, com uma linha de resumo na saída padrão (contrato, adapters e, se existe, a versão do bundle), quando o core
  é válido e os adapters `claude` e `codex` existem e conformam.
- **Saída 1** quando há violação: uma linha por violação, na saída de erro, nomeando o arquivo e o id afetado. Todas as
  violações são listadas, não só a primeira. JSON ilegível, core ausente e adapter obrigatório ausente são violações.
- **Saída 2** para uso incorreto (subcomando ausente ou desconhecido, `--root` sem valor ou para um diretório
  que não existe).
- O script só lê arquivos; nunca escreve na raiz.
- Valida o core (formato acima), cada adapter (cobertura, evidência, limites, isolamento de provedor) e, quando existem,
  o adapter `openbot` e o bundle ([`check` estendido](#check-estendido)).
- Segredos: o core, cada adapter e o `bundle.json` com chave chamada `token`, `secret`, `password` ou `apiKey` (sem
  diferenciar maiúsculas), ou com valor que comece por `sk-`, `ghp_`, `xoxb-` ou contenha `-----BEGIN`, saem 1. É uma
  rede mínima: não detecta `api_key` nem `accessToken` e não lê os `.md`.
- A lista de adapters é a dos arquivos de `harness/adapters/`: outro arquivo ali é validado pelas mesmas regras de
  cobertura; só o isolamento de provedor é específico de `claude`, `codex` e `openbot`.

Limites do `check`:

- A conformidade é estática: confere que cada adapter **contém** o texto que impõe cada artefato, aprovação e invariante do
  core. Que o modelo obedece ao texto não é provado por ele; o [`README.md`](../../../README.md) registra que a descoberta da skill
  do Codex sem a invocação `$k0d3r-task` não foi demonstrada.
- A regra "evidência do Claude só em `CLAUDE.md` ou `.claude/`, e a do Codex só em `AGENTS.md` ou `.agents/skills/`" não é
  imposta pelo `check`: é verificada por `scripts/harness/harness-adapters.test.mjs` sobre os manifestos reais, assim como o
  limite de 32 KiB do `AGENTS.md`, a presença dos cinco papéis nele e o frontmatter da skill (`name: k0d3r-task` e
  `description` não vazia).

## CLI local `k0d3r`

`scripts/k0d3r/k0d3r.mjs` é um script Node sem dependências (só `node:*`), com o merge de três vias em `scripts/k0d3r/merge3.mjs`. O estado da instalação fica em `<projeto>/.k0d3r/`: `install.json`, `base/`, `conflicts/`, `backups/` e `.gitignore`. Os testes ficam em `scripts/k0d3r/*.test.mjs`, com os fixtures em `scripts/k0d3r/fixtures.mjs`.

### Conjunto gerenciado

`release` deriva do pacote os arquivos gerenciados (`scripts/k0d3r/k0d3r.mjs#deriveSet`): `harness/**` exceto `harness/release.json`;
`.agents/skills/k0d3r-task/**`; `AGENTS.md`, `scripts/harness/harness-contract.mjs` e `scripts/harness/routing-policy.mjs` (os que existem no pacote); todo
`entry.file` e `evidence.file` dos manifestos de adapter, sem repetição (hoje, entre outros, `.claude/commands/k0d3r-task.md`
e `.claude/rules/common/git-workflow.md`); e o `CLAUDE.md`. Cada item é `kind: "file"` (o arquivo inteiro é do
harness), exceto `CLAUDE.md`, que é `kind: "section"`: o harness só é dono da seção que começa na linha
`## Contrato do harness` e vai até a linha anterior ao próximo `## ` (ou o fim do arquivo). O resto do `CLAUDE.md`
é do projeto e nunca é alterado pela CLI, e é o overlay natural dessa seção. A exceção é o `rollback` de um journal
plantado em `.k0d3r/` (ver [Limitações conhecidas](#limitações-conhecidas)).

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
  "adapters": ["claude", "codex", "openbot"],
  "files": [
    { "path": "AGENTS.md", "kind": "file", "sha256": "…" },
    { "path": "CLAUDE.md", "kind": "section", "heading": "## Contrato do harness", "sha256": "…" }
  ]
}
```

- `version` e `compatibleFrom` são semver `X.Y.Z` mantidos à mão pelo mantenedor: `release` preserva os valores
  semver que já estão no arquivo (sem arquivo, a versão é `0.1.0`, e um `compatibleFrom` ausente vira a própria versão) e
  recalcula o resto. `contractVersion` vem de `harness/core/contract.json`; `adapters` são os ids de `harness/adapters/*.json`;
  `requires.node` é sempre `>=20`; `files` vem ordenado por `path`. A saída é determinística (JSON com 2 espaços e quebra
  de linha final).
- Um `release.json` anterior ilegível faz o `release` falhar (sai 1) em vez de reiniciar a versão.
- `compatibleFrom` é a menor versão instalada a partir da qual este release sabe atualizar.
- `requires.node` é a versão mínima do Node, que a CLI confere.

### Manifesto de instalação (`<projeto>/.k0d3r/install.json`)

```json
{
  "manifestVersion": 1,
  "target": "local",
  "package": { "name": "k0d3r-harness", "version": "0.1.0", "contractVersion": 1 },
  "adapters": ["claude", "codex", "openbot"],
  "files": {
    "AGENTS.md": { "kind": "file", "base": "<sha256 do conteúdo instalado>" },
    "CLAUDE.md": { "kind": "section", "base": "<sha256>", "conflict": true }
  }
}
```

- `base` é o sha256 do conteúdo que o harness instalou por último (a base do merge de três vias); o conteúdo em si
  fica em `.k0d3r/base/<path>`. `conflict: true` só aparece enquanto há um conflito pendente no caminho.
- Chaves ordenadas, 2 espaços, sem timestamp, sem caminho absoluto, sem nenhum segredo nem conteúdo de arquivo: dois
  `install` do mesmo pacote produzem o mesmo arquivo byte a byte.
- `target` é sempre `local`. Um manifesto com outro `target` faz a CLI recusar (sai 1).
- A leitura exige `manifestVersion` 1, `kind` `file` ou `section`, `base` sha256 quando presente, nome de pacote em
  `[a-z0-9._-]`, `contractVersion` inteiro e nomes de adapter no mesmo formato de nome.

### Comandos

Uso: `node scripts/k0d3r/k0d3r.mjs <comando> [opções]`. Opções: `--root <dir>` (o projeto-alvo, padrão o
diretório atual; não vale para `release`), `--source <dir>` (o pacote, padrão o repositório que contém o script) e `--target local`
(`--target openbot` sai 2). Uma opção que não vale para o comando sai 2.

| Comando | O que faz |
| --- | --- |
| `release [--check]` | Em `--source`: gera `harness/release.json`. Com `--check`, não escreve: sai 0 se o arquivo é igual ao que seria gerado e 1 (nomeando o que está velho) se não |
| `install [--dry-run] [--yes]` | Instala o conjunto gerenciado em `--root`. Em um projeto já instalado na mesma versão aplica as regras por arquivo (sem edições, não grava nada e sai 0); em outra versão sai 1 mandando usar `update` |
| `update [--dry-run] [--yes] [--allow-downgrade]` | Leva a instalação para a versão do pacote, com merge de três vias |
| `status [--json]` | Estado de cada arquivo gerenciado e da instalação; só lê |
| `resolve <path> [--dry-run] [--yes] --keep-local \| --take-incoming` | Encerra um conflito pendente de `<path>`; exige exatamente uma das duas opções |
| `rollback [--dry-run] [--yes] [--force]` | Desfaz a última operação gravada que ainda não foi desfeita |

**Confirmação.** `install`, `update`, `resolve` e `rollback` mostram o plano antes de gravar. Sem `--yes` e sem
terminal interativo, mostram o plano, não gravam e saem 2 ("confirmação necessária: use --yes"). Com terminal
interativo, perguntam; uma resposta negativa sai 2 sem gravar. `--dry-run` mostra o plano, não grava **nada** (nem `.k0d3r/`) e sai 0, mesmo com conflitos.

**Plano e saída.** Uma linha por caminho, `<ação> <path>`, com ação em `create`, `update`, `merge`, `adopt`,
`remove`, `keep`, `conflict`, `unchanged`; `conflict` traz o motivo entre parênteses (`local-edit`,
`existing-file` ou `deleted-locally`). A CLI não imprime o conteúdo dos arquivos, e toda saída escapa caracteres de controle (menos a quebra de linha), para que um caminho
plantado num manifesto, journal ou pacote não esconda uma linha do plano com sequências de escape.

**Códigos de saída.** 0 concluído (inclui "nada a fazer" e `--dry-run`); 1 falha ou recusa (integridade,
versão, estado interrompido, nada a desfazer, caminho inseguro, alvo incompatível); 2 uso incorreto,
confirmação ausente ou negada; 3 operação concluída com conflitos pendentes (também quando não havia nada a gravar, mas um conflito
anterior continua pendente).

### Integridade, caminhos e versão

`install` e `update` leem o pacote (`scripts/k0d3r/k0d3r.mjs#loadPackage`); o `status` também o lê, mas só para o campo `available`, e a falta de um pacote legível apenas omite esse campo.

- Antes de qualquer escrita, a CLI confere que cada arquivo de `files` existe no pacote com o sha256 listado e que
  o conjunto gerenciado derivado do pacote é exatamente o listado. Qualquer diferença sai 1 nomeando o caminho
  ("pacote corrompido ou release.json desatualizado") e não escreve nada. O `release.json` não decide como o arquivo é
  aplicado: `kind` e `heading` vêm do conjunto derivado do pacote, e um caminho repetido no `release.json` também sai 1.
- Os `path` do manifesto de release precisam ser relativos, sem `..`, sem caractere de controle e dentro dos [caminhos aceitos](#caminhos-aceitos-lista-de-permitidos); dois caminhos que só diferem na caixa ou na forma Unicode, o `CLAUDE.md` fora do tipo `section` e o tipo `section` em outro arquivo também saem 1. As
  mesmas regras valem para o `install.json`.
- Se um caminho gerenciado, ou um diretório pai dele dentro de `--root`, é link simbólico, sai 1 antes de ler ou
  gravar (ver [Links simbólicos no diretório de estado](#links-simbólicos-no-diretório-de-estado) para o `.k0d3r/`).
- `requires.node`: com Node mais antigo, sai 1. Sem `harness/release.json` no pacote, sai 1.
- **Versão:** com `I` a versão instalada, `S` a do pacote e `C` o `compatibleFrom` do pacote: `I < C` sai 1
  (a mensagem manda atualizar em etapas); `S < I` sai 1 sem `--allow-downgrade`; com a opção, segue.
  `S == I` segue (o plano pode ser só `unchanged`). No `install`, uma instalação existente de versão diferente sai 1 e manda usar `update`.

### Caminhos aceitos (lista de permitidos)

Um caminho de projeto só é aceito se cair numa destas raízes: `AGENTS.md`, `CLAUDE.md`, `harness/`,
`.agents/skills/k0d3r-task/`, `scripts/harness/`, `.claude/commands/` e `.claude/rules/`, mais, só por nome, `.codex/hooks.json` e um
`.codex/agents/<nome>.toml` direto na pasta (`scripts/k0d3r/k0d3r.mjs#isManagedPath`); o `.codex/config.toml` e o resto de `.codex/` são recusados. A comparação ignora caixa, e um segmento `.git` ou `.k0d3r` em qualquer posição
é recusado. O estado da CLI só aceita `.k0d3r/install.json`, `.k0d3r/.gitignore`, `.k0d3r/base/<caminho permitido>` e
`.k0d3r/conflicts/<caminho permitido>` com sufixo `.incoming` ou `.merge` (`#isStatePath`), e só o journal pode listá-lo.
A regra vale para o `release.json`, a evidência e a entrada dos adapters, as entradas do manifesto de instalação e as entradas do journal, e um caminho
com caractere de controle é recusado. Dois caminhos que só diferem na caixa ou na forma Unicode (NFC) contam como o mesmo, e o `update`
recusa remover um item do manifesto cuja grafia só difere na caixa de um caminho do pacote.

### Links simbólicos no diretório de estado

Se qualquer componente sob `.k0d3r` for link simbólico (o próprio `.k0d3r`, `backups`, `backups/NNNN` e o que fica
dentro dele, como `files/` e `discarded/`, `base`, `conflicts` e os subdiretórios deles), todo comando exceto `release`, inclusive o `status`,
sai 1 antes de ler ou gravar, nomeando o caminho (`scripts/k0d3r/k0d3r.mjs#assertStateNotLinked`). Um componente que não seja arquivo nem
diretório também sai 1. A conferência se repete depois da confirmação, logo antes de gravar. A leitura de um arquivo gerenciado
também recusa link simbólico em qualquer componente do caminho.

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
Gravar uma `section` só troca as linhas da seção; o resto do arquivo fica byte a byte igual. Um item que saiu do pacote
só é apagado quando é do tipo `file` e está sem edição (ou já ausente); uma `section` que saiu do pacote deixa de ser gerenciada sem ser apagada.

No merge de três vias, se a cópia da base em `.k0d3r/base/<path>` não existe, o caminho vira `conflict (local-edit)` sem arquivo `.merge`.

**Conflito.** O arquivo local **não é alterado**. A CLI grava `.k0d3r/conflicts/<path>.incoming` (o conteúdo de
`N`) e, no merge com sobreposição, `.k0d3r/conflicts/<path>.merge` (o resultado com marcas `<<<<<<<`, `|||||||`,
`=======` e `>>>>>>>`), mantém a base antiga e marca `conflict: true`. O resto do plano é aplicado e a saída é 3.
Rodar `update` de novo reavalia o caminho: se `L == N`, o conflito se encerra sozinho.

**`resolve <path>`** só vale para um caminho com `conflict: true` (senão sai 1). `--take-incoming` grava no
lugar do local o `.incoming` guardado em `.k0d3r/conflicts/`; `--keep-local` mantém o local. Nos dois, a base passa a ser o
conteúdo do `.incoming`, o marcador e os arquivos de `.k0d3r/conflicts/<path>.*` saem. Em `--keep-local`, o arquivo fica `modified` em
relação à nova base. O plano impresso é uma linha, `update <path>` ou `keep <path>`.

### CRLF

A CLI compara e faz merge em LF e grava no estilo do arquivo local; só um arquivo inteiro em CRLF conta como CRLF, e um arquivo misto
é tratado como está, byte a byte (`scripts/k0d3r/k0d3r.mjs#isCrlf`).

- A seção do `CLAUDE.md` é achada, trocada e anexada também em CRLF: depois de um `update` ou de um `resolve`, o arquivo fica com uma
  só linha `## Contrato do harness` e todas as linhas terminam em CRLF, sem `\r` solto no fim do arquivo.
- Um arquivo do tipo `file` (por exemplo o `AGENTS.md`) cujo conteúdo local difere da base só no fim de linha conta como não
  editado: o `update` grava o conteúdo novo no fim de linha do arquivo local, sem conflito. Um arquivo com edição de verdade,
  além do fim de linha, segue para o merge de três vias.

### Backup, rollback e interrupção

- Toda gravação (`install`, `update`, `resolve`) começa por `.k0d3r/backups/<NNNN>/` (número sequencial de 4 a 9
  dígitos, em ordem numérica, num diretório criado com exclusividade; no último id possível, sai 1), que guarda uma cópia de cada caminho que a operação vai alterar, criar ou apagar, inclusive o manifesto,
  as bases e os arquivos de conflito, e um `journal.json` com a operação, as versões, a lista de caminhos (o sha256 de antes, ou
  `null` se não existia, e o de depois planejado) e o estado (`in-progress`, `complete` ou `rolled-back`). Uma operação sem nada a gravar não cria backup.
  Se o backup falha antes de qualquer gravação no projeto, ele é removido, e um diretório de backup sem `journal.json` é ignorado.
- A ordem de gravação é: arquivos gerenciados em ordem de caminho, depois bases e `.gitignore`, depois conflitos, e por último o
  `install.json`. Cada arquivo é escrito num temporário no mesmo diretório, de nome imprevisível e criado com exclusividade (`wx`, que
  não segue link simbólico), e renomeado; o temporário é removido se a gravação falha.
- Falha durante a gravação (erro de escrita): a CLI restaura sozinha a partir do backup, marca o journal
  `rolled-back`, diz quantas operações tinham sido aplicadas e sai 1. Se a própria restauração falhar, diz isso e manda rodar
  `rollback`.
- Processo morto no meio (deixa o journal `in-progress`, ou ilegível): o próximo `install`, `update` ou `resolve` recusa (sai 1)
  dizendo que a operação anterior foi interrompida e que o caminho é `rollback`.
- `rollback` desfaz o backup mais recente que não esteja `rolled-back` (`in-progress` ou `complete`): restaura cada
  caminho ao estado de antes (apaga o que não existia) e marca `rolled-back`. O plano impresso traz `restore <path>` ou `remove <path>`.
  Antes, lê cada cópia do backup e a compara por sha256 com o `before` do journal (uma cópia alterada ou ausente recusa o rollback, inclusive no
  `--dry-run`) e confere que cada caminho está como o journal espera: num journal `complete`, igual ao "depois" (ou ao "antes", quando ele existia); num
  `in-progress`, igual ao "antes" ou ao "depois". Se alguém editou depois, recusa nomeando o caminho (sai 1), a não ser com `--force`,
  que guarda a versão atual em `.k0d3r/backups/<NNNN>/discarded/` antes de restaurar. Sem backup a desfazer, sai 1. Um journal com operação,
  estado, versão, caminho ou checksum fora do formato é recusado; um `install.json` ilegível não impede o `rollback`, mas um legível com caminho inseguro, sim.
- O `.k0d3r/.gitignore`, criado por um `install` ou `update` quando falta, ignora `backups/` e `conflicts/`; `install.json` e `base/`
  são versionáveis. O código não remove backups antigos: eles só crescem.
- Ganchos de teste, lidos só se definidos: `K0D3R_FAIL_AFTER_WRITES=<n>` faz a gravação lançar erro
  depois da n-ésima operação de escrita ou remoção; `K0D3R_CRASH_AFTER_WRITES=<n>` encerra o processo com código 137
  nesse ponto, sem limpeza.

### `status`

Uma linha por caminho gerenciado, `<estado> <path>`, com estado em `clean` (igual à base), `modified` (difere da base),
`missing` (ausente) e `conflict` (`conflict: true`), mais a versão instalada e se há operação interrompida. Com
`--json`, uma linha com `{"installed", "version", "contractVersion", "target", "interrupted", "files":
{"<path>": "<estado>"}, "available": {"version", "compatible"}}`; `available` só aparece se o pacote de `--source` for legível
(`compatible` é o resultado da regra de versão). Sai 0 numa instalação válida, mesmo com `modified` ou `conflict`;
sai 1 sem `install.json` ou com ele ilegível. Só lê: nunca escreve.

## Pacote OpenBot guiado

### Limitação aceita e mudança em relação à spec

A CLI local **não provisiona o OpenBot automaticamente**: foi uma decisão da pessoa de 2026-12-03, registrada em [Decisões](#decisões). O alvo OpenBot é um **bundle guiado** versionado no repositório
(instruções, skill do coordenador e manifesto de papéis) que um coordenador, dentro de uma sessão OpenBot, lê para reconciliar (criar ou atualizar) os bots com as ferramentas
nativas da plataforma. O `k0d3r install` e o `update` locais só instalam e atualizam esse bundle, como parte de `harness/**`; o processo de OpenBot
começa numa sessão ou agente OpenBot, nunca na CLI. Continuam valendo: bots por papel, IDs estáveis, repetição sem duplicar, atualização que preserva
configuração local e nenhum segredo copiado. O bundle não usa API interna nem segredo, e nenhum bot da conta é criado ou editado por esta entrega.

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
  `title` igual ao do papel no core e `mutatesCode` igual ao do core. O arquivo traz um `summary` por bot, e `instructions` aponta para `harness/openbot/instructions/<papel>.md`.
- **Identidade:** o coordenador acha um bot pelo marcador `k0d3r-harness:key=<key>` na descrição dele; quem não tem
  o marcador não é do bundle. Dois bots com o mesmo marcador: o coordenador para e pergunta (`harness/openbot/coordinator/SKILL.md`).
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
- A skill do coordenador (`harness/openbot/coordinator/SKILL.md`, `name: k0d3r-openbot-coordinator`) é o procedimento: ler o bundle, listar os bots, classificar
  cada um (falta, encontrado, duplicata, fora do bundle), mostrar o plano e pedir aprovação humana antes de criar ou editar, aplicar só o aprovado,
  nunca apagar, nunca usar API interna nem segredo, e registrar o resultado por bot.

### Adapter `openbot`

Mesmo formato do manifesto de adapter, com estas diferenças: `runtime.kind` é `openbot` (para o adapter
`openbot` e só para ele; os demais seguem `local`); `realizedAs` é `persistent-bot` em todos os papéis (valor que só
o adapter `openbot` aceita); `runtime.crossSessionMessaging` é `true` e exige `runtime.coordinatorMediated: true`: só o
coordenador envia mensagens aos bots, com o contexto e os artefatos estritamente necessários, e o fluxo local continua
sem canais; `entry.file` e todo `evidence.file` ficam em `harness/openbot/`; `routing.source` é `"openbot-bot-config"`
(o provedor e o modelo de cada bot são campos locais). Papéis e artefatos têm a evidência na instrução do bot que produz o artefato; aprovações e invariantes, na skill do coordenador.
O adapter `openbot` é opcional no `check`, mas, existindo o arquivo ou o `bundle.json`, ele e o bundle passam a ser exigidos e validados.
Isolamento de provedor: o manifesto não cita `.claude/`, `.codex/`, `.agents/` nem nome de modelo.

O adapter real traz também o bloco opcional `skillRules`, com oito regras (`human-approval`, `managed-fields-only`, `never-delete`, `no-internal-api`, `no-secrets`,
`marker-lookup`, `stop-on-duplicate`, `record-result`), cada uma com evidência de texto na skill do coordenador; o bloco é opcional, mas, existindo, exige as oito, nem mais nem menos.

### `check` estendido

O `node scripts/harness/harness-contract.mjs check [--root]` valida o pacote OpenBot, com os mesmos códigos de saída. Um projeto sem o bundle nem o adapter `openbot` continua saindo 0. Saem 1, nomeando o arquivo e o problema:

- `bundleVersion` fora de semver; `contractVersion` diferente do core; `identity` e `coordinator.key` diferentes dos valores fixos; número de bots diferente do número de papéis do core, papel faltando, repetido ou desconhecido; `key`
  diferente de `k0d3r.<papel>` ou repetida; `title` ou `mutatesCode` diferentes do core; `summary` ausente; instrução inexistente ou fora de `harness/openbot/`; JSON ilegível.
- Instrução sem o bloco gerenciado, com mais de um, com `key` diferente do bot ou com o fim antes do começo.
- `managedFields` ou `localFields` diferentes dos conjuntos acima, campos em comum, `provider`, `model` ou `effort` fora de `localFields`, ou `reconcile` com qualquer valor diferente ou chave desconhecida.
- Nome de modelo (aliases `fable`, `opus`, `sonnet`, `haiku` como palavra inteira, ou `gpt-`) ou `.claude/`, `.codex/` ou `.agents/` no bundle, nas instruções, na skill do coordenador ou no manifesto `openbot`; segredos no `bundle.json` e no adapter, pela regra do `check`.
- Skill do coordenador sem frontmatter com `name: k0d3r-openbot-coordinator` e `description` não vazia.
- Adapter `openbot` com `runtime.kind` diferente de `openbot`, `crossSessionMessaging` diferente de `true`, `coordinatorMediated` diferente de `true`, `realizedAs` diferente de `persistent-bot`, evidência ou entrada fora de `harness/openbot/`, o contrato descoberto sem cobertura (id faltando ou a mais, texto que o arquivo não tem) ou `skillRules` incompleto. Um adapter `claude` ou `codex` com `kind: openbot` ou `persistent-bot` também sai 1.
- `harness/adapters/openbot.json` sem `bundle.json`, ou o contrário.

O `release` e o `install` locais incluem o bundle e o adapter `openbot` no conjunto gerenciado; depois do `install` num projeto, o `check` no projeto-alvo sai 0 com os três adapters.

Limite: nada disso prova que um coordenador real reconcilia certo; só que o bundle é consistente e que o texto que o guia impõe as regras. Nenhuma ferramenta nem API do OpenBot é chamada pelo repositório.

## Política declarativa de roteamento

`harness/routing/policy.json` descreve perfis por provedor e classes de tarefa; `scripts/harness/routing-policy.mjs` valida (`check`) e resolve (`resolve`) sem abrir sessão, sem chamar `claude` nem `codex` e sem verificar autenticação: a disponibilidade é entrada de quem chama. O arquivo real tem `status: "draft"`, e o modelo e o esforço do Codex ficam `null` (escolha pendente). Os testes ficam em `scripts/harness/routing-policy.test.mjs`.

### Formato (`harness/routing/policy.json`)

```json
{
  "policyVersion": 1,
  "contractVersion": 1,
  "status": "draft",
  "profiles": {
    "claude-orchestrator": { "provider": "anthropic", "runtime": "claude-code", "level": "fronteira" },
    "codex-default": { "provider": "openai", "runtime": "codex", "model": null, "effort": null },
    "codex-test-author": { "provider": "openai", "runtime": "codex", "model": null, "effort": "medium" },
    "codex-acceptance-verifier": { "provider": "openai", "runtime": "codex", "model": null, "effort": "high" }
  },
  "roles": { "test-author": "codex-test-author", "acceptance-verifier": "codex-acceptance-verifier" },
  "classes": {
    "low": { "primary": "claude-orchestrator", "fallback": [] },
    "medium": { "primary": "claude-orchestrator", "fallback": [] },
    "high": { "primary": "claude-orchestrator", "fallback": [] }
  },
  "fallback": { "crossProvider": false },
  "pending": ["modelo e esforço do Codex", "perfis por classe de tarefa e critérios de custo e qualidade"]
}
```

O arquivo real traz quatro entradas em `pending`.

- `policyVersion` é inteiro 1; `contractVersion` é o do core; `status` é `draft` ou `approved`; uma chave desconhecida no topo ou em `fallback` sai 1.
- **Perfis** (nomes `^[a-z0-9-]+$`): `runtime` `claude-code` tem `provider` `anthropic` e `level`, que precisa existir em
  `niveis` do `.claude/model-routing.json` (os níveis e seus modelos continuam sendo desse arquivo; a política não
  repete nem inventa nome de modelo) e **não** tem `model` nem `effort`; `runtime` `codex` tem `provider` `openai` e as
  chaves `model` e `effort`, cada uma string não vazia ou `null` (`null` = escolha pendente do usuário). Outro `runtime`
  ou chave desconhecida sai 1. O nome de modelo é específico do provedor: um alias Claude (`fable`, `opus`, `sonnet`,
  `haiku`, palavra inteira) em perfil Codex, ou um valor que comece por `gpt-` num perfil Claude, sai 1.
- O `effort` de um perfil Codex fora de `none`, `minimal`, `low`, `medium`, `high`, `xhigh`, `max`, `ultra` e `persistent` sai 1, nomeando o perfil; a lista segue o enum `ReasoningEffort` do Codex CLI (comentário em `scripts/harness/routing-policy.mjs`). O `model` é aceito como qualquer texto não vazio que não seja nome de modelo Claude, porque o Codex não publica uma lista fechada.
- **Papéis (`roles`, opcional):** liga o nome de um papel de contexto limpo a um perfil. O perfil precisa existir, ser do
  `runtime` `codex`, fixar o `effort` (texto, não `null`) e deixar o `model` `null`: o papel herda o modelo da sessão
  e fixa só o esforço. Um `roles` que não é objeto ou uma entrada fora dessas regras sai 1, nomeando o papel
  (`scripts/harness/routing-policy.mjs#validateRoles`). O `resolve` não lê `roles`.
- **Classes:** exatamente `low`, `medium` e `high`; cada uma com `primary` (um perfil existente) e `fallback` (lista de
  perfis existentes, sem repetição e sem o `primary`). Um perfil de `fallback` de **outro provedor** que o do `primary`
  só é aceito com `fallback.crossProvider: true`; sem isso, a política é inválida.
- `status: "approved"` exige que todo perfil usado por uma classe esteja completo (um perfil Codex com `model` ou
  `effort` `null` impede a aprovação).
- Segredos: a regra de chaves e valores do `harness-contract check` vale para a política.
- `pending` é obrigatório: uma lista de textos livres (decisões em aberto), que aceita vazia.
- O `.claude/model-routing.json` só é lido quando há perfil Claude. Se o arquivo falta (um projeto que só instalou o harness), o `check` sai 0 e imprime uma linha dizendo que os níveis dos perfis Claude não foram conferidos; com o arquivo presente, um `level` que não existe nele sai 1. Um link simbólico quebrado no lugar do arquivo conta como presente e é recusado.

### `resolve`

`node scripts/harness/routing-policy.mjs resolve --class <low|medium|high> --available <runtime[,runtime]> [--json]
[--root <dir>]`: `--available` é a lista de runtimes (`claude-code`, `codex`) que a pessoa declara usáveis (autenticados); a ferramenta não
verifica autenticação. Percorre `[primary, ...fallback]` na ordem, e escolhe o primeiro perfil cujo `runtime` está
disponível **e** que está completo; um perfil Codex com `model` ou `effort` `null` é pulado com a razão `model-pending`; um
perfil cujo runtime não está em `--available` é pulado com `unavailable`. Escolhendo o `primary`, `fallbackUsed` é
`false`; escolhendo outro, `true`. Sem nenhum perfil escolhível, falha. A resposta (com `--json`, um objeto em uma
linha; sem ela, linhas legíveis) traz: `ok`, `class`, `selected` (id do perfil, ou `null`), `runtime`, `fallbackUsed`,
`policyStatus`, `reason` (texto determinístico) e `skipped` (lista de `{profile, reason}`). Mesma entrada, mesma
saída. Códigos: 0 perfil escolhido; 1 política inválida ou nenhum perfil escolhível (mensagem clara: o que foi
pulado e por quê; com `--json` e sem perfil escolhível, o objeto com `ok: false` e `selected` `null` também sai em uma linha); 2 uso incorreto (classe ou `--available` ausente ou desconhecido, `--root` inexistente, subcomando desconhecido). Não
escreve nada. Com o `.claude/model-routing.json` ausente, o aviso de que os níveis não foram conferidos sai na saída de erro.

## Critérios de aceite

Os critérios 2, 3, 4 e 10 não estão construídos e vivem na spec de `planned/` (ver [O que ainda não existe](#o-que-ainda-não-existe)).

1. A documentação identifica o core e os adapters, e descreve os mesmos cinco papéis, saídas e pontos de aprovação sem exigir que agentes de runtimes diferentes conversem entre si.
2. Não construído: ver [O que ainda não existe](#o-que-ainda-não-existe).
3. Não construído: ver [O que ainda não existe](#o-que-ainda-não-existe).
4. Não construído: ver [O que ainda não existe](#o-que-ainda-não-existe).
5. Localmente, o fluxo não cria nem usa canais de mensagem entre sessões/agentes; qualquer subagente é invocado pelo processo ativo e recebe briefing delimitado.
6. `k0d3r install` com alvo local instala adapters Claude/Codex e cria um manifesto legível; a repetição não duplica conteúdo.
7. `k0d3r install` com alvo OpenBot provisiona os bots definidos no manifesto e a repetição reconcilia os mesmos IDs sem duplicá-los. **Substituído por decisão da pessoa (2026-12-03):** ver [Limitação aceita e mudança em relação à spec](#limitação-aceita-e-mudança-em-relação-à-spec).
8. `k0d3r update` atualiza apenas arquivos gerenciados (inclusive o bundle OpenBot) e não sobrescreve silenciosamente customizações: uma edição local vira `keep`, `merge` ou conflito explícito.
9. Um conflito, falha parcial ou versão sem compatibilidade produz diagnóstico e caminho de recuperação verificáveis; o rollback local é exercitado em ambiente de teste. **Substituído em parte por decisão da pessoa (2026-12-03):** a reconciliação OpenBot pela CLI saiu do escopo; ver [Limitação aceita e mudança em relação à spec](#limitação-aceita-e-mudança-em-relação-à-spec).
10. Não construído: ver [O que ainda não existe](#o-que-ainda-não-existe).
11. Segredos não aparecem no manifesto de instalação nem na saída da CLI, e o `check` recusa chave ou valor com forma de segredo nos JSONs do harness.
12. O pacote inclui testes em `scripts/harness/*.test.mjs` e `scripts/k0d3r/*.test.mjs` para o `check` do contrato, os adapters, o pacote OpenBot, a política de roteamento, a instalação e a repetição, a atualização com merge e conflito, o backup, o rollback e as falhas, e a recusa de caminhos e de links.

## Verificação

Os portões do [`CLAUDE.md`](../../../CLAUDE.md) que cobrem este doc são `node scripts/k0d3r/k0d3r.mjs release --check`, `node scripts/harness/harness-contract.mjs check` e `node scripts/harness/routing-policy.mjs check`. Cada arquivo de teste roda com `node --test <arquivo>`.

## O que ainda não existe

O doc descreve só o que roda. Ainda não foi construído o que depende de abrir a sessão pelo harness e de provisionar bots pela CLI; o desenho aprovado está em [`harness-launcher-roteamento.md`](../../planned/processo/harness-launcher-roteamento.md) (em `planned/`). Hoje a escolha de runtime e de modelo é de quem abre a sessão, e o `resolve` da política só responde a uma disponibilidade declarada.

- O launcher que resolve runtime, modelo e esforço antes de abrir a sessão e registra a razão da escolha.
- A matriz de paridade comportamental nos quatro ambientes.
- O fallback autorizado entre provedores aplicado na abertura da sessão, com a conta autenticada e o registro na tarefa.
- O comando de remoção do harness.
- O provisionamento automático de bots OpenBot pela CLI e a escolha do alvo na instalação.
- A seleção de uma versão do pacote e uma lista de migrações no release.

## Limitações conhecidas

- Um journal plantado e interrompido (`in-progress`) em `.k0d3r/backups/` faz o `rollback`, sem `--force`, gravar o conteúdo dele num caminho gerenciado, inclusive `.claude/rules/`, `.claude/commands/` e `scripts/harness/`, que são instrução de agente e código executado pelos portões, e pode apagar ou trocar o `CLAUDE.md` inteiro, não só a seção (`scripts/k0d3r/k0d3r.mjs#cmdRollback` confere o formato do journal e as cópias do backup contra o próprio journal, não contra o que a CLI gravou).
- Um `install.json` plantado com um caminho gerenciado que o pacote não lista e `base` igual ao arquivo atual faz o `update` apagar esse arquivo, com a linha `remove` no plano (`scripts/k0d3r/k0d3r.mjs#computePlan`, no laço dos itens que saíram do pacote).
- Quem consegue plantar conteúdo em `.k0d3r/` consegue versionar o mesmo conteúdo direto nesses caminhos; a recusa de backup versionado e a decisão sobre esses riscos ficam em aberto em [`docs/planned/backlog.md`](../../planned/backlog.md).
- A reconciliação real numa sessão OpenBot e a instalação combinada local + OpenBot não foram feitas.

## Decisões

- **Proposta — contrato comum com adapters próprios.** Mantém um método para os usuários sem exigir prompts, hooks ou capacidades idênticas entre plataformas. Alternativa rejeitada: copiar integralmente `.claude/` para o Codex e declarar compatibilidade.
- **Decisão da pessoa — não há comunicação entre sessões locais.** Os handoffs locais são artefatos da tarefa e a sessão iniciada conduz o fluxo.
- **Decisão da pessoa (2026-12-03) — todo plano para antes do Builder, em qualquer adapter e impacto.** O Codex
  seguia a condição do corpo (só `medium`/`high` e infra, banco ou auth) enquanto o contrato e o Claude paravam
  sempre, e o impacto é classificado pelo próprio agente. Alternativa rejeitada: manter a condição e registrar o
  Claude como mais estrito que o contrato.
- **Decisão da pessoa — Codex tem paridade básica na fase 1.** A paridade é de resultados exigidos e guardrails, não de passos internos ou texto byte a byte.

### Decisões da pessoa de 2026-12-03

**Decisão da pessoa (2026-12-03):** a CLI local **não provisiona o OpenBot automaticamente**. O alvo OpenBot passa a
ser um **bundle guiado** versionado no repositório (instruções, skill do coordenador e manifesto de papéis) que um
coordenador, dentro de uma sessão OpenBot, lê para reconciliar (criar ou atualizar) os bots com as ferramentas
nativas da plataforma. O `k0d3r install` e o `update` locais só instalam e atualizam esse bundle, como parte de
`harness/**`; o processo de OpenBot começa numa sessão ou agente OpenBot, nunca na CLI.

Isso substitui, **por decisão da pessoa**, o comportamento descrito na spec acima ("`k0d3r install` com alvo OpenBot
provisiona os bots", critérios de aceite 7 e, no que depende da CLI, 9). Continuam valendo: bots por papel, IDs
estáveis, repetição sem duplicar, atualização que preserva configuração local e nenhum segredo copiado. Não usa
API interna nem segredo, e nenhum bot da conta é criado ou editado por esta entrega.

**Decisões da pessoa na entrevista (2026-12-03):**

1. As correções são commitadas direto na `bot/hybrid-harness-spec`.
2. No Codex, todo plano espera aceite humano, em qualquer impacto (ver "Invariantes do fluxo" e "Decisões").
3. A divisão entre o entregue e o pendente acontece no fim desta tarefa, com a graduação pedida à parte.
4. As aprovações das fases 1 a 4, registradas acima como "via coordenador", foram confirmadas pela pessoa.

### Decisões de desenho da implementação

- **Proposta (agente) — contrato em JSON, conformidade estática por evidência de texto.** Fica legível por
  máquina para o launcher da fase 2 e dá teste de contrato sem rodar modelo. Alternativa rejeitada: só
  prosa (`.md`), que não dá teste nem checksum por item.
- **Proposta (agente) — acrescentar ao `CLAUDE.md` as linhas que o core exige e o Claude ainda não dizia** (limite
  de três ciclos; deploy, produção e credenciais só com ok). Reforça guardrails e é só aditivo. Alternativa
  rejeitada: o adapter Claude declarar essas garantias sem texto que as imponha.
- **Proposta (agente) — papel `ops` como instrução, sem etapa própria na `/k0d3r-task`.** O fluxo Claude não tem
  etapa operacional; a garantia é o texto `ops-read-only` e `production-action`.
- **Proposta (agente) — Codex como skill de repositório (`.agents/skills`) mais `AGENTS.md`.** `AGENTS.md` resume o contrato e aponta para o `CLAUDE.md` como fonte da
  tabela de portões, sem copiar o `.claude/`.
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
- **Proposta (agente) — a política rascunho aponta todas as classes para o nível `fronteira` do Claude.** É o
  `orquestrador` que o fluxo Claude já usa; nenhum nome de modelo novo é escolhido. Os perfis por classe, os critérios
  de custo e qualidade e o modelo e esforço do Codex são decisão da pessoa e ficam em `pending`.
- **Proposta (agente) — `resolve` recebe a disponibilidade como entrada.** Verificar autenticação de verdade exige
  chamar o provedor e é do launcher de sessão (pendente). Isso mantém o resolvedor puro, testável e sem credencial.
- **Proposta (agente) — perfil Codex "incompleto" é `model` ou `effort` `null`**, no `approved` e no `resolve`
  (`model-pending`). A spec só citava `model`; o `effort` `null` tem o mesmo efeito porque a escolha continua pendente.
- **Proposta (agente) — chave desconhecida no topo da política e em `fallback` é recusada, `pending` é obrigatório**
  (lista de textos, pode ser vazia), e o `resolve --json` com falha imprime o objeto com `ok: false` (e `selected`
  `null`) em uma linha, além de sair 1, para o chamador não precisar interpretar texto.
- A regra de segredos da fase 1 foi copiada para o `routing-policy.mjs` (o `harness-contract.mjs` roda ao ser
  importado, então não dá para reaproveitá-la por importação); as duas cópias estão cobertas por testes.
- **Proposta (agente) — uma lista de raízes permitidas no lugar da lista de proibidos.** Um caminho de projeto só é
aceito se cair numa destas raízes: `AGENTS.md`, `CLAUDE.md`, `harness/`, `.agents/skills/k0d3r-task/`,
`scripts/harness/`, `.claude/commands/` e `.claude/rules/`. A comparação ignora caixa, e um segmento `.git` ou
`.k0d3r` em qualquer posição é recusado. O estado da CLI só aceita `.k0d3r/install.json`, `.k0d3r/.gitignore`,
`.k0d3r/base/<caminho permitido>` e `.k0d3r/conflicts/<caminho permitido>`. A regra vale para o `release.json`, a
evidência dos adapters, as entradas do manifesto de instalação e as entradas do journal. Alternativa rejeitada:
só corrigir a caixa do `.git`, que deixa `.claude/settings.local.json`, `.husky/` e `.vscode/` abertos.
- **Proposta (agente) — fica de fora a recusa de backup versionado no git** (sugestão do `security-reviewer`): com a
fatia A, um journal plantado só alcança arquivos gerenciados, que quem consegue plantar o journal já consegue
versionar direto. Vai para o backlog.
- **Proposta (agente):** um arquivo do tipo `file` (por exemplo o `AGENTS.md`) cujo conteúdo local difere
  da base só no fim de linha conta como não editado: o `update` grava o conteúdo novo no fim de linha do arquivo
  local, sem conflito. Um arquivo com edição de verdade, além do fim de linha, continua no merge de três vias.
- **Proposta (agente), no lugar de instalar o `.claude/model-routing.json`:** ele é do projeto (níveis dos agents de `.claude/agents/`, que a CLI não instala).
- **Proposta (agente):** o Codex aceita um esforço desconhecido como valor do modelo, e a política recusa, porque um valor fora da lista é quase sempre erro de digitação.


## Fora de escopo / questões em aberto

- Garantir respostas, diffs ou custo numericamente idênticos entre provedores; os modelos e runtimes são diferentes.
- Compartilhar histórico ou memória de tarefa entre Claude, Codex e OpenBot.
- Fazer deploy, publicar releases ou criar/configurar credenciais para contas externas.
- **Distribuição pública da CLI:** escolher entre pacote npm versionado e binário assinado, com base nos ambientes-alvo e na cadeia de confiança; hoje o pacote é um diretório com checksum (ver [Distribuição do pacote e compatibilidade](#distribuição-do-pacote-e-compatibilidade)).
- **Roteamento default:** selecionar e aprovar os perfis iniciais por classe de tarefa e os critérios de custo/qualidade; a spec exige configuração declarativa e testes, mas não fixa IDs de modelos que podem mudar.
- Confirmar a matriz de versões mínimas suportadas para Claude Code, Codex CLI e OpenBot antes do release; hoje a CLI confere só `requires.node`.
