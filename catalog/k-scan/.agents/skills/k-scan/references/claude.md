# k-scan no Claude Code

- **Alvo padrão:** o diretório `.claude/` do projeto (agents, hooks e permissões do `settings.json`) e o `.mcp.json`
  da raiz. Passe `--path .claude` para auditar só a configuração, ou a raiz do repositório para incluir o
  `.mcp.json` e segredos versionados.
- **Revisor:** `Agent(subagent_type="security-reviewer", ...)` para o julgamento depois do scan.
