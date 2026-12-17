# K Speckit

**Da spec ao aceite independente, com feedback de testes a cada edição.**

[Instale no seu projeto](#instalação) · [Compare os tempos](#benchmarks) · [Contribua](#como-colaborar)

Para equipes que usam Claude Code, Codex ou OpenCode. Registre o que precisa mudar,
deixe um agente independente escrever os testes e valide a entrega contra os critérios acordados.
Durante a edição, execute primeiro os testes ligados à mudança.

## Benchmarks

Em um monorepo real com pnpm e Vitest, uma alteração de navegação selecionou **18 testes**
durante a edição e **113 testes** no pacote para um commit intermediário. Os dois modos
detectaram uma regressão introduzida no destino da navegação.

| Versão ou revisão do seletor | Suíte completa | Edição | Commit intermediário |
| --- | ---: | ---: | ---: |
| 0.1.9 | timeout em outro pacote | integral | integral |
| 58d81ac90b37 | mesmo comando | 14,98 s | 17,15 s |
| 597e69af9ca9 | falha fora do pacote | 2,70 s | 9,61 s |
| bfb40e88cada | falha fora do pacote | 4,91 s | 10,10 s |
| 041c516050f5 | falha fora do pacote | 2,77 s | 9,95 s |

**De 113 para 18 testes** representa 84% menos casos durante a edição em relação ao pacote.
São escopos diferentes. A versão 0.1.9 encaminhou `pnpm test` integralmente. Duas tentativas
da suíte completa pararam após 119,48 s e 145,30 s por timeout em outro pacote.
Na nova rodada a suíte também acusou falha fora do pacote selecionado. A revisão
`597e69af9ca9` valida a participação do pacote no workspace. Sua mediana de edição ficou
abaixo da revisão anterior, mas a carga da máquina variou. Não atribuímos a diferença
à mudança de código nem calculamos ganho contra uma suíte que falhou.

Medição de 16/12/2026 em clone isolado, macOS, Vitest 4.1.11 e paralelismo padrão.
Tempos de parede dos recortes em três execuções por modo, usando a mediana. Houve carga
concorrente na máquina. O controle negativo falhou nos dois recortes, como esperado.
A suíte completa continua obrigatória antes do PR, na entrega e no CI.

## Como colaborar

**Traga um caso real.** Abra uma issue com a stack, o comando de teste e o cenário lento,
ou envie um PR com uma reprodução mínima e um controle que falhe quando o defeito voltar.
Remova dados privados, credenciais e identificadores de clientes.

Ao mudar o seletor, preserve as linhas anteriores e acrescente a nova medição na tabela.
Na raiz deste repositório, execute `node scripts/gates/benchmark.mjs /caminho/do/clone`
em uma cópia de confiança com a mesma edição local. Repita no mesmo ambiente, registre
a versão anterior, a variação, o número de testes e falhas. Use `--record` depois do caminho para acrescentar a linha ao README só
quando os comandos passam. O teste de atualização confere a revisão do seletor no histórico.

## O que acompanha o projeto

A instalação inclui

- o ciclo de vida das specs `planned → in-progress → implemented` ([`docs/`](docs/README.md) e
  [`feature-lifecycle.md`](toolkit/rules/feature-lifecycle.md));
- a biblioteca de skills `.agents/skills/k-*`, com origem e licença de cada item em
  [`toolkit/catalog.json`](toolkit/catalog.json); a `k-task` conduz uma tarefa de ponta a ponta, e a
  `k-discover`, opcional, transforma antes um objetivo vago no bloco de entrada dela;
- os agents, com contrato comum em [`toolkit/agents/`](toolkit/agents/) e adaptadores gerados para cada harness;
- um [`AGENTS.md`](AGENTS.md) com o acordo de trabalho comum aos harnesses (stack, portões de verificação, regras
  de arquitetura; os placeholders para um projeto novo ficam em `toolkit/templates/AGENTS.md`) e um
  [`CLAUDE.md`](CLAUDE.md) mínimo que o importa;
- no Claude Code, três hooks: `guard-shell` (barra portão com pipe, operação destrutiva, `--no-verify` e push em
  `main`), `suggest-compact` (sugere `/compact` nas fronteiras de fase) e `docs-staleness` (avisa dos docs por
  conferir);
- os MCPs Context7 e Playwright, com versão fixada (no Codex, `disabled_tools` no lugar do `deny`);
- o instalador `k-speckit` (`init`, `doctor`, `update`, `remove`).

O modelo e o esforço são escolha da sessão (`/model`, `/effort`): nenhum agent fixa modelo. O
`.claude/settings.json` liga o conselheiro (`advisorModel`) quando a sessão é Claude Code e a conta tem o Fable;
sem isso, a sessão roda sem conselheiro e sem erro.

## Harnesses suportados

O K Speckit instalado pelo `k-speckit` é suportado no Claude Code 2.1.337 e no OpenCode 2.2.7, em macOS: a linha
mais recente de cada ensaio T1–T7 sobre a instalação real saiu `passou` nos dois em 2026-12-07, com data, versões,
modelo e evidência em [`toolkit/compatibility.md`](toolkit/compatibility.md). No OpenCode, os ensaios que dependem
de modelo rodaram com `openai/gpt-6.1-sol` (e o T5 também com `opencode/deepseek-v4.1-flash-free`). Linux e outras
versões dos harnesses ainda não foram ensaiados.

**Windows não é suportado:** o instalador depende de links simbólicos relativos e recusa outro sistema
operacional com uma mensagem, sem copiar nada.

## Pré-requisitos

Na máquina de quem usa o harness:

- **Node.js ≥ 22** e **pnpm ≥ 9** no `PATH`. Os hooks são Node puro (só módulos `node:*`). Sem Node, o `guard-shell`
  bloqueia todo comando de shell com uma mensagem, e os outros hooks apenas se desligam.
- **Claude Code** e/ou **OpenCode ≥ 2.0**.
- **`git` ≥ 2.36** (o `docs-check diff` usa `--diff-merges=remerge`), que o `scripts/docs-check/docs-check.mjs` usa para ligar docs ao código: é o portão de docs da
  tabela do `AGENTS.md`, usado pela `k-task` e pela `k-audit-docs` (a auditoria dos docs que ficaram para trás).
- **Playwright no projeto**, para os testes E2E e o Playwright MCP. O `k-speckit doctor` diz se ele e os
  navegadores faltam e qual comando os prepara, sem mexer nas dependências do projeto.
- **`gh`** (opcional): só o modo PR da `k-review` precisa dele.

## Instalação

O pacote mantém o identificador `@schussler/k-toolkit` para atualizar instalações existentes.
O CLI desta revisão é `k-speckit`. A versão 0.1.9 e automações anteriores usam o alias
`k-toolkit`. Para testar antes da publicação, rode `node scripts/install/k-toolkit.mjs`
no checkout em vez do comando global.

A distribuição usa o GitHub Packages. O pacote é privado inicialmente e exige autenticação no escopo
`@schussler`. O caminho mais curto é pedir o escopo de leitura de pacotes ao login do `gh` e reaproveitar o
token dele:

```sh
gh auth refresh -h github.com -s read:packages      # abre o navegador uma vez
pnpm config set --location=user @schussler:registry https://npm.pkg.github.com
pnpm config set --location=user //npm.pkg.github.com/:_authToken "$(gh auth token)"

pnpm add -g @schussler/k-toolkit
k-speckit init ~/projetos/novo             # cria a pasta, git init e o toolkit
```

Sem o `gh`, troque `"$(gh auth token)"` por um token classic com `read:packages`, mantido fora do repositório.
O `--location=user` grava a configuração do usuário; se o `pnpm` avisar que o diretório global de binários não
está no `PATH`, rode `pnpm setup` e reabra o shell.

O pacote é publicado automaticamente quando um merge chega à `main`. Isso não atualiza instalações globais já
existentes: use `pnpm update -g @schussler/k-toolkit` explicitamente.

Uso: `k-speckit <init [<destino>]|doctor|update|remove> [--target <dir>] [--harness claude,opencode,codex] [--with <ids>] [--yes] [--no-update]`.

| Comando | O que faz |
| --- | --- |
| `init` | Instala a biblioteca, o `toolkit/` de runtime, os adaptadores dos harnesses escolhidos, os MCPs, os hooks (no Claude Code) e o esqueleto `docs/` onde ele não existe. `--with` acrescenta uma stack do catálogo, que traz o agent revisor dela (`k-go`, com `k-go-test`; `k-react`, com `k-react-test`; `k-vue`; `k-postgres`, com `postgres-patterns` e `database-migrations`) e itens `opcional` (as skills `accessibility`, `contract-first`, `docker-patterns` e `deployment-patterns`, o par Paper `k-paper` com `k-paper-to-code`, e o agent `rag-pipeline-reviewer`). Com `--with k-paper`, o bloco gerenciado do `AGENTS.md` manda o trabalho visível ao Paper. Repetido, não muda nenhum byte. |
| `doctor` | Só lê. Relata, por harness, versões, links quebrados, conteúdo divergente do manifesto, Playwright, MCPs e seções esperadas do `AGENTS.md`; sai com ≠ 0 e diz qual é o problema. |
| `update` | Traz a versão nova do pacote e preserva o que foi editado no projeto, relatando cada arquivo editado. |
| `remove` | Apaga só o que o manifesto lista e ainda não foi editado; um link sai, o alvo dele fica. |

Sem `--yes`, todo comando que escreve mostra uma prévia e pergunta; responder "não" não escreve nada. Nada vai
para o home nem para a configuração global dos harnesses, e o manifesto com hash de cada artefato fica no
projeto. O contrato completo está em
[`k-toolkit-instalador.md`](docs/implemented/processo/k-toolkit-instalador.md).

**Ativação seletiva.** Diagnósticos e ajustes locais autorizados seguem direto com testes e revisão.
Use `k-task` para mudanças de contrato, migrações, segurança, impacto entre módulos, decisões em aberto
ou por pedido explícito. O bloco gerenciado do `AGENTS.md` traz os critérios. Em projetos antigos, confira
se há uma regra local fora do bloco exigindo a skill em toda mudança. O instalador preserva esse texto.

**De `/k0d3r-task` para `/k-task`:** a `k-task` é o processo de tarefa nos dois harnesses e substituiu a `/k0d3r-task`,
que saiu em 2026-12, sem shim, depois que os ensaios T1–T7 passaram nos dois harnesses.

## MCP: Context7 e Playwright

O [`.mcp.json`](.mcp.json) (Claude Code) e o [`.opencode/opencode.jsonc`](.opencode/opencode.jsonc) (OpenCode)
declaram o Context7 (`@upstash/context7-mcp`) e o Playwright MCP (`@playwright/mcp`, `--isolated --headless`, com
`browser_run_code_unsafe` negado), com versão fixada. Os dois são gerados de [`toolkit/mcp.json`](toolkit/mcp.json)
por `node scripts/render/render.mjs`: mude a fonte e rode o render, nunca edite os gerados. Na primeira sessão o
Claude Code **pede aprovação** para os servidores do projeto; aprove para que `k-docs-lookup` e
`docs-lookup` funcionem. O Context7 roda no **plano gratuito, sem chave de API**, que tem limite de requisições:
se o limite estourar, as consultas falham até a janela renovar.

## Variáveis de ambiente do toolset

| Variável | Para quê |
| --- | --- |
| `ECC_CONTEXT_WINDOW_TOKENS` | Tamanho da janela de contexto, em tokens, para o hook de compact. Defina num modelo de janela grande cujo id não traz o marcador `[1m]`; sem ela, o hook presume 200k e sugere `/compact` cedo demais. |
| `COMPACT_THRESHOLD`, `COMPACT_CONTEXT_THRESHOLD`, `COMPACT_CONTEXT_INTERVAL` | Ajustes finos do hook de compact (ver a skill `k-compact`). |

## Checklist da primeira sessão no projeto

- [ ] Rodar `k-speckit doctor` e resolver o que ele apontar.
- [ ] Fazer a primeira tarefa de código com a **`k-task`**: ela entrevista você, para uma vez para aprovar a
      spec e depois vai até a entrega. Na primeira tarefa, ela também propõe o **Projeto em um parágrafo**, a
      seção `## Stack`, as linhas da tabela **Portões de verificação** e o idioma em **Convenções** do
      `AGENTS.md`, e os itens do catálogo que ajudam na tarefa; nada é adotado sem a sua aprovação.
- [ ] Declarar as branches protegidas na seção `## Branches protegidas` do `AGENTS.md`; sem ela, o
      `guard-shell` protege só `main`. Os portões vêm da tabela do `AGENTS.md`, sem edição.
- [ ] Registrar as primeiras **Regras de arquitetura** no `AGENTS.md`, cada uma com o porquê e o doc que a
      detalha.
- [ ] Rodar `node scripts/docs-check/docs-check.mjs links` e `stale` para ver o estado dos docs; a
      **`k-audit-docs`** cuida dos desatualizados ou nunca conferidos.

## Mantendo o toolset

- **O catálogo é a fonte:** [`toolkit/catalog.json`](toolkit/catalog.json) diz o que cada item é, de onde veio,
  com ref e licença, e se é `padrao`, `stack`, `opcional` ou `candidato` (este sem conteúdo no pacote).
- **A retro propõe:** ao fim de uma sessão substantiva, a `k-retro` parte da fricção observada, consulta o
  catálogo primeiro e só então propõe candidatos das três fontes externas (Tech Leads Club, Matt Pocock, ECC),
  com licença e ref por item.
- **A pessoa decide:** nada é adotado nem sobrescrito sem confirmação. Um item `stack` ou `opcional` entra por
  `k-speckit init --with <id>`.
- **O hook avisa dos docs:** o `docs-staleness`, no início de cada sessão do Claude Code, imprime uma linha
  quando há docs com código alterado desde a última conferência ou nunca conferidos; o detalhe está em
  [`verificacao-de-docs.md`](docs/implemented/processo/verificacao-de-docs.md).

## Testes durante a edição em projetos consumidores

No monorepo pnpm, use o comando da tabela local. Um projeto com `vitest run` ou `jest` pode
selecionar fontes JS/TS em `src/`. No workspace com `pnpm -r --if-present test && pnpm test:scripts`,
o seletor reconhece uma pasta de pacote ou `functions/<pacote>`. Mudanças em vários pacotes,
configurações, scripts de raiz ou comandos personalizados preservam a suíte completa.

```sh
node scripts/gates/iterate.mjs --list -- pnpm test
node scripts/gates/iterate.mjs -- pnpm test
# Somente se a política local autorizar um commit intermediário por pacote e dependentes
node scripts/gates/iterate.mjs --commit -- pnpm test
```

A seleção por imports estáticos pode deixar de fora dependências dinâmicas. Se não encontrar
testes, rode o comando integral. Mantenha todos os demais portões e a suíte completa para
mudanças críticas ou compartilhadas, antes do PR, na entrega e no CI.

Na raiz Git, use o comando **Teste** da tabela local depois de `--`. Para consultar a seleção
sem rodar, acrescente `--list` antes de `--`.

```sh
node scripts/gates/iterate.mjs -- node --test
node scripts/gates/iterate.mjs -- go test ./...
node scripts/gates/iterate.mjs -- python3 -m pytest
```

O seletor considera arquivos novos, staged e edições desde HEAD. Para Node procura pares
`src/x.js` e `src/x.test.js` ou `tests/x.test.js` (também mjs e cjs). Para Python espelha
`src/x.py` em `tests/test_x.py`. Em Go usa o pacote com testes locais. Se qualquer mudança
não tiver par, houver remoção, renomeação ou o comando for diferente, roda o comando inteiro.

Esse recorte não percorre dependências. Para alterações compartilhadas, commits anteriores,
comandos compostos de shell ou suítes já rápidas, use diretamente o portão original.
Por padrão, execute todos os portões completos antes do commit. O mapa de `test:affected` deste repositório
não é instalado no consumidor.

## Desenvolvendo o toolkit

Neste repositório: `pnpm ci`, `pnpm exec playwright install --only-shell chromium` e os portões da tabela do
[`AGENTS.md`](AGENTS.md) (`pnpm test`, `pnpm run e2e`, `docs-check`, catálogo, render). O inventário do que é só do
Claude Code está em [`.claude/README.md`](.claude/README.md).
