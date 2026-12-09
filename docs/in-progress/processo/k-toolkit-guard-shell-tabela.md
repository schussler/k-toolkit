---
codigo:
  - scripts/hooks/guard-shell.mjs
  - scripts/hooks/guard-shell.test.mjs
  - scripts/hooks/guard-shell-tabela.test.mjs
conferido-em: 2026-12-09
---

# K Toolkit — o `guard-shell` lê os portões da tabela

> Spec nova, a partir da migração do CRM-v0 (2026-12-09). O `guard-shell` mantém a lista de portões no próprio
> arquivo, que é gerenciado; editá-la faz o `doctor` acusar divergência e o `update` apagá-la.

## Propósito

Fazer o `guard-shell` bloquear portão mascarado a partir da **tabela de portões do `AGENTS.md`**, em vez de uma
lista fixa no script. Assim o arquivo deixa de precisar de edição no projeto, o `doctor` fica em 0 depois da
migração e o `update` não perde a lista.

## Comportamento atual e evidências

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

## Ferramentas do catálogo para esta tarefa

**Proposta (agente).** Nenhum item. É correção de um script do toolkit, não adoção de catálogo.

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

## Decisões

- **Ler a tabela em vez de manter lista fixa** (proposta do agente): a tabela já é a fonte única e o `gates-time`
  já a lê. Rejeitado manter a lista e ensinar o `doctor` a aceitar a edição, que transformaria cada projeto numa
  exceção.
- **Casamento por prefixo do comando** (proposta do agente): cobre a sub-suíte que a tabela não lista sem voltar
  a uma lista manual. Rejeitado casar por token solto, que é o que exige a lista.
- **Lista conservadora quando a tabela não é legível** (proposta do agente): tabela quebrada não pode desligar o
  guard. Rejeitado falhar aberto.
- **Migração deixa de editar o script** (proposta do agente): é o que fecha o `doctor` em 0 sem exceção.
  Rejeitado manter a edição e documentar a divergência como aceita.

## Fora de escopo / questões em aberto

- Célula da tabela com mais de um comando: o `gates-time` já recusa; a tabela do projeto precisa de um comando
  por célula. Fica no backlog.
- Otimizar o portão de teste dos projetos: cada projeto tem a sua tarefa.
- Windows.

## Plano de build — seções de plano

### Escopo e fatias

| Fatia | Entrega | Critérios |
| --- | --- | --- |
| A — o guard lê a tabela | parser da tabela do `AGENTS.md`, casamento por prefixo, lista conservadora com aviso quando a tabela não é legível; testes do `guard-shell` | 1–4, 7 |
| B — migração e docs | passo 4 do prompt e critério do `doctor` na spec de migração; doc do guard atualizado; `docs-check` resolvido | 5, 6 |

Ordem: A e B. O `test-author` recebe a spec e a fatia antes do código correspondente.

### Definição de pronto

Critérios 1 a 7 verificados, portões do `AGENTS.md` verdes, `docs-check diff` e `links` em 0, e verificação
independente sem **falhou**.

### Feito vs pendente

- [x] Spec aprovada (2026-12-09).
- [x] Fatia A — o guard lê a tabela (955 testes verdes).
- [x] Fatia B — migração e docs (`docs-check diff` e `links` em 0).
- [x] Verificação independente e entrega (critérios 1–4, 6 e 7 vistos; 5 visto contra a árvore-fonte, não contra o pacote publicado).
