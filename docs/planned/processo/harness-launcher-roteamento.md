# Launcher, roteamento antes da sessão e provisionamento OpenBot

> Delta da spec [`harness-mult-runtime-atualizavel.md`](../../implemented/processo/harness-mult-runtime-atualizavel.md):
> reúne o que aquela spec desenhou e a graduação dela **não** encontrou construído (ela descreve só o que roda). O
> texto abaixo foi movido sem reescrita; o que mudou em relação ao código está na seção "Estado verificado".

## Propósito

Quem inicia uma tarefa pelo ponto de entrada do harness tem o runtime, o modelo e o esforço escolhidos **antes** de a
sessão abrir, conforme a classe da tarefa, com a razão registrada; a instalação e a atualização cobrem também o alvo
OpenBot, e o harness pode ser removido com segurança.

## Estado verificado

Lido em 2026-12-04 em `scripts/k0d3r/k0d3r.mjs`, `scripts/harness/*.mjs`, `harness/**/*.json`, `AGENTS.md`, a skill
do Codex e a skill do coordenador OpenBot:

- A CLI tem `release`, `install`, `update`, `status`, `resolve` e `rollback`. Não escolhe alvo, não abre sessão, não
  autentica no OpenBot e não tem comando de remoção; um `install.json` com `target` diferente de `local` é recusado.
- O `resolve` recebe a disponibilidade declarada e devolve o perfil e a razão; não verifica autenticação de verdade
  nem registra o fallback na tarefa.
- O `update` só age no alvo local; quem reconcilia os bots é o coordenador, numa sessão OpenBot.
- Não há overlay por acréscimo (a preservação vem do merge de três vias) nem lista de migrações no `release.json`.
- "Claude Desktop Code" não aparece em nenhum arquivo lido; a matriz de versões e a cobertura desse ambiente
  precisam de confirmação antes de entrar como requisito.

## Usuários e resultados

- **Pessoa desenvolvedora:** inicia uma tarefa pelo ponto de entrada do harness, escolhe ou configura o alvo e recebe um resultado com evidências e próximos passos claros.
- **Instalação local:** disponibiliza o fluxo no repositório para Claude Code, Claude Desktop Code e Codex. A sessão atual executa as etapas e não chama outra sessão local ou outro CLI para compartilhar contexto.
- **Instalação OpenBot:** provisiona os bots persistentes correspondentes aos papéis da fábrica e os atualiza por versão, preservando configurações locais não gerenciadas pelo pacote.

## Conceitos

- **Launcher (`k0d3r`):** CLI que instala/atualiza o harness e, quando inicia uma tarefa, resolve o runtime antes de abrir uma sessão. Uma sessão já aberta não pode ser transferida para outro runtime.

- **Adapter de runtime:** instruções e integrações específicas para Claude Code/Claude Desktop, Codex ou OpenBot. Um adapter não muda os contratos do core.
- **Manifesto de instalação:** registra versão do pacote, alvo (`local` ou `openbot`), adapters instalados, arquivos gerenciados, checksums/base para upgrades e identidade dos bots provisionados quando aplicável.
- **Overlay local:** customizações do projeto ou do usuário guardadas fora dos arquivos gerenciados pelo pacote.

## Papéis e fluxo comum (trecho a recuperar)

Em instalações locais, a `/k0d3r-task` no Claude (ou a `$k0d3r-task` no Codex) conduz o fluxo na sessão atual. Os papéis podem ser etapas ou subagentes nativos sob coordenação dessa sessão, mas não iniciam conversas independentes nem enviam mensagens uns aos outros. Handoffs ficam em artefatos versionáveis da tarefa. No OpenBot, o instalador cria/atualiza bots persistentes por papel; o coordenador entrega a cada bot apenas o contexto e os artefatos necessários, sem expor conversas de outros projetos.

## Instalação

1. A pessoa obtém a CLI `k0d3r` e executa `k0d3r install` no repositório de destino.
3. A pessoa escolhe **local** ou **OpenBot**. A escolha fica registrada no manifesto.
5. **OpenBot:** autentica pelo mecanismo suportado pelo OpenBot, verifica escopo e permissões, então cria bots ausentes ou atualiza os bots já registrados no manifesto. Repetir a instalação não pode duplicar bots.
6. A CLI valida os arquivos e a configuração instalada, imprime a versão, os adapters ativos, o comando de tarefa e qualquer etapa manual restante.

O mesmo repositório não deve receber simultaneamente configurações locais e OpenBot sem uma declaração explícita de instalação combinada. Se esse cenário for suportado, cada alvo mantém seu próprio estado e não compartilha credenciais.

## Atualização

- `k0d3r update` detecta o manifesto e atualiza somente componentes gerenciados pelo harness, em qualquer alvo instalado.
- A atualização é idempotente: rodá-la de novo na mesma versão não duplica arquivos, skills ou bots.
- Arquivos padrão permanecem separados de customizações via overlays. Se um arquivo gerenciado foi editado localmente, a CLI compara a base registrada, a versão instalada e a nova versão, aplica merge de três vias quando seguro e apresenta conflitos para resolução; nunca descarta alterações silenciosamente.
- A CLI prepara estado/backup suficiente para reverter uma atualização local ou reconciliar novamente uma atualização parcial no OpenBot. Em caso de falha, informa o que foi aplicado e o comando/ação de recuperação.
- A remoção do harness é um comando separado, lista previamente o que removerá e preserva arquivos e bots que não constem no manifesto como gerenciados.

## Distribuição e compatibilidade

- Cada release tem versão semântica e manifesto de capacidades, adapters, requisitos mínimos de runtime e migrações.
- Um projeto fixa a versão instalada; a atualização é explícita via `k0d3r update`, com opção de consultar/selecionar uma versão compatível.
- Migrações têm versão, validação, comportamento de repetição e estratégia de reversão documentados.
- Credenciais permanecem nos mecanismos de autenticação de Claude/Codex/OpenBot e nunca são copiadas para o repositório, manifesto, logs ou artefatos da tarefa.

## Roteamento de runtime, modelo e esforço

- A política declarativa classifica a tarefa e escolhe, antes de iniciar uma nova sessão, um runtime, modelo e nível de esforço permitidos para essa classe.
- Os nomes de modelos e esforços são específicos do provedor. A configuração não finge equivalência convertendo um alias de Claude em um nome de modelo Codex, ou vice-versa.
- A fase de paridade básica oferece perfis explícitos para Claude e Codex e valida que ambos conseguem executar o fluxo e os gates. A escolha automática usa regras determinísticas e registra a razão da seleção.
- Fallback para outro provedor só ocorre se estiver configurado, a conta daquele provedor estiver autenticada e a política permitir. Se o modelo/effort não for suportado ou autenticado, a CLI falha de forma clara antes de iniciar, ou usa o fallback declarado; não muda de assinatura às escondidas.
- Uma chamada iniciada diretamente em Claude Code, Claude Desktop Code ou Codex executa o adapter do runtime ativo. Ela não troca o processo ou a sessão para satisfazer uma regra de roteamento.
- Quando o ponto de entrada for uma sessão aberta no Claude Desktop, a escolha do modelo/runtime feita pela própria aplicação é respeitada; a instrução comum preserva o fluxo, mas não promete controle externo sobre essa sessão.

## Critérios de aceite

Numeração original da spec de `implemented/`; os que lá viraram texto do que roda estão reescritos nela.

2. Uma tarefa de amostra iniciada pelo launcher é roteada antes de criar uma sessão; o resultado registra runtime/modelo/esforço escolhidos e a justificativa conforme a configuração.
3. Selecionar Claude e Codex para a mesma tarefa de amostra produz os mesmos artefatos obrigatórios, critérios, gates e decisões de pausa; diferenças de redação ou implementação interna são permitidas e registradas.
4. Iniciar diretamente no Claude Code, Claude Desktop Code ou Codex mantém o mesmo método e os mesmos guardrails do adapter correspondente; nenhuma sessão é transferida para outro CLI.
10. Uma política sem fallback não muda de provedor quando o acesso/modelo está indisponível; fallback autorizado é testado e aparece no registro da tarefa.

Redação original dos critérios abaixo, de que a spec de `implemented/` mantém só a parte construída:

8. `k0d3r update` funciona para ambos os alvos, atualiza apenas arquivos/bots gerenciados e não sobrescreve silenciosamente customizações.
9. Um conflito, falha parcial ou versão sem compatibilidade produz diagnóstico e caminho de recuperação verificáveis; rollback local e reconciliação OpenBot são exercitados em ambiente de teste. **Substituído em parte por decisão da pessoa (2026-12-03):** a reconciliação OpenBot pela CLI saiu do escopo; ver [Limitação aceita e mudança em relação à spec](../../implemented/processo/harness-mult-runtime-atualizavel.md#limitação-aceita-e-mudança-em-relação-à-spec).
11. Segredos não aparecem no manifesto, no repositório nem nos logs de instalação/atualização.
12. O pacote e as instruções incluem testes de contrato para schema, adapters, idempotência, migração, conflito de customização, permissões e aprovação humana.

## Plano de validação

- **Paridade comportamental:** executar um conjunto fixo de tarefas de teste em Claude Code, Claude Desktop Code, Codex e OpenBot; comparar papéis, artefatos, gates, pausas e critérios, não comparar a redação literal.
- **Roteador:** testar seleção determinística por classe, configuração inválida, modelo/esforço indisponível, fallback permitido/proibido e sessão já aberta.
- **Instalação/upgrade:** testar instalação limpa, repetição, atualização entre versões, overlay, conflito de três vias, interrupção em cada etapa, rollback local e reconciliação após falha OpenBot.
- **Guardrails:** demonstrar que tentativas de pular aprovação, fazer push direto em `main`, exceder três ciclos ou efetuar ações produtivas sem aceite param em todos os adapters.
- **Segurança:** verificar escopo mínimo de credenciais, isolamento por projeto e ausência de segredos em arquivos gerenciados/logs.
- **Gates do projeto:** usar somente verificações reais registradas no `CLAUDE.md`; adicionar os testes da CLI e de compatibilidade a essa tabela quando a implementação começar.

## Fases de entrega propostas

1. **Core e paridade básica Claude/Codex:** extrair contratos, instruções portáveis, adapters e testes comuns; manter comportamento Claude existente e demonstrar o fluxo no Codex.
2. **Launcher e instalação local:** instalar/atualizar core e adapters locais com manifesto, overlays, detecção de conflito e rollback.
3. **Alvo OpenBot:** implementar o contrato suportado de autenticação/provisionamento, criar/reconciliar bots por papel e atualizar versões com recuperação de falha parcial.
4. **Roteamento e rollout:** automatizar seleção por tarefa antes de sessão, validar fallback explícito e executar a matriz de paridade completa nos quatro ambientes.

Cada fase preserva o fluxo Claude utilizável como caminho de recuperação até a fase seguinte passar seus critérios. Mudança de escopo, relaxamento de aprovações ou novo uso de credenciais exige nova aprovação humana.

## Dependências deixadas pelas fases construídas
- **Fase 2 (launcher/instalação):** o manifesto de instalação lista como arquivos gerenciados `harness/**`,
  `AGENTS.md`, `.agents/skills/k0d3r-task/` e os arquivos citados em `entry.file` e `evidence.file`; o
  `contractVersion` é a chave de compatibilidade e de migração.
- **Fase 3 (OpenBot):** acrescenta o adapter `openbot` com `runtime.kind: "openbot"`, `realizedAs:
  "persistent-bot"` e a política de mensagens do coordenador; precisa fechar antes o contrato de
  provisionamento (questão em aberto da spec) e relaxa só `kind`, não os invariantes.
- **Fase 4 (roteamento):** lê `routing.source` de cada adapter; os perfis iniciais por classe de tarefa e os
  IDs de modelo do Codex continuam pendentes de aprovação e não são fixados aqui.

Não entra: alvo OpenBot (`--target openbot` falha com mensagem e sai 2); roteamento e escolha de runtime ao abrir
sessão; comando de remoção (`uninstall`); overlay por acréscimo (ver Decisões); instalação do resto do toolset
`.claude/` (agents, skills, hooks, `settings.json`); publicação de pacote; qualquer credencial ou serviço externo.
- **Fase 3 (OpenBot):** o `target` do manifesto de instalação e a recusa de `--target openbot` são o ponto de
  encaixe; o adapter `openbot` entra em `adapters` e na derivação do conjunto gerenciado; o contrato de
  provisionamento (autenticação, escopo, consulta e atualização de bots) segue em aberto. A instalação combinada
  local + OpenBot exige declaração explícita e estado separado por alvo.
- **Fase 4 (roteamento):** o launcher que resolve runtime antes da sessão reaproveita `--root`, o manifesto de
  instalação e a lista de adapters; o roteamento não existe na fase 2.

## Escopo que a fase de roteamento deixou de fora
Entra: o schema da política declarativa de roteamento, perfis por provedor, a validação (`check`) e um resolvedor
determinístico e somente leitura (`resolve`), que recebe a disponibilidade como entrada e devolve o perfil escolhido
com a razão. Não entra: abrir sessão, chamar `claude` ou `codex`, verificar autenticação de verdade, trocar de
provedor numa sessão aberta, escolher modelo ou esforço concretos do Codex (**pendente de escolha do usuário**), a
política default aprovada e a matriz de paridade.
- **Pendente de decisão do usuário:** modelo e esforço do Codex; perfis por classe; se o fallback entre provedores
  será permitido (hoje não); a matriz de versões mínimas; a integração com o launcher que abre a sessão.

## Decisões

- **Decisão da pessoa — roteamento automático.** O launcher escolhe provider/runtime antes de iniciar a sessão conforme a classe da tarefa; adapters usados dentro de sessão aberta não podem migrá-la.
- **Decisão da pessoa — não há comunicação entre sessões locais.** (A parte local está construída e vive na spec de `implemented/`.) A instalação OpenBot cria bots persistentes, que o coordenador pode acionar segundo os mesmos contratos.
- **Proposta — conta indisponível não causa troca silenciosa de assinatura.** Só há fallback cruzado se estiver explicitamente configurado e autorizado. Alternativa rejeitada: experimentar credenciais/provedores sem transparência.
- **Proposta — upgrades preservam customizações por overlays e merge de três vias.** Evita sobrescrita silenciosa e permite resolver conflitos. Alternativa rejeitada: substituir todo arquivo divergente pela versão mais nova.
- **Pendente de decisão da pessoa:** executar a reconciliação de verdade numa sessão OpenBot (cria bots na conta, precisa de aprovação e de uma sessão), o texto final das instruções de cada bot e a instalação combinada local + OpenBot no mesmo projeto.

## Fora de escopo / questões em aberto

- **Contrato de provisionamento OpenBot:** confirmar qual API/SDK suportada a CLI usará, como autentica o usuário, quais permissões mínimas são necessárias e como consulta/atualiza bots existentes. Não inventar nem depender de APIs internas antes de verificar o contrato.
- Confirmar a matriz de versões mínimas suportadas para Claude Code, Claude Desktop Code, Codex CLI e OpenBot antes do release.
