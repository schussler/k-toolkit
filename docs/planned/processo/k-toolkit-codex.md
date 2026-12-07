# K Toolkit — adaptador Codex (depois da primeira versão)

> Fora da primeira entrega do K Toolkit ([critérios da pessoa](../../implemented/processo/k-toolkit-biblioteca.md#objetivo-e-critérios-da-pessoa-comuns-às-cinco-specs)). Guarda o desenho já escrito e
> aprovado no rascunho `toolkit-multiharness-curado.md` (2026-12-06) para não perdê-lo.

## Propósito

Levar ao Codex o mesmo contrato que Claude Code e OpenCode cumprem, depois que ele passar a mesma matriz T1–T7.

## Comportamento desejado

- Skills: o Codex lê `.agents/skills` da raiz do repositório até o diretório atual e segue pastas com symlink
  (documentação oficial lida em 2026-12-06; a confirmar em ensaio).
- Papéis: `.codex/agents/<papel>.toml`, renderizado de `toolkit/agents/<papel>.md` pelo mesmo render.
- MCP: `.codex/config.toml` no projeto confiável, renderizado de `toolkit/mcp.json`:

```toml
[mcp_servers.playwright]
command = "npx"
args = ["-y", "@playwright/mcp@<versão exata>", "--isolated", "--headless"]
disabled_tools = ["browser_run_code_unsafe"]
startup_timeout_sec = 30
```

- Instalador: `--harness codex` só aparece na prévia depois das linhas T1–T7 `passou` no `compatibility.md`.
  Versão observada em 2026-12-06: `codex-cli 0.173.0` nesta máquina (o rascunho citava `0.174.0`).

## Critérios de aceite

1. T1–T7 `passou` para o Codex em `toolkit/compatibility.md`, com data, SO e versões.
2. Validar a invocação equivalente de `/k-task` antes de prometer a mesma sintaxe.

## Decisões

- **Codex depois, sem bloquear Claude + OpenCode** (decisão da pessoa, 2026-12-06).
