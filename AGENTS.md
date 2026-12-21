# AGENTS.md

Acordo de trabalho para quem constrói este repositório, pessoa ou agente, em qualquer harness (Claude Code,
Codex, OpenCode).

## Docs-first

A spec é escrita e acordada **antes** do código e é a fonte da intenção de design. O código implementa a spec.

- O estado de cada spec é a pasta onde ela está: `docs/planned/`, `docs/in-progress/` ou `docs/implemented/`.
- Spec e código andam juntos no mesmo PR; quando o estado muda, a spec muda de pasta no mesmo PR.
- O ciclo completo está em [`docs/README.md`](docs/README.md). Leia antes de começar qualquer tarefa.

## Como trabalhar

- **Peça ok antes de:** implementar uma spec não aprovada; mudar escopo aprovado; mover uma spec para
  `implemented/`; abrir um PR; fazer operação destrutiva ou difícil de desfazer.
- **Não precisa de ok:** ler e buscar no repositório; editar dentro do escopo aprovado; commit na branch da
  sessão.
- **Prova:** só diga que algo funciona se viu funcionar.

## Convenções

- Identificadores em inglês no código; comentários, docs e texto de interface em português do Brasil.
- Commits em Conventional Commits (`feat:`, `fix:`, `docs:`, `chore:`, `refactor:`).
- Uma branch por sessão. PR só quando a pessoa pede.
- Segredos nunca entram no repositório.

## Branches protegidas

- `main`
