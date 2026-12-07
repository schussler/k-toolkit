# k-audit-docs no OpenCode

- A skill é descoberta em `.agents/skills/k-audit-docs` e carregada pela ferramenta `skill`.
- **Um subagente por doc:** a ferramenta `subagent` com o subagente de exploração somente leitura do harness
  (`explore`, quando disponível), uma descrição curta e o brief da Etapa 1 como prompt.
- A ferramenta `subagent` roda em segundo plano e devolve um `sessionID`; a sessão mãe recebe uma mensagem
  `<subagent>` quando cada filho fica ocioso. Chame os filhos do lote e espere a mensagem de todos antes da
  Etapa 2, sem laço de `sleep` sobre arquivo.
- Se o subagente pode editar no harness, o brief proíbe, e o `git status` da Etapa 2 confere.
- **Hook:** nenhum nesta versão. Não há aviso de docs desatualizados na abertura (rode o `docs-check stale` da
  Etapa 0) nem guarda de shell: rode o `docs-check` sem pipe, redirecionando para arquivo e lendo o código de
  saída antes do log.
