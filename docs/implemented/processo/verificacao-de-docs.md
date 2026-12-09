---
codigo:
  - scripts/docs-check/docs-check.mjs
  - scripts/hooks/docs-staleness.mjs
  - .agents/skills/k-audit-docs/SKILL.md
  - toolkit/rules/docs-writing.md
conferido-em: 2026-12-09
---

# Verificação de docs

Como o projeto mantém os docs de `docs/implemented/` ligados ao código que descrevem e acha os que
ficaram para trás. As regras de quem escreve estão em
[`docs-writing.md`](../../../toolkit/rules/docs-writing.md).

## Frontmatter

```yaml
---
codigo:
  - caminho/relativo/arquivo.ext
conferido-em: AAAA-MM-DD
---
```

- `codigo:` é opcional: os arquivos que o doc descreve. Sem ele, valem os caminhos citados no texto.
- `conferido-em:` quer dizer só "o código citado não mudou desde esta data", não "o doc está certo".
- Um doc se liga ao código pelo `codigo:` e pelos caminhos do repositório que cita no texto (com ou sem
  `#símbolo`, dentro ou fora de crase). Só contam caminhos que o `git ls-files` conhece, comparados inteiros,
  nunca por nome base. Arquivos sob `docs/` não são código. Os `README.md` das pastas são índices e ficam de
  fora por regra; um template marca `docs-check: ignore` no frontmatter e fica fora do `diff`, do `stale` e da
  linha do hook (a cópia dele não mantém a chave).

## O script `scripts/docs-check/docs-check.mjs`

| Modo | O que faz | Saída |
| --- | --- | --- |
| `links` | Links markdown relativos resolvem (com âncora); caminhos de `codigo:` existem; o `#símbolo` citado aparece no arquivo fora das linhas de comentário | exit 1 com a lista de problemas |
| `diff [--base <ref>]` | Código alterado na branch desde a base (padrão `origin/main`, senão `main`; na própria base, só o working tree) mais o working tree, inclusive não rastreado. Lista os docs de `implemented/` e `in-progress/` ligados a ele. Um doc está resolvido se o `conferido-em` é igual à data de referência (esteja ou não no diff), ou se mudou no diff **e** o `conferido-em` mudou. A data de referência é a data de **autor** do último commit da branch que tocou o código ligado alterado, ou hoje quando esse código está alterado no working tree ou não tem data no log; um merge conta só pelo que mudou além do merge automático (`--diff-merges=remerge`, git ≥ 2.36), então o conflito resolvido à mão data o arquivo e o merge limpo da base não; o diff não detecta renomeação, e um `git mv` liga o doc do caminho antigo; o texto da base de um doc movido é lido pelo caminho de origem (a renomeação que o git detecta, senão o mesmo `<área>/x.md` noutra pasta de estado, preferindo o que saiu do working tree), só o doc ausente da base conta como novo, e qualquer outra falha do git ao lê-lo sai com exit 2; assim o resultado não muda com o dia nem com o fuso em que roda (desde [`k-toolkit-revisores-e-portoes.md`](k-toolkit-revisores-e-portoes.md); antes, valia a data de hoje) | exit 1 com os não resolvidos, no formato "doc ← arquivos", cada um com `esperado conferido-em <data de referência>` na linha seguinte; um aviso lista os arquivos ligados sem data de autor no log que valeram hoje, e outro, quando algum doc da base sumiu sem par, os docs ausentes da base resolvidos só pelo `conferido-em` e os sumidos (um doc renomeado sem par cai aí); um doc em `in-progress/` com homônimo que continua em `implemented/` (a spec temporária do caso "editar a spec") é comparado com ele |
| `stale [--area <área>] [--limit N] [--json]` | Para cada doc de `implemented/`: desatualizado se um arquivo ligado teve commit (data de **commit**, não de autor) depois do `conferido-em`; "nunca conferido" sem a data; também os caminhos de `codigo:` que não existem | relatório, exit 0 |

O símbolo é buscado como texto: um símbolo que sobrou só dentro de uma string passa. As linhas de
comentário (`//`, `#`, `--`, `*`, `/* … */`) são ignoradas. O `stale` lê a história numa passada só de
`git log --name-only`.

## Onde cada peça age

- **Gate:** `docs-check diff` e `docs-check links` estão na tabela de portões do `AGENTS.md`. A sessão que
  mexe no código resolve os docs ligados a ele no mesmo PR, e a `k-task` exige os dois com
  exit 0.
- **Hook de abertura:** `scripts/hooks/docs-staleness.mjs` imprime uma linha
  "docs: X com código alterado desde a última conferência, Y nunca conferidos (k-audit-docs)" quando há o que
  dizer. Com erro, sem git ou acima de 2 s, fica calado; nunca bloqueia a sessão.
- **`k-audit-docs`:** a auditoria intencional, uma skill dos dois harnesses. Escolhe os alvos pelo `stale`,
  confere cada doc com um subagente, relê uma amostra, para para aprovação e só então corrige e atualiza o
  `conferido-em` ([`SKILL.md`](../../../.agents/skills/k-audit-docs/SKILL.md)).

## O que garante × o que não garante

| Garante | Não garante |
| --- | --- |
| A sessão que mexe no código resolve os docs ligados a ele, no mesmo PR | Que a conferência foi bem feita |
| Todo doc tem uma data de última conferência visível | Detectar doc que não cita o código e não tem `codigo:` |
| O desatualizado aparece na abertura da sessão e entra na auditoria | Que alguém rode a auditoria |
| | Mudanças de código feitas no mesmo dia da conferência de um doc (pela data de autor do commit) não são detectadas, nem pelo `diff` nem pelo `stale`; a defesa é a busca de docs da `k-task` e a tabela de docs do PR |
| | Edição à mão dentro de um merge octopus (três ou mais pais) não data o arquivo no `diff`: o git não faz remerge desses merges. É rara, porque o octopus recusa conflito |

## Decisões

- **`diff` pela data de autor, com igualdade** (decisão da pessoa, 2026-12-08, em
  [`k-toolkit-revisores-e-portoes.md`](k-toolkit-revisores-e-portoes.md)): o atalho
  "`conferido-em` é hoje" fazia o mesmo PR passar num dia e falhar no seguinte no CI. Um doc está resolvido
  quando o `conferido-em` é igual à data de referência, ou quando a data mudou no diff. Rejeitados: tirar o
  `diff` do workflow de PR (perde a conferência antes do merge); manter e registrar (PR vermelho sem mudança de
  código); "igual ou posterior" (resolvia um doc auditado na base sem ver a branch, e um amend com data antiga).
- **Data de autor, `remerge` e `--no-renames`** (proposta do agente, aprovada com a spec): a data de autor
  sobrevive a rebase; o `remerge` (git ≥ 2.36) data o conflito resolvido à mão sem datar o merge limpo da base;
  sem renomeação, um `git mv` liga o doc do caminho antigo. Rejeitado `--diff-merges=first-parent`, que datava
  pelo merge os arquivos que a base também tocou.
- **Doc movido: a base pelo caminho de origem** (proposta do agente, aprovada com a spec
  [`k-toolkit-discover.md`](../../in-progress/processo/k-toolkit-discover.md), 2026-12-09): a renomeação (`-M`)
  vale só para ler o texto da base, e o conjunto alterado continua sem renomeação, para o código movido ainda ligar o
  caminho antigo; sem par do git, vale o mesmo `<área>/x.md` noutra pasta de estado, pela regra do ciclo de vida;
  um erro do git ao ler a base sai com 2, e o doc ausente da base gera aviso. Rejeitados: tratar a falha do
  `git show` como doc novo (resolvia o doc movido); parear por conteúdo os arquivos não rastreados (caro, e o
  `git mv` do ciclo já é pareado pelo git).
