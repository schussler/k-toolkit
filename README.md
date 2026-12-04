# Template de projeto com Claude Code

Ponto de partida para um projeto **docs-first** conduzido com o Claude Code, em qualquer linguagem. Traz:

- o ciclo de vida das specs `planned → in-progress → implemented` ([`docs/`](docs/README.md) e
  [`feature-lifecycle.md`](.claude/rules/common/feature-lifecycle.md));
- um [`CLAUDE.md`](CLAUDE.md) com os placeholders do projeto (stack, portões de verificação, regras de
  arquitetura);
- um toolset `.claude/` curado do **ECC** (`affaan-m/ECC`), agnóstico de stack, com o mecanismo de sync e o
  catálogo de tudo que o ECC oferece ([`.claude/README.md`](.claude/README.md));
- dois hooks: `guard-shell` (bloqueia portão com pipe, operação destrutiva, `--no-verify` e push em `main`) e
  `strategic-compact` (sugere `/compact` nas fronteiras de fase);
- o MCP Context7, para documentação atual de bibliotecas;
- um arquivo único de modelo e esforço dos agents ([`.claude/model-routing.json`](.claude/model-routing.json)),
  com o Fable nos papéis em que ele é pertinente;
- um contrato portável do fluxo ([`harness/core/contract.json`](harness/core/contract.json)) e três adapters que o
  cumprem: Claude Code (`CLAUDE.md` e `.claude/`), Codex ([`AGENTS.md`](AGENTS.md) e
  [`.agents/skills/`](.agents/skills/k0d3r-task/SKILL.md)) e OpenBot (um bundle guiado em
  [`harness/openbot/`](harness/openbot/coordinator/SKILL.md)); veja "Usando o Codex" e "Instalando o harness";

## Pré-requisitos

Estes são pré-requisitos **da máquina de quem usa o Claude Code**, não do projeto:

- **Claude Code.**
- **Node.js** no `PATH`. Os hooks e o script de sync são Node puro (só módulos `node:*`, sem `package.json` e
  sem `node_modules`). Sem Node, o `guard-shell` bloqueia todo comando de shell com uma mensagem, e o hook de
  compact apenas se desliga: o aviso de compactação fica mudo, e quem denuncia a falta de Node é o
  `guard-shell`, na primeira chamada de shell.
- **`npx`** (vem com o Node), para o Context7 e para o `/security-scan`.
- **`gh`** (opcional): só o modo PR do `/code-review` precisa dele.
- **`git`**, que o `scripts/docs-check/docs-check.mjs` usa para ligar docs ao código: é o portão de docs da
  tabela do `CLAUDE.md`, usado pela `/k0d3r-task` (o processo de tarefa) e pela `/audit-docs` (a auditoria
  dos docs que ficaram para trás).
- **Clone completo do ECC** (opcional, só para sincronizar ou adotar): por padrão em `../ECC`, ao lado do
  projeto. O `/sync-ecc-tools` pergunta antes de clonar.

## MCP: Context7

O [`.mcp.json`](.mcp.json) declara o Context7 (`@upstash/context7-mcp`, versão fixada). Na primeira sessão o
Claude Code **pede aprovação** para o servidor do projeto; aprove para que `documentation-lookup` e
`docs-lookup` funcionem. Ele roda no **plano gratuito, sem chave de API**, que tem limite de requisições: se o
limite estourar, as consultas falham até a janela renovar.

## Variáveis de ambiente do toolset

| Variável | Para quê |
| --- | --- |
| `ECC_CONTEXT_WINDOW_TOKENS` | Tamanho da janela de contexto, em tokens, para o hook de compact. Defina num modelo de janela grande cujo id não traz o marcador `[1m]`; sem ela, o hook presume 200k e sugere `/compact` cedo demais. |
| `COMPACT_THRESHOLD`, `COMPACT_CONTEXT_THRESHOLD`, `COMPACT_CONTEXT_INTERVAL` | Ajustes finos do hook de compact (ver a skill `strategic-compact`). |

## Como iniciar um projeto

1. Copie o template para o repositório novo (ou use-o como template no GitHub) e rode `git init` se preciso.
2. Abra o Claude Code na raiz e aprove o servidor MCP do Context7.
3. Siga o checklist abaixo na primeira sessão.

## Checklist da primeira sessão

- [ ] Preencher **Projeto em um parágrafo** no `CLAUDE.md` (a primeira `/k0d3r-task` propõe o texto) e o
      [`docs/vision-and-scope.md`](docs/vision-and-scope.md).
- [ ] **Dia zero:** se a seção `## Stack` do `CLAUDE.md` estiver vazia ou não refletir os arquivos do repo,
      detectar a stack e propor o texto da seção (a primeira `/k0d3r-task` faz isso). A mesma tarefa propõe na
      spec os itens do ECC que ajudam nela e os adota depois que você aprova (nada é adotado sem confirmação).
      Para adotar fora de uma tarefa, rode **`/sync-ecc-tools --adopt`**.
- [ ] Preencher a tabela **Portões de verificação** do `CLAUDE.md`, com a coluna "Quando" ("na iteração" para
      os portões rápidos, "antes do commit" para os lentos), e ajustar `VERIFY_GATES` (e, se preciso,
      `PROTECTED_BRANCHES`) no topo de `scripts/harness/shell-rules.mjs` (as regras do `guard-shell` do Claude e do `codex-guard` do Codex).
- [ ] Definir o idioma do código e dos docs em **Convenções** no `CLAUDE.md` (a primeira `/k0d3r-task` pergunta).
- [ ] Registrar as primeiras **Regras de arquitetura**, cada uma com o porquê e o doc que a detalha.
- [ ] Rodar os testes do toolset: `node --test` em `scripts/hooks/guard-shell.test.mjs`, `scripts/hooks/routing-guard.test.mjs`,
      `scripts/hooks/toolset-staleness.test.mjs`, `scripts/ecc-sync/report.test.mjs`,
      `scripts/docs-check/docs-check.test.mjs`, `scripts/model-routing/model-routing.test.mjs`, `scripts/harness/*.test.mjs`
      e `scripts/k0d3r/*.test.mjs` (use o glob, não o diretório).
- [ ] Conferir o [`.claude/model-routing.json`](.claude/model-routing.json) contra os modelos que a sua conta
      tem (ver "Modelo e esforço dos agents" abaixo) e rodar `node scripts/model-routing/model-routing.mjs check`.
- [ ] Rodar `node scripts/docs-check/docs-check.mjs links` e `stale` para ver o estado dos docs.
- [ ] Fazer a primeira tarefa de código com a **`/k0d3r-task`** (o caminho padrão: ela entrevista você, para
      uma vez para aprovar a spec e depois vai até a entrega); a **`/audit-docs`** cuida
      dos docs desatualizados ou nunca conferidos.
- [ ] Escrever a primeira spec em `docs/planned/<área>/` a partir do
      [`feature-spec-template.md`](docs/implemented/processo/feature-spec-template.md).

## Modelo e esforço dos agents

Um arquivo só, o [`.claude/model-routing.json`](.claude/model-routing.json), decide em qual modelo e com qual
esforço cada agent roda. Ele tem quatro níveis (`fronteira`, `raciocinio`, `padrao`, `rapido`), o nível de cada
agent e o papel do Fable: orquestrador recomendado da sessão, planejamento aberto e
conselheiro.

| Quando | O que fazer |
| --- | --- |
| Saiu um modelo novo, ou você quer gastar mais ou menos | Edite `niveis` e rode `node scripts/model-routing/model-routing.mjs apply`. |
| Sua conta não tem acesso ao Fable | Troque o `model` do nível `fronteira` para `opus` e rode o `apply`. O conselheiro aponta para esse nível e acompanha. |
| Você não quer o conselheiro | Ponha `"conselheiro": null` e rode o `apply`: ele remove o `advisorModel` do `.claude/settings.json`. Para religar, aponte `conselheiro` para um nível com `fable`, `opus` ou `sonnet` e rode o `apply`. |
| Entrou um agent novo | Dê um nível a ele em `agents` e rode o `apply`. |

O `apply` escreve `model:` e `effort:` no frontmatter de cada agent e cuida da chave `advisorModel` no
`.claude/settings.json`: escreve com o conselheiro ligado, remove com `null`. O `check` é portão: falha quando algo diverge do arquivo. O conselheiro, quando
ligado, usa o recurso advisor do Claude Code, que é experimental e exige a API da Anthropic ou a Claude Platform on AWS; onde ele não
está disponível, a sessão roda sem conselheiro e sem erro. As regras de uso estão em
[`model-routing.md`](.claude/rules/common/model-routing.md).

## Usando o Codex

O Codex é um segundo adapter do mesmo fluxo, com os mesmos papéis, artefatos, paradas de aprovação e portões.
Abra o Codex na raiz do repositório: ele lê o [`AGENTS.md`](AGENTS.md). Invoque a skill com `$k0d3r-task` e o
objetivo; a invocação carrega a skill de `.agents/skills/k0d3r-task/`. O Codex também achou a skill sozinho, sem a
invocação, numa sessão real (2026-12-04): um pedido em linguagem natural abriu o `SKILL.md` e a sessão começou pela
Etapa 1 (via, plano, pedido de aceite). Foi uma sessão, vista pelo conteúdo dela; o registro `codex.skill_invocation` não foi
lido. A `description` e o `agents/openai.yaml` (`allow_implicit_invocation`) pedem essa descoberta. A sessão aberta executa
todas as etapas; os runtimes não conversam entre si e nenhuma sessão é transferida para outro CLI. Diferenças: o Codex não
carrega os hooks do `.claude/`; o equivalente é o `.codex/hooks.json` (guard de shell, só para comandos de shell), que só
carrega em pasta confiável **e** com o hook aprovado na confiança de hooks do Codex, e a skill testa com uma sonda se ele
está ativo. Os papéis `test-author` e `acceptance-verifier` ficam em
`.codex/agents/` e herdam o modelo da sessão, com o esforço fixado em `harness/routing/policy.json`; o modelo da
sessão é o da sua configuração do Codex, não o do `model-routing.json`.

`node scripts/harness/harness-contract.mjs check` (portão na tabela do `CLAUDE.md`) confere que os dois adapters
cobrem o contrato. Ele é uma verificação estática do texto das instruções; que o modelo as obedece é demonstrado
só pela execução. O launcher que abre a sessão e roteia entre runtimes ainda não existe (spec em
[`docs/planned/processo/`](docs/planned/processo/harness-launcher-roteamento.md)).

## Instalando o harness em outro projeto

`node scripts/k0d3r/k0d3r.mjs` instala e atualiza o harness (o `harness/`, o `AGENTS.md`, a skill do Codex, o script de
conferência e a seção `## Contrato do harness` do `CLAUDE.md`) num projeto, sem publicar nada: o pacote é este
repositório, versionado em [`harness/release.json`](harness/release.json). Comandos: `install`, `update`, `status`,
`resolve <arquivo> --keep-local|--take-incoming`, `rollback` e, para quem mantém o pacote, `release` e `release --check`.
Cada um mostra o plano antes de gravar (`--dry-run` só mostra; sem terminal, a gravação exige `--yes`), guarda um
backup em `.k0d3r/backups/` e mantém a sua customização: um arquivo que você editou e que o pacote também mudou
vira um merge de três vias ou, se não fecha, um conflito pendente (saída 3) que você resolve com `resolve`. Limites:
a CLI não instala o `.claude/` do projeto (agents, skills, hooks), não assina o pacote e não protege contra duas
execuções ao mesmo tempo. Detalhes na spec.

## Usando o OpenBot

O alvo OpenBot é um **bundle guiado**, não uma instalação automática: [`harness/openbot/`](harness/openbot/bundle.json)
traz o manifesto dos cinco bots (um por papel), a instrução de cada um com um bloco gerenciado e a skill
[`k0d3r-openbot-coordinator`](harness/openbot/coordinator/SKILL.md), que um coordenador numa sessão OpenBot segue para
criar ou atualizar os bots com as ferramentas da plataforma, sempre com a sua aprovação. A CLI local só copia esse
bundle; ela não cria nem edita bot. Provedor, modelo e esforço de cada bot ficam com você.

## Política de roteamento entre provedores (rascunho)

[`harness/routing/policy.json`](harness/routing/policy.json) declara perfis por provedor (Claude e Codex) e a classe
de tarefa (`low`, `medium`, `high`) que usa cada um, sem fallback entre provedores. `node scripts/harness/routing-policy.mjs check`
valida o arquivo, e `resolve --class <classe> --available <runtimes>` mostra, de forma determinística, qual perfil
valeria. O modelo e o esforço do Codex ainda não foram escolhidos (ficam `null`), e nada abre sessão por essa política.

## Mantendo o toolset atualizado

O toolset não pode ficar para trás do ECC. Três papéis:

- **O hook avisa:** `scripts/hooks/toolset-staleness.mjs`, no início de cada sessão, imprime uma linha quando o último sync passou de `syncStaleDays` dias (campo do manifest, 30 por padrão).
- **A retro checa:** o `/toolset-retro` repete a checagem e consulta o catálogo antes de mandar uma ferramenta faltante para o backlog.
- **A pessoa decide:** nada é adotado nem sobrescrito sem confirmação.

O mesmo hook imprime uma segunda linha quando há docs com código alterado desde a última conferência ou nunca
conferidos ("docs: X …, Y … (/audit-docs)"); o detalhe está em
[`verificacao-de-docs.md`](docs/implemented/processo/verificacao-de-docs.md).

Os gatilhos:

| Gatilho | O que fazer |
| --- | --- |
| Dia zero | A primeira `/k0d3r-task` preenche a `## Stack`, propõe na spec os itens do ECC que ajudam e os adota depois da aprovação. |
| Início de feature que muda a stack | A tarefa atualiza a `## Stack` no mesmo commit do `git mv` para `in-progress/` e adota os itens do ECC que a spec propôs e você aprovou. |
| Início de sessão | O hook `toolset-staleness` avisa quando o último sync passou de `syncStaleDays` dias. |
| Retro do toolset | O `/toolset-retro` faz a mesma checagem e consulta o `catalog.json` antes de mandar uma ferramenta faltante para o backlog. |
| Sync manual | `/sync-ecc-tools` a qualquer momento: atualiza os itens adotados, regenera o catálogo e lista os candidatos novos, separados entre os ligados à stack e os outros. |

**Opção, fora do template:** um workflow mensal de CI que clone o ECC, rode
`node scripts/ecc-sync/report.mjs report` e abra uma issue com o relatório. Ele só avisa; a adoção continua sendo
feita numa sessão, com confirmação.

**Adotar é sempre decisão humana.** O código entrega o catálogo e o relatório; o Claude propõe uma lista curta
com o motivo de cada item; a pessoa confirma. Nada é copiado antes disso. O processo está em
[`docs/implemented/processo/ecc-sync.md`](docs/implemented/processo/ecc-sync.md).
