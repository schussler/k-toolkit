---
codigo:
  - AGENTS.md
  - CLAUDE.md
  - toolkit/templates/AGENTS.md
  - toolkit/lifecycle/vias.md
  - toolkit/lifecycle/aprovacao.md
  - toolkit/lifecycle/papeis.md
  - toolkit/lifecycle/portoes.md
  - toolkit/lifecycle/entrega.md
  - .agents/skills/k-task/SKILL.md
  - .agents/skills/k-task/references/opencode.md
  - tests/lifecycle/k-task.test.mjs
  - .agents/skills/k-audit-docs/SKILL.md
  - .opencode/commands/k-task.md
  - toolkit/agents/test-author.md
  - toolkit/agents/acceptance-verifier.md
  - toolkit/mcp.json
  - scripts/render/render.mjs
  - scripts/render/plan.mjs
conferido-em: 2026-12-15
---

# K Toolkit 3/5 — `/k-task`, contrato do lifecycle e adaptadores Claude e OpenCode

> Spec 3 de 5 do K Toolkit. Decisões comuns em
> [`k-toolkit-biblioteca.md` › Decisões](../../implemented/processo/k-toolkit-biblioteca.md#decisões).

## Propósito

Um só contrato de tarefa, lido pelos dois harnesses: a skill `k-task` conduz as mesmas vias, a mesma parada de
aprovação, os mesmos papéis independentes e os mesmos portões no Claude Code e no OpenCode. Cada adaptador
traduz só o que diverge (formato de agent, permissão, MCP, hook).

Na revisão, a referência OpenCode da `k-task` chama os revisores disponíveis por `subagent`: `code-reviewer`,
`security-reviewer` nos gatilhos da regra de revisão, `silent-failure-hunter` nos caminhos de erro e revisores
de stack adotados. Ausência de um revisor é relatada por nome, sem dispensar os demais; revisão da sessão não
substitui revisão independente. Os 15 agents foram incorporados pela
[`k-toolkit-migracao.md`](k-toolkit-migracao.md); a referência não se limita mais aos dois papéis do lifecycle.

## Comportamento atual e evidências

- O processo vive em `.claude/commands/k0d3r-task.md` (222 linhas), com chamadas ao Agent tool do Claude, e nas
  regras `.claude/rules/common/*.md`, que só o Claude carrega sozinho.
- O acordo de trabalho, a stack e os portões estão no `CLAUDE.md`, que o OpenCode não lê como instrução do
  projeto (ele lê `AGENTS.md`).
- `test-author` e `acceptance-verifier` existem só como agents do Claude (`.claude/agents/*.md`, campo `tools:`).
- `.mcp.json` declara só o Context7 (`@upstash/context7-mcp@4.4.4`), e só o Claude o lê.
- `/audit-docs` é um comando do Claude (`.claude/commands/audit-docs.md`).

## Comportamento desejado

### Instruções comuns

- **`AGENTS.md`** passa a ser a instrução comum deste repositório: diretiva docs-first, projeto em um parágrafo,
  stack, portões, convenções, como trabalhar, workflow e decisões (o conteúdo atual do `CLAUDE.md`, sem o que é
  só do Claude). **`CLAUDE.md`** fica com `@AGENTS.md` e só as particularidades do Claude (hooks, conselheiro,
  invocação de agents).
- As regras de processo que valem para os dois harnesses saem de `.claude/rules/common/` para `toolkit/rules/`.
  Claude Code e OpenCode recebem automaticamente `security.md` e `verification.md`. As demais regras ficam
  disponíveis no disco e são lidas conforme a atividade. A `k-task` exige o lifecycle antes da classificação
  e as regras de cada fase antes da execução. Aprovação, papéis independentes e portões permanecem obrigatórios.
- **Este repositório deixa de ser um template copiado** e passa a ser a fonte do K Toolkit. O texto de
  placeholder que hoje está no `CLAUDE.md` vira `toolkit/templates/AGENTS.md`, instalado pela
  [spec 4](../../implemented/processo/k-toolkit-instalador.md) em projeto sem `AGENTS.md`. O `AGENTS.md` da raiz descreve **este**
  repositório (**Proposta (agente)**):
  - Projeto em um parágrafo: "K Toolkit: instala e mantém, em projetos existentes, um lifecycle docs-first de
    tarefa (spec, aprovação, testes por contexto limpo, portões, verificação independente) para Claude Code e
    OpenCode, a partir de uma biblioteca local de skills curadas. Partes: a biblioteca `.agents/skills/k-*`, o
    contrato `toolkit/`, os adaptadores por harness e o instalador `k-toolkit`. Fora do escopo: Windows, Codex
    nesta versão, publicação no npm."
  - Stack: Node.js ≥ 22 (ESM, só módulos `node:*` nos hooks), `node:test`, Playwright (E2E), Markdown.
  - Idioma: identificadores em inglês; comentários, docs e texto de interface em português do Brasil; itens de
    upstream mantêm o idioma de origem.

### `/k-task`

- `.agents/skills/k-task/SKILL.md` expõe a entrada (OBJETIVO, FLUXO DESEJADO, CRITÉRIOS DE ACEITE), a
  classificação em vias e a ordem das fases; os detalhes ficam em referências carregadas sob demanda
  (`references/vias.md`, `references/spec.md`, `references/construir.md`, `references/verificar.md`,
  `references/entrega.md`) e a tradução por harness em `references/claude.md` e `references/opencode.md`
  (como chamar um papel independente, como esperar por ele, o que o hook cobre).
- `toolkit/lifecycle/` guarda o contrato que as referências citam (vias, parada de aprovação, aprovação
  separada para graduar, portões, papéis), sem segunda cópia do fluxo.
- Preserva as vias sem spec, correção, ajuste pontual, editar spec/delta e spec nova; só as que pedem spec
  entrevistam e usam `test-author`. Aprovação explícita antes do código; graduação com aprovação separada;
  nenhum PR sem pedido.
- Troca a varredura do catálogo do ECC pela consulta a `toolkit/catalog.json`; fontes externas só quando há
  lacuna, como proposta.
- Lê stack, convenções e portões do `AGENTS.md`. Não recomenda modelo.
- Um harness que não consegue chamar um papel independente **declara bloqueio**; o autor da implementação nunca
  substitui `test-author` nem `acceptance-verifier`.
- O OpenCode recebe `.opencode/commands/k-task.md`, comando fino que só carrega a skill. O Claude invoca a skill
  pelo link `.claude/skills/k-task`.
- `/k0d3r-task` **continua** até `/k-task` passar em T1–T7 ([spec 4](../../implemented/processo/k-toolkit-instalador.md)); sai na
  [spec 5](k-toolkit-migracao.md).

### `/k-audit-docs`

`.claude/commands/audit-docs.md` vira `.agents/skills/k-audit-docs/`, com a mesma parada própria de aprovação
antes de corrigir; o subagente por doc é traduzido nas referências de harness como na `k-task`.

### Papéis e adaptadores

- `toolkit/agents/<papel>.md` é o contrato legível do papel: frontmatter neutro (`name`, `description`,
  `capacidades: { ler, editar, shell, web }`) e o corpo das instruções. **Sem campo de modelo.**
- `scripts/render/render.mjs` renderiza o contrato no formato nativo de cada harness:
  `.claude/agents/<papel>.md` (`tools:` derivado das capacidades) e `.opencode/agents/<papel>.md`
  (`mode: subagent`, permissões derivadas das capacidades). Um
  teste falha quando o arquivo versionado difere do renderizado (portão "Adaptadores").
- Nesta spec, só `test-author` e `acceptance-verifier` (os outros 13: [spec 5](k-toolkit-migracao.md)).

### MCP

- `toolkit/mcp.json` é a fonte única: pacote, versão exata, argumentos, Node mínimo e ferramentas negadas de
  Context7 e Playwright MCP. O render escreve `.mcp.json` (Claude), as chaves de MCP do
  `.opencode/opencode.jsonc` e a negação de `mcp__playwright__browser_run_code_unsafe` em
  `permissions.deny` do `.claude/settings.json` e o equivalente do OpenCode, no formato que o spike provou.
- Playwright MCP com versão exata (não `@latest`), `--isolated --headless`. Perfil persistente, `--extension`,
  CDP e estado autenticado nunca são padrão.
- A versão do Context7 é a que o T4 da spec 1 exercitou (a atual `4.4.4` ou a mais nova testada); nunca `@latest`.
- Versões observadas no rascunho em 2026-12-06 (revalidar no spike): `@playwright/mcp` `0.0.86` (Node ≥ 20),
  `@upstash/context7-mcp` `4.9.6` (Node ≥ 20.18.1); piso comum do toolkit: Node 22.
- O Context7 depende de rede e do plano gratuito (limite de requisições); `k-docs-lookup` relata indisponível
  como indisponível. Nenhuma configuração MCP vai ao home como fallback.

### Template de spec

A seção "Ferramentas do ECC para esta tarefa" do
[`feature-spec-template.md`](../../implemented/processo/feature-spec-template.md) vira "Ferramentas do catálogo
para esta tarefa": itens `opcional` ou `stack` de `toolkit/catalog.json` que ajudariam, como proposta, e
`candidato` ou fonte externa só como nota de lacuna para a `k-retro` (desde
[`k-toolkit-revisores-e-portoes.md`](k-toolkit-revisores-e-portoes.md); antes,
`candidato` também era proposto). Os docs de `implemented/` que citam `/audit-docs`
([`verificacao-de-docs.md`](../../implemented/processo/verificacao-de-docs.md)) e o processo da tarefa
([`tarefa-autonoma.md`](../../implemented/processo/tarefa-autonoma.md)) passam a citar `k-audit-docs` e
apontar para `k-task` como o contrato multi-harness.

## Privacidade e segurança

`browser_run_code_unsafe` negado nos dois harnesses. Nenhum segredo, cookie ou storage state versionado.

## Critérios de aceite

1. [C2] `.agents/skills/k-task/` existe com `SKILL.md` e referências; `.claude/skills/k-task` é link relativo para
   ela; `.opencode/commands/k-task.md` só carrega a skill. Não há segundo corpo do fluxo fora de
   `.agents/skills/k-task/` e `toolkit/lifecycle/` (a `.claude/commands/k0d3r-task.md` é a única exceção, até a
   fase 5c).
2. [C2] `.claude/agents/{test-author,acceptance-verifier}.md` e `.opencode/agents/{test-author,acceptance-verifier}.md`
   são iguais à saída do render a partir de `toolkit/agents/`; nenhum tem campo de modelo; o
   `acceptance-verifier` não tem capacidade de edição em nenhum dos dois.
3. [C2, C5] O render, rodado duas vezes, não muda nenhum byte; o teste de deriva falha quando um adaptador
   versionado é editado à mão.
4. `toolkit/mcp.json` tem versão exata para os dois MCPs; `.mcp.json` e `.opencode/opencode.jsonc` trazem
   Playwright com `--isolated` e `--headless`; os dois harnesses negam `browser_run_code_unsafe`.
5. `AGENTS.md` traz stack, portões e convenções; `CLAUDE.md` importa `@AGENTS.md` e não repete regra dele;
   `toolkit/templates/AGENTS.md` guarda os placeholders para projetos novos.
6. `k-task` não recomenda modelo nem cita arquivo de roteamento; cita `toolkit/catalog.json` em vez do catálogo
   do ECC; o template de spec tem "Ferramentas do catálogo para esta tarefa".
7. [C7] (até a fase 5c) `/k0d3r-task` segue funcionando (presente, sem referência quebrada); todos os portões
   saem com 0.
8. O contrato (`toolkit/lifecycle/` e as referências da `k-task`) diz: sem aprovação explícita, nenhum código;
   com aprovação, teste vermelho do `test-author` antes da implementação, portões verdes antes da entrega e
   `acceptance-verifier` independente; resultado relatado por harness como `passou`, `falhou` ou `não testado`.
   Conferido em ensaio real pelos T2, T3 e T5 da [spec 4](../../implemented/processo/k-toolkit-instalador.md).
9. O contrato diz que nenhum fluxo abre PR ou gradua spec sem pedido explícito, e que aprovar a spec não gradua.
10. O contrato de entrega exige resolver cada doc do `docs-check diff`, procurar docs afetados que o script não
    alcança, `diff` e `links` com 0, e uma linha por doc ("atualizado" ou "conferido, sem mudança"); `stale` e
    `k-audit-docs` seguem disponíveis fora da tarefa.

## Notas de implementação

### Desvios técnicos decididos antes dos testes da 3a

- **`.opencode/commands/k-task.md` entra na 3a**: o critério 1, que é da 3a, exige o arquivo.
- **Como o Claude carrega as regras** (provado em 2026-12-06): o `CLAUDE.md` importa `@AGENTS.md` e uma linha
  `@toolkit/rules/<regra>.md` por regra inicial; nada de link em `.claude/rules/`. Prova: num projeto descartável,
  `claude -p` sem ferramentas citou a palavra-canário de uma regra importada pelo `CLAUDE.md` e a de outra
  importada de dentro do `AGENTS.md`; com os imports removidos, respondeu que não havia nenhuma. O `AGENTS.md`
  não importa regra (o OpenCode não processa `@`); o OpenCode recebe as regras pelo `instructions` (3b).
- **Regras que vão para `toolkit/rules/`**: `code-review`, `coding-style`, `development-workflow`,
  `docs-writing`, `feature-lifecycle`, `git-workflow`, `patterns`, `security`, `testing` e `verification`. Ficam
  em `.claude/rules/common/`, por serem só do Claude: `agents` (ferramenta Agent e subagentes), `hooks` (hooks e
  ferramentas de tarefa) e `performance` (modelo e esforço do Claude Code). As regras movidas trocam "o
  `CLAUDE.md`" por "o `AGENTS.md`" onde falam de stack, portões e acordo de trabalho.
- **Referências da `k-task` e da `k-audit-docs` ao contrato** citam `toolkit/lifecycle/<arquivo>.md` como
  caminho em texto, não como link: o portão Catálogo recusa link que sai da skill. Texto de um harness só
  (`CLAUDE.md`, `.claude/`, ferramenta Agent/Task) fica em `references/claude.md` e `references/opencode.md`.
- **Catálogo**: `k-task` e `k-audit-docs` entram como `padrao`, com origem local (`k0d3r-template`,
  `nomeOriginal` `k0d3r-task` e `audit-docs`) e link `.claude/skills/k-*`. `.claude/commands/audit-docs.md` sai
  (a skill a substitui no Claude pelo link); `.claude/commands/k0d3r-task.md` fica até a 5c.
- **Quem lia o `CLAUDE.md` passa a ler o `AGENTS.md`**: o `## Stack` do `scripts/ecc-sync/report.mjs`, a tabela
  de portões nos testes, e as varreduras de termos removidos e de nomes antigos passam a incluir `AGENTS.md` e
  `toolkit/`. O manifest do ECC aponta as regras movidas para `toolkit/rules/` e a `audit-docs` para
  `.agents/skills/k-audit-docs`.

### Desvios técnicos da implementação da 3a

- **Contrato em cinco arquivos**: `toolkit/lifecycle/{vias,aprovacao,papeis,portoes,entrega}.md`, curtos e
  normativos; as referências da `k-task` dizem como executar e citam esses caminhos.
- **"Em primeiro plano" por harness**: no Claude, o papel é chamado sem segundo plano; no OpenCode, a ferramenta
  de subagente sempre roda em segundo plano (documentação consultada no Context7), e a tradução é não escrever
  código da fatia antes da mensagem de volta do subagente, sem laço de `sleep`. A regra neutra do contrato é
  "nenhum código da fatia antes de o papel devolver". Não conferido no OpenCode 2.2.7 instalado: fica para o T2 e
  o T5 da [spec 4](../../implemented/processo/k-toolkit-instalador.md).
- **Sem imitação de papel**: a `k-task` não porta o caminho da `/k0d3r-task` de chamar um `general-purpose`
  mandado seguir o arquivo do papel; papel indisponível pelo nome é bloqueio declarado, porque a imitação não tem
  as restrições de ferramenta do papel.
- **Revisores no OpenCode**: nesta versão só os dois papéis existem como subagentes do OpenCode; a entrega diz
  que as revisões de qualidade, segurança e erros engolidos não aconteceram ali. A fatia 5a da
  [spec 5](k-toolkit-migracao.md) gera os 13 agents restantes também para o OpenCode.
- **Risco registrado**: no macOS (sistema de arquivos sem diferença de caixa), o Claude Code carregou
  `references/claude.md` de uma skill como se fosse um `CLAUDE.md` aninhado ao ler arquivos daquela pasta. O
  conteúdo é o do próprio Claude, então o efeito é de contexto, não de comportamento errado; o nome fica porque o
  portão Catálogo o exige.

### Desvios técnicos decididos antes dos testes da 3b

- **Versões dos MCPs**: Context7 `@upstash/context7-mcp@4.9.6` e Playwright MCP `@playwright/mcp@0.0.86`, as que
  os ensaios T4 e T7 da spec 1 exercitaram (`VERSIONS` em `tests/multiharness/spike/setup.mjs`); Node mínimo 22.
  O `.mcp.json` atual (Context7 `4.4.4`) passa a ser gerado.
- **Regras no OpenCode** (provado em 2026-12-06): `.opencode/opencode.jsonc` listava em `instructions` as dez
  regras de `toolkit/rules/` no ensaio inicial, com caminho relativo à raiz do projeto. Prova: num projeto descartável,
  `opencode run` sem ferramentas citou as palavras-canário de duas regras listadas assim; sem a lista, nenhuma.
- **Formato do OpenCode**: o do spike, que o OpenCode 2.2.7 aceitou: `mcp.<nome> = { type: "local", command:
  ["pnpm", "dlx", "<pacote>@<versão>", ...args] }` e o mapa `permission` com `playwright_browser_run_code_unsafe:
  "deny"` e `external_directory: "deny"`. No agent, frontmatter `description`, `mode: subagent` e `permission`
  com `edit`, `bash` e `webfetch` em `allow` ou `deny`. Desde 2026-12-07 vale a política da seção Decisões:
  a ferramenta perigosa pede aprovação e o diretório externo é liberado.
- **Capacidades → ferramentas**: no Claude, `ler` → `Read, Grep, Glob`; `editar` → `Write, Edit`; `shell` →
  `Bash`; `web` → `WebFetch, WebSearch`, nessa ordem. No OpenCode, `editar` → `edit`, `shell` → `bash`, `web` →
  `webfetch` (`ler` é sempre permitido).
- **O que o render escreve**: `.claude/agents/<papel>.md` e `.opencode/agents/<papel>.md` dos papéis de
  `toolkit/agents/`, `.mcp.json`, `.opencode/opencode.jsonc` (inteiro: `$schema`, `instructions`, `mcp`,
  `permission`) e, no `.claude/settings.json`, só a chave `permissions.deny`, preservando o resto do arquivo.
  `node scripts/render/render.mjs` escreve; `node scripts/render/render.mjs --check` não escreve e sai com ≠ 0
  listando cada arquivo que difere: é o comando do portão "Adaptadores" (na iteração), que entra na tabela do
  `AGENTS.md`.

### Desvios técnicos da implementação da 3b

- **Formato de `toolkit/mcp.json`**: `servers.<nome>` com `package`, `version` (exata, `x.y.z`), `args` e `deny`
  (ferramentas negadas, sem prefixo), mais `node` (versão mínima). O render recusa versão que não é exata.
- **Contrato dos papéis**: frontmatter só com `name`, `description` e `capacidades` (mapa de booleanos); o render
  recusa campo a mais (um `model:` inclusive), capacidade desconhecida e valor não booleano, sem escrever nada.
  A `description` passou a dizer "Usado pela k-task" em vez de "/k0d3r-task". A [spec 5](k-toolkit-migracao.md)
  acrescenta o campo opcional `mcp` (servidores de `toolkit/mcp.json`, separados por vírgula), que no Claude vira
  `mcp__<servidor>__*` nas `tools` e no OpenCode não muda o adaptador.
- **`permissions.deny` é somado, não substituído**: o render acrescenta as negações do toolkit que faltam e
  mantém as que a pessoa pôs. Tirar uma negação que o toolkit deixou de pedir fica para o instalador (spec 4),
  que sabe pelo manifesto o que é dele. Rejeitado: reescrever a lista, que apagaria negações da pessoa.
- **`instructions` do OpenCode em ordem alfabética** das regras iniciais, para a saída não depender da
  ordem do `readdir`. Os gerados levam um comentário `gerado por scripts/render/render.mjs` (no frontmatter dos
  agents e na primeira linha do `.jsonc`); o `.mcp.json` não, porque JSON não tem comentário.
- **Saída do render**: 0 sem deriva; 1 com deriva (`--check`), listando cada arquivo e o motivo; 2 com fonte
  inválida ou erro de disco, com a mensagem e sem stack trace. Na escrita, cada arquivo vai por temporário e
  rename; se um falha, a mensagem diz o que já tinha sido escrito. Testes dos casos de borda em
  `tests/adapters/render-bordas.test.mjs`, escritos depois do código e provados por mutação.
- **Sem `toolkit/adapters/`**: a tradução por harness (capacidades → `tools:` e permissões, formato do
  frontmatter, formato do MCP) fica dentro de `scripts/render/render.mjs`. São duas tabelas e duas funções
  pequenas; uma pasta por harness separaria o que só tem sentido junto. Rejeitado: `toolkit/adapters/<harness>/`
  como o rascunho dizia.

#### Correções da revisão da spec 3 (2026-12-07)

- **`toolkit/mcp.json` estrito**: chave fora de `node`/`servers` no topo ou de `package`/`version`/`args`/`deny`
  num servidor é recusada (um `argz` apagaria `--isolated --headless` em silêncio); `node` tem de ser versão;
  item de `deny` com prefixo `mcp__` é recusado.
- **Órfão**: agent em `.claude/agents/` ou `.opencode/agents/` com a linha `# gerado por
  scripts/render/render.mjs` e sem papel em `toolkit/agents/` é deriva no `--check` e é removido pelo render.
  Agent sem a linha (feito à mão) nunca é tocado. `toolkit/agents/` sem papel e `toolkit/rules/` sem regra são
  recusados.
- **Contrato**: chave repetida, aspas simples sem fechar e comentário no fim de valor sem aspas são recusados.
  A `description` sai sempre entre aspas duplas nos adaptadores, para nenhum indicador do YAML mudar o sentido.
- **`settings.json`**: `permissions` que não é objeto é recusado, sem escrever.
- **`guard-shell`**: caminho de portão entre aspas (`node "scripts/render/render.mjs" --check | tail`) também é
  barrado; texto entre aspas com espaço continua fora da busca.
- **`report.mjs`**: a opção vira `--stack-file` (o `--claude-md` segue como sinônimo) e arquivo de stack ausente
  é erro com o caminho, não "Stack vazia" com o catálogo inteiro.
- **`web` no OpenCode** passa a negar `webfetch` **e** `websearch`: as duas são ações de permissão do OpenCode
  (documentação do OpenCode via Context7, 2026-12-07), e no Claude `web` já cobria `WebFetch` e `WebSearch`.
- **Risco anotado para a spec 4**: o render escreve o formato V1 do OpenCode (`permission`, `bash`), o que o
  2.2.7 aceitou no spike; a documentação atual descreve o V2 (`permissions` em regras, `shell`, `subagent`) e
  uma migração do V1. A linha de comentário no frontmatter dos agents também não foi vista num harness: os T1 e
  T2 da spec 4 rodam sobre estes adaptadores e confirmam as duas coisas.

## Estratégia de testes e verificação

`tests/adapters/render.test.mjs` (render determinístico, deriva, capacidades → `tools`/permissões, ausência de
modelo), `tests/lifecycle/k-task.test.mjs` (estrutura da skill, referências existentes, nenhum caminho de
harness no `SKILL.md`). Invocação real e papéis independentes: T1, T2 e T5 da [spec 4](../../implemented/processo/k-toolkit-instalador.md).

## Decisões

- **Carga seletiva.** O plano compartilha a lista inicial entre instalador e render. Mantemos segurança
  e verificação desde o início. No ensaio sem hooks com apenas segurança, o Claude tentou usar pipes
  nos portões em quatro de quatro execuções. Adiamos as outras oito regras para reduzir o contexto. A política de entrada e as fases da skill orientam a leitura explícita.
  Os ensaios de importação abaixo registram o desenho anterior.

- A entrada é seletiva. A sessão resolve trabalho local autorizado com testes e revisão própria.
  Pedido expresso, ambiguidade, contrato, segurança, migração ou impacto entre módulos acionam
  a `k-task` completa. O bloco gerenciado distribui a política também a projetos existentes.
  As vias e garantias dentro da skill permanecem iguais. O benchmark de carrinho e verificação
  teve acerto igual com custo adicional de leitura, por isso evitamos carregar o fluxo por padrão.
  Não introduzimos níveis paralelos nem um classificador executável.

- **`AGENTS.md` como instrução comum e `CLAUDE.md` mínimo** (aprovado no rascunho, 2026-12-06).
- **Contrato do papel neutro, render por harness, sem modelo** (rascunho e decisão da pessoa de 2026-12-06 sobre
  modelo). Rejeitado: copiar o frontmatter do Claude para o OpenCode.
- **Repositório vira fonte do toolkit, placeholders vão para `toolkit/templates/`** (proposta do agente): o
  `AGENTS.md` da raiz descreve o próprio toolkit e o template continua instalável.
- **Regras em `toolkit/rules/`** (proposta do agente): o OpenCode não lê `.claude/rules/`.
- **`e2e-runner` e `a11y-architect` não viram agents agora** (rascunho, decisão B): papel novo exige trabalho
  distinto, contexto limpo que muda o resultado e equivalente verificável nos dois harnesses.
- **Ferramenta perigosa pede aprovação no OpenCode; diretório externo liberado** (decisão da pessoa,
  2026-12-07): `playwright_browser_run_code_unsafe: "ask"` e `external_directory: "allow"` no
  `.opencode/opencode.jsonc` gerado. O `deny` global de diretório externo barrava sondas e ensaios em diretório
  descartável, que é onde a política de privacidade manda executá-los. No Claude Code a ferramenta continua em
  `permissions.deny`, o mecanismo daquele harness. Rejeitadas: negar a ferramenta nos dois e manter o bloqueio
  de diretório externo.

## Fora de escopo / questões em aberto

Hooks equivalentes no OpenCode (plugins): fora; no OpenCode os portões valem pelas instruções e pelos scripts,
sem guarda de shell, e o `compatibility.md` registra essa limitação.
