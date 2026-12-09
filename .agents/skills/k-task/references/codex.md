# k-task no Codex

Tradução do que diverge no Codex (`codex-cli 0.173.0`; as regras continuam as de `toolkit/lifecycle/`). O que foi
visto na sonda isolada de 2026-12-07 está citado aqui; o que depende de chamada de modelo só conta depois dos
ensaios T1–T7.

## Instruções e invocação

- O Codex lê o `AGENTS.md` do projeto como instrução. Ele **não importa** as regras de `toolkit/rules/`: quando uma
  regra citada valer para o trabalho, leia o arquivo dela em `toolkit/rules/`.
- A skill é descoberta em `.agents/skills`, que o Codex trata como root de skill do projeto. A invocação
  observada é `$k-task <entrada>`; `/k-task` não foi validado no Codex e não deve ser prometido.
- Pergunta da entrevista: em texto, encerrando a resposta. Execução não interativa não é aprovação.

## Como chamar um papel independente

Os papéis estão em `.codex/agents/<papel>.toml` (`name`, `description` e `developer_instructions` gerados do
contrato em `toolkit/agents/`). Chame pela ferramenta nativa `spawn_agent`:

- `agent_type` = nome do papel (`test-author` ou `acceptance-verifier`);
- `task_name` obrigatório, em minúsculas com `_` (`test_author`, `acceptance_verifier`); sem ele a chamada é inválida;
- `fork_turns = "none"`: o padrão (`all`) herda a conversa da mãe e destrói o contexto limpo;
- `message` = só o brief mínimo de `toolkit/lifecycle/papeis.md`, por exemplo
  `Spec: docs/in-progress/<área>/<nome>.md. Fatia: <nome da fatia>.`;
- espere o resultado com as ferramentas de agente (`wait_agent`) antes de escrever o código da fatia.

O harness **não** impõe bloqueio de edição por papel: os subagentes herdam as permissões da sessão. A proibição do
`acceptance-verifier` de editar é **instrucional**, escrita no `developer_instructions` e no contrato.

## Quando o papel não está disponível

Se `agent_type` não existir (os `.codex/agents/*.toml` não foram instalados), o projeto não estiver confiável ou a
chamada falhar, **declare bloqueio** naquela fase. Não siga o arquivo do papel no contexto da mãe: imitação não
tem as restrições do papel.

## Revisores

Os revisores são os mesmos papéis (`.codex/agents/code-reviewer.toml`, `security-reviewer`, `silent-failure-hunter`,
`typescript-reviewer` para diff em TypeScript ou JavaScript e os da stack adotada). Chame com `fork_turns = "none"`, brief com o diff e a ref base, e espere o relatório antes
de concluir a revisão. Relatório de agente não é evidência: leia o diff.

## O que o hook cobre

Nada: o Codex não tem os hooks do Claude Code. Os portões valem pelas instruções e pelos scripts:

- nunca rode portão com pipe: redirecione para arquivo, imprima o código de saída e só então leia o log;
- nunca use `--no-verify`, force-push, push ou delete de branch protegida (a seção `Branches protegidas` do
  `AGENTS.md`; `main` por padrão), nem operação destrutiva sem confirmação;
- commit só com todos os portões verdes, condicionado ao código de saída de cada um.

## Limitações declaradas

- Sem sandbox por papel e sem hook: o que o papel não pode fazer é instrução, não bloqueio técnico.
- O `.codex/config.toml` do projeto só é lido em projeto confiável (`codex exec --trust` persiste a confiança no
  `CODEX_HOME`).
- TOML de agente inválido é ignorado em silêncio pelo CLI: papel ausente é bloqueio, e `doctor` confere o arquivo.
