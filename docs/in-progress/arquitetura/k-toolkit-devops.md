# Feature — Toolkit mínimo: DevOps

> A pasta de ciclo de vida declara o estado do código; não há bloco de status aqui.

## Propósito
O toolkit só chega ao GitHub Packages depois de passar pelos próprios portões, publicado por uma tag que a pessoa
cria. No projeto que usa o toolkit, merge, deploy e produção ficam fora do fluxo do agente.

## Rotas e navegação
- `.github/workflows/pull-request.yml` — em todo PR.
- `.github/workflows/publish.yml` — em push de tag `v*`.

## Formato dos dados
- A versão mora no `package.json`. A pessoa sobe com `pnpm version <patch|minor|major>` e faz push da tag.
- Nenhum commit de versão é feito pelo CI.

## Comportamento e fluxos

### Portões do toolkit
| Portão | O que confere |
| --- | --- |
| Testes do instalador | O instalador npm copia, atualiza e remove os arquivos do toolkit no projeto |
| `pnpm audit --audit-level=high` | Dependências com vulnerabilidade alta |
| Limite de tamanho | Cada `SKILL.md` do núcleo com no máximo 100 linhas e cada agent com no máximo 40 de corpo; `pnpm run check:size`, o mesmo comando local e no CI |

### `pull-request.yml`
Roda os três portões. Permissão só de leitura.

### `publish.yml`
1. Roda os três portões.
2. Confere que a tag (`vX.Y.Z`) é igual à versão do `package.json`; diferente, falha.
3. Recusa versão que já existe no registry.
4. Publica.

### Regras comuns aos dois workflows
Actions fixadas por SHA, `persist-credentials: false`, `timeout-minutes`, `concurrency` e permissão mínima por job
(`packages: write` só no job que publica).

### No projeto que usa o toolkit
- Merge, deploy e ação em produção nunca são feitos pelo agente; a `k-task` termina no commit e push da branch da
  sessão.
- O CI é do projeto. O toolkit só exige que a tabela de portões do `AGENTS.md` liste o que o CI roda.
- `docker-patterns` e `deployment-patterns` são itens `opcional` do catálogo.

## Interface
Não se aplica.

## Privacidade e segurança (se houver)
O token de publicação é o `GITHUB_TOKEN` do job, nunca um segredo no repositório. Nenhum job faz push na `main`.
Actions por SHA, mantidos pelo Dependabot (só `github-actions`).

## Critérios de aceite
1. Push na `main` não publica nada.
2. Push de uma tag `vX.Y.Z` igual ao `package.json` publica essa versão depois dos três portões verdes.
3. Tag diferente da versão do `package.json`, ou versão já publicada, falha sem publicar.
4. Um `SKILL.md` com mais de ~100 linhas, ou agent com mais de ~40, reprova o PR.
5. Nenhum workflow tem `contents: write`.

## Decisões
- **Publicar por tag, não a cada push na `main`.** Por quê: o fluxo antigo fazia o bot commitar a versão direto na
  `main`, o que exige push do bot direto na `main`, e precisava de ~60 linhas para recuperar estados intermediários.
  Decisão humana, 2026-12-21. Alternativa rejeitada: bump e publicação automáticos a cada push na `main`.
- **Três portões: testes do instalador, audit e limite de tamanho.** Saem E2E, render-check, catalog-check e
  docs-check. Decisão humana, 2026-12-21.
- **O workflow de publicação sem portões sai da branch.** O `publish-package.yml` desta branch (só o job
  `release`, sem portões, vindo do reset `8e239f5`) foi apagado para não chegar à `main` num merge. Decisão
  humana, 2026-12-21. A `main` ainda tem a versão antiga, com o job `validate`; ela não foi tocada.
- **O limite de tamanho é um script (`scripts/check-size.mjs`), não conta de linhas no workflow.** Por quê: o
  `AGENTS.md` pede os mesmos portões localmente antes do PR, e conta só no workflow não roda local. Decisão do
  agente na implementação, 2026-12-21.

## Fora de escopo / questões em aberto
- O desenho do instalador mínimo (`init`, `update`, `remove`): spec de estrutura.

## Plano de build
Implementada junto com as outras 9 specs do toolkit mínimo; fatias, definição de pronto e andamento em
[`k-toolkit-estrutura.md` › Plano de build](k-toolkit-estrutura.md#plano-de-build).
