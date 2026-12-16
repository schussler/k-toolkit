---
codigo:
  - toolkit/rules/verification.md
  - scripts/gates/benchmark.mjs
  - scripts/gates/iterate.mjs
  - scripts/gates/affected.mjs
  - tests/e2e/versionado.test.mjs
  - scripts/install/payload.mjs
  - package.json
  - toolkit/rules/feature-lifecycle.md
  - toolkit/templates/AGENTS.md
conferido-em: 2026-12-16
---

# K Toolkit — portões que não custam uma semana

> Nasceu de uma investigação em dois projetos que usam o template antigo. O custo que ela ataca não é o do
> `test-author`: é o da **rodada de portões** antes de cada commit. Graduada em 2026-12-09; a cadência segue em
> aberto, e a medição das partes do portão de teste ficou no [backlog](../../planned/backlog.md).

## Propósito

Evitar, nos projetos novos, as três causas de portão lento que apareceram em dois projetos: o banco de teste
compartilhado (trava global ou contêiner por arquivo), o teste que espera tempo de relógio, e a cadência que
roda todos os portões a cada commit sem saber quanto cada um custa.

## Evidências

### Projeto A — backend Go com Postgres, 66 commits em 4 dias

- **72 rodadas completas dos portões antes do commit**, mediana de **21 min** e máximo de 109 min: somadas,
  cerca de **35 h**. É o maior custo da implementação, à frente do `test-author` (~7 h), das provas por mutação
  (~3,5 h) e dos testes Go locais (~3 h).
- Nas duas fases com mais commits, os portões somaram 12,5 h em 13 commits e 15,8 h em 14 commits.
- O helper de banco abre sempre o mesmo banco e serializa todo teste com uma trava de sessão de chave fixa: os
  pacotes que o runner roda em paralelo fazem fila. A suíte de paridade repete o mesmo desenho. A tabela de
  portões precisa de `-timeout` de 30 e 40 minutos por causa da fila.
- 28 arquivos de teste usam espera de relógio; os instáveis conhecidos são de tempo.
- 16 das 72 rodadas esperaram outro projeto liberar o Docker da máquina.
- **Nenhum portão tinha a duração medida**: só a da rodada inteira.

### Projeto B — suíte de caixa-preta em Node com Postgres

- `make test` em ~31 min; a suíte de caixa-preta (326 arquivos, 4.063 testes) em 26 min 23 s, com 162 min
  somados espremidos pelo paralelismo.
- O helper sobe um contêiner de Postgres e aplica **73 migrações em cada arquivo** que precisa de banco.
- Testes que esperam relógio: 223 s, 148 s, 140 s e 102 s nos quatro mais lentos; os de silêncio, falha e SLA
  ficam instáveis com a máquina carregada.
- O Docker local tem 4 CPUs e 16 GB e divide a máquina com outros projetos.

### O que os dois têm em comum

O banco de teste não é isolado de um jeito barato — um serializa, o outro recria tudo —, os testes esperam
relógio, e o template não mede nem limita a duração dos portões. As skills de stack do catálogo (`k-go`, e
`k-postgres` com as suas, que chegam por [`k-toolkit-agents-por-stack.md`](k-toolkit-agents-por-stack.md)) e
a `k-tdd` (`padrao`) não são o lugar da correção: vêm do ECC com o conteúdo sem mudança, e a regra vale para
qualquer stack. (Corrigido na integração com a branch `schussler/skills`, 2026-12-08: o texto anterior dava
`k-postgres` como existente e `k-tdd` como skill de stack.)

## Comportamento desejado

### `toolkit/rules/testing.md` — seção Isolation

- Cada arquivo de teste usa um **banco lógico próprio**, criado de um banco modelo com as migrações aplicadas
  **uma vez por rodada** (`CREATE DATABASE ... TEMPLATE` no Postgres, ou o equivalente da stack), e apagado no
  fim. Não se usa trava global sobre banco compartilhado, nem um servidor de banco por arquivo — salvo o teste
  que precisa de outra imagem ou de um banco sem as migrações, e ele diz por quê.
- Teste **não espera tempo de relógio** para observar comportamento: usa relógio controlado ou intervalo
  configurável no modo de teste, sem mudar o comportamento de produção. Espera por condição tem prazo curto e
  nomeado.
- Uma rodada interrompida não deixa banco nem contêiner que afete a rodada seguinte.

### `toolkit/agents/test-author.md`

As duas regras acima também no corpo do agente, porque ele trabalha com contexto limpo e não lê a regra do
projeto por conta própria.

### `toolkit/rules/verification.md`

- **E2E local por jornada.** Filtrar pelo impacto direto e indireto da tarefa. Sem jornada afetada,
  dispensar E2E opcional. Preservar exigências explícitas do projeto e do CI. Uma seleção vazia
  para jornada afetada exige investigação.

- **Medição:** um script versionado mede cada portão e, no portão de teste, os 20 arquivos mais lentos
  quando o runner tem reporter suportado (`node --test` e `go test -json`). A coluna Observação da tabela de portões registra a duração medida e a data.
- **Orçamento:** portão "na iteração" que passe de **3 min** vira item do backlog do projeto, com a medição.
- **Instável:** repete só a suíte que falhou, com a evidência no commit e linha no backlog; duas instabilidades
  na mesma suíte viram tarefa; quarentena explícita com dono e prazo.
- **Carga da máquina:** a regra diz a CPU e a memória recomendadas para o Docker local e manda conferir outros
  contêineres de pé antes de culpar o código.

### `toolkit/templates/AGENTS.md` e dia zero

- A tabela de portões ganha a duração medida na coluna Observação, e o gatilho do dia zero pede o script e a
  medição de cada portão.
- `toolkit/rules/feature-lifecycle.md` §0 repete o pedido no dia zero, para o projeto nascer com a tabela
  preenchida e o script rodando.

### Script de medição

`scripts/gates/gates-time.mjs`, entregue pelo payload junto de `scripts/docs-check/`: lê a tabela do
`AGENTS.md`, roda cada comando com o tempo, imprime a tabela com o total e o nome do portão mais lento. Para os
20 arquivos mais lentos, usa o reporter do runner de teste do projeto, quando houver.

**Decisão da integração, aprovada pela pessoa em 2026-12-09:**
- Só módulos `node:*`, como os outros scripts do payload.
- Pula os portões `n/a`.
- Sai com o maior código de saída dos portões, sem mascarar nenhum.
- Os 20 arquivos mais lentos saem para dois runners: `node --test` (durações por arquivo do reporter) e
  `go test -json` (tempo por pacote). Com outro runner, a linha diz "sem reporter suportado", e nada é inventado.
- O script não grava no `AGENTS.md`: a pessoa copia a duração para a coluna Observação.
- Neste repositório, a tabela do próprio `AGENTS.md` passa a ter a duração medida, para o toolkit usar o que
  manda usar.
- As regras novas de `testing.md` e `verification.md` entram no idioma de cada arquivo: `testing.md` está em
  inglês (vem do ECC), `verification.md` em português.

### `k-retro`

A retro passa a perguntar quanto tempo a sessão esperou em portão e propõe ajuste quando passar do orçamento,
com a medição ao lado da proposta.

## Cadência dos portões — decisão em aberto

Hoje a regra é "antes de qualquer commit, todos". Com uma suíte de 30 min, isso custou 35 h em quatro dias.

| Opção | O que muda | Risco |
| --- | --- | --- |
| **A. Manter** | nada | o custo continua; commit fica caro |
| **B. Três níveis** | "na iteração" (rápidos), "antes do commit" (rápidos + suítes da área tocada) e "antes da entrega" (rodada completa, uma vez, antes de PR, graduação ou publicação) | um defeito pode entrar em commit intermediário e só aparecer na entrega |

A decisão é da pessoa e não entra no texto das regras sem aprovação. A spec registra as duas opções com os
números.

## Critérios de aceite

1. `testing.md` e `test-author.md` trazem as duas regras — banco lógico próprio a partir de um modelo e sem
   espera de relógio —, cada uma com o porquê em uma frase.
2. O dia zero pede a medição e a tabela nasce com a coluna Observação dizendo onde registrar a duração.
3. `verification.md` diz o limite de 3 min do portão "na iteração" e o que fazer quando estoura, e traz a regra
   do instável e a da carga da máquina.
4. `scripts/gates/gates-time.mjs` existe, é instalado pelo payload e mede cada portão a partir da tabela.
5. Nenhuma skill de stack do catálogo é editada: no diff das fases desta spec, `toolkit/stack/` vazio.
6. A cadência aparece como decisão em aberto, com as duas opções e os números, e o texto das regras não muda.
7. `docs-check diff` e `docs-check links` saem com 0.

## Decisões

- **Banco modelo + banco lógico por arquivo** (aprovada pela pessoa em 2026-12-09): elimina a fila da trava global e o custo de
  migrar a cada arquivo. Rejeitado manter a serialização, que transforma paralelismo em fila, e o contêiner por
  arquivo, que multiplica migrações.
- **Sem espera de relógio no teste** (aprovada pela pessoa em 2026-12-09): espera fixa é a fonte dos instáveis de tempo.
  Rejeitado apenas aumentar o prazo, que troca instabilidade por lentidão.
- **Script de medição no payload** (aprovada pela pessoa em 2026-12-09): sem número, orçamento é opinião. Rejeitado medir só a
  rodada inteira, que não diz qual portão pagar.
- **Cadência como decisão em aberto** (aprovada pela pessoa em 2026-12-09): muda uma garantia do fluxo e exige aprovação.
  Rejeitado mudar a regra junto com o resto, por ser a mudança de maior risco.
- **Não tocar nas skills de stack** (aprovada pela pessoa em 2026-12-09): elas vêm do ECC com o conteúdo sem mudança, e a
  regra vale para qualquer stack (motivo corrigido na integração, 2026-12-09: o anterior dizia que seriam
  sobrescritas na atualização, o que o instalador não faz). Rejeitado pôr as regras no `k-go`/`k-postgres`.

## Fora de escopo / questões em aberto

- A decisão de cadência (opções A e B acima).
- Migrar ou otimizar os dois projetos que geraram a evidência: cada um tem a sua tarefa.
- Acelerar os portões do próprio toolkit, que levam cerca de um minuto.
- Testes em Windows.

## Iteração por impacto no próprio toolkit

Fatia única aprovada para reduzir o tempo entre edições preservando o lifecycle.

1. `pnpm run test:affected` na raiz seleciona pela união de alterações staged, locais e novas não ignoradas.
   `node scripts/gates/affected.mjs --list` imprime um caminho de teste por linha ou apenas FULL se
   não houver recorte seguro. Considerar ambos os lados de renomeações. Erros do Git são fatais.
2. Mapear Markdown de skills k-* em .agents/skills para tests/library/biblioteca.test.mjs e
   tests/library/curadoria.test.mjs, scripts/hooks/guard-shell.mjs para todos os testes guard-shell
   em scripts/hooks, docs/**/*.md para tests/lifecycle/instrucoes.test.mjs. Somar sem duplicar.
   Base limpa, exclusão, alteração compartilhada ou desconhecida exigem suíte completa.
   Executar os testes selecionados e propagar falhas. O recorte é feedback parcial.
3. Preservar pnpm test e E2E reais obrigatórios antes do commit e no CI, sem repetir o E2E positivo
   da raiz dentro de pnpm test. Manter controle negativo e isolamento. Preservar aprovação e papéis.
4. Comparar tempos e detecção por mutações em cópias isoladas. Documentar limites e uso do recorte
   na iteração. A seleção é local a este repositório.

## Seleção adaptativa nos consumidores

Fatia única. O instalador entrega `scripts/gates/iterate.mjs` e orienta no bloco gerenciado de
AGENTS.md, sem substituir a tabela local. A seleção serve ao Teste durante edições. O comando
completo da tabela continua obrigatório antes de cada commit e no CI. Aprovação, autoria de testes
e aceite independente permanecem iguais.

1. Na raiz Git do consumidor, `node scripts/gates/iterate.mjs -- node --test` executa o comando
   informado após o separador, restringindo a arquivos correspondentes quando seguro.
   Também aceita `go test ./...` e `python3 -m pytest`. Com `--list` antes de `--`, imprime
   os argumentos efetivos como array JSON sem rodar. Sem comando ou erro do Git sai com falha.
2. Somar mudanças staged, locais e novas não ignoradas, sem duplicar. Node associa src/x.js
   a tests/x.test.js ou src/x.test.js (também .mjs e .cjs com mesma extensão), Python associa
   src/x.py a tests/test_x.py, inclusive subpastas espelhadas. Testes editados nesses padrões
   entram diretamente. Go seleciona o pacote do arquivo .go com teste local, inclusive na raiz.
3. Sem mudanças, exclusão, renomeação, configuração, arquivo sem par, comando diferente ou
   impacto misto desconhecido, rodar o comando original inteiro. Sem shell, preservar argumentos e
   propagar falhas. Recorte parcial não prova ausência de regressões indiretas.
4. Validar instalação e atualização, comparar tempos de iteração e detecção de mutações em
   consumidores isolados. Não instalar o mapa específico deste repositório nos consumidores.

## K Speckit em monorepos

Fatia única. Preservar aprovação, papéis independentes, portões críticos e suíte completa no PR e CI.

1. Estender iterate.mjs com `--commit` opcional antes de `--`, combinável com `--list`.
   Para `pnpm test` na raiz com script test exatamente `vitest run` ou `jest`, selecionar
   fontes src/*.ts, tsx, js e jsx (incluindo subpastas). Vitest usa related com --run,
   Jest --findRelatedTests. Teste editado diretamente ou commit em projeto simples usa suíte completa.
2. Para workspace com pnpm-workspace.yaml e script raiz `pnpm -r --if-present test && pnpm test:scripts`,
   uma única origem de pacote (pasta direta, ou functions/nome) com package.json e test Vitest ou Jest
   usa o runner local via `pnpm --dir <pasta> exec` na iteração. No commit intermediário,
   `pnpm --filter ...{./<pasta>} --fail-if-no-match test` cobre pacote e dependentes.
   Edição de teste local também pode selecionar o pacote e dependentes. Alterações sem vínculo seguro,
   scripts de raiz, configuração ou múltiplos pacotes mantêm o comando integral.
3. O recorte de commit é opt-in pela política local. Mantê-lo desativado para mudanças críticas,
   compartilhadas ou incertas. Rodar suíte completa antes do PR, entrega final e CI.
   Orientar no bloco instalado e lifecycle sem sobrescrever a tabela. Testar em clone isolado do Clinic.
4. Nome público K Speckit e comando k-speckit no pacote e README. Preservar alias k-toolkit,
   identidade de distribuição e manifestos para atualizações. README com convite à colaboração,
   histórico comparável de benchmarks identificando versões e limitações. Renomear GitHub se permitido.

### Decisões

Usar os runners existentes e habilitar o recorte de commit por política explícita. Trocar
automaticamente a tabela de cada consumidor poderia suprimir validações críticas.
Vincular o histórico do README ao hash do seletor identifica versões ainda não publicadas.
A coleta roda localmente em clone autorizado, sem expor dados do consumidor no CI.
