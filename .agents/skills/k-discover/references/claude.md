# k-discover no Claude Code

- A skill chega pelo link `.claude/skills/k-discover` e roda como `/k-discover <objetivo>`.
- **Pergunta da entrevista:** use a ferramenta `AskUserQuestion` quando ela estiver disponível, uma pergunta por
  chamada, com as duas ou três opções como `options` (a consequência prática na `description` de cada uma) e a
  recomendada em primeiro, marcada "(Recomendado)". Sem ela, pergunte em texto e encerre a resposta.
- **O ok para emitir** também pode vir pela `AskUserQuestion` ("Gerar o bloco agora?"); uma resposta que não é
  sim não é ok.
- **Explorar:** a busca ampla por muitos arquivos pode ir para o subagente `Explore`, que é somente leitura; o
  que ele afirmar sobre um doc usado em pergunta, confira você no arquivo.
- **Fronteira:** o bloco vai para uma sessão nova do Claude Code (`/clear` ou outro terminal), colado em
  `/k-task <bloco>`.
