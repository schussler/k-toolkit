---
codigo:
  - scripts/hooks/guard-shell.mjs
  - scripts/hooks/guard-shell.test.mjs
  - scripts/hooks/guard-shell-tabela.test.mjs
conferido-em: 2026-12-15
---

# K Toolkit — o `guard-shell` lê os portões da tabela

> Entregue em 2026-12-09, a partir da migração do CRM-v0. O `guard-shell` lia os portões de uma lista fixa no
> próprio arquivo, que é gerenciado; editá-la fazia o `doctor` acusar divergência e o `update` apagar a lista.
> Agora a tabela do `AGENTS.md` é a fonte.

## Propósito

Fazer o `guard-shell` bloquear portão mascarado a partir da **tabela de portões do `AGENTS.md`**, em vez de uma
lista fixa no script. Assim o arquivo deixa de precisar de edição no projeto, o `doctor` fica em 0 depois da
migração e o `update` não perde a lista.

## Estado anterior e evidências (antes desta mudança)

- O `guard-shell` traz `VERIFY_GATES` fixo no arquivo, com um comentário que manda ajustá-lo ao preencher a
  tabela. O arquivo é artefato **gerenciado**: o manifesto guarda o hash do que o pacote instalou.
- Na migração do CRM-v0 (`1826ec9`), o passo 4 do prompt pediu para refazer o `VERIFY_GATES` com os portões do
  projeto. O resultado:

  | | lista |
  | --- | --- |
  | pacote 0.1.6 | `test`, `lint`, `typecheck`, `build`, `check`, `docs-check`, `catalog-check`, `render`, `e2e`, `audit`, `gates-time` |
  | CRM | `lint`, `typecheck`, `test`, `test-go`, `test-go-crmtest`, `test-web`, `test-node`, `build`, `audit`, `e2e`, `docs-check`, `gates-time` |

  O CRM precisa das quatro sub-suítes; o pacote tem três palavras que não são portões dele.
- Depois da edição, `k-toolkit doctor` sai com **1**: `divergente do manifesto (editado ou trocado):
  scripts/hooks/guard-shell.mjs`, e os dois harnesses aparecem como `blocked`. O critério "doctor 0" do prompt
  de migração fica impossível de cumprir.
- `k-toolkit update --yes` regrava o arquivo e perde a lista; sem `--yes` ele pergunta, mas o manifesto continua
  com o hash antigo e o `doctor` segue em 1.
- O `gates-time` **já lê a tabela** do `AGENTS.md`; a tabela é a fonte única dos portões. O `guard-shell` é o
  único lugar que ainda mantém uma cópia.

## Comportamento desejado

### Leitura da tabela

- O `guard-shell` lê a tabela "Portões de verificação" do `AGENTS.md`, coluna Comando, e trata cada comando
  como portão. Um comando com `n/a` ou entre `<...>` fica fora.
- Um segmento antes do pipe é portão quando, normalizado, **começa** pelo comando da tabela. Isso cobre a
  sub-suíte que o projeto tem e a tabela não lista em linha própria (`make test-go` começa por `make test`), sem
  voltar a manter uma lista à mão.
- O conjunto de comandos de leitura (`grep`, `git`, `cat` e afins) continua como está: procurar o texto `test`
  não é rodar o portão.

### Sem tabela

- Se o `AGENTS.md` não existir, não tiver a tabela ou a tabela não puder ser lida, o guard cai numa lista
  conservadora embutida e avisa em uma linha. Um projeto com a tabela quebrada não fica sem guard.

### Consequências

- O comentário "AJUSTE ao preencher a tabela" sai; o arquivo passa a ser gerenciado de verdade.
- O passo 4 do prompt de migração deixa de mandar editar o `VERIFY_GATES`; ele só leva a tabela para o
  `AGENTS.md` e mede com o `gates-time`.
- A spec de migração dos quatro projetos atualiza o passo e o critério do `doctor`.
- A [correção de 2026-12-09](k-toolkit-guard-shell-correcoes.md) cobre a linha com variável na frente, as
  variantes de comando de várias palavras e as branches protegidas lidas da seção `## Branches protegidas`.

## Ferramentas do catálogo para esta tarefa

Nenhum item. É correção de um script do toolkit, não adoção de catálogo.

## Critérios de aceite

1. Com uma tabela que tem `make test`, o comando `make test | tail` é bloqueado.
2. `make test-go | tail` é bloqueado pelo mesmo motivo, sem `test-go` estar na tabela.
3. `echo "make test" | tail` e `grep test arquivo | head` não são bloqueados.
4. Sem `AGENTS.md` ou com a tabela ausente, o guard usa a lista conservadora e avisa; o comando de portão
   continua bloqueado.
5. O arquivo instalado pelo toolkit não é editado na migração, e `k-toolkit doctor` sai com 0 depois do `init`.
6. O prompt e a spec de migração não pedem mais edição do `VERIFY_GATES`, e o critério do `doctor` 0 volta a ser
   alcançável.
7. Os testes do `guard-shell` cobrem os quatro casos acima, e os portões do repositório saem com 0.

## Verificação

- `pnpm test` → 955/955, incluindo os 7 testes de `scripts/hooks/guard-shell-tabela.test.mjs`.
- Os portões do `AGENTS.md` saíram com 0: teste, E2E, auditoria de dependências, `docs-check diff`, `docs-check links`, catálogo e adaptadores.
- No repositório, `pnpm test | tail`, `pnpm test:unit | tail` e `node scripts/docs-check/docs-check.mjs diff | tail` bloqueiam; a forma redirecionada com `EXIT: $?` passa.
- A verificação independente viu os critérios 1–4, 6 e 7. O 5 foi visto contra a árvore-fonte (`init` + `doctor` 0 num projeto temporário, inclusive depois de mudar só a tabela); contra o pacote publicado 0.1.6 ficou **não conferido**, porque ele ainda não foi republicado.

## Decisões

- **Ler a tabela em vez de manter lista fixa** (aprovada pela pessoa em 2026-12-09): a tabela já é a fonte única e o `gates-time`
  já a lê. Rejeitado manter a lista e ensinar o `doctor` a aceitar a edição, que transformaria cada projeto numa
  exceção.
- **Casamento por prefixo do comando** (aprovada pela pessoa em 2026-12-09): cobre a sub-suíte que a tabela não lista sem voltar
  a uma lista manual. Rejeitado casar por token solto, que é o que exige a lista.
- **Lista conservadora quando a tabela não é legível** (aprovada pela pessoa em 2026-12-09): tabela quebrada não pode desligar o
  guard. Rejeitado falhar aberto.
- **Migração deixa de editar o script** (aprovada pela pessoa em 2026-12-09): é o que fecha o `doctor` em 0 sem exceção.
  Rejeitado manter a edição e documentar a divergência como aceita.

## Fora de escopo / questões em aberto

- Célula da tabela com mais de um comando: o `gates-time` já recusa; a tabela do projeto precisa de um comando
  por célula. Fica no backlog.
- Otimizar o portão de teste dos projetos: cada projeto tem a sua tarefa.
- Windows.
