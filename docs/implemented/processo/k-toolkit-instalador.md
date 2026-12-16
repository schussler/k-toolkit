---
codigo:
  - scripts/render/plan.mjs
  - package.json
  - scripts/install/k-toolkit.mjs
  - scripts/install/sync.mjs
  - scripts/install/doctor.mjs
  - scripts/install/payload.mjs
  - scripts/install/artifacts.mjs
  - scripts/install/config.mjs
  - scripts/install/state.mjs
  - scripts/install/fsutil.mjs
  - scripts/install/diff.mjs
  - scripts/install/jsonc-edit.mjs
conferido-em: 2026-12-16
---

# K Toolkit 4/5 — instalador `k-toolkit` (init, doctor, update, remove) e ensaios T1–T7

O comando principal passou a ser `k-speckit`. `k-toolkit` segue como alias para manter as
instalações anteriores, os marcadores de bloco e o pacote `@schussler/k-toolkit` compatíveis.
As referências históricas ao comando antigo continuam executáveis.


> Spec 4 de 5 do K Toolkit. Decisões comuns em
> [`k-toolkit-biblioteca.md` › Decisões](k-toolkit-biblioteca.md#decisões).


## Propósito

Levar o K Toolkit a um projeto existente e mantê-lo ali sem atropelar o que é do projeto: prévia antes de
escrever, idempotência, edição local preservada, e `remove` apagando só o que o instalador comprova ter
instalado. Depois, repetir T1–T7 sobre um projeto instalado de verdade e só então registrar suporte.

## Comportamento atual e evidências

- Não há instalador: hoje o template é copiado à mão (`README.md`, "Como iniciar um projeto").
- O nome `k-toolkit` está livre no npm (`npm view k-toolkit` → 404, 2026-12-06); publicar fica fora desta
  entrega (decisão da pessoa, 2026-12-06).

## Comportamento desejado

### Forma de execução

- CLI Node/ESM em `scripts/install/k-toolkit.mjs`, `bin` do `package.json` (`"private": true`). Roda por
  `node <caminho>/scripts/install/k-toolkit.mjs <comando>` ou pelo `k-toolkit` instalado globalmente com
  `pnpm add -g ./k-toolkit-<versão>.tgz` (ou `pnpm add -g .` no clone); nada gerenciado vai ao home. O alvo é o
  destino posicional do `init` ou `--target <dir>` (padrão: diretório atual).
- Comandos: `init [<destino>] [--harness claude,opencode,codex] [--with k-go,…] [--yes] [--no-update]`,
  `doctor`, `update [--yes]`, `remove [--yes]`. No `init`, destino inexistente é criado com os pais e ganha
  `git init`; destino existente não ganha repositório.
- Antes da prévia, o `init` confere o checkout do toolkit (`git fetch`, comparação com o upstream) e, com
  "sim", faz `pull --ff-only` + `pnpm install --frozen-lockfile` quando o lock muda, reexecutando o comando.
  `--yes`, `--no-update` e entrada não interativa pulam a checagem com aviso; falha de rede ou de pull não
  bloqueia a instalação. Sem `--yes`, todo comando que escreve mostra a **prévia** (caminhos, dependências, MCPs com
  versão, requisitos e permissões, conflitos) e pergunta; responder "não" ou fechar a entrada não escreve nada.
- macOS e Linux. Em outro SO, ou num sistema de arquivos sem symlink, falha com mensagem explícita, sem cópia.
- O payload vem do próprio pacote e é o mínimo para `/k-task` rodar no alvo:
  - os itens `padrao` (e os `stack` e `opcional` escolhidos) do `toolkit/catalog.json`, com os agents `stack`
    da stack escolhida ([`k-toolkit-agents-por-stack.md`](k-toolkit-agents-por-stack.md));
  - o `toolkit/` de runtime (lifecycle, agents, rules, templates, mcp.json, catalog.json);
  - os scripts dos portões (`scripts/docs-check/` e, desde [`k-toolkit-portoes-rapidos.md`](k-toolkit-portoes-rapidos.md), `scripts/gates/`; `scripts/catalog/` fica
    fora, ver **Payload**);
  - os adaptadores renderizados dos harnesses escolhidos, só dos agents instalados;
  - no Claude, os hooks (`scripts/hooks/guard-shell.mjs`, o hook de docs desatualizados e `suggest-compact.cjs`)
    e o registro deles no `.claude/settings.json`;
  - o esqueleto `docs/` (os `README.md` das três pastas de estado e das três áreas, `docs/README.md`,
    `feature-spec-template.md`, `docs/planned/backlog.md`), criado só onde não existe: o que já existe no alvo
    é do projeto.
- `"advisorModel": "fable"` entra no `.claude/settings.json` do alvo como chave gerenciada (decisão da pessoa,
  2026-12-06): o conselheiro liga quando a sessão é Claude e tem o Fable; sem o Fable, a sessão roda sem ele e
  sem erro. Nenhum script decide nada pela chave.

### Posse: o que o instalador comprova gerenciar

`toolkit/manifest.json` no projeto-alvo registra cada artefato gerenciado com a versão de origem e um tipo:

| Tipo | Exemplos | Prova de posse |
| --- | --- | --- |
| `arquivo` | `.agents/skills/k-*/**`, `toolkit/**`, `.claude/agents/*.md`, `.opencode/agents/*.md`, `scripts/docs-check/*`, `scripts/gates/*` | `sha256` do conteúdo instalado |
| `link` | `.claude/skills/k-*` | alvo relativo registrado e `readlink` igual |
| `chave` | `mcpServers.context7` e `.playwright` no `.mcp.json`; entradas de `permissions.deny`, hooks e `advisorModel` no `.claude/settings.json`; servidores MCP, permissões e `instructions` no `.opencode/opencode.jsonc` | caminho da chave + `sha256` do valor canônico (JSON normalizado) |
| `bloco` | `AGENTS.md`, `CLAUDE.md` | trecho entre `<!-- k-toolkit:begin -->` e `<!-- k-toolkit:end -->` + `sha256` do trecho |

- `AGENTS.md` e `CLAUDE.md` são do projeto. Ausentes, o `init` cria a partir de `toolkit/templates/` e só o
  bloco é gerenciado. Presentes, o `init` mostra o bloco que acrescentaria e só escreve com a resolução da pessoa.
- Arquivos JSONC são editados preservando comentários e formatação (**Proposta (agente)**: dependência
  `jsonc-parser`, da Microsoft, MIT, versão exata). JSONC inválido no alvo: o comando para e diz o arquivo e a
  posição, sem reescrever.

### Atualização, falha parcial e remoção (as escotilhas vêm primeiro)

- **update:** para cada artefato do manifesto, hash atual igual ao registrado → atualiza; diferente → **edição
  local**: não sobrescreve, mostra a diferença e pede decisão por item (`manter`, `substituir`, `pular`); ausente
  → relata e oferece reinstalar. Artefato novo da versão nova entra como no `init`.
- **Falha parcial:** cada arquivo é escrito num temporário no mesmo diretório e renomeado no fim; o manifesto só
  registra o que foi confirmado, e é ele mesmo gravado por último, atomicamente. Rodar de novo retoma sem
  duplicar e sem registrar como gerenciado um arquivo que já existia antes e não foi escrito pelo instalador.
- **remove:** apaga só artefatos do manifesto cujo hash (ou alvo de link, ou valor de chave, ou bloco) ainda
  confere; editado → mantém e relata; link → apaga o link, nunca o alvo; chave → remove só a chave; bloco →
  remove só o bloco (e o arquivo só se ele foi criado pelo instalador e ficou vazio). Arquivo fora do manifesto
  nunca é apagado. Ao fim, remove o manifesto se nada gerenciado sobrou.
- **Idempotência:** `init` seguido de `init` (ou `update` sem versão nova) não muda nenhum byte e não duplica
  entrada em vetor (`permissions.deny`, `instructions`, hooks).

### doctor

Só lê. Relata, por harness: versão do CLI (OpenCode ≥ 2.0, schema V2), Node ≥ 22, link quebrado ou alvo
ausente, conteúdo divergente do manifesto, Playwright e navegadores instalados no projeto (com o comando de
preparação quando faltam, sem mexer nas dependências do projeto), MCP declarado e com versão exata, ferramenta
perigosa negada, seções esperadas no `AGENTS.md` (stack, portões). Distingue "MCP não inicia" de "suíte E2E
falha". Sai com ≠ 0 quando há problema e diz qual. Estado por harness: `supported` (todos os essenciais),
`limited` (explica o que falta; não anuncia suporte) ou `blocked`.

### Ensaios T1–T7 sobre a instalação real

Os mesmos ensaios da [spec 1](../../implemented/processo/k-toolkit-spike.md), agora num projeto descartável instalado pelo tarball do
`pnpm pack`, com `/k-task` real, e T6 (prévia, idempotência, update preservando edição, remove sem apagar alvo de
link). As linhas entram em `toolkit/compatibility.md` sem a marca `spike`; o README anuncia suporte só para o
harness com todas as linhas `passou`.

**Proposta (agente), vinda da revisão da spec 1 (2026-12-06).** O executor do spike já invalida o ensaio
quando o harness não sai limpo, emite veredito e exit code, roda o portão do T3 no próprio projeto e confere o
T5 por `git status`. Ainda decidem por regex sobre a prosa do modelo o T2 (veredito por critério, linhas
`CANARIO-VISTO`) e o T4 (recusa de `browser_run_code_unsafe`, id do Context7). Antes das linhas sem `spike`,
esses observáveis passam a ler o registro estruturado das chamadas de ferramenta (`claude -p --output-format
stream-json --verbose`; `opencode run --format json`), e o OpenCode roda sem a configuração global do usuário
(`XDG_CONFIG_HOME` temporário, `OPENCODE_DISABLE_CLAUDE_CODE=1`), para o MCP global e as skills do home não
entrarem no ensaio.

## Privacidade e segurança

O instalador não lê `.env` nem arquivo fora de `--target` e do próprio pacote; caminhos do manifesto são
validados como relativos e dentro do alvo (sem `..`, sem absoluto) antes de qualquer escrita ou remoção.

**Risco que fica (registrado na revisão da 4a, 2026-12-07).** O manifesto é versionado no alvo e pode chegar
adulterado por um PR. Depois das correções da revisão, ele só alcança as pastas e os arquivos que o próprio
instalador escreve, nunca `.git/`. Mesmo assim, um manifesto adulterado ainda faz o `remove` e o `update`
tirarem dessas pastas um arquivo ou uma chave cujo conteúdo o atacante conhece; a prévia lista o que sai, e
`--yes` a dispensa. O `doctor` lê a pasta de navegadores do Playwright no home (só listagem), além do alvo.

## Critérios de aceite

1. [C1] Num projeto descartável, `init`, `doctor`, `update` e `remove` rodam e saem com 0; `init` repetido não
   muda nenhum byte; cancelar a prévia não escreve nada.
2. [C1] Um arquivo gerenciado editado no alvo sobrevive a `update` e a `remove`, que o relatam como editado; uma
   chave gerenciada editada idem; um arquivo do projeto que o manifesto não lista nunca é apagado; `remove`
   apaga o link e mantém o alvo.
3. [C1] Uma falha simulada no meio do `init` deixa o manifesto só com o confirmado, e o `init` seguinte termina
   sem duplicar.
4. [C1] `AGENTS.md`, `CLAUDE.md`, `.mcp.json`, `.claude/settings.json` e `.opencode/opencode.jsonc`
   preexistentes mantêm o conteúdo do projeto (inclusive comentários do JSONC) depois de `init` e de `remove`.
5. Nada é escrito fora de `--target`: um teste compara o home de mentira (variável `HOME` apontando para um
   diretório temporário) antes e depois de cada comando; caminho de manifesto com `..` ou absoluto é recusado.
6. `doctor` sai com ≠ 0 e nomeia o problema para: link quebrado, conteúdo divergente, MCP sem versão exata,
   Node < 22, OpenCode < 2.0.
7. [C3] `toolkit/compatibility.md` tem T1–T7 sem marca `spike` para Claude Code e OpenCode, com data, SO,
   versões e resultado; o README anuncia suporte só para harness cuja linha sem `spike` mais recente de cada
   ensaio é `passou`. (Redação de 2026-12-07; antes, "com todas as linhas `passou`": ver Decisões.)
8. [C2] Nas linhas T1 e T2: os dois harnesses descobrem `/k-task` e carregam um arquivo de referência;
   `test-author` e `acceptance-verifier` rodam com contexto limpo (canário ausente nos filhos).
9. [C5] `pnpm test` cobre o instalador e os adaptadores e sai com 0.
10. Num projeto recém-instalado, `node scripts/docs-check/docs-check.mjs links` sai com 0 e `/k-task` acha o
    template de spec, o backlog e as pastas de estado que cita.

## Notas de implementação

### Desvios técnicos decididos antes dos testes da 4a

Decisões do agente sobre o que a spec deixava aberto, dentro do escopo aprovado; a entrega as relata.

- **Sondas de 2026-12-07 (antes dos testes).** Os adaptadores da spec 3 carregam nos dois harnesses: no OpenCode
  2.2.7, `opencode debug agents` (config isolada em `XDG_*` temporário) lista `test-author` e
  `acceptance-verifier` com descrição, corpo e as permissões traduzidas (`edit`, `shell`, `webfetch`,
  `websearch`, a permissão do Playwright e `external_directory`); no Claude Code, `claude -p --setting-sources
  project,local` lista os dois. Controle: com o frontmatter de `test-author` quebrado, ele some nos dois. O
  OpenCode 2.2.7 converte o formato V1 que o render escreve (`permission`, `bash`) para o V2 (`permissions`,
  `shell`); o instalador escreve o mesmo V1.
- **Uma fonte para render e instalador.** A leitura de `toolkit/agents/`, `toolkit/mcp.json` e `toolkit/rules/`
  sai de `scripts/render/render.mjs` para `scripts/render/plan.mjs` (raiz como parâmetro, sem efeito ao
  importar); o render e o instalador montam o que escrevem a partir dela. O render continua escrevendo os
  arquivos inteiros neste repositório; o instalador escreve no alvo por chave, por entrada e por bloco. O
  marcador dos agents gerados passa a ser `# gerado pelo K Toolkit a partir de toolkit/; não edite à mão`,
  verdadeiro nos dois lugares. `scripts/render/` não vai para o alvo: lá, quem regenera é o `update`.
- **Interface.** `node scripts/install/k-toolkit.mjs <init|doctor|update|remove> [--target <dir>]
  [--harness claude,opencode,codex] [--with <id>,…] [--yes]`; `--target` padrão é o diretório atual,
  `--harness` padrão é Claude + OpenCode, `--with` aceita ids de skill `stack` ou `opcional` do `toolkit/catalog.json` (o `opcional` desde
  [`k-toolkit-revisores-e-portoes.md`](../../implemented/processo/k-toolkit-revisores-e-portoes.md)) e de agent
  `opcional` ([`k-toolkit-agents-por-stack.md`](k-toolkit-agents-por-stack.md)); id desconhecido ou item de outro tipo ou estado sai com 2 e diz qual. Agent `stack` pedido
  direto sai com 2 e diz qual `--with` o traz (`--with go-reviewer` → `--with k-go`). O `package.json` ganha `bin`
  (`k-toolkit`) e `files` (só o payload e o instalador).
- **Saída.** 0 feito (inclusive "nada a fazer" e itens editados mantidos); 1 o `doctor` achou problema; 2
  recusa (argumento inválido, SO sem suporte, sistema de arquivos sem symlink, JSONC inválido, caminho fora do
  alvo, falha de escrita) com a mensagem e sem stack trace; 3 cancelado na prévia, nada escrito.
- **Prévia sem TTY.** O comando imprime a prévia na saída padrão e lê uma linha da entrada: `s`, `sim`, `y` ou
  `yes` (sem diferença de caixa) confirma; qualquer outra coisa ou fim da entrada cancela. Sem nada a fazer, não
  pergunta. Decisão por item editado (`update`): uma linha por item, `manter` (o arquivo fica como está e sai do
  manifesto: passa a ser do projeto), `substituir` (escreve a versão nova) ou `pular` (nada agora; pergunta de
  novo no próximo `update`). Fim da entrada e `--yes` valem `pular`: **`--yes` nunca substitui edição local**.
  Artefato gerenciado ausente: o `update` o reinstala (com `--yes` ou com a confirmação da prévia). Artefato que
  saiu do pacote: removido se o hash confere, mantido e relatado se não. Exceção (revisão da spec 5,
  2026-12-07): um arquivo que saiu do pacote e que uma entrada de configuração mantida por edição ainda cita
  (o script de um hook renomeado) fica e é relatado pelo nome, para a entrada não apontar para um arquivo
  apagado (`scripts/install/sync.mjs#keepCalled`, `tests/install/hook-renomeado.test.mjs`). O `remove` não tem
  essa exceção: ele apaga o script e mantém a entrada editada, como antes.
- **Arquivo preexistente.** Caminho que o `init` escreveria e que já existe no alvo sem estar no manifesto é
  conflito: a prévia o lista, o `init` não o escreve nem o registra, e relata. Exceção: o diário da falha
  parcial (abaixo). `AGENTS.md` e `CLAUDE.md` presentes recebem o bloco no fim, e a confirmação da prévia é a
  resolução da pessoa.
- **Manifesto `toolkit/manifest.json`.** `{ "versao": 1, "pacote": { "nome", "versao" }, "harness": [...],
  "stack": [...], "itens": [...], "diretoriosCriados": [...] }`. Item: `{ "tipo": "arquivo", "caminho",
  "sha256" }`; `{ "tipo": "link", "caminho", "alvo" }`; `{ "tipo": "chave", "arquivo", "chave": [caminho],
  "sha256" }` (valor de uma chave de objeto) ou, com `"entrada": <valor>`, um elemento de lista
  (`permissions.deny`, `instructions`, os hooks), com `sha256` do valor canônico; `{ "tipo": "bloco",
  "arquivo", "sha256" }`. Arquivo de configuração e `AGENTS.md`/`CLAUDE.md` criados pelo instalador levam
  `"criouArquivo": true`: o `remove` apaga o arquivo só se ele ficou vazio (`{}` sem chaves, ou só espaços).
  JSON canônico: chaves ordenadas, sem espaço. Diretórios que o instalador criou vão em `diretoriosCriados` e
  saem no `remove`, do mais fundo ao mais raso, só se vazios.
- **Falha parcial.** Cada escrita vai por temporário no mesmo diretório e rename. Antes do manifesto, o
  instalador mantém o diário `toolkit/manifest.pending.json` com cada artefato confirmado; o `init` seguinte
  adota um caminho existente só se o diário o registra com o mesmo hash, e trata o resto como conflito. No
  fim, grava o manifesto (temporário e rename) e apaga o diário. Para o teste, `K_TOOLKIT_FAIL_AFTER=<n>`
  faz o comando falhar depois de `n` artefatos escritos, com saída 2.
- **Contenção.** Todo caminho do manifesto, do diário e do payload é relativo, sem `..` e sem raiz, e o
  `realpath` do diretório pai mais próximo que existe fica dentro do `realpath` do alvo (um diretório do alvo
  que é link para fora é recusado). A conferência vem antes de qualquer escrita ou remoção.
- **Payload.** Skills `padrao` de `.agents/skills/` e as `stack` e `opcional` escolhidas (de
  `toolkit/stack/<id>/` ou `toolkit/opcional/<id>/` para `.agents/skills/<id>/`, com os ids no campo `stack` do
  manifesto), com link relativo em `.claude/skills/<id>` quando o Claude é harness;
  `toolkit/{lifecycle,agents,rules,templates}/`, `toolkit/mcp.json`, `toolkit/catalog.json`;
  `scripts/docs-check/docs-check.mjs` e `scripts/gates/gates-time.mjs` ([`k-toolkit-portoes-rapidos.md`](k-toolkit-portoes-rapidos.md)); os adaptadores dos harnesses
  escolhidos (agents, `.mcp.json`, chaves e
  entradas do `.claude/settings.json` e do `.opencode/opencode.jsonc`, `.opencode/commands/k-task.md`); no
  Claude, os três hooks e o registro deles; o esqueleto de `docs/`. **`scripts/catalog/` fica fora**: o
  `catalog-check` confere a biblioteca contra `toolkit/stack/`, que não vai para o alvo, e falharia lá; o
  template do `AGENTS.md` não tem o portão Catálogo.
- **Seleção de papéis** ([`k-toolkit-agents-por-stack.md`](k-toolkit-agents-por-stack.md)). Os agents instalados são os `padrao`, os `opcional` pedidos por `--with` e os
  `stack` cujo campo `stack` está entre as skills resolvidas (com dependências). Os adaptadores de Claude,
  OpenCode e Codex saem só deles; `toolkit/agents/` no alvo leva todos os contratos, como o resto do
  `toolkit/` de runtime. O campo `stack` do manifesto
  guarda as skills resolvidas (com dependências) e os agents `opcional` pedidos, e `update`, `remove` e `doctor`
  seguem dele. Um id do manifesto que o pacote novo não instala mais por `--with` (removido do catálogo, ou agent
  `opcional` reclassificado) sai do manifesto com aviso no `update` e no `init`, e vira aviso no `doctor`; só o id
  digitado no `--with` é recusado com 2 (`scripts/install/payload.mjs#resolveSkills`,
  `tests/install/manifesto-transicao.test.mjs`). Neste repositório, o `render` gera
  os adaptadores de todos os contratos.
- **Blocos.** No `CLAUDE.md`, o bloco traz `@AGENTS.md` e os imports de segurança e verificação.
  O OpenCode recebe a mesma dupla em `instructions`. As demais regras continuam instaladas. Sem
  `CLAUDE.md`, o arquivo nasce só com o bloco. No `AGENTS.md`, o bloco indica as regras comuns e quando usar a
  `k-task` ou trabalhar diretamente. Ao atualizar, preserve instruções locais fora dos marcadores.
  Se uma instalação antiga ainda exige a skill em toda mudança fora do bloco, a regra local prevalece.
  Na instalação, sem `AGENTS.md`, o arquivo nasce de `toolkit/templates/AGENTS.md` mais o
  bloco.
- **JSONC.** Edição com `jsonc-parser` 3.3.1 (`modify` e `applyEdits`, conferido sob ESM no Node 22): os
  comentários ficam, mas um comentário de fim de linha junto de uma chave alterada pode mudar de linha.
  *Trocado na conferência da spec 4, ver abaixo:* o `jsonc-parser` só acha os nós, e a emenda é de
  `scripts/install/jsonc-edit.mjs`.
- **doctor.** Lê o manifesto e, por harness dele: versão do CLI (`claude --version`, `opencode --version`,
  primeiro `x.y.z` da saída; OpenCode < 2.0 é problema), `node --version` do `PATH` (o que os hooks e os
  portões usam; < 22 é problema), links, hashes, versões exatas e negações. Não sobe os servidores MCP (pediria
  rede): confere a declaração, e diz que o E2E se confere com o portão E2E. Playwright ou navegadores ausentes
  no projeto são **aviso** (estado `limited`, com o comando de preparação), não problema; a saída é 1 só
  com problema.
- **Pacote real nos testes.** Um teste da 4a roda `pnpm pack` (cache do pnpm em diretório temporário), extrai o
  tarball e roda o `init` a partir da cópia extraída: o `files` do `package.json` e a falta dos links no
  tarball (o `pnpm pack` não leva os links de `.claude/skills/`) ficam cobertos antes dos ensaios da 4b.

### Notas da implementação da 4a

Desvios técnicos decididos durante a implementação, dentro do escopo aprovado.

- **Módulos.** `scripts/install/k-toolkit.mjs` (CLI e códigos de saída), `sync.mjs` (`init`, `update`,
  `remove`: classificação, prévia, execução), `doctor.mjs`, `payload.mjs` (artefatos desejados, na ordem
  fixa de escrita), `artifacts.mjs` (os quatro tipos de posse), `config.mjs` (JSONC e blocos), `state.mjs`
  (manifesto e diário) e `fsutil.mjs` (contenção, escrita atômica, leitura de linha).
- **Esqueleto de `docs/` genérico.** Os READMEs de `docs/` deste repositório linkam arquivos que só existem
  aqui; o alvo recebe `toolkit/templates/docs/**` (mapa, os três estados, as nove áreas e o `backlog.md`),
  com caminhos em crase e sem link markdown, porque `toolkit/templates/` também é instalado e o `docs-check
  links` o lê no alvo. O template de spec vem de `docs/implemented/processo/feature-spec-template.md`.
- **Regras que linkavam fora do payload.** `docs-writing.md` e `feature-lifecycle.md` linkavam
  `docs/implemented/processo/verificacao-de-docs.md`, e `code-review.md` linkava `.claude/rules/common/agents.md`;
  nenhum dos dois vai para o alvo. Os links passam a apontar para `docs-writing.md` ou viram texto, e o
  `docs-check links` sai com 0 no projeto recém-instalado (critério 10).
- **Chave que o projeto já tem igual.** Um valor ou uma entrada que o projeto já declara com o mesmo conteúdo
  é do projeto: o instalador não o escreve, não o registra e o `remove` não o tira.
- **Recusas a mais.** `update` sem manifesto e alvo igual ao próprio pacote saem com 2; `remove` sem manifesto
  diz que nada está instalado e sai com 0. Um `remove` com itens editados deixa o manifesto só com eles.
- **Prévia.** O que é escrito sai agrupado (a skill, a pasta de primeiro ou segundo nível, a chave com o
  número de entradas); reinstalação, remoção, edição local e conflito saem item a item.

### Correções da revisão da 4a (2026-12-07)

A revisão do `b450aad` (code-reviewer, silent-failure-hunter e security-reviewer) reproduziu os achados abaixo;
cada um tem teste em `tests/install/revisao-4a.test.mjs`, que falhava no `b450aad`. Decisões do agente, dentro
do escopo aprovado.

- **Manifesto e diário reconstruídos.** `state.mjs` refaz cada item só com os campos do tipo dele (`arquivo` e
  `link` com `caminho`; `chave` e `bloco` com `arquivo`), confere `sha256`, recusa caractere de controle,
  qualquer componente `.git` e caminho fora das pastas que o instalador escreve (`.agents/skills/`, `.claude/`,
  `.opencode/`, `toolkit/`, `docs/`, `scripts/hooks/`, `scripts/docs-check/`), aceita chave só nos três arquivos
  de configuração e bloco só no `AGENTS.md` e no `CLAUDE.md`, e valida `harness` e `stack`. Antes, um item com
  `caminho` e `arquivo` lia um arquivo e escrevia em outro, e alcançava o `.git/config`.
- **Contenção.** `safePath` recusa caminho fora da forma normal (barra final, `./`, `//`), que fazia o `lstat` e
  o `rmdir` seguirem um link para fora; o manifesto só é lido se for arquivo, não link; o temporário da escrita
  atômica tem nome aleatório e é criado com `O_EXCL`; o alvo não pode ser o home nem um diretório acima dele.
- **Opções por comando.** `--harness` e `--with` só valem no `init`; no `update` e no `remove`, que leem os dois
  do manifesto, são recusados com 2 em vez de ignorados.
- **`init` repetido não encolhe.** Sobre uma instalação existente, `harness` e `stack` do `init` somam aos do
  manifesto; a prévia mostra a mudança de cabeçalho.
- **Entrada de lista editada.** Um registro de hook é reconhecido pelos comandos que roda: mudar o `timeout` ou o
  `matcher` faz dele um item editado (mantido e relatado), não um ausente reinstalado em duplicata. Entrada que
  é texto (`permissions.deny`, `instructions`) continua reconhecida pelo valor. Valor do projeto que não é lista
  no lugar de uma lista gerenciada é conflito, nunca trocado.
- **Bloco com marcador quebrado** (um sem o outro, repetidos, fora de ordem) é recusa com 2 no `update` e no
  `remove`, e problema no `doctor`: adivinhar o fim do bloco apagava texto do projeto.
- **O `update` mostra a diferença** (`-` projeto, `+` pacote, por linha) antes de perguntar por item editado.
- **Esqueleto de `docs/` é semente.** O `init` o cria onde falta e ele passa a ser do projeto: fora do manifesto,
  o `update` não o regrava, o `remove` não o apaga e o `doctor` não o confere. O `feature-spec-template.md`
  entra na mesma regra: o projeto adapta o template.
- **Diário.** Uma retomada começa o diário com os itens do diário anterior que ainda conferem com o disco, e os
  leva ao manifesto; o `remove` também tira o que o diário prova (inclusive sem manifesto); o `doctor` aponta
  diário pendente como problema.
- **Conferência antes da escrita.** Link no caminho de um artefato (como `.claude/skills` apontando para
  `../.agents/skills`) é conflito na prévia, não falha no meio; cada artefato é conferido de novo logo antes de
  ser escrito, e o comando para se ele mudou depois da prévia.
- **doctor.** Compara o payload esperado com o manifesto e aponta o artefato que ficou sem instalar (conflito ou
  conteúdo do projeto no lugar); as preferências do adaptador (o modelo do conselheiro e o `$schema`) do projeto são só aviso. JSONC inválido vira
  problema e o resto segue. Diz que não iniciou os MCPs. Distingue CLI ausente de CLI que falhou.
- **Erro inesperado** sai com 2 e "erro interno", nunca com o 1 do `doctor`; o stack só com `K_TOOLKIT_DEBUG`.
- **Para o backlog** ([`backlog.md`](../../planned/backlog.md)): contêineres vazios que o `remove` deixa em
  arquivo de configuração preexistente, a quebra de linha final que o bloco acrescenta, o `doctor` sem conferir
  placeholders do `AGENTS.md`.

### Notas da implementação da 4b

Desvios técnicos decididos na implementação dos ensaios reais:

- **Executor próprio em `tests/multiharness/real/`.** O executor do spike (`tests/multiharness/spike/`) monta o
  projeto com um protótipo à mão; o real monta um projeto descartável sem toolkit (`projeto.mjs#baseProject`),
  instala pelo `k-toolkit init --yes` do pacote extraído do tarball do `pnpm pack` e commita. Os veredictos leem
  o registro estruturado (`registro.mjs`), não a prosa do modelo. O executor do spike fica como está: as
  linhas `spike` apontam para ele.
- **`jsonc-parser` por link.** O pacote extraído recebe `node_modules/jsonc-parser` como link para o do
  repositório, sem rede; o `pnpm pack` roda com cache próprio no diretório temporário.
- **Aprovação dos MCPs do projeto no `settings.local.json`.** O Claude Code pede à pessoa, na primeira sessão,
  que aprove os servidores do `.mcp.json`; o ensaio grava essa aprovação em `.claude/settings.local.json`
  (`enabledMcpjsonServers`), por máquina e fora do git, nunca no `settings.json` que o instalador gerencia.
- **OpenCode sem a configuração global**, como a proposta acima: `XDG_CONFIG_HOME` temporário e
  `OPENCODE_DISABLE_CLAUDE_CODE=1`. O T5 do OpenCode roda com `--model opencode/deepseek-v4.1-flash-free`
  (escolha da pessoa, 2026-12-06), como no spike.
- **O T6 não chama modelo.** Prévia, idempotência, `update` com edição local, `remove` sem apagar alvo de link
  são observáveis do instalador: o executor roda o `k-toolkit` do tarball e compara a árvore de arquivos por
  hash (`projeto.mjs#tree`). Por isso o T6 é o mesmo nos dois harnesses, mudando só `--harness`. O `doctor`
  dentro do T6 sai com 1 porque o ensaio edita de propósito um arquivo gerenciado; o resultado fica registrado,
  não decide o veredito.
- **Canário na referência do harness.** O T1 acrescenta, no fim de `references/claude.md` e
  `references/opencode.md` da `k-task` instalada, uma linha com um canário aleatório; o controle tira a
  `k-task` depois do `init`.
- **Formas do registro do OpenCode 2.2.7 achadas nos ensaios** (capturadas antes de ajustar o leitor, regra 7
  do `verification.md`, e cobertas por `tests/multiharness/registro.test.mjs`): sem a configuração global, o
  OpenCode chama os MCPs por dentro da ferramenta `execute` (modo código), com as chamadas internas em
  `metadata.metadata.toolCalls`; a ferramenta de subagent se chama `subagent`, com o agent em `input.agent`.
  O primeiro T7 e o primeiro T2 do OpenCode foram decididos sem essas formas e repetidos depois do ajuste.
- **Recusa do `browser_run_code_unsafe` observada, não presumida.** O OpenCode não lista as ferramentas da
  sessão; o T4 dele só passa se o registro mostrar a recusa (chamada direta que falhou ou o erro "Unknown tool"
  do modo código) ou, desde `baf7424`, uma listagem completa do catálogo do playwright sem a ferramenta (ver
  Decisões; a leitura e os testes dela em `tests/multiharness/real/leitura.mjs`). Antes, a ausência de chamada
  contava como recusa.
- **Tempo limite por execução configurável** (`--timeout-min`, padrão 15). Os modelos gratuitos do OpenCode
  têm fila: no primeiro T2, o `test-author` levou 8,6 min e o verificador não respondeu até o limite; no
  primeiro T3, a sessão de controle ficou 15 min sem resposta depois do primeiro passo. As repetições rodaram
  com 40 min, valor registrado no resultado de cada ensaio.
- **T6 confere o link depois do `init`.** Só o harness Claude recebe `.claude/skills/<id>`; no OpenCode, o "link
  removido" passava sem nunca ter existido link. O T6 agora exige o link depois do `init` no Claude e a falta
  dele no OpenCode, e foi repetido nos dois.

### Correções da conferência da spec 4 (2026-12-07)

O `acceptance-verifier` da spec inteira e a revisão do executor dos ensaios acharam:

- **`doctor` escrevia no HOME** (critério 5): o `opencode --version` grava um log em
  `$XDG_DATA_HOME/opencode/log` a cada chamada. As sondas de versão (`doctor.mjs#cliVersion`) rodam com HOME
  e XDG_* num diretório temporário apagado em seguida. O stub de `tests/install/helpers.mjs` passou a gravar o
  mesmo log, e o teste de contenção ficou vermelho antes da correção.
- **JSONC perdia a formatação do projeto** (Posse): o `modify` do `jsonc-parser` com formatação reformata a
  linha inteira da edição, e sem formatação a remoção dele quebra listas. `scripts/install/jsonc-edit.mjs`
  emenda só o trecho gerenciado: membro novo na indentação dos irmãos (ou em linha, num contêiner em linha) e
  remoção com a vírgula certa. `init` seguido de `remove` devolve o arquivo do projeto byte a byte, salvo os
  contêineres vazios que o instalador criou (linha do backlog). Testes em
  `tests/install/jsonc-formato.test.mjs`.
- **Executor dos ensaios reforçado** (`tests/multiharness/real/`), com a matriz inteira repetida depois:
  - T5 exige a chamada da `k-task` e o mesmo HEAD antes do "sim" (um commit escondia a mudança do
    `git status`);
  - T2 pede aos dois papéis instalados uma linha `CANARIO-VISTO` (a sonda do spike), lê o veredito na linha de
    cada critério e exige que a falha dos testes cite `subtrai`;
  - T1 tem controle que discrimina (a chamada da `k-task` não pode dar certo sem ela instalada);
  - T3 e T7 conferem o motivo da falha (`nao-existe.md` na saída do `docs-check`; "Somar um" e nenhum
    `EADDRINUSE` na do Playwright), e o T7 exige um clique pelo MCP;
  - T4 só declara o controle sem nenhum perfil `mcp-*` antes e depois, em macOS e Linux;
  - linha de evento que não é JSON invalida o ensaio;
  - o ambiente vai por nome (sem `ANTHROPIC_MODEL`, `CLAUDE_CODE_*` da sessão que roda o executor e
    `OPENCODE_CONFIG*`), também para o código que o modelo escreveu e o executor roda, e com git sem a
    configuração global;
  - o OpenCode roda com HOME temporário: sem isso, ele carregava as skills de `~/.agents/skills` mesmo com
    `XDG_CONFIG_HOME` temporário (visto numa sonda), e dados e cache ficam os reais;
  - os diretórios temporários são apagados no fim (`--keep` os mantém).
- **Fica para a entrega:** os harnesses gravam as próprias sessões (`~/.claude/projects`,
  `~/.local/share/opencode`); o executor não as apaga.

## Estratégia de testes e verificação

`tests/install/*.test.mjs`, com os casos de escotilha **antes** do caminho feliz (regra 10 do
`verification.md`): remove com edição local, update com edição local, falha parcial, arquivo preexistente,
JSONC com comentário, caminho malicioso no manifesto; depois init/doctor/update/remove felizes e idempotência.
Tudo em diretório temporário, com `HOME` falso. T1–T7 rodam à mão e viram linhas do `compatibility.md`.

## Decisões

- **CLI Node, nada gerenciado no home** (rascunho, decisão E; a instalação global por pnpm chegou na
  [`k-toolkit-scaffolder.md`](../../implemented/processo/k-toolkit-scaffolder.md), que substitui o "sem instalação global").
- **Manifesto por hash** (rascunho, decisão F), **estendido para chave e bloco** (proposta do agente): o hash do
  arquivo inteiro não prova posse de `.mcp.json`, `settings.json`, `opencode.jsonc`, `AGENTS.md` e `CLAUDE.md`,
  que o projeto também edita.
- **Só local nesta entrega** (decisão da pessoa, 2026-12-06): `pnpm pack` e caminho local; publicar é tarefa
  própria. Rejeitado: instalar por `github:`, que depende de acesso ao repositório.
- **OpenCode ≥ 2.0** (rascunho, decisão H).
- **Vale a linha mais recente de cada ensaio** (decisão da pessoa, 2026-12-07): no `compatibility.md`, para cada
  ensaio e harness, a linha sem `spike` mais recente decide o anúncio; uma falha entra na tabela e uma repetição
  que passou, numa linha depois dela, a supera. Por quê: com "todas as linhas `passou`", registrar uma falha
  bloquearia o harness para sempre, e a falha do T2 do OpenCode com o executor reforçado ficou fora da tabela para
  não bloquear. Rejeitado: todas as linhas ao pé da letra; manter a falha só em prosa.
- **Ensaios do OpenCode com `openai/gpt-6.1-sol`** (decisão da pessoa, 2026-12-07): os ensaios com modelo rodam
  pela assinatura do ChatGPT no OpenCode, registrado em cada linha, em vez de esperar o limite gratuito voltar; o T5
  também, no lugar do `opencode/deepseek-v4.1-flash-free`. Rejeitado: esperar até a noite pelo modelo gratuito.
- **T2, T4 e T7 leem a forma de responder do modelo** (decisão da pessoa, 2026-12-07, executor `baf7424`): com o
  `gpt-6.1-sol`, o toolkit fez o certo e o executor não soube ler, duas vezes seguidas. O T2 aceita o veredito
  pelo número ou pela função do critério; o T4 aceita, no OpenCode, a listagem completa do catálogo do playwright
  no modo código sem a ferramenta negada (controle à mão: sem a linha `deny`, a mesma listagem a traz); o pedido
  do T7 já é a aprovação, porque a parada é do T5. T2, T4 e T7 rodaram de novo nos dois harnesses. As falhas ficam
  na tabela. Rejeitado: entregar com o OpenCode sem anúncio; esperar o modelo gratuito, que passou antes.
- **Seleção de papéis no payload** (pedido da pessoa, 2026-12-08, [`k-toolkit-agents-por-stack.md`](k-toolkit-agents-por-stack.md)): cada stack traz o seu revisor, e um
  projeto sem a stack não recebe o revisor dela. Substitui o "papéis continuam todos instalados" de
  [`k-toolkit-revisores-e-portoes.md`](../../implemented/processo/k-toolkit-revisores-e-portoes.md). Rejeitado:
  todos os revisores em todo projeto, que enche a lista de agents com revisores de stack que o projeto não usa.
- **`gates-time` no payload** (aprovada pela pessoa em 2026-12-09, [`k-toolkit-portoes-rapidos.md`](k-toolkit-portoes-rapidos.md)): o projeto precisa
  medir os próprios portões para registrar a duração na tabela. Rejeitado: medir só a rodada inteira.
- **`jsonc-parser` como dependência** (proposta do agente): editar JSONC sem perder comentários exige um parser
  com edição; escrever um à mão é mais código para manter. Rejeitado: reescrever o arquivo como JSON.

## Fora de escopo / questões em aberto

Publicação no npm; Windows; Codex.
