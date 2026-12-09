# k-discover no OpenCode

- A skill é carregada pela ferramenta de skill do OpenCode a partir de `.agents/skills/k-discover`.
- **Pergunta da entrevista:** em texto, encerrando a resposta, com as opções numeradas e a recomendada em
  primeiro. Numa execução não interativa, o harness pode cancelar uma pergunta e mandar seguir: cancelamento não
  é resposta nem ok para emitir o bloco.
- **Explorar:** a busca ampla pode ir para um `subagent` somente leitura; confira você os docs usados em
  pergunta.
- **Fronteira:** o bloco vai para uma sessão nova do OpenCode, colado em `/k-task <bloco>`.
