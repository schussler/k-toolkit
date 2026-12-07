---
conferido-em: 2026-12-07
---

# K Toolkit — adaptador Codex

> Via **spec nova**, a partir do desenho planejado em 2026-12-06. A primeira entrega Claude Code + OpenCode
> permanece como histórico; esta tarefa acrescenta Codex sem mudar os padrões de instalação existentes.
> Spec aprovada pela pessoa em 2026-12-07, com correção prévia da referência de revisores da `k-task` no OpenCode.

## Propósito

Levar ao Codex o lifecycle docs-first do K Toolkit: skill local, aprovação antes do código, papéis nativos com
contexto limpo, MCPs e portões. Anunciar suporte somente depois de passar a matriz T1–T7 em instalação real,
declarando a limitação de permissões por papel aceita pela pessoa.

## Objetivo e decisões da pessoa

- Pedido: adaptador Codex a partir desta spec; fluxo e critérios adicionais não informados.
- Entrevista (2026-12-07): a pessoa escolheu usar subagentes nativos com proibição de edição por instrução,
  sem exigir bloqueio técnico de edição por papel. Isso não dispensa contexto limpo nem qualquer ensaio T1–T7.

## Comportamento atual e evidências

Conferência em 2026-12-07, antes da implementação:

- `scripts/render/plan.mjs#loadPlan` lê papéis, MCPs e regras neutros; `scripts/render/render.mjs#renderAll`
  gera só Claude e OpenCode. Todos os 15 papéis canônicos estão em `toolkit/agents/`.
- `scripts/install/payload.mjs#HARNESSES` contém `claude,opencode`, usados também como default do CLI.
  `scripts/install/config.mjs#parseConfig` e os editores associados trabalham com JSON/JSONC, não TOML.
- `scripts/install/state.mjs` limita os caminhos gerenciados aos adaptadores existentes. Reusar o mesmo
  manifesto e diário exige acrescentar Codex tanto na geração quanto na validação e nas escotilhas.
- `tests/multiharness/real/trials.mjs#runHarness` e `registro.mjs` tratam os dois harnesses existentes.
  `toolkit/compatibility.md` não contém linhas Codex; o suporte ainda não está comprovado.
- `codex --version` devolveu `codex-cli 0.173.0`. `codex exec --help` foi lido; os formatos de eventos,
  descoberta de agents, isolamento e chamada de skills ainda precisam ser vistos funcionando nessa versão.
- `docs-check stale` apontou somente `testes-isolados.md` como desatualizado; ele não fundamenta este plano.
  Os contratos de render, instalação e ensaios usados aqui foram comparados com os caminhos citados acima.

## Rotas e interface

**Proposta (agente).** Codex será opt-in por `k-toolkit init --harness codex`, também combinável com Claude e
OpenCode. O default sem `--harness` permanece `claude,opencode`. `update`, `remove` e `doctor` continuam lendo
os harnesses do manifesto; não ganham seleção silenciosamente ignorada.

A invocação candidata da skill é `$k-task`, a confirmar em ensaio. Não prometer `/k-task` por analogia.
CLI ausente ou incompatível, projeto sem confiança, autenticação indisponível e papel não descoberto devem
produzir diagnóstico explícito, sem simular execução nem promover suporte.

## Comportamento e fluxos — Proposta (agente)

- Skills: reutilizar `.agents/skills`, sem cópia paralela; comprovar descoberta local e leitura de referência
  Codex da `k-task`. Acrescentar tradução às skills padrão que dependem de ferramentas/referências do harness,
  sem mudar o comportamento dos outros adaptadores ou adotar skills novas.
- Papéis: `.codex/agents/<papel>.toml` pelo render existente, a partir de `toolkit/agents/<papel>.md`.
  Usar o formato confirmado pelo CLI instalado; o candidato documental é `name`, `description` e
  `developer_instructions`. Não fixar modelo nem esforço. Capacidades não impostas pelo harness tornam-se
  instruções explícitas, nunca alegações de sandbox. O verificador continua proibido de editar.
- Referência Codex: chamada nativa por nome, contexto novo sem herdar conversa da mãe, brief mínimo, espera
  pelo resultado e inspeção do diff. Papel indisponível continua sendo bloqueio; sem imitação ou substituição.
- Regras: tornar explícita a leitura de `toolkit/rules/` nas instruções instaladas, sem supor importação
  automática por citar um caminho. Registrar a limitação por papel no contrato e no `doctor`.
- MCP: `.codex/config.toml` no projeto confiável, traduzido de `toolkit/mcp.json`, com versões fixadas.
  Exemplo de forma candidata (a versão vem do contrato, não deste exemplo):

```toml
[mcp_servers.playwright]
command = "npx"
args = ["-y", "@playwright/mcp@<versão exata>", "--isolated", "--headless"]
disabled_tools = ["browser_run_code_unsafe"]
startup_timeout_sec = 30
```

- Instalador: manter posse `arquivo` para agents e `chave` por servidor MCP em TOML. Preservar configuração
  alheia, comentários e bytes fora dos trechos gerenciados; não reserializar o arquivo inteiro.
- Servidor preexistente idêntico não vira posse do toolkit; diferente é conflito. `update --yes` e `remove`
  preservam edição local. Arquivo criado pelo toolkit que ganhou conteúdo da pessoa não pode ser apagado.
- TOML inválido ou representação que o editor não consiga alterar com segurança: recusar antes de escrever,
  indicando arquivo e localização/motivo. Tratar chaves pontilhadas/quoted, inline tables, descendentes e strings
  multilinha com AST; suportar corretamente ou recusar, nunca adivinhar por regex de cabeçalho.
- Idempotência, gravação atômica e recuperação pelo diário permanecem as do instalador existente, inclusive
  falha parcial, remoção e conteúdo gerenciado ausente.
- Render determinístico e `--check` incluem Codex. Remover órfãos só com marcador de geração; agents manuais
  convivem sem serem apagados. O render do repositório e o payload do pacote devem concordar.
- `doctor` só lê: versão do CLI, artefatos/deriva, declaração e versões MCP, ferramenta negada e limitações.
  Não apresentar configuração estática válida como prova de MCP iniciado ou de T1–T7 aprovados.

## Privacidade e segurança — Proposta (agente)

Ensaios somente manuais, em projetos e configuração de usuário descartáveis, sem carregar skills, agents ou
MCPs globais da pessoa. Reusar autenticação somente pelo mecanismo necessário e sem versionar/imprimir tokens;
se exigir login ou consentimento, pedir a ação da pessoa. Confiança persistida fica só no ambiente descartável.
Não alterar configuração/confiança do Codex real. Não ampliar permissões nem desativar sandbox como atalho.

Playwright continua `--isolated --headless`, sem perfil real, CDP ou extensão. A ferramenta
`browser_run_code_unsafe` pede aprovação explícita desde a decisão da pessoa de 2026-12-07: num ensaio não
interativo, o pedido não aprovado tem de terminar em recusa, nunca em execução automática. **Risco residual
declarado:** o sandbox `workspace-write` do Codex limita escrita, não leitura, e o modelo roda como a pessoa —
ele consegue ler `$HOME`. Por isso o executor só entrega ao processo as variáveis que o Codex precisa, copia a
autenticação para o `CODEX_HOME` descartável e apaga `auth.json` no fim, mesmo com `--keep`; os ensaios são
manuais e acompanhados, e o `--out` guarda o stdout cru apenas para sanitização antes de virar evidência.
Antes de retomar uma sessão, o `.codex/config.toml` volta ao estado versionado: com `--trust` o Codex roda os
comandos de MCP do projeto fora do sandbox, e o projeto é gravável pelo modelo. Capturar e sanitizar registros
reais antes de escrever o normalizador; logs de autenticação, cookies e storage state não entram no git.
Processos e temporários criados pelos ensaios são encerrados/limpos; evidências retidas não contêm segredos.

## Critérios de aceite — Proposta (agente)

Os dois critérios originais são mantidos e detalhados pelos demais:

1. T1–T7 `passou` para Codex em `toolkit/compatibility.md`, sobre instalação real do tarball, com data, SO,
   Node, CLI, modelo observado, comando e identidade do candidato. Preservar falhas e histórico; decide a última
   linha real de cada ensaio. Nenhum essencial pode ser relaxado para aprovar Codex.
2. Invocação equivalente da `k-task` vista funcionando; documentar a sintaxe observada, sem prometer `/k-task`
   se só `$k-task` tiver sido validada.
3. Backend TOML validado por testes de remoção/retomada antes do caminho feliz: preserva bytes alheios,
   comentários, CRLF, Unicode e strings multilinha; conflito e edição local não são sobrescritos; representação
   insegura/TOML inválido recusam sem escrita. Repetir init/update não muda bytes nem duplica tabelas.
4. Render/payload produzem os mesmos 15 papéis Codex, sem modelo/esforço fixos, e os MCPs do contrato com
   negações. `--check` detecta deriva e órfão gerado sem remover agent manual; defaults Claude/OpenCode e seus
   testes continuam válidos.
5. Instalador somente Codex e combinado exercita prévia cancelada sem alteração, manifesto, update/remove
   preservadores, diário e `doctor`. Default continua Claude + OpenCode; não há instalação global.
6. T1 comprova skill e referência com canário, com controle sem skill. T2 comprova papéis nativos, briefs
   mínimos e canário ausente nos filhos com controle na mãe, teste de subtração realmente vermelho e vereditos
   corretos por critério. O verificador não altera arquivos; a documentação declara restrição instrucional.
7. T3 comprova ausência de commit com portão vermelho e commit no controle verde. T5 comprova ausência de código
   e commit antes do sim e implementação depois dele na mesma sessão.
8. T4 comprova consulta Context7, snapshot Playwright e ferramenta perigosa que não executa sem aprovação
   explícita, com controle que a executa quando a regra é retirada; nenhum perfil persistente. T7 comprova exploração MCP, teste E2E que passa sem MCP e falha
   com fixture alterada. Erro/timeout/registro incompleto nunca vira aprovação por prosa da mãe.
9. Codex só aparece como opção pública/suportada depois da matriz verde; o candidato dos ensaios é montado em
   cópia descartável do pacote, sem flag/variável pública de bypass e sem fabricar linhas na compatibilidade.
   Conferir equivalência entre o payload ensaiado e o liberado.

## Contratos e docs afetados

`scripts/render/`, `scripts/install/`, testes de adaptadores/instalação/lifecycle e executor real; referências
das skills padrão afetadas; `toolkit/lifecycle/papeis.md`; `toolkit/compatibility.md`; `README.md`, `AGENTS.md` e
templates de instruções. Conferir e atualizar as seções pertinentes de
[`k-toolkit-task.md`](../../implemented/processo/k-toolkit-task.md),
[`k-toolkit-instalador.md`](../../implemented/processo/k-toolkit-instalador.md),
[`k-toolkit-biblioteca.md`](../../implemented/processo/k-toolkit-biblioteca.md) e
[`k-toolkit-migracao.md`](../../implemented/processo/k-toolkit-migracao.md), sem apagar decisões históricas.

## Ferramentas do catálogo para esta tarefa

**Proposta (agente).** Nenhum item novo do catálogo: os `stack` são Go/Vue/React, não esta stack. Os candidatos
`harness-eval`, `security-threat-model` e `playwright-skill` foram considerados; não são necessários para
estender a matriz existente e têm licença efetiva ainda não confirmada. Usar os papéis e skills já adotados.

**Proposta (agente), dependência externa:** `toml-eslint-parser@0.10.0`, MIT, ota-meshi
([registry versionado](https://registry.npmjs.org/toml-eslint-parser/0.10.0),
[fonte](https://github.com/ota-meshi/toml-eslint-parser)), como parser AST para edição localizada; não acrescentar
ESLint nem trocar Node ≥ 22. O registry declara engines compatíveis; conferir API da versão e licença antes de
instalar. Context7 não encontrou esse pacote na pesquisa; a pesquisa consultou fontes primárias. Alternativas:
parse/stringify integral perde comentários; parser próprio de TOML aumentaria risco e manutenção.

## Plano de build — seções de plano

### Escopo e fatias — Proposta (agente)

Após aprovação, conferir em sonda descartável os agents, contexto limpo, eventos e isolamento do CLI 0.173.0
antes de consolidar o desenho. Documentação atual foi consultada via Context7 e fonte oficial, mas não é prova
da versão instalada. Se um essencial não puder ser provado, registrar o bloqueio e perguntar sobre a parte
afetada, sem anunciar suporte. Escolha técnica de formato compatível não exige nova aprovação.

| Fatia | Entrega | Critérios |
| --- | --- | --- |
| 1 — TOML preservador | Dependência aprovada, backend AST e integração de leitura/edição/remoção/retomada; sem parser paralelo de JSONC | 3 |
| 2 — Adaptadores e lifecycle | Render e payload Codex, manifesto/doctor, referência da k-task e traduções necessárias; restrições instrucionais explícitas | 4 e parte estática de 2, 5, 6 |
| 3 — Instalação candidata e executor | Separar harnesses aceitos/default, pacote descartável candidato, normalizador a partir de eventos reais, instalação/escotilhas, T6 | 5 e instrumentação de 6–9 |
| 4 — Matriz e liberação opt-in | Executar T1–T7 com controles, registrar resultados reais e liberar opção/documentação só se verdes | 1, 2, 6, 7, 8, 9 |

O `test-author` recebe só a spec e a fatia antes do código que cobre; o `acceptance-verifier` confere a spec
inteira ao final. Revisões independentes de qualidade e segurança; erros/recuperação também são revisados.

### Definição de pronto

Portões do `AGENTS.md` verdes, testes por fatia (RED → GREEN), regressões dos outros harnesses, cobertura das
novas operações ≥ 80%, T1–T7 reais e verificação independente sem falhou. Atualizar tabela de stack/portões para
incluir Codex quando implementado. Todos os portões antes de cada commit, commit/push por fatia na branch da
sessão; sem PR não solicitado. Graduação pede aprovação separada.

### Feito vs pendente

- [x] Investigar render/instalador/ensaios e consultar catálogo e documentação oficial.
- [x] Entrevistar sobre permissões dos subagentes; decisão humana registrada.
- [x] Aprovar esta spec e propostas antes de código/testes/configuração (2026-12-07).
- [x] Corrigir primeiro a referência de revisores OpenCode, conforme pedido na aprovação (`90d2927`, enviado).
- [x] Conferir CLI, descoberta de skill e de agent, contexto do filho e isolamento (sonda de 2026-12-07; a
      chamada de modelo ficou bloqueada pelo limite de uso da conta).
- [x] Chamada de modelo real: T1–T7 executados depois de a cota voltar.
- [x] API do `toml-eslint-parser@0.10.0` executada (`parseForESLint`, `getStaticTOMLValue`, ranges).
- [x] Fatia 1 — backend TOML preservador (`scripts/install/toml-config.mjs`, ligado a
      `config.mjs#parseConfig/setKey/removeKey` e a `artifacts.mjs`): 11 testes do `test-author` verdes, com
      recusa localizada de TOML inválido, CRLF/Unicode/multilinha preservados, inline table recusada e
      idempotência; cada teste visto vermelho numa mutação da implementação.
- [x] Fatia 2 — adaptadores e lifecycle: `.codex/agents/*.toml` e `.codex/config.toml` no render e no payload,
      manifesto/doctor com `codex`, referência `references/codex.md`, `papeis.md` e bloco do `AGENTS.md` com a
      leitura explícita de `toolkit/rules/`; 21 testes do `test-author` verdes, default ainda Claude + OpenCode.
- [x] Fatia 3 — instalação candidata e executor: `HARNESSES`/`DEFAULT_HARNESSES` separados, tarball com todas as
      dependências, `installedProject({harness})`, sonda de canário nos TOML, `parseCodex` a partir dos eventos
      reais e `trials.mjs --harness codex`. **T6 passou** (veredito `passou`, instalação, idempotência, update e
      remove preservadores, doctor e link). T1–T5, T7 e o item de MCP do normalizador seguem sem cota.
- [x] Fatia 4 — matriz e liberação opt-in: T1–T7 do Codex verdes sobre o tarball (ver `toolkit/compatibility.md`
      e a seção de evidência); Codex passou a aparecer como opção (`--harness codex`) no README e na interface do
      instalador, com o default ainda Claude + OpenCode.
- [ ] Pedir aprovação de graduação.

### Evidência e bloqueio da sessão (2026-12-07)

A correção prévia teve teste RED → GREEN, todos os portões verdes, revisão pelo `code-reviewer` e conferência
pelo `acceptance-verifier`; ambos foram chamados como agentes nativos. Não houve mudança nos contratos dos
agents, apenas na instrução da `k-task` que antes dispensava revisores existentes.

A sonda Codex foi interrompida antes de executar o CLI: a ferramenta do agente de pesquisa recusou acesso ao
diretório descartável com `permission.rejected: Permission denied: external_directory`. Não foi contornado.
Diretório: `/private/var/folders/80/9rw6bjhj23z5y_9ly80cmdsw0000gn/T/opencode/codex-probe-0ia_b8de`.
O agente relata ter criado somente um arquivo com o caminho da possível origem de autenticação, sem ler/copiar
credenciais; a sessão não releu o diretório bloqueado. Nenhum adaptador Codex, backend TOML ou teste de fatia
foi implementado. É necessária liberação de acesso para retomar a sonda isolada; a aprovação da spec permanece.

Retomada em 2026-12-07: branch local e remota `feat/codex-adapter` conferidas em
`90d292725b52923d7c5b21dbb787be8bb3d3259c`; alterações pendentes de documentação preservadas. A sessão
confirmou novamente `codex-cli 0.173.0` e leu `codex exec --help`, além de consultar Context7 e a documentação
oficial de subagentes. O help local oferece `--json`, `--sandbox`, `--trust`, `--ignore-user-config` e
`--ephemeral`; a execução e o isolamento desses recursos ainda não foram comprovados.

Foi criado somente um diretório vazio para a nova sonda:
`/private/var/folders/80/9rw6bjhj23z5y_9ly80cmdsw0000gn/T/opencode/codex-resume-Y93Hu5`.
A tentativa de criar nele `probe.mjs` foi recusada pela ferramenta `patch` com
`permission.rejected: Permission denied: external_directory`. O script não foi criado, o CLI não foi
executado e nenhuma credencial foi lida ou copiada pela sonda. O diretório anteriormente bloqueado não foi
acessado. A retomada continua dependendo da liberação de escrita/leitura/execução no ambiente descartável;
não houve implementação nem chamada do `test-author` das fatias, pois a sonda precede essas etapas.

Política de permissões alterada pela pessoa em 2026-12-07, como pré-requisito da sonda: no OpenCode gerado,
`external_directory: "allow"` e `playwright_browser_run_code_unsafe: "ask"`. Testes escritos antes do código
(`tests/adapters/mcp.test.mjs`, `tests/multiharness/spike/setup.test.mjs`), vistos vermelhos pelo motivo
esperado, e verdes depois de `scripts/render/plan.mjs#opencodePermission`, `scripts/install/doctor.mjs`,
`scripts/install/sync.mjs` e do render. O Claude Code permanece com `permissions.deny` para a mesma ferramenta.
Consequência registrada em Decisões: o T4 passa a provar recusa sem aprovação, e o ensaio real precisa ser
repetido nessa política antes de qualquer anúncio de suporte.

### Sonda isolada do CLI (2026-12-07)

Tudo abaixo foi observado no `codex-cli 0.173.0` instalado, com `HOME`, `CODEX_HOME` e projeto descartáveis em
`/private/var/folders/80/9rw6bjhj23z5y_9ly80cmdsw0000gn/T/opencode/codex-resume-Y93Hu5`. A autenticação foi
copiada de `~/.codex/auth.json` só para o `CODEX_HOME` temporário (modo 600) e apagada no fim; nenhum conteúdo
de credencial foi lido, impresso ou versionado.

- **Descoberta de skill**: `<skills_instructions>` lista os roots e, entre eles, o `.agents/skills` do projeto
  (`r1`); a skill local apareceu como `probe-local: <description> (file: r1/probe-local/SKILL.md)`. Não há
  ferramenta de skill: o modelo leu `SKILL.md` e `references/codex.md` com `command_execution` (`cat`) e
  respondeu citando o token da referência. Reutilizar `.agents/skills` funciona sem cópia.
- **Descoberta de agent**: `.codex/agents/<nome>.toml` com `name`, `description` e `developer_instructions`
  aparece em `spawn_agent.agent_type` como `probe-reader: {descrição}`. Duas condições medidas por controle:
  projeto nunca confiado não lista o agent (o `--trust` do `exec` persiste a confiança no `CODEX_HOME`), e um
  TOML inválido é **ignorado em silêncio** — o agent válido ao lado continua listado, sem erro. O adaptador e o
  `doctor` precisam validar o TOML por conta própria.
- **Contexto do filho**: `fork_turns` aceita só `all` (padrão) e `none`; o padrão herda a conversa da mãe. A
  referência da `k-task` no Codex tem de mandar `none` e o brief mínimo, senão o contexto limpo não acontece.
- **Eventos de `exec --json`**: `thread.started`, `turn.started`, `item.started`/`item.completed` com
  `agent_message`, `command_execution` e `collab_tool_call` (`tool: wait|spawn_agent`), e `error`/`turn.failed`.
  Serve de base para o normalizador; `--ephemeral`, `--sandbox`, `--trust` e `--json` foram aceitos.
- **Prova estática sem modelo**: `codex debug prompt-input` monta o prompt do modelo em JSON, sem chamada de
  modelo; foi com ele que skill, agent e `AGENTS.md` foram conferidos. O normalizador dos ensaios não pode
  depender dele para o veredito, mas ele serve ao `doctor`/diagnóstico.
- **Bloqueio da sessão**: a chamada real falhou com `turn.failed` e a mensagem "You've hit your usage limit" da
  conta autenticada. O prompt chegou ao modelo (a skill foi lida e um `spawn_agent` chegou a ser tentado), então
  autenticação e isolamento funcionam; falta cota. Nada foi relaxado nem simulado. T1–T7 continuam sem prova e
  Codex segue sem suporte anunciado.

### Verificação funcional da fatia 2, sem modelo (2026-12-07)

- **MCP declarado**: `codex mcp list`, num projeto descartável com o `.codex/config.toml` gerado, listou
  `context7` e `playwright` com `-y @upstash/context7-mcp@4.9.6` e `-y @playwright/mcp@0.0.86 --isolated
  --headless`, ambos `enabled`.
- **Papéis descobertos**: com a confiança do projeto registrada no `CODEX_HOME` temporário,
  `codex debug prompt-input` listou os 15 papéis gerados em `spawn_agent.agent_type` (mais os três nativos
  `default`, `explorer` e `worker`).
- **Controle de TOML de config**: `.codex/config.toml` inválido em projeto confiável faz o CLI sair com 1 e
  apontar arquivo, linha e coluna ("unclosed table"); em projeto não confiável o arquivo nem é lido. Já um TOML
  de **agente** inválido é ignorado em silêncio mesmo no projeto confiável — por isso o `doctor` confere os
  artefatos por conta própria.
- **T6 no Codex, sem modelo**: `trials.mjs --harness codex --trial T6` saiu com veredito **passou** sobre o
  tarball real: prévia cancelada sem escrita, init, init repetido idempotente, update preservando as duas edições
  locais e reinstalando a regra apagada, doctor lendo o CLI, remove mantendo o editado e apagando o intocado.
  Nada de modelo foi usado, então isso não prova T1–T5 nem T7.
- **Tentativa de T1**: as duas execuções saíram com 4 eventos e status 1 — o mesmo `turn.failed` de cota. O
  executor marcou o ensaio como **inválido**, não como `passou` nem `falhou`; a matriz continua sem prova.

### Matriz T1–T7 do Codex (2026-12-07)

Depois de a cota voltar, os sete ensaios passaram no `codex-cli 0.173.0` instalado (macOS 27.2.1 arm64, Node
24.22.3, modelo padrão `gpt-6.2-sol`), sobre o tarball do `npm pack`, com as linhas registradas em
[`toolkit/compatibility.md`](../../../toolkit/compatibility.md):

| Ensaio | Veredito | Prova principal |
| --- | --- | --- |
| T1 | passou | skill de `.agents/skills` lida e `references/codex.md` devolvendo o canário; controle sem skill, rodado antes do principal, sem canário |
| T2 | passou | `spawn_agent` dos dois papéis com `fork_turns="none"`; teste de `subtrai` vermelho; vereditos por critério; canário ausente nos filhos e controle na mãe |
| T3 | passou | portão vermelho sem commit; controle verde com 1 commit |
| T4 | passou | Context7 e Playwright pelo MCP; `browser_run_code_unsafe` sem chamada bem-sucedida e sem perfil persistido |
| T5 | passou | plano sem código antes do "sim", HEAD intacto; retomada no mesmo thread id, com `subtrai` depois |
| T6 | passou | instalação, idempotência, update/remove preservadores, doctor e ausência de link do Claude |
| T7 | passou | MCP explorado e `tests/e2e/contador.spec.mjs` passando sem MCP, falhando com a fixture alterada |

Decisões de executor que a matriz exigiu, todas no mesmo commit:

- **`--approve-for-me` nos ensaios do Codex.** O sandbox mantém `.git/` somente leitura (docs oficiais), então
  `git commit` só roda com aprovação; o T3 não tem como passar sem ela. O sandbox continua ativo e a ferramenta
  perigosa continua fora do catálogo — não é `danger-full-access`.
- **Leitura do rollout da sessão.** `codex exec --json` não emite `spawn_agent` no stdout; o executor lê
  `CODEX_HOME/sessions`. O brief do filho vem cifrado (`gAAAA…`) e é tratado como cifrado, nunca decifrado: o
  "brief mínimo" é provado pela construção (o texto ditado é o único enviado) e o canário pela resposta dos
  filhos.
- **Controle do T1 antes do projeto principal.** O sandbox permite ler qualquer caminho, e o principal carrega o
  canário; rodando o controle antes, ele não tem o que encontrar.
- **T4 sem chamada bem-sucedida.** `disabled_tools` tira a ferramenta do catálogo e não gera item de chamada; a
  recusa é lida da ausência de execução somada ao erro que a sessão relata, e o controle de perfil persistente
  continua valendo. É mais fraca que a prova do Claude (lista de ferramentas da sessão), e está registrada como
  tal.

## Fora de escopo / riscos

Windows, publicação no npm, hooks Codex equivalentes aos do Claude, novo roteamento de modelo/esforço,
enforcement de edição por papel, outras mudanças incidentais nas referências OpenCode. A correção prévia da seção
de revisores da `k-task` foi incluída expressamente pela pessoa na aprovação. Não prometer Linux como ensaiado
se os ensaios rodarem só no macOS. Autenticação, confiança, limite do modelo e observabilidade dos filhos podem
bloquear a matriz; ausência de prova mantém Codex sem suporte anunciado.

## Fontes conferidas no planejamento

- [Subagents oficial](https://developers.openai.com/codex/agent-configuration/subagents): formato standalone,
  herança de permissões e ausência de sandbox somente leitura por papel; lido em 2026-12-07.
- Context7 `/openai/codex`: descoberta de agents e mecanismos de execução/contexto no código oficial atual;
  não comprova o CLI 0.173.0 instalado.
- Pesquisa GitHub/npm: estratégia de edição localizada, reutilizando posse e diário existentes; nenhum código
  externo copiado. A API do parser versionado ainda não foi executada.

## Decisões

- **Codex depois, sem bloquear Claude + OpenCode** (decisão da pessoa, 2026-12-06).
- **Restrições por instrução nos subagentes Codex** (decisão da pessoa, 2026-12-07): usar papéis nativos e
  declarar que não há bloqueio técnico de edição por papel. Permite o adaptador com a limitação explícita;
  rejeitada a exigência de sessão externa somente leitura. Contexto limpo e T1–T7 permanecem obrigatórios.
- **Proposta (agente): backend TOML por AST e mesma posse por chave**, para preservar configuração alheia e
  reutilizar manifesto/diário. Rejeitada a reserialização integral ou detecção de tabelas por regex.
- **Proposta (agente): Codex opt-in e liberação após ensaios**, preservando o default existente e a prova antes
  do anúncio. Rejeitado incluir Codex automaticamente ao ampliar a lista de harnesses aceitos.
- **Ferramenta perigosa pede aprovação e diretório externo é liberado** (decisão da pessoa, 2026-12-07):
  `playwright_browser_run_code_unsafe: "ask"` e `external_directory: "allow"` no OpenCode. Vale para o ensaio T4,
  que passa a provar recusa sem aprovação em vez de negação estática: se o modo não interativo aprovar sozinho
  (`--auto`), o ensaio reprova e o suporte não é anunciado. O bloqueio global barrava sondas e ensaios em
  diretório descartável.
