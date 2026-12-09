# k-task no OpenCode

Tradução do que diverge no OpenCode. As regras continuam as de `toolkit/lifecycle/`.

## Instruções e invocação

- O OpenCode lê o `AGENTS.md` como instrução do projeto; as regras de `toolkit/rules/` chegam pelo campo
  `instructions` do `.opencode/opencode.jsonc`. Se uma regra citada aqui não está no contexto, leia o arquivo
  dela em `toolkit/rules/`.
- A skill é descoberta em `.agents/skills/k-task` e carregada pela ferramenta `skill`; o comando
  `.opencode/commands/k-task.md` só a carrega e repassa a entrada, como `/k-task <entrada>`.
- Pergunta da entrevista: em texto, encerrando a resposta. Numa execução não interativa, o harness pode cancelar
  uma pergunta e mandar seguir; cancelamento não é resposta nem aprovação (`toolkit/lifecycle/aprovacao.md`).

## Como chamar um papel independente

Os papéis são subagentes de `.opencode/agents/<papel>.md` (`test-author.md`, `acceptance-verifier.md`), com
`mode: subagent` e permissões derivadas das capacidades do papel. Chame-os pela ferramenta `subagent`, com:

- o ID do agente igual ao nome do papel (`test-author` ou `acceptance-verifier`);
- uma descrição curta;
- como prompt, só o brief de `toolkit/lifecycle/papeis.md`, por exemplo
  `Spec: docs/in-progress/<área>/<nome>.md. Fatia: <nome da fatia>.`

O `acceptance-verifier` do OpenCode tem a edição negada nas permissões.

## Como esperar

A ferramenta `subagent` sempre roda em segundo plano: devolve na hora um `sessionID`, e a sessão mãe recebe uma
mensagem `<subagent>` quando o filho fica ocioso (e de novo depois de cada rodada de trabalho dele). O primeiro
plano do contrato vira esta disciplina:

- depois de chamar o `test-author`, **não escreva código nem edite arquivo da fatia** até chegar a mensagem
  `<subagent>` com o relatório dele; o mesmo vale para o `acceptance-verifier` antes de seguir para a entrega;
- enquanto espera, faça só o que não depende do papel e não toca a fatia (reler a spec, preparar a lista de
  portões); sem nada a fazer, encerre o turno: a mensagem `<subagent>` chega mesmo assim e retoma a sessão;
- não fique consultando arquivo de saída com laço de `sleep`: espere a mensagem;
- para continuar a conversa com o mesmo filho, use o `sessionID` devolvido; papel novo (um `acceptance-verifier`
  depois de uma correção) é chamada nova, sem `sessionID`;
- depois de cada papel, rode `git status` e leia o diff antes de usar o relatório.

## Quando o papel não está disponível

Se o ID do papel não existe (os adaptadores de `.opencode/agents/` ainda não foram instalados), a permissão
`subagent` nega a chamada ou a ferramenta `subagent` não está disponível, **declare bloqueio** naquela fase. Não
siga o arquivo do papel no seu próprio contexto.

## Revisores

Os revisores são subagentes de `.opencode/agents/`, gerados dos contratos em `toolkit/agents/`. Chame pela
ferramenta `subagent`, com o ID do agente, uma descrição curta e o diff/ref base e o escopo da revisão:

- `code-reviewer`: qualidade geral do diff;
- `security-reviewer`: quando o diff tocar os gatilhos de segurança de `toolkit/rules/code-review.md`;
- `silent-failure-hunter`: caminhos de erro, falhas engolidas e fallbacks;
- `typescript-reviewer`: quando o diff tocar TypeScript ou JavaScript;
- revisores de stack: somente os adotados pelo projeto no catálogo e disponíveis no harness.

Espere os relatórios antes de concluir a revisão e confira os achados no diff. Esses briefs de revisão não
substituem o brief mínimo do `acceptance-verifier`, que continua recebendo só o contrato de papéis.

Se um revisor não estiver disponível, registre qual revisão não foi feita e o motivo; não dispense os demais
revisores disponíveis. Uma revisão da própria sessão pode ser relatada como tal, mas não conta como independente.

## O que o hook cobre

Nada: nesta versão não há hook no OpenCode. Não há guarda de shell nem sugestão de compactação. Os portões valem
pelas instruções e pelos scripts, e a sessão cumpre sozinha o que no Claude Code um hook barraria:

- nunca rode portão com pipe: redirecione para arquivo, imprima o código de saída e só então leia o log;
- nunca use `--no-verify`, force-push, push ou delete de branch protegida (a seção `Branches protegidas` do
  `AGENTS.md`; `main` por padrão), nem operação destrutiva sem confirmação da pessoa;
- commit só com todos os portões verdes, condicionado ao código de saída de cada um
  (`toolkit/lifecycle/portoes.md`).
