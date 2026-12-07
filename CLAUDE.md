# CLAUDE.md

@AGENTS.md

## Regras comuns

O OpenCode as recebe pelo `instructions`; aqui, por import:

@toolkit/rules/feature-lifecycle.md
@toolkit/rules/verification.md
@toolkit/rules/docs-writing.md
@toolkit/rules/git-workflow.md
@toolkit/rules/development-workflow.md
@toolkit/rules/testing.md
@toolkit/rules/code-review.md
@toolkit/rules/coding-style.md
@toolkit/rules/security.md
@toolkit/rules/patterns.md

## Só no Claude Code

- **Regras só do Claude** (`agents`, `hooks`, `performance`) ficam em `.claude/rules/common/` e carregam sozinhas.
- **Hooks** registrados em `.claude/settings.json`: `guard-shell` barra portão com pipe, operação destrutiva,
  `--no-verify` e push em `main`; ao mudar a tabela de portões do `AGENTS.md`, ajuste `VERIFY_GATES` em
  `scripts/hooks/guard-shell.mjs` (o `docs-check`, o `catalog-check`, o `render`, o `e2e` e o `audit` já estão lá).
  `suggest-compact` sugere `/compact`; `toolset-staleness` avisa sync velho e docs por conferir.
- **Agents** de `.claude/agents/` são chamados pelo nome, pelo Agent tool. A `k-task` diz como chamar os papéis
  independentes no Claude em `.agents/skills/k-task/references/claude.md`.
- **Conselheiro:** o `advisorModel` do `.claude/settings.json` vale só para a ferramenta de conselho do Claude Code.
- **Comandos:** a `/k0d3r-task` segue disponível até a fase 5c; os outros comandos e skills estão em
  [`.claude/README.md`](.claude/README.md). Fim de sessão substantiva: a skill `k-retro`.
