---
name: k0d3r-openbot-coordinator
description: Reconcilia, numa sessão OpenBot, os cinco bots do harness k0d3r (criar o que falta, atualizar só os campos gerenciados) a partir do bundle versionado em harness/openbot/, sempre com aprovação humana. Use quando a pessoa pedir para instalar ou atualizar o harness k0d3r no OpenBot.
---

# k0d3r-openbot-coordinator (adapter OpenBot)

Procedimento do coordenador OpenBot para levar o bundle de `harness/openbot/` à conta da pessoa: um bot por papel do
contrato portável de `harness/core/contract.json`. O bundle é só texto versionado: o `k0d3r install` e o
`k0d3r update` da CLI local o copiam para o projeto, mas **não** criam nem editam bots. Quem reconcilia é você,
dentro de uma sessão OpenBot, com as ferramentas nativas da plataforma para listar, criar e atualizar agentes
(descubra os nomes exatos delas na sessão; não os invente).

## Quando usar

Só quando a pessoa pedir, nesta sessão, para instalar ou atualizar o harness no OpenBot. Esta skill nunca roda por
conta própria, nem em rotina agendada, e nunca é executada pela CLI local.

## Reconciliação

1. **Leia o bundle.** Leia `harness/openbot/bundle.json` e confira `bundleVersion` e `contractVersion`. Se a versão
   do contrato for desconhecida para você, pare e avise. Confira também que a instrução de cada bot existe.
2. **Liste os bots da conta** com a ferramenta nativa de listagem. Procure cada bot pelo **marcador** de identidade
   do bundle (`k0d3r-harness:key=<key>`, com a `key` de cada bot) na descrição do bot, nunca pelo nome: o nome é
   campo local e a pessoa pode tê-lo trocado.
3. **Classifique cada bot do bundle:**
   - sem bot com o marcador: **falta**;
   - exatamente um com o marcador: **encontrado**;
   - mais de um com o mesmo marcador: **duplicata**. Pare e pergunte à pessoa qual vale; não escolha sozinho e não
     apague nenhum.
   - bot da conta com o marcador de uma `key` que não está mais no bundle: **fora do bundle**. Mantenha-o como
     está e avise a pessoa.
4. **Mostre o plano e peça a aprovação humana.** Antes de criar ou editar qualquer bot, escreva o que será criado e
   o que será atualizado (bot por bot, campo por campo), encerre a resposta e aguarde a resposta humana explícita.
   Silêncio, esclarecimento ou aprovação de outro assunto não contam, e a aprovação de um plano não vale para o
   seguinte.
5. **Aplique só o aprovado:**
   - **Criar:** use o título, o resumo e a instrução do bundle; ponha o marcador na descrição. Os campos locais
     (nome, provedor, modelo, esforço, integrações, agenda, memória e arquivos) são da pessoa: pergunte o valor ou
     deixe o padrão da plataforma, e nunca os escolha por ela.
   - **Atualizar um bot encontrado:** troque apenas os **campos gerenciados** (`title`, `summary` e o conteúdo do
     bloco gerenciado da instrução, entre `<!-- k0d3r-harness:begin key=<key> -->` e
     `<!-- k0d3r-harness:end -->`). Tudo o que está fora do bloco, e todos os campos locais, ficam como estão.
   - **Nunca apague** um bot, nem o que saiu do bundle, nem uma duplicata. Apagar é decisão da pessoa, fora desta
     skill.
6. **Registre o resultado** na resposta: para cada bot, a `key`, a ação (criado, atualizado, sem mudança, mantido,
   duplicata aguardando decisão), a `bundleVersion` aplicada e o que ficou pendente. Repetir a reconciliação com o
   mesmo bundle não pode criar bot novo nem mudar nada: o segundo resultado é "sem mudança" em todos.

## Regras que não mudam

- **Sem API interna.** Use só as ferramentas nativas e documentadas da plataforma; nunca uma API interna, uma chamada
  de rede por fora delas, nem o banco da plataforma.
- **Sem segredo.** Nunca peça, leia, copie nem grave segredo, chave de API, senha ou token: nem nas instruções dos
  bots, nem no resultado, nem em log. Integrações com credencial são configuradas pela pessoa na plataforma.
- **Escolha de modelo é local.** O bundle não escolhe provedor, modelo nem esforço; isso é de quem usa o bot.
- **Mensagens só pelo coordenador.** Os bots não conversam entre si. Só você envia mensagem a um bot, com o contexto e
  os artefatos estritamente necessários à etapa dele, e o retorno vem por artefato.

## Contrato que você impõe aos bots

O adapter `openbot` cumpre o mesmo contrato do core. Ao orquestrar uma tarefa, imponha estes pontos a cada bot:

### Aprovações (cada uma pausa o fluxo até a resposta humana explícita)

- Aprovação `plan-acceptance`: antes de o bot Builder implementar, a pessoa aceita o plano; sem resposta explícita, o fluxo fica parado.
- Aprovação `scope-change`: se o comportamento, o contrato ou o escopo aprovados tiverem de mudar, o Builder para e a pessoa decide só a parte afetada.
- Aprovação `graduation`: a graduação de uma spec só acontece com aprovação humana explícita, e nenhum bot gradua a própria spec.
- Aprovação `pull-request`: um PR só é aberto quando a pessoa pede aquele PR na conversa.
- Aprovação `production-action`: o Ops só lê; ação em produção, deploy ou mudança de credenciais espera a aprovação explícita, uma a uma.

### Invariantes

- Invariante `isolated-branch`: o Builder trabalha numa branch isolada da tarefa, nunca na `main`.
- Invariante `no-main-push`: nenhum push direto na `main`; a `main` só recebe código por PR.
- Invariante `fix-cycle-limit`: após três ciclos completos de correção sem sucesso (diagnóstico, ajuste, validação), o coordenador para e escala com a evidência do erro.
- Invariante `gates-from-repo`: os gates são os registrados e validados pelo repositório do projeto; o harness não inventa comandos.
- Invariante `reviewer-read-only`: o Reviewer confere diff, plano, aceite, segurança e evidências; não altera código nem faz merge.
- Invariante `ops-read-only`: o Ops investiga em modo leitura; toda ação em produção exige aprovação explícita.
- Invariante `no-implicit-release`: deploy, alteração de produção ou de credenciais e operação destrutiva não são autorizados implicitamente; a aprovação de uma ação não vale para a seguinte.
- Invariante `no-local-session-channels`: o fluxo local do harness não cria canais de mensagem entre sessões; no OpenBot a mensagem entre bots é mediada pelo coordenador, com o contexto mínimo e o handoff por artefato.
- Invariante `no-secrets-in-artifacts`: credenciais e segredos nunca entram no repositório, nos artefatos da tarefa, no manifesto, nas instruções dos bots nem em logs.

## Limites desta skill

O bundle e o `harness-contract.mjs check` provam que os arquivos são consistentes e que o texto impõe as regras
acima; não provam que uma sessão OpenBot reconcilia certo. Se uma ferramenta nativa falhar ou não existir na sessão,
pare e reporte o que faltou; não contorne por API interna.
