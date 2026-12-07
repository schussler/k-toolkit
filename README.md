# Template de projeto com Claude Code

Ponto de partida para um projeto **docs-first** conduzido com o Claude Code, em qualquer linguagem. Traz:

- o ciclo de vida das specs `planned → in-progress → implemented` ([`docs/`](docs/README.md) e
  [`feature-lifecycle.md`](toolkit/rules/feature-lifecycle.md));
- um [`AGENTS.md`](AGENTS.md) com o acordo de trabalho comum aos harnesses (stack, portões de verificação, regras
  de arquitetura; os placeholders para um projeto novo ficam em `toolkit/templates/AGENTS.md`) e um
  [`CLAUDE.md`](CLAUDE.md) mínimo que o importa;
- um toolset `.claude/` curado do **ECC** (`affaan-m/ECC`), agnóstico de stack, com o mecanismo de sync e o
  catálogo de tudo que o ECC oferece ([`.claude/README.md`](.claude/README.md));
- dois hooks: `guard-shell` (bloqueia portão com pipe, operação destrutiva, `--no-verify` e push em `main`) e
  `k-compact` (sugere `/compact` nas fronteiras de fase);
- o MCP Context7, para documentação atual de bibliotecas.

O modelo e o esforço são escolha da sessão (`/model`, `/effort`): nenhum agent fixa modelo. O
`.claude/settings.json` liga o conselheiro (`advisorModel`) quando a sessão é Claude Code e a conta tem o Fable;
sem isso, a sessão roda sem conselheiro e sem erro.

## Harnesses suportados

O K Toolkit instalado pelo `k-toolkit` é suportado no Claude Code 2.1.337, em macOS: os ensaios T1–T7 sobre a
instalação real saíram `passou` com o executor reforçado em 2026-12-07, com data, versões e evidência em
[`toolkit/compatibility.md`](toolkit/compatibility.md).

O OpenCode 2.2.7 ainda não é anunciado. Com o executor reforçado, o T2 dele falhou no controle e T3, T4, T5 e T7
não rodaram porque o limite gratuito do OpenCode esgotou; o anúncio espera a matriz inteira com `passou`. Linux e
outras versões dos harnesses ainda não foram ensaiados.

## Pré-requisitos

Estes são pré-requisitos **da máquina de quem usa o Claude Code**, não do projeto:

- **Claude Code.**
- **Node.js** no `PATH`. Os hooks e o script de sync são Node puro (só módulos `node:*`, sem `package.json` e
  sem `node_modules`). Sem Node, o `guard-shell` bloqueia todo comando de shell com uma mensagem, e o hook de
  compact apenas se desliga: o aviso de compactação fica mudo, e quem denuncia a falta de Node é o
  `guard-shell`, na primeira chamada de shell.
- **`npx`** (vem com o Node), para o Context7 e para a `k-scan`.
- **`gh`** (opcional): só o modo PR da `k-review` precisa dele.
- **`git`**, que o `scripts/docs-check/docs-check.mjs` usa para ligar docs ao código: é o portão de docs da
  tabela do `AGENTS.md`, usado pela `/k0d3r-task` (o processo de tarefa) e pela `k-audit-docs` (a auditoria
  dos docs que ficaram para trás).
- **Clone completo do ECC** (opcional, só para sincronizar ou adotar): por padrão em `../ECC`, ao lado do
  projeto. O `/sync-ecc-tools` pergunta antes de clonar.

## MCP: Context7 e Playwright

O [`.mcp.json`](.mcp.json) (Claude Code) e o [`.opencode/opencode.jsonc`](.opencode/opencode.jsonc) (OpenCode)
declaram o Context7 (`@upstash/context7-mcp`) e o Playwright MCP (`@playwright/mcp`, `--isolated --headless`, com
`browser_run_code_unsafe` negado), com versão fixada. Os dois são gerados de [`toolkit/mcp.json`](toolkit/mcp.json)
por `node scripts/render/render.mjs`: mude a fonte e rode o render, nunca edite os gerados. Na primeira sessão o
Claude Code **pede aprovação** para os servidores do projeto; aprove para que `k-docs-lookup` e
`docs-lookup` funcionem. Ele roda no **plano gratuito, sem chave de API**, que tem limite de requisições: se o
limite estourar, as consultas falham até a janela renovar.

## Variáveis de ambiente do toolset

| Variável | Para quê |
| --- | --- |
| `ECC_CONTEXT_WINDOW_TOKENS` | Tamanho da janela de contexto, em tokens, para o hook de compact. Defina num modelo de janela grande cujo id não traz o marcador `[1m]`; sem ela, o hook presume 200k e sugere `/compact` cedo demais. |
| `COMPACT_THRESHOLD`, `COMPACT_CONTEXT_THRESHOLD`, `COMPACT_CONTEXT_INTERVAL` | Ajustes finos do hook de compact (ver a skill `k-compact`). |

## Como iniciar um projeto

1. Copie o template para o repositório novo (ou use-o como template no GitHub) e rode `git init` se preciso.
2. Abra o Claude Code na raiz e aprove o servidor MCP do Context7.
3. Siga o checklist abaixo na primeira sessão.

## Checklist da primeira sessão

- [ ] Preencher **Projeto em um parágrafo** no `AGENTS.md` (a primeira `/k0d3r-task` propõe o texto) e o
      [`docs/vision-and-scope.md`](docs/vision-and-scope.md).
- [ ] **Dia zero:** se a seção `## Stack` do `AGENTS.md` estiver vazia ou não refletir os arquivos do repo,
      detectar a stack e propor o texto da seção (a primeira `/k0d3r-task` faz isso). A mesma tarefa propõe na
      spec os itens do ECC que ajudam nela e os adota depois que você aprova (nada é adotado sem confirmação).
      Para adotar fora de uma tarefa, rode **`/sync-ecc-tools --adopt`**.
- [ ] Preencher a tabela **Portões de verificação** do `AGENTS.md`, com a coluna "Quando" ("na iteração" para
      os portões rápidos, "antes do commit" para os lentos), e ajustar `VERIFY_GATES` (e, se preciso,
      `PROTECTED_BRANCHES`) no topo de `scripts/hooks/guard-shell.mjs`.
- [ ] Definir o idioma do código e dos docs em **Convenções** no `AGENTS.md` (a primeira `/k0d3r-task` pergunta).
- [ ] Registrar as primeiras **Regras de arquitetura**, cada uma com o porquê e o doc que a detalha.
- [ ] Instalar as dependências de desenvolvimento (`npm ci` e `npx playwright install --only-shell chromium`) e
      rodar os testes do toolset: `npm test`.
- [ ] Rodar `node scripts/docs-check/docs-check.mjs links` e `stale` para ver o estado dos docs.
- [ ] Fazer a primeira tarefa de código com a **`/k0d3r-task`** (o caminho padrão: ela entrevista você, para
      uma vez para aprovar a spec e depois vai até a entrega); a **`k-audit-docs`** cuida
      dos docs desatualizados ou nunca conferidos.
- [ ] Escrever a primeira spec em `docs/planned/<área>/` a partir do
      [`feature-spec-template.md`](docs/implemented/processo/feature-spec-template.md).

## Mantendo o toolset atualizado

O toolset não pode ficar para trás do ECC. Três papéis:

- **O hook avisa:** `scripts/hooks/toolset-staleness.mjs`, no início de cada sessão, imprime uma linha quando o último sync passou de `syncStaleDays` dias (campo do manifest, 30 por padrão).
- **A retro consulta o catálogo:** a `k-retro` consulta o `toolkit/catalog.json` antes de propor candidatos externos ou mandar uma ferramenta faltante para o backlog.
- **A pessoa decide:** nada é adotado nem sobrescrito sem confirmação.

O mesmo hook imprime uma segunda linha quando há docs com código alterado desde a última conferência ou nunca
conferidos ("docs: X …, Y … (k-audit-docs)"); o detalhe está em
[`verificacao-de-docs.md`](docs/implemented/processo/verificacao-de-docs.md).

Os gatilhos:

| Gatilho | O que fazer |
| --- | --- |
| Dia zero | A primeira `/k0d3r-task` preenche a `## Stack`, propõe na spec os itens do ECC que ajudam e os adota depois da aprovação. |
| Início de feature que muda a stack | A tarefa atualiza a `## Stack` no mesmo commit do `git mv` para `in-progress/` e adota os itens do ECC que a spec propôs e você aprovou. |
| Início de sessão | O hook `toolset-staleness` avisa quando o último sync passou de `syncStaleDays` dias. |
| Retro do toolset | A `k-retro` consulta o `toolkit/catalog.json` antes de propor candidatos externos ou mandar uma ferramenta faltante para o backlog. |
| Sync manual | `/sync-ecc-tools` a qualquer momento: atualiza os itens adotados, regenera o catálogo e lista os candidatos novos, separados entre os ligados à stack e os outros. |

**Opção, fora do template:** um workflow mensal de CI que clone o ECC, rode
`node scripts/ecc-sync/report.mjs report` e abra uma issue com o relatório. Ele só avisa; a adoção continua sendo
feita numa sessão, com confirmação.

**Adotar é sempre decisão humana.** O código entrega o catálogo e o relatório; o Claude propõe uma lista curta
com o motivo de cada item; a pessoa confirma. Nada é copiado antes disso. O processo está em
[`docs/implemented/processo/ecc-sync.md`](docs/implemented/processo/ecc-sync.md).
