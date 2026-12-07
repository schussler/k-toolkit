---
conferido-em: 2026-12-07
---

# K Toolkit — roadmap da iniciativa

> Roadmap temporário de uma iniciativa transversal
> ([`feature-lifecycle.md` › Iniciativas grandes](../../toolkit/rules/feature-lifecycle.md#iniciativas)).
> Ao começar, vai para `docs/in-progress/k-toolkit-roadmap.md`; a última fase o remove. Comentários no código
> citam as specs, nunca este arquivo.

## Objetivo e critérios da pessoa

Entregar o K Toolkit funcionando e testado para Claude Code e OpenCode (Codex fora), substituindo o ECC pelo
catálogo local e removendo o roteamento de modelo. Critérios de aceite da pessoa (2026-12-06), que as cinco
specs distribuem:

| # | Critério | Specs que o entregam |
| --- | --- | --- |
| C1 | O instalador roda init, doctor, update e remove em projeto descartável, é idempotente, preserva edição local e remove só o que comprova gerenciar | 4 |
| C2 | Claude e OpenCode descobrem `/k-task` e carregam um arquivo de referência; `test-author` e `acceptance-verifier` executam em contexto limpo | 1 (protótipo), 2, 3, 4 (real), 5 |
| C3 | T1–T7 registrados com data, SO, versões e resultado; sem entrada, não há anúncio de suporte | 1 (`spike`), 4, 5 |
| C4 | Um teste versionado originado da exploração MCP passa com o MCP desligado | 1 |
| C5 | Testes automatizados do instalador e dos adaptadores passam; `docs-check diff` e `links` saem com 0 | 2, 3, 4, 5 |
| C6 | Nenhum segredo, cookie ou storage state no repositório | 1 (e cada commit) |
| C7 | O repositório atual continua funcionando durante toda a migração | todas: portões verdes em cada commit, `/k0d3r-task` presente até a fase 5c |
| C8 | Nenhum arquivo ou regra de roteamento de modelo permanece; nenhum agente, comando ou script depende de modelo fixo | 1, 5 |

**Mapa do rascunho.** Os 15 critérios do rascunho `toolkit-multiharness-curado.md` (substituído por estas specs)
foram absorvidos assim: 1, 9, 11 e 13 nas specs 3 a 5 só para Claude e OpenCode, com a parte Codex na
[`k-toolkit-codex.md`](../planned/processo/k-toolkit-codex.md); 2 e 12 na spec 3; 3 e 10 na spec 2; 4 na spec 5 (`k-retro`); 5, 14 e
15 na spec 4 (15 menos "sem instalação global", que vale, e `/k0d3r-task`, que sai na spec 5); 6 e 7 no contrato
da `k-task` (spec 3) e nos T2/T5; 8 nas specs 2 (`k-docs-lookup`) e 4 (nada no home).

## Como as fases rodam

- **Um PR** para as cinco specs, numa branch só (`feat/k-toolkit-spike`), aberto só quando a pessoa pedir
  (decisão da pessoa, 2026-12-06).
- Cada fase começa com `git mv` da spec dela para `docs/in-progress/processo/`, plano de build dentro da spec e
  o `test-author` da fatia; termina com todos os portões verdes, commit e push, e a linha marcada abaixo.
- **Desvio da regra de iniciativas (proposta do agente):** como tudo vai num PR e cada fase deixa os docs de
  `implemented/` verdadeiros no próprio commit, os docs afetados são atualizados no lugar, fase a fase (passo 3
  da regra), sem o `git mv` prévio de todos para `in-progress/` (passo 2).
- **Verificação por spec:** ao fim da última fatia de cada spec, com os portões verdes, um `acceptance-verifier`
  (brief: o caminho da spec e a ref base, o commit anterior à primeira fatia daquela spec) e os revisores
  (`code-reviewer`, `silent-failure-hunter`, e `security-reviewer` nas specs 1, 3 e 4, que tocam MCP, permissões
  e escrita de arquivos). Nenhum **falhou** passa para a spec seguinte. Critérios marcados "até a fase 5c" são
  transitórios e deixam de valer quando a fase 5c remove `/k0d3r-task`.
- As specs ficam em `in-progress/` até a pessoa aprovar a graduação na sessão; aprovar a implementação não
  gradua nada.
- **Paradas previstas:** a regra de saída do spike ([spec 1](processo/k-toolkit-spike.md#regra-de-saída-do-spike)) e a
  remoção de `/k0d3r-task` sem T1–T7 `passou` ([spec 5](../planned/processo/k-toolkit-migracao.md#saída-de-k0d3r-task)).
- `/compact` à mão depois do commit de cada fase.

## Fases

| ✓ | Fase | Spec | Entrega | Commit |
| --- | --- | --- | --- | --- |
| ✅ | 1a | [spike](processo/k-toolkit-spike.md) | Remoção do roteamento de modelo; `package.json` e portões Teste, E2E e Auditoria | `5bfff4c` |
| ✅ | 1b | [spike](processo/k-toolkit-spike.md) | Protótipo, T1–T5 e T7 nos dois harnesses (`spike`), teste E2E versionado | `a4bbe8d` |
| ✅ | 2a | [biblioteca](processo/k-toolkit-biblioteca.md) | `toolkit/catalog.json`, `catalog-check`, 12 skills migradas para `.agents/skills/k-*` com links | `9a31f86` |
| ✅ | 2b | [biblioteca](processo/k-toolkit-biblioteca.md) | `k-ui-design`, `k-ui-review`, `k-e2e`; stack em `toolkit/stack/`; candidatos e rejeitados | `dead485` (achados da conferência no commit seguinte) |
| ✅ | 3a | [task](processo/k-toolkit-task.md) | `AGENTS.md`, `CLAUDE.md` mínimo, `toolkit/rules/`, `toolkit/templates/`, `toolkit/lifecycle/`, `k-task`, `k-audit-docs` | `3d09c9e` |
| ✅ | 3b | [task](processo/k-toolkit-task.md) | Contratos e render dos dois papéis; `toolkit/mcp.json`; `.mcp.json`, `.opencode/` e negações | `fd49959` (achados da conferência no commit seguinte) |
| ✅ | 4a | [instalador](processo/k-toolkit-instalador.md) | Manifesto, posse, init/doctor/update/remove, escotilhas primeiro | `b450aad` (achados da revisão no commit seguinte) |
| ✅ | 4b | [instalador](processo/k-toolkit-instalador.md) | `npm pack`, T1–T7 sobre a instalação real nos dois harnesses | `88fd9c7` |
| ⬜ | 5a | [migração](../planned/processo/k-toolkit-migracao.md) | 13 agents com contrato e adaptadores | |
| ⬜ | 5b | [migração](../planned/processo/k-toolkit-migracao.md) | 8 comandos viram skills `k-*` (com `k-retro`) | |
| ⬜ | 5c | [migração](../planned/processo/k-toolkit-migracao.md) | Saída do ECC e de `/k0d3r-task`, README, reconferência T1/T2/T6, remoção deste roadmap | |
