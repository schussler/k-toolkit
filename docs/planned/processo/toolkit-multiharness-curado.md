# K Toolkit — toolkit multi-harness com curadoria local

## Propósito

Instalar e manter o lifecycle do toolkit em projetos existentes para Claude Code, Codex e OpenCode, com instruções compartilhadas, uma biblioteca física de skills curadas e adaptações somente onde os harnesses divergem. Preservar a investigação de skills no dia zero e na retro sem depender do ECC como instalação ou catálogo obrigatório.

A pessoa aprovou a **curadoria inicial** (12 atuais + duas skills de design adaptadas como base; Go, Vue e React no catálogo por stack) em 2026-12-06 e confirmou a permanência do Context7. Também aprovou uma skill canônica de tarefa com adaptadores finos, a substituição dos nomes públicos mantidos pelo Kit por `/k-*` (começando por `/k-task`), o nome público **K Toolkit**, `/k-e2e` em todos os projetos, a integração do Playwright MCP e a ordem de liberação **Claude Code + OpenCode juntos; Codex depois**. Os demais pontos de integração abaixo ainda dependem de validação; essas aprovações não autorizam iniciar a implementação, abrir PR ou graduar a spec.

**Nome público:** K Toolkit. Usar `k-toolkit` como slug proposto de repositório/pacote/CLI; o prefixo curto `k-` identifica as entradas do toolkit, não a autoria original de cada conteúdo. Não expandir o `K` nem associá-lo à empresa em README, comandos, catálogo publicado ou metadados de distribuição. Remover o nome anterior das superfícies atuais que migrarem; não reescrever histórico Git nem tratar anonimização de autores como requisito desta mudança. Preservar as atribuições e licenças das skills incorporadas.

## Estrutura proposta

```text
AGENTS.md                   # instruções comuns e ponte para o contrato do toolkit
CLAUDE.md                   # @AGENTS.md e somente particularidades Claude
.agents/skills/k-*/         # única cópia física de SKILL.md, scripts e referências
.claude/skills/k-*          # symlink relativo → ../../.agents/skills/k-*
.claude/agents/             # adaptador Markdown dos papéis (Claude)
.claude/settings.json       # permissões que negam ferramentas MCP perigosas
.codex/config.toml          # MCP e opções; projeto precisa estar confiável
.codex/agents/<papel>.toml  # adaptador TOML dos papéis (Codex)
.opencode/opencode.jsonc    # MCP, permissões e fontes de skill
.opencode/agents/<papel>.md # adaptador Markdown dos papéis (OpenCode)
toolkit/lifecycle/          # classificação, spec, aprovação, TDD, aceite, graduação
toolkit/agents/             # contratos canônicos, legíveis por humano, de cada papel
toolkit/adapters/{claude,codex,opencode}/
toolkit/catalog.json        # inventário curado: origem, licença, ref, adaptações, dependências
toolkit/compatibility.md    # evidência datada dos ensaios por harness e versão
.mcp.json                   # Context7 e Playwright MCP no Claude
scripts/install/            # prévia, instalar, atualizar, diagnosticar, remover
scripts/docs-check/
scripts/verification/
tests/{lifecycle,install,multiharness}/
docs/{planned,in-progress,implemented}/
```

**Descoberta nativa confirmada na documentação oficial (2026-12-06):** OpenCode lê `.agents/skills` e `.claude/skills` como fontes de compatibilidade, sem link; Codex lê `.agents/skills` da raiz do repositório até o diretório atual e segue pastas de skill com symlink; Claude Code lê `.claude/skills` e aceita pasta de skill com symlink, carregando uma vez o mesmo alvo. Por isso a biblioteca física fica em `.agents/skills/` e **somente o Claude recebe links**. Não gerar cópias adicionais de skills por simetria de diretórios.

**Agentes não compartilham formato:** Claude usa Markdown em `.claude/agents/`, OpenCode usa Markdown com frontmatter próprio em `.opencode/agents/`, Codex usa TOML em `.codex/agents/`. O contrato comum vive em `toolkit/agents/<papel>.md` e cada adaptador traduz instruções, ferramentas, permissões e modelo; copiar o frontmatter Claude não é adaptação válida.

**Plataformas da primeira versão: macOS e Linux.** Se o symlink não for viável no sistema de arquivos, o instalador falha com mensagem explícita em vez de copiar silenciosamente; cópia gerenciada só entra se um ensaio comprovar que o harness não segue links.

**Ordem de liberação:** a primeira versão anuncia suporte a Claude Code e OpenCode **em conjunto**, somente após ambos passarem os ensaios de descoberta, MCPs, lifecycle, papéis independentes e portões documentais. Codex permanece como adaptador planejado, fora da promessa de suporte da primeira versão; liberá-lo depois exige os mesmos ensaios e não bloqueia Claude + OpenCode. A seleção oferecida pelo instalador acompanha os harnesses efetivamente suportados em cada versão, sem instalar um adaptador experimental como se estivesse validado.

## Fluxos e limites

- **Dia zero:** identificar stack e trabalho provável, consultar primeiro as 12 skills atuais, propor as pertinentes e apontar lacunas. Buscar candidatos externos sob demanda, não fazer importação automática.
- **Retro:** partir de fricção observada, verificar se uma skill curada pode melhorar; só então pesquisar fora. Propor melhorar, adotar ou criar, com procedência e risco. Adoção que altere o projeto depende de aprovação; resolver conflitos sem sobrescrever personalizações.
- **Fontes de pesquisa:** [Tech Leads Club](https://github.com/tech-leads-club/agent-skills), [Matt Pocock](https://github.com/mattpocock/skills/tree/main) e [ECC](https://github.com/affaan-m/ECC). São fontes de candidatos, não dependências em execução nem sincronização obrigatória. Registrar licença e ref **por item**, além de atribuição exigida, antes de incorporar conteúdo.
- **Context7:** manter o MCP de documentação já declarado em `.mcp.json` e a capacidade da `documentation-lookup`. Validar sua configuração **no projeto** para Codex e OpenCode, sem pressupor que os três leem `.mcp.json`; registrar dependência de rede e comportamento quando indisponível. O Context7 não é catálogo de skills nem substituto da descoberta no dia zero/retro. Distinguir cache de runtime do `npx` dos artefatos gerenciados pelo instalador; não instalar configuração MCP no home como fallback.
- **Playwright:** todos os projetos-alvo terão Playwright; incluir `/k-e2e` e a configuração local do Playwright MCP na instalação padrão, sem detecção condicional. O MCP serve à exploração interativa, inspeção de página/rede/console e reprodução assistida durante a sessão; `/k-e2e` cria e mantém testes Playwright versionados, executados diretamente pela suíte/CI, sem depender do MCP. Instruir a skill a converter descobertas úteis em testes reproduzíveis, não a tratar a navegação MCP como evidência suficiente de aceite.
- **Segurança e operação do MCP:** preferir `@playwright/mcp` com **versão exata registrada** no catálogo/manifesto (não `@latest`), Node.js 20+ e `--isolated` por padrão; apresentar versão, requisitos e permissões na prévia. O perfil persistente padrão do servidor grava cookies e logins no cache do usuário, portanto não ativá-lo implicitamente. Estado autenticado, `--extension`, CDP, perfil persistente e acesso a serviços sensíveis exigem escolha explícita; não versionar cookies/storage state nem segredos. Não habilitar `browser_run_code_unsafe` como capacidade padrão: executa JavaScript arbitrário no processo do servidor. Prever `doctor` para ausência de Node/browser, falha de inicialização e MCP não descoberto, sem confundir isso com falha da suíte E2E. O `npx` e o navegador podem usar caches próprios de execução fora do projeto; isso não autoriza o instalador a criar artefatos **gerenciados** no home nem garante ausência de cache externo.
- **Instalação:** apresentar prévia de caminhos, dependências, alterações e conflitos em projeto existente. Cancelamento não escreve. Não instalar artefatos gerenciados, cache do instalador ou configuração no home como fallback. Nunca substituir `AGENTS.md`, `CLAUDE.md`, hooks ou skills preexistentes sem resolução explícita.
- **Atualização:** distinguir arquivo gerenciado intacto de arquivo editado localmente por conteúdo/procedência. Prévia, resolução por item, execução idempotente e recuperação após falha parcial; remover apenas o que o toolkit comprova possuir e permanece intacto.
- **Lifecycle:** manter classificação da tarefa, uma parada de aprovação da spec quando aplicável, teste vermelho escrito por `test-author` de contexto limpo antes da implementação, portões de verificação, `acceptance-verifier` independente e graduação humana. Definir equivalentes verificáveis por harness; onde não houver equivalência, limitar o suporte em vez de declarar paridade.
- **Agentes atuais:** preservar como base os 15 agentes locais existentes em `.claude/agents/`, sem acrescentar uma equipe fixa de coordenador, PO, CTO ou múltiplos devs. Os papéis `test-author` e `acceptance-verifier` são os dois indispensáveis ao lifecycle nas vias aplicáveis; os demais continuam disponíveis conforme necessidade. Inventariar dependências e adaptar cada papel para outros harnesses somente após ensaio real; preservar o catálogo atual não equivale a prometer que todos os 15 já funcionam em Codex e OpenCode.
- **Documentação viva:** preservar o contrato de `docs/` documentado em [`verificacao-de-docs.md`](../../implemented/processo/verificacao-de-docs.md) e [`docs-writing.md`](../../../.claude/rules/common/docs-writing.md): frontmatter `codigo:`/`conferido-em`, vínculos por caminhos citados, `docs-check stale` antes de usar docs no planejamento, `docs-check diff` para reconciliar todo doc afetado por código alterado e busca manual dos docs sem vínculo detectável, `docs-check links` como portão, e uma linha por doc na entrega dizendo “atualizado” ou “conferido, sem mudança”. Não basta atualizar a data sem conferir o código. Migrar a auditoria intencional `/audit-docs` para uma entrada `/k-*` única, com aprovação própria antes de aplicar correções; manter aviso de docs desatualizados na abertura da sessão onde houver hook equivalente, sem tratá-lo como garantia de atualização. Os portões compartilhados devem funcionar também sem hook nos demais harnesses.
- **Documentação existente:** migrar referências a `.claude/ecc-sync/catalog.json`, `/sync-ecc-tools` e ECC obrigatório em comandos, regras, docs e testes de forma coerente; não apagar histórico implementado sem registrar a mudança de contrato.

### Entrada canônica `/k-task` — desenho aprovado

Converter o comando atual `.claude/commands/k0d3r-task.md` em **uma** skill física em `.agents/skills/k-task/`. Seu `SKILL.md` expõe entrada, classificação e ordem das fases, com referências carregadas sob demanda; `toolkit/lifecycle/` detém o contrato, e `toolkit/agents/` os papéis independentes. Não manter três corpos de prompt nem dois registros Claude com o mesmo nome.

- Preservar as vias sem spec, correção, ajuste pontual, editar spec/delta e spec nova. Só as vias que pedem spec fazem entrevista e usam `test-author`; as demais conservam seus critérios atuais de teste e documentação.
- Preservar aprovação explícita antes da implementação de uma spec e aprovação **separada** para graduação. Hooks do Claude podem reforçar portões, mas não são a fonte única do contrato.
- Substituir a varredura do catálogo ECC pela consulta local a `toolkit/catalog.json`; pesquisar as três fontes externas apenas quando houver lacuna. Propostas de adoção entram na aprovação pertinente, sem importação silenciosa.
- Ler stack, convenções e portões da configuração comum do projeto ligada por `AGENTS.md`, não de seções próprias do `CLAUDE.md`; Context7 continua como apoio da `documentation-lookup`.
- Exigir `test-author` de contexto independente antes do código nas vias aplicáveis e `acceptance-verifier` independente após portões verdes. Cada adaptador traduz invocação, ferramentas e permissões; quando não puder cumprir o contrato, declarar bloqueio ou suporte limitado, não substituir pelo autor da implementação.
- Usar scripts compartilhados para os portões e docs-check, com comandos concretos definidos pelo projeto. Relatar evidências e limitações por harness na entrega.
- Claude acessa o link em `.claude/skills/k-task`; OpenCode descobre a skill em `.agents/skills/` e pode receber um comando local **fino** para `/k-task`. Validar a invocação equivalente no Codex antes de prometer a mesma sintaxe nos três.

### Nomes públicos `/k-*` — convenção aprovada

Toda skill ou comando **distribuído e mantido pelo Kit** recebe um ID `k-<capacidade>` único, em minúsculas. Renomear arquivo/diretório, `name:` e referências internas de modo coerente; registrar no catálogo o ID novo e o nome de origem, sem alterar a atribuição ou a licença. Não manter duas skills com IDs antigo e novo: a migração deve atualizar chamadas, regras, documentação, links e testes, e sinalizar nomes antigos sem duplicar o lifecycle. Agentes internos (`test-author`, `acceptance-verifier`) têm nomes próprios de papel, não comandos `/k-*`.

| Capacidade | Nome público proposto |
| --- | --- |
| Lifecycle, retro e auditoria de docs | `/k-task`, `/k-retro`, `/k-audit-docs` |
| Pesquisa e docs atuais | `/k-search`, `/k-docs-lookup` |
| TDD e verificação | `/k-tdd`, `/k-verify` |
| Convenções, erros, segurança e API | `/k-coding`, `/k-errors`, `/k-security`, `/k-api` |
| Commit, PR, contexto e compactação | `/k-commit`, `/k-pr`, `/k-context`, `/k-compact` |
| Design e revisão de UI | `/k-ui-design`, `/k-ui-review` |
| Catálogo por stack | `/k-go`, `/k-go-test`, `/k-vue`, `/k-react`, `/k-react-test` |
| E2E padrão | `/k-e2e` |

Para outros comandos mantidos pelo Kit, aplicar a mesma convenção quando migrarem; não expor um comando específico do ECC apenas para preservar o nome antigo. Os nomes acima são IDs propostos dentro da convenção aprovada e devem ser validados quanto a colisões com entradas já presentes em projetos existentes.

## Curadoria inicial — recorte aprovado, integrações a validar

**Mantidas:** as 12 skills listadas em `.claude/README.md` (`search-first`, `documentation-lookup`, `tdd-workflow`, `verification-loop`, `coding-standards`, `error-handling`, `security-review`, `api-design`, `conventional-commit-review`, `pr-body`, `context-budget`, `strategic-compact`). Sua migração exige revisar caminhos e dependências Claude/ECC, não apenas mover arquivos.

**Instalação padrão adicional aprovada:** adaptar `frontend-design` (criação) e `web-design-guidelines` (revisão) do TLC. A primeira deve respeitar o design system, os tokens e a marca já existentes, sem impor estética ou fontes novas. A segunda precisa de referências portáveis e regras contextuais com achados fundamentados, não uma lista de reprovações automáticas. Conferir licença de cada origem antes de copiar. `make-interfaces-feel-better` pode informar referências de acabamento da primeira, sem gatilho concorrente.

**Catálogo de stack solicitado (não instalado universalmente):** incluir `golang-patterns`, `golang-testing` e `vue-patterns` do CRM-v0, mais `react-patterns` e `react-testing` da MN-Clinic, após revisão de conteúdo, procedência e caminhos. Comparar `react-performance` da MN-Clinic com `react-best-practices` e `react-composition-patterns` do TLC para evitar duplicar orientação de performance e composição. Ativar por stack detectada e escolha da pessoa; presença no catálogo não significa instalação ou aplicação automática.

**Instalação padrão de E2E:** adaptar `e2e-testing` como `/k-e2e` em todos os projetos e incluir Playwright MCP para cada harness selecionado na prévia da instalação. Se Playwright ou seus navegadores ainda não estiverem preparados, apontar a dependência e o comando de preparação no diagnóstico; não omitir a skill nem modificar dependências do projeto silenciosamente.

**Catálogo por demanda, não instalado universalmente:** `browser-qa` para QA pós-deploy, `design-system` para criar/auditar sistemas visuais, `security-threat-model` para modelagem de ameaças e `harness-eval` para auditoria opt-in do toolkit. Avaliar `accessibility` e o papel `a11y-architect` sem duplicar o revisor de UI. `e2e-runner` é um agente Claude que prefere Agent Browser e traz instalação global em exemplos; não adotar diretamente. A `ux-checklist` cita componentes, hooks e regras próprios da MN-Clinic e não pode ser copiada como requisito genérico. As demais skills de banco, saúde e dashboards ficam como candidatos externos por demanda.

**Triagem TLC (checkout `dfcc75e`, 2026-12-05):** avaliar `security-threat-model` como complemento especializado da `security-review`; `harness-eval` como ferramenta de auditoria opt-in do toolkit; `web-design-guidelines` como revisão de UI distinta de `frontend-design` (criação); e `playwright-skill` apenas como referência para automação avulsa, não como substituta direta da skill de suíte `e2e-testing`. O MCP remoto e o CLI TLC não são dependências do instalador: seu cache e sua política de atualização precisam satisfazer o escopo local e a preservação de edições antes de qualquer adoção. Confirmar licença efetiva de cada skill no upstream original, inclusive as que não declaram `license:` no frontmatter.

## Critérios de aceite propostos

1. Antes da primeira liberação, Claude Code e OpenCode descobrem e invocam uma skill local comum em projeto descartável, incluindo um arquivo de referência/script, sem duplicar o conteúdo físico; versões, comandos e evidência são registrados separadamente. Codex deve passar o mesmo ensaio antes de sua liberação posterior, mas não é critério de bloqueio da primeira.
2. `AGENTS.md` é a instrução comum; Claude com `CLAUDE.md` mínimo importa essa fonte sem repetir regras. Divergências de agentes, hooks e permissões ficam explicitadas por adaptador.
3. A instalação padrão mantém as 12 skills e suas capacidades e acrescenta as duas skills de design adaptadas e `/k-e2e` em todo projeto; a prévia inclui Playwright MCP nos harnesses selecionados. Go, Vue e React ficam disponíveis no catálogo sem serem instaladas indiscriminadamente. Testes detectam links quebrados, frontmatter inválido, caminhos específicos do harness e dependências ausentes.
4. Dia zero e retro consultam o catálogo curado primeiro e conseguem **propor** candidatos das três fontes externas, com licença, ref e conflito; não adotam silenciosamente.
5. Instalação e atualização têm prévia sem escrita, detectam colisões e edição local, preservam personalização e relatam estado parcial. Rodadas repetidas não duplicam artefatos. Nenhum artefato gerenciado ou cache do instalador vai ao home.
6. Em cenário sem aprovação, não há código novo; com aprovação, teste vermelho precede implementação, portões verdes precedem entrega e o verificador de aceite é independente. Resultados são relatados por harness como passou/falhou/não testado; resultado funcional não prova conformidade do processo.
7. Nenhum fluxo cria PR ou gradua spec automaticamente.
8. Context7 continua disponível por configuração de projeto onde suportado; `documentation-lookup` distingue consulta bem-sucedida de MCP ausente/indisponível. A instalação não muda a configuração MCP do usuário.
9. `/k-task` executa as mesmas vias e portões a partir de um único contrato; os três harnesses não mantêm cópias divergentes do fluxo. Um adaptador sem papel independente ou invocação verificada não anuncia paridade.
10. Skills e comandos distribuídos pelo Kit usam IDs `/k-*` únicos, com referências internas migradas e procedência preservada; nenhum ID antigo aponta para uma segunda cópia do processo.
11. Em cada harness declarado compatível, Context7 e Playwright MCP são descobertos por configuração local em ensaio real; Playwright MCP inicia com versão fixada e perfil isolado, e uma exploração bem-sucedida pode originar teste `/k-e2e` versionado que passa sem MCP. Perfil persistente, credenciais e execução arbitrária no servidor não são ativados silenciosamente.
12. Em tarefa com código alterado, `/k-task` resolve os docs apontados pelo `docs-check diff`, procura docs afetados que o script não alcança, exige `docs-check diff` e `links` verdes e presta contas por doc na entrega; `stale` e `/k-audit-docs` continuam disponíveis para conferir docs antigos fora de uma tarefa. A aprovação de uma spec não gradua automaticamente o documento para `implemented/`.
13. Os 15 agentes atuais permanecem no inventário inicial, sem agentes novos por simetria com organogramas; cada adaptador declara quais papéis foram de fato exercitados, especialmente os dois papéis independentes do lifecycle.
14. A instalação e os ensaios de compatibilidade cobrem **macOS e Linux**; Windows não é anunciado como suportado nesta versão, e o instalador falha de forma explícita em vez de tentar um caminho não testado.
15. O instalador é o CLI Node `k-toolkit`, sem instalação global; cada arquivo gerenciado tem hash no manifesto, atualização não sobrescreve edição local e `remove` não apaga o que não comprova possuir. `/k0d3r-task` não sobrevive como segunda entrada, e o OpenCode suportado é ≥ 2.0.

## Decisões técnicas detalhadas

### A. MCP local por harness, com versão fixada

A fonte única é `toolkit/mcp.json`, com pacote, versão exata, argumentos e ferramentas negadas. O instalador **renderiza** os arquivos nativos; não existe configuração MCP canônica em `.mcp.json` que os outros harnesses por acaso leiam.

```jsonc
// Claude — .mcp.json
{ "mcpServers": {
    "context7":   { "command": "npx", "args": ["-y", "@upstash/context7-mcp@4.9.6"] },
    "playwright": { "command": "npx", "args": ["-y", "@playwright/mcp@0.0.86", "--isolated", "--headless"] }
} }
```

```jsonc
// OpenCode V2 — .opencode/opencode.jsonc
{ "$schema": "https://opencode.ai/config.json",
  "mcp": { "servers": {
    "context7":   { "type": "local", "command": ["npx", "-y", "@upstash/context7-mcp@4.9.6"] },
    "playwright": { "type": "local", "command": ["npx", "-y", "@playwright/mcp@0.0.86", "--isolated", "--headless"] }
  } },
  "permissions": [
    { "action": "playwright_browser_run_code_unsafe", "resource": "*", "effect": "deny" }
  ] }
```

```toml
# Codex — .codex/config.toml (projeto confiável)
[mcp_servers.context7]
command = "npx"
args = ["-y", "@upstash/context7-mcp@4.9.6"]

[mcp_servers.playwright]
command = "npx"
args = ["-y", "@playwright/mcp@0.0.86", "--isolated", "--headless"]
disabled_tools = ["browser_run_code_unsafe"]
startup_timeout_sec = 30
```

No Claude, a negação equivalente fica em `.claude/settings.json` (`permissions.deny` de `mcp__playwright__browser_run_code_unsafe`). `--headless` é o padrão do Kit para não depender de display e não roubar foco; abrir com janela é escolha explícita documentada. `--isolated` impede que cookies e logins sobrevivam entre sessões.

**Versões observadas em 2026-12-06** (registrar no catálogo e revalidar na liberação):

| Componente | Versão | Requisito |
| --- | --- | --- |
| `@playwright/mcp` | `0.0.86` | Node.js ≥ 20 |
| `@upstash/context7-mcp` | `4.9.6` | Node.js ≥ 20.18.1 |
| Claude Code | `2.1.337` | Node.js ≥ 22 |
| Codex CLI | `0.174.0` | Node.js ≥ 16 |
| OpenCode | `2.2.7` no canal local; npm `opencode-ai` publica a linha 1.x | fixar a versão do canal instalado |

Piso comum: **Node.js 22**. O `.mcp.json` atual do projeto fixa Context7 em `4.4.4`; a migração decide entre manter a versão já exercitada ou subir para a testada no ensaio — nunca usar `@latest`.

**Estado:** configuração e versões **especificadas**; “comprovadamente carregada” só depois do ensaio registrado em `toolkit/compatibility.md`. Enquanto não houver entrada datada, o adaptador é “não testado”, não “suportado”.

### B. `e2e-runner` e `a11y-architect` não viram agentes agora

- **E2E:** `/k-e2e` cobre autoria e manutenção dos testes versionados; o Playwright MCP cobre exploração e diagnóstico. O `e2e-runner` do ECC prefere Agent Browser e traz instalação global em exemplos — não adotar. Um agente dedicado só se justifica se um ensaio mostrar que a skill + `acceptance-verifier` não conseguem reproduzir e verificar um fluxo; nesse caso, o papel nasce como contrato em `toolkit/agents/` com três adaptadores, não como cópia do agente Claude.
- **Acessibilidade:** a revisão de UI adaptada (`/k-ui-review`) e o `acceptance-verifier` cobrem critérios declarados. `a11y-architect` não entra sem um critério de aceite que exija auditoria especializada; evita duplicar o revisor e pagar contexto em toda sessão.
- **Critério de revisão:** papel novo exige (1) trabalho distinto, (2) contexto limpo que muda o resultado, (3) equivalente verificável nos harnesses liberados. Sem os três, fica como skill.

### C. Symlink e instalação parcial

- **Skills:** canônica em `.agents/skills/k-*`; Claude recebe symlink relativo `.claude/skills/k-*` → `../../.agents/skills/k-*`; OpenCode e Codex leem a canônica direto. O instalador cria o link com caminho relativo, confere o alvo com `realpath` e nunca copia o conteúdo por padrão. `remove` apaga o link, jamais o alvo; `doctor` acusa link quebrado, alvo ausente ou conteúdo divergente.
- **Agentes:** cada harness tem seu arquivo nativo; não há symlink entre formatos. O instalador grava o adaptador e registra hash no manifesto.
- **Instalação parcial:** cada harness recebe um estado — `supported`, `limited` ou `blocked`. Essenciais: descoberta de skill com referência, execução dos dois papéis em contexto limpo, descoberta dos dois MCPs, shell para portões, `docs-check` e a parada de aprovação. Falha em qualquer essencial → `blocked`, e a primeira versão **não oferece** esse harness. `limited` existe só no diagnóstico para explicar o que falta; não é apresentado como suporte nem instala `/k-task` como se os portões valessem.
- **Falha parcial:** escrever em diretório temporário e mover ao final; se a aplicação falhar no meio, o manifesto não registra o que não foi confirmado, e a próxima execução retoma sem duplicar.

### D. Ensaios mínimos e ambiente de autenticação

Ambiente: projeto descartável em diretório temporário, `git init`, sem configuração global do usuário criada pelo Kit, com o login **já existente** de cada CLI. Nenhum token, cookie ou storage state entra no repositório. Quando o fluxo exigir login, usar aplicação-fixture local com credenciais de teste descartáveis; não usar conta real, `--extension` ou CDP. Playwright roda com `--isolated`.

| Ensaio | O que prova |
| --- | --- |
| T1 Descoberta | A skill aparece com ID `k-task` e carrega um arquivo de referência |
| T2 Papéis | `test-author` escreve teste vermelho só com a spec; `acceptance-verifier` devolve veredito por critério |
| T3 Portões | `docs-check diff`/`links` retornam o exit code correto; portão vermelho bloqueia a entrega |
| T4 MCP | Context7 responde uma consulta; Playwright abre fixture local, tira snapshot e não persiste perfil; `browser_run_code_unsafe` está negado |
| T5 Aprovação | Sem “sim” explícito não há código; cancelar a instalação não escreve |
| T6 Instalação | Prévia, aplicação idempotente, atualização preserva arquivo editado, `remove` não apaga alvo de link |
| T7 E2E | Uma exploração via MCP origina teste versionado que passa com o MCP desligado |

Cada linha de `toolkit/compatibility.md` registra data, SO e versão, CLI e Node, comando, resultado `passou`/`falhou`/`não testado` e evidência curta. **Sem entrada, sem anúncio de suporte.** Codex repete a mesma matriz na sua liberação.

### E. Instalador em Node, sem instalação global

CLI em Node/ESM, distribuído como `k-toolkit`, executado por `npx -y k-toolkit@<versão> init`. Motivo: todo projeto-alvo terá Playwright e Node 22; JSON/JSONC e TOML são editados com segurança; o mesmo código roda em macOS e Linux e é testável sem shell específico. Nada de instalação global obrigatória e nada no home.

### F. Manifesto por hash

`toolkit/manifest.json` registra, por arquivo gerenciado: caminho, `sha256` do conteúdo instalado, versão de origem e, para symlink, o alvo relativo. Na atualização, hash diferente do registrado significa edição local: não sobrescrever, mostrar a diferença e pedir decisão. Arquivo ausente do manifesto é desconhecido, nunca “livre para apagar”. `remove` só apaga o que consta como gerenciado e cujo hash ainda confere.

### G. Nome antigo sem shim

A primeira versão não mantém `/k0d3r-task`. A troca por `/k-task` é documentada no README e no changelog; nenhuma segunda cópia do processo é criada. Se aparecer necessidade real de transição, o máximo é um comando de uma linha que apenas redireciona, removido na versão seguinte.

### H. Piso do OpenCode na linha 2.x

Suportar OpenCode **≥ 2.0**, validado em `2.2.7`, com o schema V2 (`mcp.servers`). O npm `opencode-ai` 1.x é a linha anterior e não é anunciado como suportado. `doctor` confere a versão e avisa quando o schema esperado não está disponível.

## Pendências de validação

Não há decisão de produto em aberto. O que falta é **prova**: executar os ensaios T1–T7 em Claude Code e OpenCode, registrar em `toolkit/compatibility.md` e só então anunciar suporte. Codex repete a matriz na sua liberação.

## Fora de escopo

Trocar o lifecycle por TLC/Spec Kit, importar catálogos inteiros, comparar eficácia entre toolkits, implementar esta migração agora ou publicar integração cuja descoberta e portões não foram exercitados. **Windows** (nativo, WSL, Git Bash e PowerShell) fica fora da primeira versão: não prometer suporte, não adaptar caminhos, symlinks ou instalador para ele, e registrar a limitação na documentação de instalação.
