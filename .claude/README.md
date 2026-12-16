# `.claude/` — o toolset de IA do projeto

Agents, skills, commands, rules e hooks que o Claude Code usa neste repositório. Boa parte veio do **ECC**
(`affaan-m/ECC`), adaptada; outros itens são locais ou de outras fontes.

- **Procedência:** [`../toolkit/catalog.json`](../toolkit/catalog.json) — origem, ref, licença, atribuição e
  adaptação de cada skill e agent, e os candidatos e rejeitados de cada fonte. Os candidatos novos vêm da
  `k-retro`, que consulta o catálogo antes das fontes externas; nada entra sem aprovação.
- **Comandos de verificação:** nenhum item repete comando de stack; todos apontam para a tabela **Portões de
  verificação** do [`../AGENTS.md`](../AGENTS.md).
- **Modelo e esforço:** escolha da sessão. Nenhum agent tem `model:` ou `effort:` no frontmatter; o
  `advisorModel` do `settings.json` liga o conselheiro quando a conta tem o Fable.

## Skills

A cópia física de cada skill do toolkit fica em `.agents/skills/k-*` (lida também pelo OpenCode); o Claude a vê por
um link relativo em `.claude/skills/k-*`. Origem, licença e adaptação de cada uma estão em
[`toolkit/catalog.json`](../toolkit/catalog.json), conferido pelo portão "Catálogo".

| Skill | Origem | Quando usar |
|---|---|---|
| `k-search` | ECC (adapt) | Antes de escrever código ou adotar dependência: existe pronto? |
| `k-docs-lookup` | ECC (adapt) | API atual de biblioteca/framework via Context7, em vez de memória de treino. |
| `k-tdd` | ECC (adapt) | Construir: teste falhando primeiro, verde mínimo, refatorar. |
| `k-verify` | ECC (adapt) | Verificar: build, tipos, lint, testes, segurança e diff, com os portões do AGENTS.md sem pipe. |
| `k-coding` | ECC (adapt) | Convenções de qualidade e nomes, sem framework específico. |
| `k-errors` | ECC | Tipos de erro, retries, circuit breakers, mensagens de falha. |
| `k-security` | ECC | Auth, entrada de usuário, segredos, endpoints, pagamentos. |
| `k-api` | ECC | Desenho e revisão de endpoints REST. |
| `k-commit` | ECC (adapt) | Mensagem de commit no padrão Conventional Commits. |
| `k-pr` | local (de `mattpocock/skills`, MIT) | Corpo de PR em pt-BR, só quando a pessoa pede o PR. |
| `k-context` | ECC (adapt) | Contexto ao vivo: aponta para o `/context` nativo; auditoria estática dos componentes só quando pedida. |
| `k-compact` | ECC (adapt) | Sessões longas: `/compact` nas fronteiras de fase (com hook). |
| `k-ui-design` | TLC (Impeccable, Apache-2.0) | Construir ou mudar interface dentro do design system existente. |
| `k-ui-review` | toolkit + regras da Vercel (MIT) | Revisar código de UI com achados fundamentados. |
| `k-e2e` | ECC (adapt) | Testes Playwright versionados; descoberta pelo MCP vira teste. |
| `k-task` | local | O contrato de tarefa multi-harness (vias, parada de aprovação, papéis independentes, portões): o caminho padrão para qualquer mudança de código. |
| `k-discover` | local | Opcional, antes da `k-task`: objetivo vago vira bloco de entrada (explora, entrevista uma pergunta por vez, emite só com o ok); roda numa sessão separada da que implementa. |
| `k-feature` | ECC (adapt, do `/feature-dev`) | Feature guiada fora da `k-task`: descoberta, exploração, arquitetura, implementação, revisão. |
| `k-review` | ECC (adapt, do `/code-review`) | Revisão local (sem argumento) ou de PR (exige o `gh`). |
| `k-build-fix` | ECC (adapt, do `/build-fix`) | Build ou typecheck quebrado. |
| `k-coverage` | ECC (adapt, do `/test-coverage`) | Lacunas de cobertura. |
| `k-refactor` | ECC (adapt, do `/refactor-clean`) | Remoção segura de código morto. |
| `k-update-docs` | ECC (adapt, do `/update-docs`) | Docs gerados a partir das fontes de verdade. |
| `k-scan` | ECC (adapt, do `/security-scan`) | Auditoria da configuração do Claude Code com AgentShield (`npx ecc-agentshield@1.6.0`). |
| `k-retro` | local (do `/toolset-retro`) | Retro do toolset no fim da sessão: catálogo primeiro, depois as três fontes externas. |
| `k-audit-docs` | local (da `/audit-docs`) | Auditoria dos docs desatualizados ou nunca conferidos: um subagente por doc, amostra relida, parada para aprovação, correção e `conferido-em`. |

## Agents

Os 21 são gerados de `toolkit/agents/<agent>.md` (contrato neutro, com procedência em
[`toolkit/catalog.json`](../toolkit/catalog.json)) por `node scripts/render/render.mjs`, que escreve também a versão do
OpenCode em `.opencode/agents/`: mude o contrato e rode o render, nunca edite o gerado.

| Agent | Origem | Quando usar |
|---|---|---|
| `planner` | ECC (adapt) | Especificar e planejar a build dentro da spec. |
| `architect` | ECC (adapt) | Mudança na forma do sistema; decisões vão para a seção Decisões do doc. |
| `code-architect` | ECC (adapt) | Blueprint de implementação a partir dos padrões do código existente. |
| `tdd-guide` | ECC (adapt) | Conduzir o ciclo RED/GREEN/REFACTOR na própria sessão, fora da `k-task`. |
| `test-author` | local | Contexto limpo, antes do código (por fatia, quando há mais de uma, e a sessão espera por ele): escreve os testes que falham a partir só da spec aprovada. Não escreve implementação. |
| `acceptance-verifier` | local | Contexto limpo, depois dos portões verdes, uma vez sobre a spec inteira: confere cada critério de aceite rodando, e lista o que o diff muda e a spec não cobre. Não edita. |
| `code-reviewer` | ECC (adapt) | Revisar todo diff de código. |
| `security-reviewer` | ECC (adapt) | Diff que toca auth, entrada de usuário, segredo ou dados sensíveis. |
| `silent-failure-hunter` | ECC (adapt) | Erros engolidos, fallbacks perigosos. |
| `code-simplifier` | ECC (adapt) | Simplificar sem mudar comportamento. |
| `type-design-analyzer` | ECC (adapt) | Invariantes e encapsulamento dos tipos. |
| `typescript-reviewer` | ECC (adapt) | Diff que toca TypeScript ou JavaScript: tipos, async, segurança de Node/web. |
| `go-reviewer` | ECC (adapt), stack `k-go` | Diff que toca Go. Num projeto instalado, vem com `--with k-go`. |
| `react-reviewer` | ECC (adapt), stack `k-react` | Diff que toca componente React. Vem com `--with k-react`. |
| `vue-reviewer` | ECC (adapt), stack `k-vue` | Diff que toca Vue. Vem com `--with k-vue`. |
| `database-reviewer` | ECC (adapt), stack `k-postgres` | Diff que escreve SQL, migração ou esquema PostgreSQL. Vem com `--with k-postgres`. |
| `rag-pipeline-reviewer` | ECC (adapt), opcional | Pipeline de RAG. Só com `--with rag-pipeline-reviewer`. |
| `pr-test-analyzer` | ECC (adapt) | Qualidade da cobertura de testes de um PR. |
| `refactor-cleaner` | ECC (adapt) | Código morto e duplicação. |
| `doc-updater` | ECC (adapt) | Atualizar docs e codemaps; graduação de spec. |
| `docs-lookup` | ECC (adapt) | Pergunta sobre biblioteca/API respondida pelo Context7. |

Para explorar o código, use o subagent nativo `Explore` do Claude Code.

## Commands

Nenhum: os comandos viraram skills `k-*` da biblioteca, e o processo de tarefa é a skill `k-task`.

## Rules

Das regras comuns de [`toolkit/rules/`](../toolkit/rules/), só `security.md` e `verification.md` são importadas pelo
`CLAUDE.md`. As demais seguem a atividade e a fase da tarefa. Ficam em `rules/common/` só as do Claude: `agents.md`, `hooks.md` e
`performance.md`.

| Rule | Origem | O que cobre |
|---|---|---|
| `feature-lifecycle.md` | local | O ciclo planned → in-progress → implemented e as peças de cada etapa. |
| `verification.md` | local | Como usar os portões sem se enganar com o resultado. |
| `docs-writing.md` | local | Como escrever e manter docs: `codigo:`, `conferido-em:`, resolver docs ligados ao código alterado. |
| `git-workflow.md` | ECC (adapt) | Commits, branch única por sessão, verificação de branch, PR só quando pedido. |
| `development-workflow.md` | ECC (adapt) | Pipeline de pesquisa, plano, TDD, revisão e commit. |
| `agents.md` | ECC (adapt) | Quais agents existem, quando delegar vale o custo e como escrever o brief de um agent de contexto limpo. |
| `code-review.md` | ECC (adapt) | Quando e como revisar. |
| `performance.md` | ECC (adapt) | Modelo como escolha da sessão, janela de contexto, esforço da sessão, troubleshooting de build. |
| `testing.md` | ECC (adapt) | Tipos de teste, cobertura e teste antes do código quando há critério de aceite; quem escreve os testes na `k-task`. |
| `coding-style.md`, `security.md`, `hooks.md`, `patterns.md` | ECC | Estilo, segurança, hooks e padrões genéricos. |

## Hooks (`scripts/hooks/`, registrados em `settings.json`)

| Hook | Origem | O que faz |
|---|---|---|
| `guard-shell.mjs` | local | `PreToolUse` em `Bash`: bloqueia portão com pipe, operação destrutiva, `--no-verify` e push em branch protegida. Sem Node, bloqueia com mensagem. Os portões vêm da tabela e as branches da seção `Branches protegidas` do `AGENTS.md`; sem a seção, protege só `main`. |
| `docs-staleness.mjs` | local | `SessionStart`: uma linha quando há docs desatualizados ou nunca conferidos (`docs-check`). Sem nada a dizer ou sem Node, não imprime nada; nunca bloqueia. |
| `suggest-compact.cjs` | ECC (adapt) | `PreToolUse` em `Edit`/`Write`: sugere `/compact` pelo tamanho do contexto. Só avisa; sem Node, não faz nada. |

## Scripts (`scripts/`)

| Script | Origem | O que faz |
|---|---|---|
| `docs-check/docs-check.mjs` | local | `links`, `diff` e `stale`: liga docs ao código e aponta os que ficaram para trás ([`verificacao-de-docs.md`](../docs/implemented/processo/verificacao-de-docs.md)). |
| `render/render.mjs` | local | Gera de `toolkit/` os 21 agents (Claude, OpenCode e Codex), o `.mcp.json`, o `.opencode/opencode.jsonc` e as negações do `settings.json`; `--check` é o portão "Adaptadores". |

## MCP

`.mcp.json` declara o **Context7** (plano gratuito, sem chave), usado por `k-docs-lookup` e `docs-lookup`, e o
**Playwright MCP** (`--isolated --headless`, `browser_run_code_unsafe` negado em `permissions.deny`), usado pela
`k-e2e`. Versões e argumentos vêm de `toolkit/mcp.json`; o arquivo é gerado pelo render (abaixo).

## Pacotes de stack (adicione quando precisar)

As skills de stack do catálogo (`estado: "stack"` em `toolkit/catalog.json`, conteúdo em `toolkit/stack/`) entram
num projeto pelo instalador: `k-toolkit init --with <id>`. Revisor ou skill de uma stack que o catálogo não tem
chega pela `k-retro`: ela propõe candidatos das fontes externas, com licença e ref, e só adota com a sua
aprovação.
