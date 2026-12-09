---
codigo:
  - scripts/hooks/guard-shell.mjs
  - scripts/hooks/guard-shell.test.mjs
  - scripts/hooks/guard-shell-tabela.test.mjs
  - scripts/hooks/guard-shell-correcoes.test.mjs
  - toolkit/templates/AGENTS.md
conferido-em: 2026-12-09
---

# K Toolkit — correções do guard-shell: variável, variantes e branches protegidas

> Spec delta da [`k-toolkit-guard-shell-tabela.md`](../../implemented/processo/k-toolkit-guard-shell-tabela.md), a
> partir da migração da nina-v1 (2026-12-09). A tabela passou a ser a fonte dos portões; a migração expôs três
> casos que ela ainda não cobre.

## Propósito

Fechar os três casos que a migração da nina-v1 encontrou no guard que lê a tabela do `AGENTS.md`: comando de
tabela que começa com atribuição de variável, variante de um comando de várias palavras e a lista de branches
protegidas que vivia no script editado do projeto. O `docs-check` sem `--base` fica no backlog; é outro script.

## Estado anterior e evidências

Medido na nina-v1 (`2e83c76`), com o guard 0.1.7, o payload por stdin e `CLAUDE_PROJECT_DIR` na raiz. A coluna
"antigo" é o relato da migração, com a lista local do projeto:

| Comando | Guard 0.1.7 | Guard antigo |
| --- | --- | --- |
| `PARITY_ENV=local go -C parity test -timeout 40m ./... \| tail` | 0 | 2 |
| `go -C parity test -timeout 40m ./... \| tail` | 0 | 2 |
| `go -C parity test ./... \| tail` | 2 | 2 |
| `git push origin master` | 0 | 2 |
| `git push origin main` | 2 | 2 |

- **Atribuição na frente:** `scripts/hooks/guard-shell.mjs#portaoComPipe` remove os tokens `VAR=valor` antes de
  montar o segmento do prefixo. Quando a própria linha da tabela começa com a variável (`PARITY_ENV=local …`),
  ela não casa consigo mesma. O comando sem `-timeout` casa porque a tabela também tem a linha
  `go -C parity test ./...`.
- **Variante:** comando de tabela de várias palavras não entra no casamento por token; só o prefixo exato. O
  `-timeout 40m` entre o verbo e o caminho quebra o prefixo. O guard antigo barrava pelo token `test`.
- **Branches:** `PROTECTED_BRANCHES` é fixo em `['main']`. O guard antigo da nina protegia `main`, `master` e
  `develop` numa edição local, que a migração removeu porque o arquivo passou a ser gerenciado.
- **`docs-check`:** o `diff` sem `--base` procura `origin/main` e, na falta dele, `main`
  (`scripts/docs-check/docs-check.mjs#resolveBase`); a base da nina é `master`. O contorno foi `--base origin/master`
  na tabela.

## Comportamento desejado

### 1. Prefixo com variável (correção)

O prefixo compara o segmento **cru** e o segmento sem as atribuições iniciais. Uma linha de tabela que começa
com `VAR=valor` passa a casar consigo mesma.

### 2. Variantes de comando de várias palavras (delta)

O portão de uma linha da tabela é o comando **sem os argumentos finais que são caminhos**: um token que não
começa com `-` e é caminho (contém `/`, ou começa com `.` ou `~`), removido enquanto sobrarem pelo menos dois
tokens. O piso de dois tokens protege o interpretador com script (`node scripts/x.mjs` não vira `node`). Assim
`go -C parity test ./...` vira `go -C parity test`, e `go -C parity test -timeout 40m ./...` começa por ele. A
comparação continua por prefixo, no segmento cru e no sem atribuições.

O que não muda: uma tabela só com `make test` continua não barrando `npm run typecheck | tail` nem
`cargo check | tail` (a tabela é a fonte); `make test-go | tail` continua barrado.

### 3. Branches protegidas (delta)

O `AGENTS.md` ganha a seção:

```markdown
## Branches protegidas

- `main`
- `master`
- `develop`
```

O guard lê a lista da seção; sem a seção, usa `['main']` como reserva. A seção é lida sempre que o `AGENTS.md`
é legível, independentemente de a tabela de portões ter sido lida. O template `toolkit/templates/AGENTS.md` ganha
a seção, o dia zero a preenche e o passo 4 do prompt de migração copia a lista do `PROTECTED_BRANCHES` do guard
antigo do projeto.

## Ferramentas do catálogo para esta tarefa

Nenhum item. É correção e delta de um script do toolkit, não adoção de catálogo.

## Critérios de aceite

1. `PARITY_ENV=local go -C parity test -timeout 40m ./... | tail` é bloqueado pela linha exata da tabela.
2. `go -C parity test -timeout 40m ./... | tail` é bloqueado pela linha `go -C parity test ./...`.
3. `make test-go | tail` continua bloqueado; com uma tabela só de `make test`, `npm run typecheck | tail` e
   `cargo check | tail` continuam liberados.
4. `git push origin master` e `git push origin develop` são bloqueados quando a seção declara as duas; sem a
   seção, `main` continua bloqueado e `master`/`develop` passam.
5. `git push origin feature` continua liberado.
6. Os testes do `guard-shell` cobrem 1–5; os portões do repositório saem com 0; `k-toolkit doctor` sai com 0
   depois do `init`, sem editar o script.
7. O prompt e a spec de migração preenchem a seção de branches a partir do guard antigo e não pedem edição do
   script.

## Decisões

- **Comparar o segmento cru e o sem atribuições** (aprovada pela pessoa em 2026-12-09): é correção, não desenho novo; a linha
  com variável tem de casar consigo mesma. Rejeitado remover a variável também da linha da tabela, que
  esconderia o comando real do `gates-time`.
- **Prefixo sem os caminhos finais** (aprovada pela pessoa em 2026-12-09): cobre a variante com flag e caminho sem voltar à
  lista de tokens, que a spec da tabela rejeitou. O piso de dois tokens mantém o interpretador com script
  (`node scripts/x.mjs`). Rejeitado casar por token solto derivado da tabela, que produz falsos positivos com
  `run`, valores de flag e diretórios.
- **Branches no `AGENTS.md`** (aprovada pela pessoa em 2026-12-09): o projeto já declara ali a stack e os portões; é o mesmo
  lugar, e o guard já lê o arquivo. Rejeitado default `['main','master','develop']` no script, que bloquearia
  `develop` em projeto que o usa como integração.
- **`docs-check` sem `--base` fica no backlog** (aprovada pela pessoa em 2026-12-09): é outro script e outro dono; a linha entra
  em [`backlog.md`](../../planned/backlog.md).

## Fora de escopo / questões em aberto

- `docs-check diff` sem `--base` usar `origin/HEAD` ou cair para `origin/master` — backlog.
- Caminho no meio do comando (não no fim): a regra remove só os finais; um comando com caminho no meio continua
  exigindo prefixo exato. Se aparecer caso real, vira delta.
- Windows.

## Plano de build — seções de plano

### Escopo e fatias

| Fatia | Entrega | Critérios |
| --- | --- | --- |
| A — o guard | prefixo no segmento cru e no sem atribuições, prefixo sem os caminhos finais, branches protegidas lidas do `AGENTS.md` com reserva `main`; testes | 1–5 |
| B — template e migração | seção no `toolkit/templates/AGENTS.md`; passo 4 do prompt e da spec de migração copiando a lista do guard antigo | 6, 7 |

Ordem: A e B. O `test-author` recebe a spec e a fatia A antes do código.

### Definição de pronto

Critérios 1 a 7 verificados, portões do `AGENTS.md` verdes, `docs-check diff` e `links` em 0, e verificação
independente sem **falhou**.

### Feito vs pendente

- [x] Spec aprovada (2026-12-09).
- [x] Fatia A — o guard (962 testes verdes).
- [x] Fatia B — template e migração.
- [x] Verificação independente e entrega (critérios 1–5, 6a, 6b e 7 vistos; 6c visto na árvore-fonte, não contra o pacote publicado).
