# k-search no Claude Code

- **Subagent de pesquisa:** ferramenta `Agent` com `subagent_type: "general-purpose"`; use `Explore` quando a
  busca fica neste repositório. Docs antigas chamam a ferramenta de `Task(...)`.

  ```
  Agent(subagent_type="general-purpose", prompt="<o brief do Full Mode>")
  ```

- **Skills:** `.claude/skills/` do projeto (as `k-*` são links para `.agents/skills/`) e `~/.claude/skills/`.
- **MCPs:** `.mcp.json` do projeto (habilitados em `.claude/settings.json`) e `~/.claude.json`.
