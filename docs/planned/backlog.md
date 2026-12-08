# Backlog do projeto

O que ficou para depois e ainda não tem desenho: a parte de uma feature que não entrou na entrega, um defeito
achado fora do caminho de uma tarefa. Uma linha por item. Quando alguém pega o item, a `k-task` o classifica
(correção, ajuste pontual, delta ou spec nova) e a linha sai daqui no mesmo commit.

O que já tem desenho escrito e aprovado fica como spec em `planned/`, não aqui. O backlog do toolset `.claude/`
fica em [`processo/toolset-backlog.md`](processo/toolset-backlog.md).

| Item | Reprodução ou o que falta | Origem (tarefa e data) |
| --- | --- | --- |
| `remove` deixa contêineres vazios em configuração preexistente | Projeto com `.claude/settings.json` próprio; `init`, `remove`: sobram `"permissions": {"deny": []}` e `"hooks": {"SessionStart": [], "PreToolUse": []}` (idem `instructions`, `mcp`, `permission` no `opencode.jsonc`). O conteúdo do projeto fica; falta registrar no item quais contêineres o instalador criou | spec 4, revisão da 4a, 2026-12-07 |
| Bloco acrescenta quebra de linha final que o `remove` não tira | `AGENTS.md` do projeto sem `\n` no fim; `init`, `remove`: o arquivo volta com `\n` a mais (`config.mjs#appendBlock`) | spec 4, revisão da 4a, 2026-12-07 |
| `doctor` não confere placeholders do `AGENTS.md` | `AGENTS.md` do template sem preencher passa no `doctor` (`doctor.mjs#checkAgentsMd` só procura os títulos `## Stack` e `## Portões de verificação`) | spec 4, revisão da 4a, 2026-12-07 |
| `padrao` que depende de `opcional` | O `catalog-check` aceita a dependência (`opcional` tem conteúdo), mas o instalador não expande dependências de `padrao`, e o `opcional` não é instalado. Decidir: recusar no `catalog-check` ou expandir no `resolveSkills` | k-toolkit-revisores-e-portoes, test-author da fatia A, 2026-12-08 |
| `init` sem `--with` sobre alvo que já tem um `opcional` | Comportamento não especificado nem testado (o `init` soma ao manifesto, então deve manter); falta um teste | k-toolkit-revisores-e-portoes, test-author da fatia B, 2026-12-08 |
| "15 agents" em docs de `implemented/` | `k-toolkit-migracao.md`, `k-toolkit-spike.md`, `k-toolkit-task.md` e `k-toolkit-codex.md` contam 15 agents como fato da entrega deles; hoje são 16. Decidir se é registro histórico ou se ganha nota | k-toolkit-revisores-e-portoes, 2026-12-08 |
| `docs-check diff` dá como resolvido o doc movido com `git mv` | Base com `docs/implemented/p/d.md` (`conferido-em: 2020-01-01`, cita `scripts/a.mjs`); na branch, `git mv` para `docs/in-progress/p/d.md` e mudança em `scripts/a.mjs`: `resolved: true`. O `git show <ref>:<caminho novo>` falha, o `gitOrNull` devolve `null` e o `isResolved` trata como doc novo. Já existia em 7c010d4. Ler o texto da base pelo caminho de origem (`--name-status -M`) e separar "ausente na base" de erro do git | k-toolkit-revisores-e-portoes, silent-failure-hunter, 2026-12-08 |
| `docs-check diff` não diz a data esperada nem quando caiu em hoje | A linha "SEM RESOLVER" não mostra a data de referência; um arquivo sem data de autor no log cai em hoje sem aviso (hoje só na edição em merge octopus). Imprimir `(esperado conferido-em <data>)` e contar os que caíram em hoje | k-toolkit-revisores-e-portoes, silent-failure-hunter, 2026-12-08 |
| `tarefa-autonoma.md` ainda descreve partes do fluxo anterior | Na troca de `/k0d3r-task` por `k-task` (2026-12-07), as frases com o nome trocado foram conferidas; o resto do doc ainda situa "Como trabalhar", a `## Stack` e os portões no `CLAUDE.md` (hoje no `AGENTS.md`), fala em "Etapa 2/3" (hoje fases 3 e 4), diz que o acceptance-verifier corre em paralelo com revisores (o OpenCode não tem revisores, `references/opencode.md`), que a adoção do catálogo fica fora da tarefa (hoje `references/construir.md` a adota) e cita uma frase da entrevista que não está na `k-task`. Rodar a `k-audit-docs` nele | K Toolkit, graduação da spec 5, 2026-12-07 |
