# AGENTS.md

> Acordo de trabalho para quem constrói este projeto, pessoa ou agente, em qualquer harness. Os trechos entre
> `<...>` são placeholders: a primeira tarefa da `k-task` os preenche. O que é só do Claude Code fica no
> `CLAUDE.md`, que importa este arquivo.

## Diretiva principal: docs-first

O projeto é **docs-first**: a spec é escrita e acordada **antes** do código e é a fonte da **intenção de
design**. O código implementa a spec e é revisado contra ela.

- **A spec lidera.** Uma spec pode estar *à frente* do código em `main`; isso é esperado.
- **A pasta de ciclo de vida é a fonte única do estado de build**, decidido pelo sistema rodando:
  - `docs/implemented/<área>/` — entregue **e alcançável** de ponta a ponta;
  - `docs/in-progress/<área>/` — em código **agora**; **vazia entre sprints**;
  - `docs/planned/<área>/` — à frente do código (inclui o construído mas ainda não alcançável).
- **Feature parcial é dividida, nunca estacionada**: a parte construída e alcançável vai para `implemented/`, o
  resto vira uma linha em `docs/planned/backlog.md`.
- **Spec e código andam juntos** no mesmo PR, e quando o estado de uma feature muda, a spec muda de pasta no mesmo
  PR. O processo completo está na regra `feature-lifecycle` do toolkit.

## Projeto em um parágrafo

<O que o sistema é, para quem, quais são as partes principais (apps, serviços, jobs) e o que está fora do
escopo.>

## Regras de arquitetura

Nenhuma regra registrada ainda. Cada regra entra numerada, com **o porquê** e o link para o doc que a detalha.

## Stack

> A `k-task` lê esta seção. Uma linha por item, sem `<...>` depois de preenchida.

- Linguagens: <linguagens e versões>
- Frameworks: <frameworks e versões>
- Banco de dados: <bancos e versões>
- Infraestrutura: <hospedagem, filas, serviços externos>
- Testes: <runner de teste e de e2e>

> **Gatilho:** se esta seção estiver vazia ou não refletir os arquivos do repositório, antes da primeira tarefa
> de código: detecte a stack e proponha o texto desta seção e as linhas da tabela de portões, e meça a duração
> de cada portão com `node scripts/gates/gates-time.mjs` para a coluna Observação. Na mesma tarefa, o
> idioma de "Convenções" vira pergunta da entrevista e "Projeto em um parágrafo" vira proposta. A tarefa também
> propõe na spec os itens de `toolkit/catalog.json` com conteúdo no pacote (`opcional` ou `stack`) que ajudariam
> nela; a adoção é `k-toolkit init --with <id>`, depois da aprovação.

## Portões de verificação

Fonte única dos comandos de verificação. Skills e agents apontam para esta tabela em vez de repetir comandos.
Marque `n/a` no portão que a stack não tem. A coluna Observação registra a duração medida e a data
(`node scripts/gates/gates-time.mjs`); portão "na iteração" acima de 3 min vai para o backlog.

| Portão | Comando | Quando | Observação |
| --- | --- | --- | --- |
| Lint | <comando> | na iteração | |
| Typecheck | <comando> | na iteração | |
| Teste | <comando> | na iteração | |
| Build | <comando> | antes do commit | |
| E2E | <comando> | antes do commit | |
| Auditoria de dependências | <comando> | antes do commit | |
| Docs ligados ao código alterado | `node scripts/docs-check/docs-check.mjs diff` | na iteração | |
| Links e âncoras dos docs | `node scripts/docs-check/docs-check.mjs links` | na iteração | |

- **Quando rodar.** Enquanto itera, só os portões "na iteração"; antes de qualquer commit, **todos**.
- **Nunca mascare o código de saída.** Nada de `| tail`, `| head` ou `| grep` num portão: redirecione para
  arquivo, imprima o código e só então leia o log.
- **Commit só com todos os portões verdes**, condicionado ao código de saída de cada um.

## Convenções

- **Idioma:** <idioma do código: identificadores, comentários, nomes de arquivo> no código;
  <idioma dos docs e da interface> nos docs em `docs/` e no texto de interface.
- **Comentários explicam o porquê**, nunca o quê. Sem código morto, sem import sem uso.
- **Erros nunca são engolidos.** Erro tipado, levado à interface ou ao log com contexto; um `catch` vazio é
  defeito.
- **Segredos** nunca entram no repositório; `.env` com valor real nunca é versionado.

## Branches protegidas

- `main`

Acrescente as outras que só recebem código por PR (ex.: `master`, `develop`); o `guard-shell` lê esta lista e,
  sem a seção, protege só `main`.

## Como trabalhar

Você é dono e mantenedor de longo prazo do código que a tarefa toca. Depois da spec aprovada, siga até a
entrega. **Não precisa de ok:** ler e buscar, rodar portões e testes, editar dentro do escopo aprovado, commit e
push na branch da sessão com os portões verdes. **Peça ok antes de:** implementar spec não aprovada, mudar
comportamento, contrato ou escopo aprovados, graduar uma spec, abrir um PR, adotar um item do catálogo, fazer
operação destrutiva. Só diga que algo funciona se viu funcionar.

## Workflow

Quando acionada, a `k-task` conduz a mudança de código pelo fluxo docs-first: investigação, entrevista, spec, uma parada para
aprovação, testes pelo papel independente `test-author`, implementação até o fim, verificação pelo papel
independente `acceptance-verifier` e entrega. PR só quando a pessoa pede; graduação só com aprovação humana
explícita na sessão. Commits em Conventional Commits, uma branch por sessão, push depois de cada commit.

## Decisões

Toda decisão técnica fica na seção **Decisões** do doc que ela afeta, no mesmo PR: o quê, por quê e a
alternativa rejeitada. Decisão que o agente propôs e a pessoa ainda não aprovou é escrita como proposta.
