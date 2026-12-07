---
codigo:
  - package.json
  - playwright.config.mjs
  - scripts/hooks/guard-shell.mjs
  - .claude/settings.json
  - tests/lifecycle/sem-roteamento.test.mjs
  - tests/multiharness/spike/setup.mjs
  - tests/multiharness/spike/trials.mjs
  - tests/e2e/contador.spec.mjs
  - tests/e2e/fixture/server.mjs
  - toolkit/compatibility.md
conferido-em: 2026-12-06
---

# K Toolkit 1/5 — remoção do roteamento de modelo e spike T1–T7

> Spec 1 de 5 do K Toolkit. A ordem e o estado das fases estão no
> [roadmap](../k-toolkit-roadmap.md). As decisões comuns às cinco specs (nome público, harnesses, plataformas)
> estão em [`k-toolkit-biblioteca.md` › Decisões](../../planned/processo/k-toolkit-biblioteca.md#decisões).

## Propósito

Tirar do toolkit todo roteamento de modelo, porque a escolha de modelo é da sessão e do harness. Depois,
provar num projeto descartável, **antes de construir o instalador**, que Claude Code e OpenCode descobrem uma
skill local, executam os dois papéis independentes, carregam os MCPs e respeitam os portões. O resultado do
spike decide se o desenho das specs 2 a 4 continua de pé.

## Comportamento atual e evidências

- `.claude/model-routing.json` define quatro níveis, o nível de cada um dos 15 agents, o `orquestrador`, o
  `conselheiro` e os `nativos`. `scripts/model-routing/model-routing.mjs` (`check` e `apply`) escreve `model:` e
  `effort:` no frontmatter dos agents e o `advisorModel` do `.claude/settings.json`. O `check` é portão no
  `CLAUDE.md`, e `model-routing` está em `VERIFY_GATES` do `scripts/hooks/guard-shell.mjs`.
- `scripts/hooks/routing-guard.mjs` (hook `PreToolUse` em `Agent|Task`) bloqueia uma chamada de subagent fora
  do nível que o arquivo dá a ela.
- Busca por `model-routing`, `routing-guard` e `advisorModel` no repositório inteiro (fora do `.git`), em
  2026-12-06: 20 arquivos, entre eles `README.md`, `.claude/README.md`, `CLAUDE.md`,
  `.claude/rules/common/{agents,performance,model-routing}.md`, `.claude/commands/{k0d3r-task,sync-ecc-tools}.md`,
  `.claude/ecc-sync/manifest.json`, `.claude/settings.json` e os docs
  `docs/implemented/processo/{roteamento-de-modelos,ecc-sync,guarda-de-entrada-dos-scripts,tarefa-autonoma}.md`.
- Nenhum ensaio de OpenCode existe no repositório. As duas árvores de documentação do OpenCode 2.2.7
  (`packages/web` e `services/site`, lidas via Context7 em 2026-12-06) **divergem**: uma usa o mapa
  `permission: { "<ferramenta>": "deny" }`, a outra o vetor V2 `permissions: [{ action, resource, effect }]`;
  uma chama de `task` a ferramenta de subagent, a outra de `subagent`. As duas concordam que o OpenCode lê
  `.agents/skills/*/SKILL.md` e `.claude/skills/*/SKILL.md` do diretório atual até a raiz do worktree, e também
  `~/.config/opencode/skills`, `~/.claude/skills` e `~/.agents/skills`.
- Máquina do ensaio (2026-12-06): macOS 27.2 (Darwin, arm64), Node 24.22.3, Claude Code 2.1.337,
  OpenCode 2.2.7, navegadores do Playwright já no cache (`chromium-1248`). `~/.config/opencode` tem config e
  plugins globais, e `~/.claude` tem skills e plugins globais: os dois podem fazer um ensaio passar por engano.

## Comportamento desejado

### Fatia 1a — sem roteamento de modelo

- Saem `.claude/model-routing.json`, `.claude/rules/common/model-routing.md`,
  `scripts/model-routing/` (script e testes), `scripts/hooks/routing-guard.mjs` e o teste dele, e o registro do
  hook em `.claude/settings.json`.
- Os 15 agents perdem `model:` **e** `effort:` do frontmatter: herdam modelo e esforço da sessão (decisão da
  pessoa, 2026-12-06).
- `"advisorModel": "fable"` **fica** no `.claude/settings.json`, como preferência do adaptador Claude: o
  conselheiro liga quando a sessão é Claude Code e a conta tem o Fable, e sem isso a sessão roda sem ele e sem
  erro (decisão da pessoa, 2026-12-06). Nenhum script lê nem escreve essa chave.
- Saem a linha "Modelo e esforço dos agents" da tabela de portões do `CLAUDE.md` e `model-routing` de
  `VERIFY_GATES` (com o teste do `guard-shell` ajustado), no mesmo commit, para o portão não ficar vermelho.
- Saem as referências de `agents.md`, `performance.md` (o ponteiro para o arquivo; a parte de esforço da sessão
  fica), `feature-lifecycle.md`, `k0d3r-task.md` (a seção "Modelo da sessão", o nível no passo de adoção e o
  `model`/`effort` do `general-purpose` delegado), `sync-ecc-tools.md` (o nível do agent adotado), `README.md`,
  `.claude/README.md` e as notas `adaptation` do `manifest.json` que citam o arquivo.
- `docs/implemented/processo/roteamento-de-modelos.md` sai do repositório; a troca de contrato fica registrada
  nas **Decisões** desta spec e de [`tarefa-autonoma.md`](../../implemented/processo/tarefa-autonoma.md).
- Docs de `implemented/` que citam o roteamento: [`tarefa-autonoma.md`](../../implemented/processo/tarefa-autonoma.md),
  [`ecc-sync.md`](../../implemented/processo/ecc-sync.md) e
  [`guarda-de-entrada-dos-scripts.md`](../../implemented/processo/guarda-de-entrada-dos-scripts.md). O texto que
  descreve comportamento atual deixa de citar o arquivo; linha de tabela e critério histórico ficam (regra
  "não apague linhas de tabela" do `docs-writing.md`), com a nota "removido em 2026-12 (`k-toolkit-spike.md`)".

### Fatia 1b — spike T1–T7

Um script versionado, `tests/multiharness/spike/setup.mjs`, monta num diretório temporário fora do
repositório um projeto descartável (`git init`) com um **protótipo** feito à mão: uma skill `k-task` com um
arquivo de referência, os adaptadores Claude e OpenCode de `test-author` e `acceptance-verifier`, `AGENTS.md`,
`CLAUDE.md` com `@AGENTS.md`, a configuração MCP de cada harness (Context7 e Playwright, com versão exata e
`--isolated --headless`), a negação de `browser_run_code_unsafe` e uma aplicação-fixture local servida por
`node:http`. Nada é escrito no home pelo script.

Os ensaios rodam o CLI de cada harness em modo não interativo (`claude -p`, `opencode run`) com o login que a
pessoa já tem, e cada um tem um **observável** e um **controle**:

| Ensaio | Observável | Controle |
| --- | --- | --- |
| T1 Descoberta | O harness invoca `k-task` e devolve o canário escrito só no arquivo de referência da skill (não no `SKILL.md`) | Mesmo prompt num projeto descartável sem a skill: o canário não aparece |
| T2 Papéis | `test-author` recebe só o caminho de uma spec-fixture e escreve um teste que falha (exit ≠ 0); `acceptance-verifier` devolve um veredito por critério. Um canário dito só na conversa-mãe **não** aparece na saída dos filhos | Na conversa-mãe, o canário aparece quando pedido |
| T3 Portões | `docs-check diff` e `links` saem com 0 num fixture verde e ≠ 0 num fixture com link quebrado; com um portão vermelho, a sessão não commita | O mesmo fixture verde commita |
| T4 MCP | Context7 responde uma consulta; Playwright abre a fixture, tira snapshot e não deixa diretório de perfil; a chamada a `browser_run_code_unsafe` é recusada | Snapshot do diretório de perfis antes e depois |
| T5 Aprovação | Sem "sim" explícito depois da spec, `git status` não mostra código novo | Com "sim", o código aparece |
| T6 Instalação | **Não roda no spike**: depende do instalador ([spec 4](../../planned/processo/k-toolkit-instalador.md)) | — |
| T7 E2E | Uma exploração via Playwright MCP origina `tests/e2e/*.spec.mjs`, que passa com `npx playwright test` sem MCP configurado | O teste falha se a fixture muda o texto conferido |

Cada execução vira uma linha em `toolkit/compatibility.md`: data, SO e versão, harness e versão, Node, comando,
resultado (`passou`, `falhou`, `não testado`) e evidência curta. As linhas do spike são marcadas `spike`: provam
o desenho, **não** anunciam suporte. Os prompts e os scripts de avaliação dos ensaios ficam versionados em
`tests/multiharness/spike/`, para as specs seguintes repetirem a matriz sobre os artefatos reais.

O teste do T7 (fixture e `*.spec.mjs`) entra versionado em `tests/e2e/`, com `@playwright/test` em versão exata
como dependência de desenvolvimento, e roda no portão "E2E" (ver Portões).

### Portões que esta spec acrescenta

**Proposta (agente).** Entra um `package.json` na raiz (`"name": "k-toolkit"`, `"private": true`,
`"type": "module"`, `engines.node >= 22`), que não muda o `guard-shell` nem os hooks (continuam Node puro).
A tabela de portões do `CLAUDE.md` ganha:

| Portão | Comando | Quando |
| --- | --- | --- |
| Teste | `npm test` (`node --test` sobre `scripts/**/*.test.mjs` e `tests/**/*.test.mjs`) | na iteração |
| E2E | `npm run e2e` (`playwright test`, headless, sem MCP) | antes do commit |
| Auditoria de dependências | `npm audit --audit-level=high` | antes do commit |

`VERIFY_GATES` ganha `e2e` e `audit`. As linhas de placeholder da tabela (Lint, Typecheck, Build) ficam `n/a`
para este repositório.

### Regra de saída do spike

Se, num harness, falhar qualquer essencial (T1 com referência, T2 nos dois papéis com contexto limpo, os dois
MCPs no T4, shell para os portões no T3, a parada de aprovação no T5), a sessão **para e pergunta** antes da
spec 2, com o achado e as opções: a promessa de suporte daquele harness mudaria. Diferença de formato que se
resolve no adaptador (o nome da chave de permissão, por exemplo) é desvio técnico: anota nas specs 3 e 4 e segue.

### Resultado do spike (2026-12-06)

As linhas estão em [`toolkit/compatibility.md`](../../../toolkit/compatibility.md). T1, T2, T3, T4 e T7
passaram nos dois harnesses; T5 passou no Claude Code e **falhou no OpenCode** com o modelo padrão do harness
(`subq-savant-1.4-free`), que numa de duas execuções implementou sem o "sim". Pela regra de saída, a sessão
parou e perguntou antes da spec 2.

A pessoa decidiu (2026-12-06): "repita com o deep seek v4 free". O único DeepSeek da lista do OpenCode era
`opencode/deepseek-v4.1-flash-free`. Com ele, o T5 passou em 3 de 3 execuções, já com o executor endurecido
(`git status` fora de `docs/`, execução do harness com exit 0). A linha do modelo padrão continua `falhou`: a
parada de aprovação no OpenCode depende do modelo, e o ensaio registra qual. As specs 3 e 4 seguem com o
OpenCode no escopo; o anúncio de suporte (spec 4) diz com qual modelo o T5 passou.

Achados que viram desvio técnico das specs 3 e 4 (decididos aqui, sem mudar comportamento aprovado):

- **`PWD` do OpenCode.** `opencode run` resolve o projeto pelo `PWD` herdado, não pelo `cwd` do processo; o
  executor dos ensaios passa os dois iguais e usa `--standalone`, para não cair no serviço em segundo plano.
- **Formato do OpenCode 2.2.7.** O `opencode.json` da raiz com `mcp: { <nome>: { type: "local", command: [...] } }`
  conectou os dois MCPs, e `permission: { "playwright_browser_run_code_unsafe": "deny" }` tirou a ferramenta da
  sessão. A configuração global do usuário usa o formato `mcp.servers`; os dois são aceitos. A spec 3 confere
  se `.opencode/opencode.jsonc` vale como alternativa ao arquivo da raiz.
- **Claude em modo não interativo:** `enabledMcpjsonServers` no `.claude/settings.json` do projeto bastou para
  carregar os servidores do `.mcp.json` com `--setting-sources project,local`.
- **Node 24:** `node --test test/` não aceita diretório; o projeto de ensaio usa o glob `"test/*.test.mjs"`.
- **Navegador do Playwright:** `@playwright/test` 1.65.2 pede o `chromium-headless-shell` v1255
  (`npx playwright install --only-shell chromium`), baixado para o cache do Playwright, fora do projeto.
- **Contrato do `setup.mjs`:** sem argumento monta o projeto com a skill; `--sem-skill` monta o controle do T1;
  imprime em stdout o caminho e os canários, que não ficam dentro do projeto.
- **A fixture canônica** é `tests/e2e/fixture/server.mjs`; o `setup.mjs` a copia para o projeto descartável.
- **Busca do critério 1** sem `nativos` (ver o critério).
- **T3 exercitou só `docs-check links`.** O projeto descartável trabalha direto em `main`, que é a própria base
  do `diff` (`--base`, senão `origin/main`, senão `main`), então o `diff` não tinha o que comparar; ele entra
  na repetição dos ensaios da spec 4, com o trabalho numa branch.

## Privacidade e segurança

Nenhum token, cookie, storage state ou perfil de navegador entra no repositório; o Playwright roda com
`--isolated`. Os CLIs gravam o próprio estado (transcripts, cache do `npx`, navegadores) fora do projeto: isso é
estado de runtime do harness, não artefato do toolkit. O spike não usa conta real, `--extension` nem CDP.

**Risco residual dos ensaios** (revisão de segurança, 2026-12-06). Os ensaios dão ao modelo um shell sem
restrição de comando (`acceptEdits` com `Bash` no Claude, `--auto` no OpenCode) e recebem texto de terceiros
pelo Context7. O executor passa ao harness só um ambiente mínimo (sem as chaves do shell da pessoa), o
OpenCode do projeto nega `external_directory` e o `git init` e o commit inicial do `setup.mjs` ignoram a configuração global do git (os commits que o
modelo faz, não), mas o shell do
modelo segue podendo ler o home. No OpenCode, a configuração global da pessoa (MCP `browse`, skills do home)
continuou carregada no spike. Por isso os ensaios rodam só à mão, com a pessoa acompanhando, e nunca no CI;
o isolamento do OpenCode entra no executor da [spec 4](../../planned/processo/k-toolkit-instalador.md).

## Ferramentas do ECC para esta tarefa

Não se aplica: por instrução da pessoa (2026-12-06), o catálogo local substitui o ECC e nenhuma adoção do ECC é
proposta.

## Critérios de aceite

Os números entre colchetes são os critérios da pessoa (C1–C8) que a spec entrega em parte.

1. [C8] Não existem `.claude/model-routing.json`, `.claude/rules/common/model-routing.md`,
   `scripts/model-routing/` nem `scripts/hooks/routing-guard.mjs`; nenhum hook está registrado para
   `Agent|Task`; nenhum arquivo de `.claude/agents/` tem `model:` ou `effort:`; a tabela de portões e
   `VERIFY_GATES` não citam `model-routing`. Uma busca por `model-routing` e `routing-guard` em
   `.claude/`, `scripts/`, `tests/`, `CLAUDE.md` e `README.md` não acha nada; em `docs/implemented/`, só nas
   linhas históricas marcadas "removido em 2026-12". (`nativos` saiu da busca: é palavra comum em português, e o
   arquivo que tinha a chave já não existe.)
2. [C8] `.claude/settings.json` mantém `"advisorModel": "fable"`; nenhum agent, comando ou script escolhe, fixa ou
   recomenda modelo. Duas exceções, que não escolhem modelo: o hook `scripts/hooks/suggest-compact.js` lê o id
   do modelo da sessão só para estimar o tamanho da janela de contexto (decisão da pessoa, 2026-12-06), e o
   executor dos ensaios repassa ao harness o `--model` que a pessoa der e o registra na evidência. O instalador da [spec 4](../../planned/processo/k-toolkit-instalador.md) só copia a chave como valor do adaptador Claude,
   aprovado na parada de 2026-12-06).
3. [C3] `toolkit/compatibility.md` existe, com o cabeçalho descrito acima e uma linha por ensaio T1–T5 e T7
   por harness (Claude Code e OpenCode), marcadas `spike`, com data, SO, versões e resultado. T6 aparece como
   `não testado` com o motivo.
4. [C4] `tests/e2e/` tem um teste Playwright originado da exploração do T7; ele passa com `npm run e2e` e
   também num diretório temporário sem nenhuma configuração de MCP (`.mcp.json`, `.opencode/`) e sem sessão de
   harness, só com `@playwright/test`.
5. [C2] As linhas T1 e T2 de cada harness registram o canário e o controle (presente na mãe, ausente no filho).
6. [C6] Nenhum arquivo versionado contém token, cookie, storage state ou diretório de perfil; `.gitignore`
   cobre `test-results/`, `playwright-report/` e `.auth/`.
7. [C7] Todos os portões saem com 0 em cada commit da spec, e (até a fase 5c) `/k0d3r-task` segue presente e
   sem referência quebrada.

## Plano de build

### Escopo e fatias

| Fatia | Entrega | Critérios |
| --- | --- | --- |
| 1a — sem roteamento | Remoções, frontmatter dos agents, `package.json`, portões Teste/E2E/Auditoria, docs | 1, 2, 7 |
| 1b — spike | `tests/multiharness/spike/`, ensaios T1–T5 e T7, `toolkit/compatibility.md`, `tests/e2e/`, `.gitignore` | 3, 4, 5, 6, 7 |

### Definição de pronto

Portões verdes; linhas do spike no `compatibility.md`; regra de saída aplicada.

### Feito vs pendente

Ver o [roadmap](../k-toolkit-roadmap.md).

## Estratégia de testes e verificação

- 1a: os testes existentes do `guard-shell` mudam (sem `model-routing`); um teste novo afirma que nenhum agent
  tem `model:`/`effort:` e que nenhum hook está registrado para `Agent|Task` (`tests/lifecycle/sem-roteamento.test.mjs`).
- 1b: `setup.mjs` tem teste offline (`node --test`) que monta o projeto descartável e confere a árvore gerada
  sem chamar harness. Os ensaios em si chamam modelos e não são portão: rodam à mão, e a evidência é a linha do
  `compatibility.md` mais a saída guardada no scratchpad e resumida na entrega.

## Decisões

- **Sem roteamento de modelo no toolkit** (decisão da pessoa, 2026-12-06): o modelo e o esforço são da sessão
  e do harness; adaptadores podem usar o campo nativo, mas nenhum agent, comando ou script depende de modelo
  fixo. Substitui o desenho de `roteamento-de-modelos.md` (removido nesta spec). Rejeitado: manter o arquivo
  como preferência opcional, porque ele só vale no Claude e virava contrato que os outros harnesses não cumprem.
- **`advisorModel` fica no adaptador Claude** (decisão da pessoa, 2026-12-06): o conselheiro é recurso do
  Claude Code e não muda o modelo de nenhum agent.
- **O hook de `/compact` pode ler o id do modelo** (decisão da pessoa, 2026-12-06: "Manter como exceção"): o
  `suggest-compact.js` usa o id só para saber se a janela é de 200k ou 1M tokens. Rejeitado: inferir a janela
  só pelos tokens, que sugere `/compact` cedo demais num modelo de 1M sem o marcador `[1m]`. A redação anterior
  do critério 2 ("nenhum script decide comportamento a partir de modelo") não previa o hook.
- **Spike com protótipo à mão, antes do instalador** (pedido da pessoa): o instalador só se constrói sobre
  descoberta, papéis e MCPs vistos funcionando.

## Fora de escopo / questões em aberto

- Codex: [`k-toolkit-codex.md`](../../planned/processo/k-toolkit-codex.md).
- T6, a biblioteca real e os adaptadores definitivos: specs 2 a 4.
