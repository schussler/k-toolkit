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
| `tarefa-autonoma.md` ainda descreve partes do fluxo anterior | Na troca de `/k0d3r-task` por `k-task` (2026-12-07), as frases com o nome trocado foram conferidas; o resto do doc ainda situa "Como trabalhar", a `## Stack` e os portões no `CLAUDE.md` (hoje no `AGENTS.md`), fala em "Etapa 2/3" (hoje fases 3 e 4), diz que o acceptance-verifier corre em paralelo com revisores (o OpenCode não tem revisores, `references/opencode.md`), que a adoção do catálogo fica fora da tarefa (hoje `references/construir.md` a adota) e cita uma frase da entrevista que não está na `k-task`. Rodar a `k-audit-docs` nele | K Toolkit, graduação da spec 5, 2026-12-07 |
| Medir as partes do portão de teste | A spec dos portões pedia, no portão de teste, a duração de cada parte (ex.: `pnpm test` que roda várias suítes); o `scripts/gates/gates-time.mjs` mede o portão inteiro e os 20 arquivos mais lentos. Também: a tabela de portões só é lida do `AGENTS.md`, e célula com dois comandos é recusada (os quatro projetos do ensaio têm a tabela no `CLAUDE.md` e células assim) | k-toolkit-portoes-rapidos, graduação, 2026-12-09 |
| Migrar os quatro projetos com toolset próprio | Rodar o prompt de [`k-toolkit-migracao-dos-projetos.md`](processo/k-toolkit-migracao-dos-projetos.md) em Extractor-webdiet, mn-clinic, CRM-v0 e nina-v1, um por vez | k-toolkit-agents-por-stack, graduação, 2026-12-09 |
| Hook do projeto e do toolkit registrados em dobro | `config.mjs#entryKey` compara o comando inteiro; hook do projeto que difere só na mensagem entra de novo, mesmo quando o script deu conflito e ficou o do projeto. Comparar pelo script | k-toolkit-agents-por-stack, ensaio, 2026-12-09 |
| `doctor`: atribuição por harness e `@playwright/test` em monorepo | Conflito de script só do Claude conta como problema do OpenCode (`harnessOf`); `@playwright/test` é procurado só no `node_modules` da raiz | k-toolkit-agents-por-stack, ensaio, 2026-12-09 |
| Regras só do Claude fora do pacote | `.claude/rules/common/{agents,hooks,performance}.md` não são instaladas; a `agents.md` traz o briefing dos papéis de contexto limpo. Decidir: entram no payload do Claude ou ficam só neste repositório | k-toolkit-agents-por-stack, ensaio, 2026-12-09 |
