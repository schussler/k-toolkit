---
codigo:
  - scripts/render/plan.mjs
  - scripts/install/doctor.mjs
  - scripts/install/sync.mjs
  - package.json
conferido-em: 2026-12-07
---

# K Toolkit — scaffolder, instalação global e atualização

> Via **spec nova** (2026-12-07). Muda uma decisão da spec do instalador ("CLI Node, **sem instalação global**")
> e leva o projeto a pnpm, inclusive nos MCPs gerados. Nada aqui é implementado antes da aprovação.

## Propósito

Instalar o toolkit uma vez na máquina e criar/atualizar projetos com um comando só: `k-toolkit init <pasta>`
cria o diretório, o repositório git e o toolkit; num projeto existente, aplica o toolkit; antes de instalar,
verifica se o próprio toolkit tem atualização e pergunta se deve aplicá-la.

## Objetivo e decisões da pessoa

- Pedido: comando de instalação global; `init` que busca atualização e pergunta antes de aplicar; comando para
  projeto existente; pnpm no lugar de npm.
- Entrevista (2026-12-07): fonte da atualização é o **checkout git do toolkit**; pnpm entra **também nos MCPs
  gerados**; o scaffolder cria **pasta + `git init` + toolkit** (sem `package.json`).

## Comportamento atual e evidências

Conferência em 2026-12-07, antes da implementação:

- `scripts/install/k-toolkit.mjs#parseArgs` só aceita `--target <dir>`; um posicional cai em "opção
  desconhecida", e `resolveTarget` recusa caminho inexistente (`alvo … não existe (ENOENT)`).
- `docs/implemented/processo/k-toolkit-instalador.md` registra "CLI Node, sem instalação global, nada no home"
  (decisão E) e "nada é instalado globalmente" na interface.
- `package.json` usa npm (`package-lock.json`, sem `packageManager`); os portões do `AGENTS.md` são `npm test`,
  `npm run e2e` e `npm audit`; `tests/multiharness/real/projeto.mjs` e `tests/install/pacote.test.mjs` chamam
  `npm pack`; o executor dos ensaios chama `npx playwright test`.
- Os MCPs gerados usam `npx -y <pacote>@<versão>` nos três harnesses (`scripts/render/plan.mjs`), e o `doctor`
  confere `npx` e a versão exata.

## Rotas e interface

**Proposta (agente).**

| Comando | O que faz |
| --- | --- |
| `pnpm add -g .` (no clone) | instala o CLI `k-toolkit` a partir do checkout (o `pnpm link --global` do pnpm 9 não existe no 11; a rota é `add -g`) |
| `pnpm add -g ./k-toolkit-<versão>.tgz` | instala uma versão fixa, sem vínculo com o checkout |
| `k-toolkit init [<destino>]` | sem destino: diretório atual; caminho inexistente: cria a pasta, roda `git init` e instala; caminho existente: aplica o toolkit como hoje |
| `k-toolkit init --target <dir>` | forma atual, mantida como alias |
| `k-toolkit doctor`, `update`, `remove` | inalterados, com `--target` opcional (padrão: diretório atual) |

Antes da prévia do `init`, a checagem de atualização roda uma vez:

1. se o pacote não é um checkout git (instalação por tarball), diz isso em uma linha e segue;
2. `git fetch --quiet` + comparação com o upstream; falha de rede não bloqueia o `init` (aviso e segue);
3. se está atrás, mostra quantos commits e pergunta se deve atualizar; **só com "sim"** roda `git pull
   --ff-only` e, se o lockfile mudou, `pnpm install --frozen-lockfile`;
4. depois de atualizar, o comando **se reexecuta** (o processo em execução é o código antigo);
5. `--no-update` pula a checagem; `--yes` e entrada não interativa também pulam, com uma linha dizendo que
   ficou sem verificar.

Não há `create` separado: `init` cobre projeto novo e existente, e `update` continua sendo o comando de quem
já tem o toolkit instalado.

## Comportamento e fluxos

**Proposta (agente).**

- **Scaffolder**: `init <destino>` com caminho inexistente cria a pasta (incluindo pais), roda `git init` (branch
  padrão do git) e instala o toolkit. Num diretório existente sem `.git`, o `git init` **não** é feito: o
  comando não mexe no que já existe, e o `doctor` avisa que o Codex precisa de repositório.
- **Guardas**: continuam recusados o home, caminho que contém o home, o próprio pacote e alvo que é arquivo.
  Caminho relativo resolve contra o diretório atual.
- **Prévia**: a prévia atual (árvore, MCPs, requisitos) passa a mostrar também a pasta que será criada e o
  `git init`; responder "não" não escreve nada (saída 3).
- **Projeto existente**: `init` sem `--yes` mantém prévia, conflitos e confirmação como hoje; `update --yes`
  preserva edição local; `remove` não apaga o que ganhou conteúdo da pessoa.
- **pnpm nos MCPs**: `command = "pnpm"` e `args = ["dlx", "<pacote>@<versão>", ...]` nos três harnesses
  (`.mcp.json`, `.opencode/opencode.jsonc`, `.codex/config.toml`), sem `-y`. `doctor` confere `pnpm` no PATH, a
  forma `dlx` e a versão exata; instalação antiga com `npx` vira deriva no `doctor` e é migrada pelo `update`.
- **pnpm no desenvolvimento**: `packageManager` no `package.json`, `pnpm-lock.yaml`, portões `pnpm test`,
  `pnpm run e2e`, `pnpm audit --audit-level=high`, `pnpm pack` nos ensaios, `pnpm exec playwright` no executor.
  Node ≥ 22 continua; pnpm mínimo **proposto: 9**.
- **Erros**: falha do `git fetch`/`pull`, worktree sujo, pnpm ausente e versão de pnpm antiga produzem mensagem
  explícita, nunca stack trace; nenhum deles instala uma versão diferente sem dizer.

## Privacidade e segurança

**Proposta (agente).**

- A atualização só escreve no **checkout do toolkit** e só depois de "sim"; worktree sujo recusa o `pull`. Não há
  auto-update, nem `git push`, nem troca de branch.
- O `init` continua sem escrever no home: o único artefato fora do alvo é o shim global do pnpm, criado pela
  instalação que a pessoa rodou.
- `pnpm dlx` baixa pacotes na primeira execução do MCP; versões continuam exatas e o Playwright continua
  `--isolated --headless`.

## Critérios de aceite

**Proposta (agente).**

1. `pnpm add -g .` no clone (o `pnpm link --global` não existe no pnpm 11) instala um `k-toolkit` executável de qualquer diretório; a instalação por
   tarball também funciona. Nenhum arquivo gerenciado é escrito fora do `--target`.
2. `k-toolkit init <pasta-inexistente>` cria a pasta, roda `git init` e instala o toolkit; repetir o comando é
   idempotente; prévia cancelada não cria nada. Diretório existente sem `.git` não ganha repositório.
3. `k-toolkit init <projeto-existente>` aplica o toolkit como hoje, com prévia, conflitos e `remove`
   preservadores; `update` e `doctor` seguem valendo.
4. Checagem de atualização: estando à frente/igual, não pergunta nem altera; estando atrás, pergunta, e só com
   "sim" faz `pull --ff-only` + `pnpm install --frozen-lockfile` quando o lock muda, reexecutando o comando.
   Controles: "não" não altera o checkout; worktree sujo recusa o `pull`; `git fetch` falhando avisa e o `init`
   segue; pacote sem git pula a checagem; `--no-update`, `--yes` e não-TTY pulam com aviso.
5. Os três harnesses geram MCP com `pnpm dlx` e versão exata; `doctor` confere pnpm, `dlx` e versão, e reporta
   `npx` antigo como deriva; instalação existente migra no `update` sem perder configuração alheia.
6. O repositório roda com pnpm: `packageManager`, `pnpm-lock.yaml` (sem `package-lock.json`), portões
   `pnpm test`, `pnpm run e2e`, `pnpm audit --audit-level=high`, `pnpm pack`; T4/T6/T7 são repetidos nos três
   harnesses e nenhum `npm`/`npx` sobra em script de produto, teste dos adaptadores e doc de uso. O harness
   histórico do spike (`tests/multiharness/spike/`) mantém `npx`: é o registro do desenho anterior, não caminho
   de uso.
7. `--yes` não responde a pergunta de atualização, e nenhum caminho não interativo fica esperando entrada.

## Contratos e docs afetados

`scripts/install/k-toolkit.mjs` (interface), `scripts/install/self-update.mjs` (novo),
`scripts/install/sync.mjs` (criação do alvo), `scripts/install/fsutil.mjs` (âncora do `safePath`),
`scripts/install/payload.mjs` e `scripts/render/plan.mjs` (MCP `pnpm dlx`), `scripts/install/doctor.mjs`
(pnpm/dlx e repositório do Codex), `tests/install/`, `tests/adapters/`, `tests/multiharness/`,
`tests/lifecycle/`, `package.json`/lockfile, `toolkit/compatibility.md`, `AGENTS.md` (stack e portões), `README.md`,
[`k-toolkit-instalador.md`](../../implemented/processo/k-toolkit-instalador.md) (interface e decisão E),
[`k-toolkit-task.md`](../../implemented/processo/k-toolkit-task.md) e [`k-toolkit-codex.md`](../../implemented/processo/k-toolkit-codex.md)
(exemplos de MCP), e `toolkit/templates/AGENTS.md`.

## Ferramentas do catálogo para esta tarefa

**Proposta (agente).** Nenhum item novo: o catálogo não tem item de scaffolding nem de pnpm, e os revisores e
skills já adotados bastam. Onde procurei: `toolkit/catalog.json` (todos os itens `padrao` e `stack`).

## Plano de build — seções de plano

### Escopo e fatias — Proposta (agente)

| Fatia | Entrega | Critérios |
| --- | --- | --- |
| A — pnpm no repositório e nos MCPs | `packageManager` + `pnpm-lock.yaml` no lugar do `package-lock.json`; portões, ensaios e docs em pnpm; `pnpm dlx` nos três harnesses e no `doctor`, com migração de `npx` no `update` | 5, 6 |
| B — scaffolder e `init` | posicional `<destino>`, criar pasta + `git init`, guardas, prévia com a criação, `--target` como alias, não interativo | 1, 2, 3, 7 |
| C — atualização pelo checkout | `git fetch`, comparação, pergunta, `pull --ff-only`, `pnpm install --frozen-lockfile` quando o lock muda, reexecução, `--no-update` e controles | 4 |
| D — verificação | T6 nos três harnesses e T4/T7 (MCP mudou) nos três; portões completos; `acceptance-verifier` | 1–7 |

Ordem: A primeiro (os ensaios e portões passam a rodar em pnpm), depois B, C e D. O `test-author`
recebe só a spec e o nome da fatia antes do código que ela cobre.

### Definição de pronto

Portões do `AGENTS.md` verdes em pnpm, testes por fatia (RED → GREEN), T4/T6/T7 repetidos nos três harnesses
depois da mudança de MCP, `docs-check diff` e `links` em 0, verificação independente sem **falhou**, `update` de
uma instalação antiga migrando `npx` → `pnpm dlx` sem perder configuração alheia.

### Feito vs pendente

- [x] Aprovar a spec e iniciar (2026-12-07).
- [x] Fatia A — pnpm no repositório e nos MCPs: `packageManager`/`pnpm-lock.yaml`, portões em pnpm, `pnpm dlx`
      nos três harnesses, `doctor` conferindo pnpm/dlx e migração de `npx` no `update`; 545 testes verdes.
- [x] Fatia B — scaffolder e `init`: destino posicional, criação de pasta com `git init`, guardas, prévia
e      `--target` alias; 16 testes do `test-author` verdes, incluindo a instalação global por `pnpm add -g`.
- [x] Fatia C — atualização pelo checkout: `fetch`, pergunta com o número de commits, `pull --ff-only`,
      `pnpm install --frozen-lockfile` quando o lock muda e reexecução; `--no-update`, `--yes` e não-TTY pulam
      com aviso; 13 testes do `test-author` verdes.
- [x] Fatia D — verificação: T6, T4 e T7 repetidos nos três harnesses com `pnpm dlx` (linhas em
      `toolkit/compatibility.md`); portões completos e verificação independente.
- [ ] Pedir aprovação de graduação.

## Fora de escopo / questões em aberto

- Publicação no npm, Windows, auto-update sem pergunta, `git push`, criação de `package.json`/stack e suporte a
  monorepo.
- **Proposta (agente):** `init` só reexecuta depois de atualizar; nenhum outro comando checa atualização.
- **Resolvido na sonda (2026-12-07):** pnpm mínimo **9**, e `pnpm dlx <pacote>@<versão> --flag` passa as flags
  direto ao pacote — sem `--`. Prova: `pnpm dlx cowsay@1.6.0 --help` exibiu a ajuda do pacote.

## Decisões

- **Instalação global com pnpm, mantendo o projeto limpo** (decisão da pessoa, 2026-12-07): substitui a decisão E
  da spec do instalador. O que continua valendo é "nada gerenciado no home"; o shim global do pnpm é da
  instalação, não do toolkit. Rejeitado manter só `npx <tarball>`.
- **Atualização pelo checkout git** (decisão da pessoa, 2026-12-07): `fetch` + pergunta + `pull --ff-only` +
  reexecução. Rejeitado publicar no npm só para checar versão.
- **Scaffolder mínimo** (decisão da pessoa, 2026-12-07): pasta, `git init` e toolkit; sem `package.json`, porque
  a stack é desconhecida. Rejeitado gerar projeto Node por padrão.
- **pnpm também nos MCPs** (decisão da pessoa, 2026-12-07): `pnpm dlx` nos três harnesses. Consequência aceita:
  projeto que usa o toolkit precisa de pnpm instalado. Rejeitado manter `npx` nos MCPs.
- **Executor dos ensaios com pnpm** (decisão do agente, registrada na matriz): o E2E roda o binário local do
  Playwright (o `pnpm exec` faria deps check no projeto descartável e abortaria sem TTY) e a tentativa da
  ferramenta perigosa no OpenCode roda num processo **sem `--auto`**, porque `--auto` aprova o `ask`; a recusa
  esperada não invalida o ensaio. O spike histórico mantém `npx`.
- **Proposta (agente), pendente de aprovação: dois ajustes de texto nos critérios, feitos na implementação.** O
  critério 1 dizia `pnpm link --global`, que não existe no pnpm 11 (`ERR_PNPM_LINK_BAD_PARAMS`); a rota usada e
  documentada é `pnpm add -g .`/`add -g <tarball>`. O critério 6 dizia "nenhum `npm` em script, teste ou doc de
  uso"; o spike histórico (`tests/multiharness/spike/`) mantém `npx` de propósito, então o texto passou a valer
  para script de produto, teste dos adaptadores e doc de uso. Nenhuma das mudanças afrouxa comportamento do
  produto; as duas precisam do seu "sim" para não ficarem como critério editado sem aprovação.
- **Falha do `pnpm install` depois do pull aborta o `init`** (proposta do agente): o checkout já está no commit
  novo, mas sem as dependências dele o CLI pode não rodar; instalar com o payload novo seria pior que parar.
  Rejeitado seguir com a mensagem de "versão atual" (o código em execução já é o novo).
- **Proposta (agente): `init` único para novo e existente**, com `--target` como alias; rejeitado um comando
  `create` separado.
