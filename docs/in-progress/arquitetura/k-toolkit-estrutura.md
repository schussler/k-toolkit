# Feature — Toolkit mínimo: estrutura

> A pasta de ciclo de vida declara o estado do código; não há bloco de status aqui.

## Propósito
O toolkit entra num projeto pelo npm, funciona nos três harnesses e sai sem deixar nada além de `docs/` e do
`AGENTS.md`.

## Rotas e navegação
- `k-toolkit init` — instala no projeto.
- `k-toolkit update` — atualiza para a versão do pacote.
- `k-toolkit remove` — desinstala tudo e mantém só `docs/` e o `AGENTS.md`.

## Formato dos dados
O que o `init` instala no projeto:

| Caminho | O que é |
| --- | --- |
| `AGENTS.md`, `CLAUDE.md` | Acordo de trabalho; o `CLAUDE.md` importa o `AGENTS.md` |
| `.agents/skills/` | `k-discover`, `k-task`, `k-pr`, `k-retro` e as opcionais aprovadas |
| `.claude/` | Adaptador do Claude Code: links das skills e os 2 agents |
| `.codex/` | Adaptador do Codex: os 2 agents em TOML |
| `.opencode/` | Adaptador do OpenCode: os 2 agents |
| `docs/` | Árvore `planned/`, `in-progress/`, `implemented/` e o template de spec |
| Manifesto do instalador | Lista do que foi instalado, usada pelo `update` e pelo `remove` |

Os 2 agents são `test-author` e `acceptance-verifier`, escritos à mão em cada harness (sem `render.mjs`).

## Comportamento e fluxos

### `k-toolkit remove`
1. Lista tudo o que o toolkit instalou (skills do núcleo e opcionais, agents, adaptadores dos três harnesses,
   manifesto) e mostra a lista, inclusive os arquivos que o projeto editou depois de instalados.
2. Pede confirmação.
3. Apaga a lista, editados inclusive. `docs/` e `AGENTS.md` nunca são tocados.

## Interface
Não se aplica.

## Privacidade e segurança (se houver)
O `remove` só apaga o que o manifesto diz que o toolkit instalou; arquivo do projeto fora do manifesto nunca é
apagado.

## Critérios de aceite
1. Num projeto descartável, `init` seguido de `remove` deixa só `docs/`, o `AGENTS.md` e o que o projeto já tinha
   antes.
2. `remove` mostra a lista e não apaga nada sem confirmação.
3. Nenhum arquivo dentro de `docs/` e nenhum byte do `AGENTS.md` mudam com o `remove`.
4. Uma skill instalada e depois editada no projeto é apagada pelo `remove`.
5. Os três harnesses encontram as skills e os 2 agents depois do `init`.

## Decisões
- **Distribuição por npm** (`@schussler/k-toolkit`, GitHub Packages). Decisão humana, 2026-12-21. Alternativa
  rejeitada: distribuir como template do GitHub.
- **Três harnesses mantidos:** Claude Code, Codex e OpenCode. Decisão humana, 2026-12-21. Alternativa rejeitada:
  um harness principal só.
- **Sem roteamento de modelo.** Os agents saem sem `model:` e herdam o modelo da sessão nos três harnesses; o
  README só recomenda um modelo forte na `k-discover`. Por quê: na corrida medida `novo2` (~140 mi de cache read),
  a sessão principal gastou ~106 mi e os subagentes, a menor parte; o ganho de rotear nunca foi medido; o toolkit
  já teve roteamento (níveis, script, hook e portão) e o removeu em 2026-12-06. Decisão humana, 2026-12-21.
  Alternativa rejeitada: níveis por função (`forte`/`padrao`/`rapido`), por apelido no Claude Code ou com IDs
  gravados pelo instalador. Reabrir pelo item do backlog.
- **Estrutura por harness: `.claude/`, `.codex/` e `.opencode/`** (Claude Code, Codex e OpenCode). Decisão humana,
  2026-12-21.
- **Um comando que desinstala tudo e mantém só `docs/`.** Por quê: o projeto precisa poder sair do toolkit sem
  perder as specs. Decisão humana, 2026-12-21.
- **O `remove` mantém o `AGENTS.md` e apaga os arquivos editados.** O `AGENTS.md` guarda a stack e a tabela de
  portões do projeto; uma skill editada continua sendo do toolkit e sai. Decisão humana, 2026-12-21. Alternativas
  rejeitadas: apagar o `AGENTS.md`; manter os editados, como o `remove` antigo.
- **o `CLAUDE.md` fica junto com o `AGENTS.md`.** Aprovado pela pessoa com o "pode desenvolver", 2026-12-21. Ele só importa o `AGENTS.md`; sem ele, o
  Claude Code deixa de ler o acordo que ficou.

- **`init --with <id>` instala itens opcionais do catálogo**, e o `remove` os desinstala junto. Por quê: a `k-task`
  instala as skills aprovadas na spec, e a estrutura só previa `init/update/remove`. Decisão do agente na
  implementação, 2026-12-21.
- **O catálogo vai para `.agents/k-toolkit/`**: `catalog.json` completo (para a `k-retro`) e `sugeriveis.md`, a
  lista curta (id e "quando usar") que o instalador gera para a `k-discover` e a `k-task`. Por quê: dado um JSON,
  o modelo lê o arquivo inteiro. Decisão do agente na implementação, 2026-12-21.
- **Skills de stack fora do pacote mínimo**, com linha no backlog. Por quê: "bem enxuto". Decisão do agente na
  implementação, 2026-12-21.
- **O `init` não sobrescreve o que o projeto já tem**: `AGENTS.md`, `CLAUDE.md` e `docs/` só são escritos quando
  não existem; no `.claude/settings.json` existente, só as entradas de `deny` são acrescentadas, e o manifesto
  guarda quais, para o `remove` tirar só elas; o `opencode.jsonc` só é escrito quando não existe; o `.gitignore`
  ganha a linha `.env` quando falta, e o `remove` não a tira, porque tirá-la exporia segredos. Decisão do agente
  na implementação, 2026-12-21.
- **Arquivo do projeto no caminho de um arquivo do toolkit faz o `init` parar sem escrever nada**; com config do
  OpenCode já existente (`opencode.json(c)` na raiz ou em `.opencode/`), o `init` não escreve a sua e avisa que o
  bloqueio do OpenCode não foi instalado. Decisão do agente na implementação, 2026-12-21.
- **`update` troca só o que o projeto não editou**; o editado fica e é listado, e o que saiu do pacote sai do
  projeto se não foi editado. O `remove` continua apagando os editados. Decisão do agente na implementação,
  2026-12-21.
- **O comando de instalação vai fixado na versão** no topo do `sugeriveis.md`
  (`npx @schussler/k-toolkit@<versão> init --with <id>`), e as skills apontam para ele. Por quê: `npx k-toolkit`
  sem escopo resolveria um pacote homônimo do npm público, rodado sem a pessoa olhar; e a versão fixa evita um
  item opcional mais novo que o núcleo. Decisão do agente na implementação, 2026-12-21.
- **O `remove` recusa manifesto com caminho fora do projeto ou em `docs/`, `AGENTS.md` e `CLAUDE.md`**, e pede
  confirmação lida da entrada (`--yes` dispensa); sem resposta, não apaga. Decisão do agente na implementação,
  2026-12-21.
- **O `acceptance-verifier` do Codex sai sem `sandbox_mode = "read-only"`**: ele roda os testes, que escrevem
  cache e relatório em disco; a proibição de editar fica no texto, como nos outros harnesses ela fica também nas
  ferramentas. Decisão do agente na implementação, 2026-12-21.
- **Limite de tamanho:** `SKILL.md` do núcleo com até 100 linhas; agent com até 40 linhas de corpo, sem o
  frontmatter (no Codex, o `developer_instructions`). Itens do catálogo ficam fora. Decisão do agente na
  implementação, 2026-12-21.

## Fora de escopo / questões em aberto
- Configuração de MCP (Context7, Playwright) fica fora do pacote mínimo; cada pessoa usa a do próprio harness.

## Plano de build

### Escopo e fatias
Uma implementação para as 10 specs do toolkit mínimo, nesta ordem, um commit por fatia:

1. **Pacote separado do repositório:** `template/` (o que vai para o projeto: `AGENTS.md` modelo com as regras
   das specs e a tabela de portões com coluna "CI", `CLAUDE.md`, árvore `docs/` vazia com o template de spec) e
   `catalog/` (itens opcionais e `catalog.json`). O `AGENTS.md` da raiz continua sendo o do repositório do
   toolkit, com os 3 portões reais.
2. **Skills do núcleo** em `template/.agents/skills/`: `k-discover`, `k-task`, `k-pr` (enxuta) e `k-retro`, cada uma
   com no máximo ~100 linhas.
3. **2 agents × 3 harnesses** (`.claude/agents/*.md`, `.codex/agents/*.toml`, `.opencode/agents/*.md`), cada um
   com no máximo ~40 linhas, e os comandos do OpenCode.
4. **Bloqueio de comandos por harness:** `.claude/settings.json`, `.codex/rules/k-toolkit.rules`,
   `.opencode/opencode.jsonc`.
5. **Catálogo:** `catalog.json` e o conteúdo dos itens opcionais (`k-ui-design`, `k-ui-review`, `accessibility`,
   `k-e2e`, `security-reviewer`, `k-security`, `k-scan`, `docker-patterns`, `deployment-patterns`), copiados de
   `00ce7d4` com os `LICENSE.upstream`.
6. **Instalador** `bin/k-toolkit.mjs` (`init [--with]`, `update`, `remove`) com manifesto e testes `node --test`
   em diretórios temporários.
7. **CI:** `pull-request.yml`, `publish.yml` por tag, `dependabot.yml`; `package.json` e `pnpm-lock.yaml`.

### Definição de pronto
- Os critérios de aceite das 10 specs, conferidos por teste ou execução, ou declarados como não conferidos.
- Os 3 portões verdes localmente, com o código de saída.
- `init` → `remove` num diretório descartável deixa só `docs/`, `AGENTS.md`, `CLAUDE.md` e o que já existia.
- Resultado por harness: `passou`, `falhou` ou `não testado`.

### Feito vs pendente
- [x] Fatia 1 — pacote separado (`1141b4c`)
- [x] Fatia 2 — skills do núcleo (`be3324d`)
- [x] Fatia 3 — agents (`83cfbe6`)
- [x] Fatia 4 — bloqueio de comandos (`014f90f`)
- [x] Fatia 5 — catálogo (`2c8317c`)
- [x] Fatia 6 — instalador (`03130d4`)
- [x] Fatia 7 — CI (`13012f3`)

Verificação, 2026-12-21:
- Portões locais: `pnpm test` 0 (14 testes), `pnpm audit --audit-level=high` 0, `pnpm run check:size` 0. Cinco
  mutações do instalador (sem confirmação, sobrescrever `AGENTS.md`, sem conflito, sem checagem do manifesto, sem
  dependências) deixaram cada uma um teste vermelho.
- Codex 0.178.0: **passou** a descoberta — com o projeto confiável, `codex debug prompt-input` lista as 4 skills e
  os papéis `test-author`, `acceptance-verifier` e `security-reviewer` no `spawn_agent`; `codex execpolicy
  check` dá `forbidden` para force-push, `--no-verify`, `reset --hard` e `rm -rf`, e nada para `git push origin
  feat` e `rm -r pasta`. **Não testado:** a carga automática de `.codex/rules/` numa sessão real.
- OpenCode 2.2.7: **passou** agents e bloqueio — `opencode debug agents` mostra os papéis como `subagent`, os 14
  `deny` de shell como últimas regras de shell em todos os agents, e `edit: deny` no verificador. **Não testado:**
  a descoberta das skills (a doc da 2.2.7 lista `.agents/skills`; a sonda `skill.list` volta vazia até com skills
  globais instaladas, então não prova nada).
- Claude Code: **não testado** com o binário (o `claude agents` lista sessões, não subagents, e as definições
  globais da máquina contaminariam uma sessão real); formato conferido contra a documentação.
- `publish.yml`: **não testado** — só roda no GitHub com a tag.
