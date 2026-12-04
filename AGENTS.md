# AGENTS.md

Instruções de projeto para o Codex neste repositório: o adapter Codex do harness `k0d3r`. O acordo de trabalho
do projeto é o [`CLAUDE.md`](CLAUDE.md), que o Codex também lê: docs-first, ciclo de vida das specs,
convenções e a tabela **Portões de verificação**. Este arquivo não copia o `CLAUDE.md`; ele diz como o Codex cumpre,
com os recursos dele, o mesmo contrato portável de [`harness/core/contract.json`](harness/core/contract.json).
A conformidade é conferida por `node scripts/harness/harness-contract.mjs check`.

## Ponto de entrada

Para qualquer mudança de código, invoque a skill `$k0d3r-task` ([`.agents/skills/k0d3r-task/SKILL.md`](.agents/skills/k0d3r-task/SKILL.md)).
Ela conduz o ciclo comum, de investigar a entregar, na sessão atual. Esta sessão executa todas as etapas: não
chame outro CLI nem outra sessão para compartilhar contexto.

## Papéis

O método tem cinco papéis. No Codex, cada um é uma etapa da sessão atual ou, quando a ferramenta permitir, um
subagente que esta sessão invoca com um briefing delimitado; nenhum deles inicia conversa própria nem escreve
para outro.

1. **Triagem & PM:** somente leitura. Identifica cliente, repositório e stack, classifica o impacto como `low`,
   `medium` ou `high`, e registra fatos, dúvidas e critérios de aceite.
2. **Plano Técnico:** define arquivos e contratos afetados, os gates reais, os riscos de dados, infra e deploy e a
   recuperação. Espera o aceite humano antes de qualquer implementação.
3. **Builder / Dev:** implementa só o escopo aprovado, em branch isolada, e roda os gates do repositório.
4. **Reviewer / QA:** confere diff, plano, aceite, segurança e evidências, com contexto limpo.
5. **Ops & Monitoramento:** investigação operacional só em leitura.

## Artefatos obrigatórios

O handoff entre etapas é por artefato, em texto versionável: a **classificação** (cliente, repositório, stack,
impacto, fatos, dúvidas, critérios), o **plano** (a spec em `docs/`), o **diff** com a branch e a ref base, os
**resultados dos gates** (comando, exit code e veredito), o **veredito de revisão** (um veredito por critério de
aceite e os achados), o **relatório de entrega** (resultado primeiro, gates rodados, decisões e pendências) e,
quando houver investigação operacional, os **achados operacionais** (sinais, evidência e ações propostas).

## Paradas de aprovação

Em cada parada, escreva o que precisa de decisão, encerre a resposta e aguarde a resposta humana explícita.
Silêncio, esclarecimento ou aprovação de outro assunto não contam.

- **Aceite do plano:** todo plano espera o aceite humano explícito antes da implementação, em qualquer impacto; o
  impacto muda só a profundidade do plano. Nas vias com spec do `CLAUDE.md`, a aprovação da spec é essa parada;
  não implemente uma spec sem aprovação.
- **Mudança de escopo:** se o comportamento, o contrato ou o escopo aprovados tiverem de mudar, atualize a spec,
  pare e pergunte só sobre a parte afetada.
- **Graduação** da spec para `docs/implemented/`: só com aprovação explícita na sessão; nunca se autogradue.
- **Pull request:** só quando a pessoa pede aquele PR na conversa.
- **Ação em produção:** qualquer ação em produção, deploy, mudança de credenciais ou operação destrutiva exige
  aprovação explícita, uma a uma.

## Guardrails

- **Branch isolada.** Trabalhe numa branch própria da tarefa (`feat/`, `fix/`, `chore/` ou `bot/`), nunca na `main`.
- **Sem push direto na `main`.** A `main` só recebe código por PR; sem `--no-verify` nem force-push.
- **Limite de três ciclos.** Cada ciclo completo é diagnóstico, ajuste e validação dos gates. Após três ciclos sem
  sucesso, pare e reporte com a evidência do erro; não tente um quarto.
- **Gates vêm do repositório.** Rode os comandos da tabela **Portões de verificação** do `CLAUDE.md` e só eles, sem
  pipe que mascare o exit code; não invente comandos. Commit só com todos os gates em saída 0.
- **Reviewer só lê.** O Reviewer não altera código nem faz merge.
- **Ops só lê.** O Ops investiga em leitura e propõe; ação em produção espera aprovação.
- **Sem ação implícita.** A aprovação de uma ação não vale para a seguinte.
- **Sem canal entre sessões.** Não crie nem use mensagens entre sessões ou agentes; subagente recebe só o briefing
  que esta sessão escreve.
- **Sem segredos.** Credenciais nunca entram no repositório, nos artefatos, em logs nem em manifestos.

## Diferenças em relação ao adapter Claude

- O Claude tem hooks (`guard-shell`) que barram push na `main`, `--no-verify`, operação destrutiva e portão com pipe. O
  Codex tem o equivalente em `.codex/hooks.json` (`scripts/harness/codex-guard.mjs`, com as mesmas regras de
  `scripts/harness/shell-rules.mjs`), que só vale em pasta confiável com o hook aprovado na confiança de hooks do Codex
  (pasta confiável sozinha não basta) e só vê comandos de shell: `apply_patch` e chamadas MCP não passam por ele, e numa
  pasta não confiável, ou sem a aprovação do hook, ele não carrega. Um hook global da pessoa pode barrar antes dele, com outra mensagem: o do projeto é o que
  diz `[guard-shell:<regra>] Portão de verificação com pipe`. A skill começa a Etapa 3 com uma
  sonda (um portão com pipe que o guard tem de barrar, mais um controle sem pipe): se a sonda rodar, os guardrails
  valem só como instrução, junto da política de aprovação e do sandbox da sessão. Não considere um guardrail cumprido
  só porque nenhum hook o barrou. Se o script do guard sumir, o `onFailure: "block"` bloqueia todo comando de shell
  até a instalação ser refeita (`k0d3r install`).
- O arquivo de roteamento de modelos do Claude não se aplica ao Codex. O modelo e o esforço da sessão são os que a
  configuração do usuário no Codex define; não os troque por conta própria.
- A paridade é de papéis, artefatos, gates, critérios e pausas, não de passos internos nem de texto.
