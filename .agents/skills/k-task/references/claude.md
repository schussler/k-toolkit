# k-task no Claude Code

Tradução do que diverge no Claude Code. As regras continuam as de `toolkit/lifecycle/`.

## Instruções e invocação

- O `CLAUDE.md` importa `@AGENTS.md` e as regras comuns de `toolkit/rules/`; stack, portões e "Como trabalhar"
  vêm do `AGENTS.md`.
- A skill chega pelo link `.claude/skills/k-task` e roda como `/k-task <entrada>`.
- Pergunta da entrevista: use a ferramenta `AskUserQuestion` quando ela estiver disponível; sem ela, pergunte em
  texto e encerre a resposta.

## Como chamar um papel independente

Os papéis são agents de `.claude/agents/` (`test-author.md`, `acceptance-verifier.md`), chamados pela ferramenta
Agent com `subagent_type` igual ao nome do papel e o brief de `toolkit/lifecycle/papeis.md` como `prompt`:

```text
Agent(subagent_type: "test-author", prompt: "Spec: docs/in-progress/<área>/<nome>.md. Fatia: <nome da fatia>.")
Agent(subagent_type: "acceptance-verifier", prompt: "Spec: docs/in-progress/<área>/<nome>.md. Ref base: <ref>.")
```

- Não passe outros parâmetros além do tipo, da descrição e do brief.
- O `acceptance-verifier` do Claude não tem ferramenta de edição (`tools:` sem `Write`/`Edit`).

## Como esperar

- **`test-author` em primeiro plano**: sem `run_in_background`, e sem laço de `sleep` sobre arquivo de saída. A
  resposta da chamada é o relatório; só então escreva o código da fatia.
- **`acceptance-verifier` e revisores na mesma mensagem**, em paralelo, todos em primeiro plano: a fase 4 só
  segue com todos os relatórios de volta.
- Depois de cada papel, rode `git status` e leia o diff antes de usar o relatório.

## Revisores disponíveis

`code-reviewer` (qualidade geral), `security-reviewer` (auth, entrada de usuário, segredo),
`silent-failure-hunter` (erros engolidos e fallbacks), `typescript-reviewer` (diff em TypeScript ou JavaScript) e
os revisores de stack que o projeto adotou, todos em `.claude/agents/`. Linguagem do diff sem revisor adotado: diga na entrega que essa revisão não aconteceu.

## Quando o papel não está disponível

Agent criado ou adotado durante a sessão só fica disponível pelo nome numa sessão nova. Se `test-author` ou
`acceptance-verifier` não responde pelo nome, **declare bloqueio**: não o imite com um `general-purpose` mandado
seguir o arquivo dele, porque esse não tem as restrições de ferramenta do papel. Uma skill adotada durante a
sessão pode ser lida direto do `SKILL.md` dela até a sessão nova.

## O que o hook cobre

- **`guard-shell`** (antes de cada comando de shell): barra portão com pipe (o código de saída viraria o do
  pipe), operação destrutiva sem confirmação (`rm -rf`, `git push --force`, `git reset --hard`), `--no-verify` e
  push ou delete de branch protegida (a seção `Branches protegidas` do `AGENTS.md`; `main` por padrão). Comando
  barrado é bloqueio deliberado: não contorne. O hook reconhece os portões pela tabela do `AGENTS.md` e as
  branches pela seção; portão novo na tabela já é barrado, sem editar o script.
- **`suggest-compact`** (antes de cada `Edit`/`Write`): sugere `/compact` pela contagem de chamadas e pelo
  tamanho do contexto. Compacte nas fronteiras de fase, e escreva o estado (a spec, o checklist) em arquivo antes.
- **`docs-staleness`** (abertura da sessão): avisa, numa linha, quantos docs de `docs/implemented/` têm código
  alterado desde a última conferência ou nunca foram conferidos; a manutenção desses docs é da `k-audit-docs`, não da tarefa. Nunca bloqueia.
- O hook não substitui a regra: o que ele não pega (por exemplo, commit com portão vermelho) continua proibido
  por `toolkit/lifecycle/portoes.md`.
