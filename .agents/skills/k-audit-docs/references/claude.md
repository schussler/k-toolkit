# k-audit-docs no Claude Code

- A skill chega pelo link `.claude/skills/k-audit-docs` e roda como `/k-audit-docs <entrada>`.
- **Um subagente por doc:** a ferramenta Agent com `subagent_type: "Explore"` (somente leitura) ou, se o doc
  pede rodar comandos, `"general-purpose"`, com o brief da Etapa 1 como `prompt`. Os subagentes dos docs do lote
  são independentes: chame-os na mesma mensagem, em paralelo e em primeiro plano (sem `run_in_background`), e só
  siga para a Etapa 2 com todos os relatórios de volta.
- O `general-purpose` pode editar: o brief proíbe, e o `git status` da Etapa 2 confere.
- **Hook:** o `toolset-staleness`, na abertura da sessão, avisa quantos docs de `docs/implemented/` têm código
  alterado desde a última conferência e quantos nunca foram conferidos, pela mesma contagem do
  `docs-check stale`; esta skill é o caminho para tratá-los. O `guard-shell` barra
  `docs-check` com pipe.
