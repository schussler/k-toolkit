# k-toolkit

Toolkit docs-first mínimo para projetos construídos com Claude Code, Codex ou OpenCode: a spec é aprovada antes do
código, os testes são escritos antes da implementação e a tarefa vai até o commit sem parar.

## Uso

```sh
npx @schussler/k-toolkit init                 # instala no diretório atual
npx @schussler/k-toolkit init --with k-e2e    # mais um item opcional do catálogo
npx @schussler/k-toolkit update               # atualiza; arquivos editados no projeto ficam
npx @schussler/k-toolkit remove               # desinstala tudo; ficam docs/, AGENTS.md e CLAUDE.md
```

O pacote está no GitHub Packages: o projeto precisa de `@schussler:registry=https://npm.pkg.github.com` no `.npmrc`
e de um token com `read:packages`.

Depois do `init`, preencha o projeto e a tabela de portões no `AGENTS.md`. O fluxo:

1. `k-discover <objetivo>` explora, entrevista e escreve a spec; a aprovação é a única parada. Use um modelo forte
   aqui: é onde as decisões são tomadas.
2. `k-task <caminho da spec>`, numa sessão nova, vai até o commit: `test-author` escreve os testes, a sessão
   implementa, `acceptance-verifier` confere no fim.
3. `k-pr` escreve o corpo do PR, quando a pessoa pede um.
4. `k-retro` revisa o toolkit no fim de uma sessão, a partir do "Atrito do toolkit" da entrega.

## Este repositório

- [`AGENTS.md`](AGENTS.md): o acordo de trabalho de quem constrói o toolkit.
- [`docs/`](docs/README.md): as specs do toolkit, no ciclo `planned → in-progress → implemented`.
- `template/`: o que o `init` instala; `catalog/`: os itens opcionais e o `catalog.json`; `bin/k-toolkit.mjs`: o
  instalador.

Publicação: `pnpm version <patch|minor|major>` e push da tag; o workflow `publish` roda os portões, confere a tag
contra o `package.json` e publica.
