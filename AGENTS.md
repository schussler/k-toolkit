# AGENTS.md

> Acordo de trabalho para quem constrói este repositório, pessoa ou agente, em qualquer harness (Claude Code,
> OpenCode). O que é só do Claude Code fica no [`CLAUDE.md`](CLAUDE.md); as regras comuns, em
> [`toolkit/rules/`](toolkit/rules/).

## Diretiva principal: docs-first

O projeto é **docs-first**: a spec é escrita e acordada **antes** do código e é a fonte da **intenção de
design**. O código implementa a spec e é revisado contra ela.

- **A spec lidera.** Uma spec pode estar *à frente* do código em `main`; isso é esperado.
- **A pasta de ciclo de vida é a fonte única do estado de build**, decidido pelo sistema rodando:
  - `docs/implemented/<área>/` — entregue **e alcançável** de ponta a ponta;
  - `docs/in-progress/<área>/` — em código **agora**; **vazia entre sprints**;
  - `docs/planned/<área>/` — à frente do código (inclui o construído mas ainda não alcançável).
- As áreas padrão são `arquitetura/`, `produto/` e `processo/`, iguais nas três pastas. Um doc mantém o caminho
  relativo ao trocar de estado (`git mv docs/<estado>/<área>/x.md docs/<novo-estado>/<área>/x.md`). Regras de
  placement em [`docs/README.md`](docs/README.md).
- **Feature parcial é dividida, nunca estacionada**: a parte construída e alcançável vai para `implemented/`, o
  resto vira uma linha em [`docs/planned/backlog.md`](docs/planned/backlog.md). Vira spec em `planned/` só o
  resto cujo desenho já foi escrito e aprovado, para não perdê-lo. Um doc em `implemented/` que afirma
  comportamento que o código não tem é um defeito.
- **Spec e código andam juntos** no mesmo PR, e quando o estado de uma feature muda, a spec muda de pasta no mesmo
  PR. O processo completo está em [`toolkit/rules/feature-lifecycle.md`](toolkit/rules/feature-lifecycle.md).

## Projeto em um parágrafo

K Toolkit: instala e mantém, em projetos existentes, um lifecycle docs-first de tarefa (spec, aprovação, testes
por contexto limpo, portões, verificação independente) para Claude Code e OpenCode, a partir de uma biblioteca
local de skills curadas. Partes: a biblioteca `.agents/skills/k-*`, o contrato `toolkit/`, os adaptadores por
harness e o instalador `k-toolkit`. Fora do escopo: Windows, Codex nesta versão, publicação no npm. As specs
do K Toolkit estão em `docs/implemented/processo/`.

## Regras de arquitetura

Nenhuma regra registrada ainda. Cada regra entra numerada, com **o porquê** e o link para o doc que a detalha.
Mudar uma regra exige uma decisão registrada na seção **Decisões** do doc afetado e aprovação humana.

## Stack

> A `k-task` lê esta seção. Uma linha por item.

- Linguagens: JavaScript em Node.js ≥ 22 (ESM; só módulos `node:*` nos hooks e no checador do catálogo), Markdown
- Frameworks: nenhum
- Banco de dados: nenhum
- Infraestrutura: Claude Code, OpenCode e Codex como harnesses alvo; MCPs Context7 e Playwright, com versão fixada
- Gerenciador de pacotes: pnpm ≥ 9 (`pnpm-lock.yaml`; os MCPs gerados rodam `pnpm dlx`)
- Testes: `node:test` (unidade e integração); Playwright (E2E)

## Portões de verificação

Fonte única dos comandos de verificação. Skills, agents e commands apontam para esta tabela em vez de repetir
comandos. `n/a` marca o portão que a stack não tem.

| Portão | Comando | Quando | Observação |
| --- | --- | --- | --- |
| Lint | n/a | | este repositório não tem linter |
| Typecheck | n/a | | JavaScript sem checagem de tipos |
| Teste | `pnpm test` | antes do commit | suíte completa de scripts e testes, inclusive integrações. Base medida em 2026-12-16 antes da seleção, 93 s |
| Build | n/a | | sem etapa de build |
| E2E | `pnpm run e2e` | antes do commit | `playwright test`, headless, sem MCP; medido: 1,3 s em 2026-12-09 (`node scripts/gates/gates-time.mjs`) |
| Auditoria de dependências | `pnpm audit --audit-level=high` | antes do commit | medido: 0,6 s em 2026-12-09 (`node scripts/gates/gates-time.mjs`) |
| Docs ligados ao código alterado | `node scripts/docs-check/docs-check.mjs diff` | na iteração | todo doc listado resolvido ([`docs-writing.md`](toolkit/rules/docs-writing.md)); medido: 0,4 s em 2026-12-09 (`node scripts/gates/gates-time.mjs`) |
| Links e âncoras dos docs | `node scripts/docs-check/docs-check.mjs links` | na iteração | medido: 0,1 s em 2026-12-09 (`node scripts/gates/gates-time.mjs`) |
| Catálogo | `node scripts/catalog/catalog-check.mjs` | na iteração | `toolkit/catalog.json` e as skills `k-*` dizem a mesma coisa ([`k-toolkit-biblioteca.md`](docs/implemented/processo/k-toolkit-biblioteca.md)); medido: 0,1 s em 2026-12-09 (`node scripts/gates/gates-time.mjs`) |
| Adaptadores | `node scripts/render/render.mjs --check` | na iteração | `.claude/agents`, `.opencode/agents`, `.mcp.json`, `.opencode/opencode.jsonc` e `permissions.deny` iguais ao render de `toolkit/`; para corrigir, rode sem `--check`; medido: 0,1 s em 2026-12-09 (`node scripts/gates/gates-time.mjs`) |

- **Teste na iteração.** Use `pnpm run test:affected` entre edições. Para ver a seleção, use
  `node scripts/gates/affected.mjs --list`. O recorte considera mudanças locais desde HEAD,
  inclusive novas e staged. Para mudanças já commitadas ou impacto incerto, use a suíte completa.
  Na rodada de commit rode diretamente o portão Teste, que inclui o recorte.
- **Quando rodar.** Enquanto itera numa mudança, rode só os portões "na iteração", que são rápidos. Antes de
  qualquer commit, rode **todos**, os "antes do commit" também.
- **Nunca mascare o código de saída.** Nada de `| tail`, `| head` ou `| grep` num portão: redirecione para
  arquivo, imprima o código e só então leia o log
  (`<comando> > "$TMPDIR/x.log" 2>&1; echo "EXIT: $?"; tail -20 "$TMPDIR/x.log"`).
- **Commit só com todos os portões verdes**, condicionado ao código de saída de cada um, não à leitura do `echo`.
- Rode os portões da **raiz** do repositório.
- Regras completas: [`toolkit/rules/verification.md`](toolkit/rules/verification.md).

## Convenções

- **Idioma:** identificadores em inglês no código; comentários, docs em `docs/` e texto de interface em
  português do Brasil. Itens vindos de upstream (ECC, Tech Leads Club, Vercel) mantêm o idioma de origem.
- **Comentários explicam o porquê**, nunca o quê. Sem código morto, sem import sem uso.
- **Erros nunca são engolidos.** Erro tipado, levado à interface ou ao log com contexto; um `catch` vazio é
  defeito.
- **Segredos** nunca entram no repositório; `.env` com valor real, cookie e storage state nunca são versionados.

## Branches protegidas

- `main`

## Como trabalhar

Você é dono e mantenedor de longo prazo do código que a tarefa toca: a forma dele é decisão sua. Se o
resultado mais simples pede reorganizar o que já existe no caminho da tarefa, reorganize em vez de remendar
ao lado, e avise no plano da spec quando der para prever. Problema fora do caminho da tarefa é registrado
na entrega, não corrigido.

**Termine o trabalho.** Depois da spec aprovada, siga até a entrega. Erro, timeout, teste quebrado e
ferramenta falhando são obstáculos comuns: ache a causa e resolva com o acesso que você tem. Não ofereça
para esperar e não peça de novo o que já foi aprovado.

**Não precisa de ok:** ler e buscar no repositório; rodar portões e testes; repetir um comando que falhou;
criar e editar arquivos dentro do escopo aprovado; chamar subagentes; commit e push na branch da sessão com
os portões verdes; escolhas técnicas rotineiras (nomes, estrutura interna, ordem das etapas).

**Peça ok antes de:** implementar uma spec que ainda não foi aprovada; mudar comportamento, contrato ou
escopo aprovados; graduar uma spec; abrir um PR; mudar uma regra de arquitetura; adotar um item do catálogo;
fazer uma operação destrutiva ou difícil de desfazer. Um bloqueio deliberado (arquivo marcado para não
tocar, acesso negado, comando barrado por um hook) não é obstáculo a contornar: diga o que encontrou e
procure outro caminho.

**Prova.** Só diga que algo funciona se você viu funcionar. O que não deu para conferir, diga que não
conferiu.

**Relatório.** A entrega começa pelo resultado, em frases curtas, para quem não viu as chamadas de
ferramenta nem os arquivos abertos.

## Workflow

O contrato da `k-task` está em `toolkit/lifecycle/`. Os portões incluem `docs-check diff` e `docs-check links`.

As etapas, as peças de cada uma e as iniciativas com roadmap estão em
[`feature-lifecycle.md`](toolkit/rules/feature-lifecycle.md). Os docs seguem
[`docs-writing.md`](toolkit/rules/docs-writing.md); a manutenção dos que ficaram para trás é a `k-audit-docs`.

- **Commits:** Conventional Commits (`feat:`, `fix:`, `docs:`, `chore:`, `refactor:`, `test:`, `ci:`, `perf:`).
- **Uma branch por sessão.** Commit por fatia e **push depois de cada commit**. Antes de trabalhar numa branch
  citada na tarefa, confira-a no remoto (`git ls-remote --heads origin <nome>`); se não existir ou divergir da
  branch da sessão, **pare e pergunte**.
- **PR só quando a pessoa pede** aquele PR na conversa.
- **Graduação só com aprovação humana explícita na sessão**; o agente pergunta e nunca se autogradua.
- Detalhe de git: [`git-workflow.md`](toolkit/rules/git-workflow.md).

### Ativação seletiva

Em `toolkit/rules/`, Claude Code e OpenCode carregam de início `security.md` e `verification.md`.
Rode portões sem pipe e confira o código de saída. Leia a seção aplicável antes de agir. Use `testing.md` para testes, `code-review.md` para revisão,
`docs-writing.md` para docs, `git-workflow.md` para Git e `verification.md` para portões.
Na `k-task`, siga também as leituras obrigatórias por fase. Não percorra a pasta por rotina.

Para diagnóstico, verificação local ou ajuste delimitado e reversível com escopo já autorizado,
trabalhe diretamente. Inspecione o caminho afetado, teste, revise o diff e relate evidências.
Mantenha os portões e aprovações do projeto. Em UI, confira teclado e largura afetada.
Use `k-task` por pedido explícito, requisito em aberto, mudança de contrato, risco de segurança,
migração ou impacto entre módulos. Se surgir um desses sinais, reavalie antes de ampliar o escopo.
Na `k-task`, preserve as fases e os papéis independentes.
Carregue outras skills só por pedido ou lacuna concreta. Use `k-ui-design` para composição nova
ou referência visual e `k-verify` para base incerta ou verificação complexa. Leia só as referências
necessárias à decisão atual.

## Decisões

Toda decisão técnica fica na seção **Decisões** do doc de arquitetura ou de produto que ela afeta, no mesmo PR
da mudança: **o quê / por quê / alternativa rejeitada**, em 2 a 6 linhas. Sem ADRs numerados, sem ledger; o
porquê extenso vai na descrição do PR. Decisão que o agente propôs e a pessoa ainda não aprovou é escrita como
proposta.

## Toolbox

A biblioteca de skills fica em `.agents/skills/k-*`, com origem e licença em
[`toolkit/catalog.json`](toolkit/catalog.json). O inventário do que é só do Claude Code (agents, commands,
hooks) está em [`.claude/README.md`](.claude/README.md).
