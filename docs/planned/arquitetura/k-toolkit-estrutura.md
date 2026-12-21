# Feature — Toolkit mínimo: estrutura

> A pasta de ciclo de vida declara o estado do código; não há bloco de status aqui.

## Propósito
O toolkit entra num projeto pelo npm, funciona nos três harnesses e sai sem deixar nada além de `docs/`.

## Rotas e navegação
- `k-toolkit init` — instala no projeto.
- `k-toolkit update` — atualiza para a versão do pacote.
- `k-toolkit remove` — desinstala tudo e mantém só `docs/`.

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
   `AGENTS.md`/`CLAUDE.md` do toolkit, manifesto) e mostra a lista.
2. Pede confirmação.
3. Apaga a lista. `docs/` nunca é tocada.

## Interface
Não se aplica.

## Privacidade e segurança (se houver)
O `remove` só apaga o que o manifesto diz que o toolkit instalou; arquivo do projeto fora do manifesto nunca é
apagado.

## Critérios de aceite
1. Num projeto descartável, `init` seguido de `remove` deixa só `docs/` (e o que o projeto já tinha antes).
2. `remove` mostra a lista e não apaga nada sem confirmação.
3. Nenhum arquivo dentro de `docs/` muda com o `remove`.
4. Os três harnesses encontram as skills e os 2 agents depois do `init`.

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
- **Estrutura por harness: `.claude/`, `.codex/` e `.opencode/`.** Decisão humana, 2026-12-21. (A mensagem dizia
  "openbot"; registrado como OpenCode, o terceiro harness já decidido.)
- **Um comando que desinstala tudo e mantém só `docs/`.** Por quê: o projeto precisa poder sair do toolkit sem
  perder as specs. Decisão humana, 2026-12-21.

## Fora de escopo / questões em aberto
- **`AGENTS.md` no `remove`:** o projeto costuma escrever nele a stack e a tabela de portões. Apagar junto, ou
  manter quando foi editado?
- **Arquivo instalado e depois editado no projeto** (uma skill ajustada, por exemplo): o `remove` apaga mesmo
  assim, já que a regra é "tudo", ou lista à parte e pergunta?
- Onde fica o `catalog.json` no pacote e como a `k-discover` lê só os itens sugeríveis.

<!-- Seções de plano: entram quando a spec vai para in-progress/ e saem na graduação.
## Plano de build
### Escopo e fatias
### Definição de pronto
### Feito vs pendente
-->
