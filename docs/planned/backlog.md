# Backlog do projeto

O que ficou para depois e ainda não tem desenho: a parte de uma feature que não entrou na entrega, um defeito
achado fora do caminho de uma tarefa. Uma linha por item. Quando alguém pega o item, a `/k0d3r-task` o classifica
(correção, ajuste pontual, delta ou spec nova) e a linha sai daqui no mesmo commit.

O que já tem desenho escrito e aprovado fica como spec em `planned/`, não aqui. O backlog do toolset `.claude/`
fica em [`processo/toolset-backlog.md`](processo/toolset-backlog.md).

| Item | Reprodução ou o que falta | Origem (tarefa e data) |
| --- | --- | --- |
| `remove` deixa contêineres vazios em configuração preexistente | Projeto com `.claude/settings.json` próprio; `init`, `remove`: sobram `"permissions": {"deny": []}` e `"hooks": {"SessionStart": [], "PreToolUse": []}` (idem `instructions`, `mcp`, `permission` no `opencode.jsonc`). O conteúdo do projeto fica; falta registrar no item quais contêineres o instalador criou | spec 4, revisão da 4a, 2026-12-07 |
| Bloco acrescenta quebra de linha final que o `remove` não tira | `AGENTS.md` do projeto sem `\n` no fim; `init`, `remove`: o arquivo volta com `\n` a mais (`config.mjs#appendBlock`) | spec 4, revisão da 4a, 2026-12-07 |
| `doctor` não confere placeholders do `AGENTS.md` | `AGENTS.md` do template sem preencher passa no `doctor` (`doctor.mjs#checkAgentsMd` só procura os títulos `## Stack` e `## Portões de verificação`) | spec 4, revisão da 4a, 2026-12-07 |
