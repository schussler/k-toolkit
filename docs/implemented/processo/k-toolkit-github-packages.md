---
codigo:
  - package.json
  - pnpm-lock.yaml
  - README.md
  - .github/workflows/publish-package.yml
conferido-em: 2026-12-16
---

# K Toolkit — publicação automática no GitHub Packages

O comando principal passou a ser `k-speckit`. `k-toolkit` segue como alias para manter as
instalações anteriores, os marcadores de bloco e o pacote `@schussler/k-toolkit` compatíveis.
As referências históricas ao comando antigo continuam executáveis.


## Propósito

Publicar o `k-toolkit` no GitHub Packages depois de um merge aprovado na `main`, com uma nova versão patch,
testes verdes e o pacote instalável globalmente por `pnpm`. A publicação deve ser rastreável, repetível e não
expor tokens no repositório ou nos logs.

## Rotas e navegação

- O fluxo começa com um merge na `main`.
- O GitHub Actions valida o checkout, incrementa a versão patch e publica no registry `npm.pkg.github.com`.
- A página **Packages** do repositório mostra a versão publicada.
- Um consumidor autenticado instala o pacote com `pnpm add -g @schussler/k-toolkit`.

## Formato dos dados

- O nome publicado será `@schussler/k-toolkit`, em lowercase e com escopo GitHub compatível.
- `package.json` terá `private: false`, `repository` apontando para `schussler/k0d3r-template` e `publishConfig.registry`
  apontando para `https://npm.pkg.github.com`.
- Cada merge elegível incrementará apenas o patch: `0.1.0` → `0.1.1`.
- A versão publicada será persistida em `package.json` e no lockfile se o pnpm alterá-lo, em um commit automatizado
  na `main`.
- O pacote conterá somente os arquivos já definidos no campo `files` do `package.json`; `.env`, tokens, credenciais,
  storage state e artefatos temporários nunca entram no tarball.

## Comportamento e fluxos

### Publicação após merge

1. Um `push` na `main` inicia o workflow de publicação; o workflow também aceita `workflow_dispatch` para recuperação
   explícita de uma falha.
2. O workflow usa Node 22 e pnpm 11, instala com `pnpm install --frozen-lockfile`, instala o Chromium do Playwright
   nos dois jobs que rodam E2E (validação e revalidação antes da publicação) e roda todos os portões aplicáveis:
   testes, E2E, auditoria, catálogo, render e docs-check.
3. Se os portões falharem, o job termina sem alterar a versão nem publicar pacote.
4. Com todos os portões verdes, o workflow incrementa o patch sem criar uma segunda publicação para o mesmo commit.
5. O commit de versão volta para a `main` com uma mensagem identificável e não dispara uma segunda publicação do
   mesmo fluxo.
6. O workflow publica a versão no GitHub Packages usando `GITHUB_TOKEN`, com as permissões mínimas necessárias
   `contents: write` (para persistir a versão na `main`) e `packages: write` (para publicar o pacote).
7. O job informa no resumo a versão, o nome do pacote e a URL do pacote; não imprime o token nem dados de autenticação.

### Instalação

- O consumidor configura o registry para o escopo `@schussler` e autentica com credencial apropriada fora do
  repositório.
- `pnpm add -g @schussler/k-toolkit` instala a versão publicada e expõe o binário `k-toolkit`.
- Uma instalação existente não se atualiza silenciosamente no merge. A atualização explícita é
  `pnpm update -g @schussler/k-toolkit`.
- O `init` instalado do GitHub Packages informa que a origem não é um checkout Git e segue sem tentar `git pull`.

### Falhas e recuperação

- Falha em qualquer portão: não publica e não faz commit de versão.
- Falha ao publicar depois do commit de versão: o workflow deixa o commit identificável e permite nova execução
  manual sem incrementar novamente a versão já preparada.
- Um novo merge enquanto existe uma versão preparada e ainda não publicada é bloqueado até a recuperação manual;
  isso evita pular silenciosamente a versão pendente.
- Versão já existente no registry: o workflow não força sobrescrita; encerra com erro explícito e preserva o
  diagnóstico.
- Dois merges próximos são serializados por `concurrency`; o segundo espera o estado atualizado da `main` ou é
  cancelado conforme a política do workflow, sem publicar duas versões com o mesmo número.
- Permissão ausente no `GITHUB_TOKEN`, registry indisponível ou autenticação inválida produzem falha visível e não
  são convertidos em sucesso.

## Interface

- O workflow aparece na aba **Actions** com nome claro, por exemplo `Publish k-toolkit`.
- O README documenta publicação, instalação autenticada e atualização explícita.
- O resumo do workflow mostra `versão anterior → versão publicada`, resultado dos portões e link para o pacote.

## Privacidade e segurança

- O token de publicação é o `GITHUB_TOKEN` fornecido pelo Actions; nenhum PAT fica versionado.
- O workflow declara permissões mínimas: `contents: write` para o commit automatizado na `main` e `packages: write`
  para o registry.
- O `.npmrc` usado pelo job é temporário ou gerado pelo `setup-node`; não é commitado.
- Logs não exibem `NODE_AUTH_TOKEN`, conteúdo de secrets ou URLs com credenciais.
- A visibilidade do pacote é privada inicialmente, herdando o acesso do repositório; tornar o pacote público exige
  uma decisão posterior porque muda quem pode instalar o CLI.

## Ferramentas do catálogo para esta tarefa

**Proposta (agente).** Nenhum item novo. O repositório já usa pnpm, GitHub Actions como infraestrutura do projeto e
os portões definidos no `AGENTS.md`; a implementação deve reutilizar esses contratos em vez de criar um publicador
paralelo. A configuração do registry deve seguir a documentação oficial do GitHub Packages/npm.

## Critérios de aceite

1. Depois de um merge na `main`, um workflow inicia automaticamente, roda os portões definidos e só continua com
   todos verdes.
2. Um merge aprovado publica exatamente uma nova versão patch de `@schussler/k-toolkit` no GitHub Packages; não há
   publicação duplicada causada pelo commit automatizado de versão.
3. `package.json` e o lockfile permanecem coerentes com a versão publicada, e o commit automatizado é identificável
   e fica na `main`.
4. O workflow publica usando apenas `GITHUB_TOKEN` e permissões mínimas; nenhum segredo aparece no diff ou nos logs.
5. Uma falha de teste, auditoria, render, docs-check, autenticação ou registry não publica pacote nem é mascarada.
6. Uma falha depois do incremento permite reexecução manual sem tentar sobrescrever uma versão já publicada e sem
   pular uma versão de forma silenciosa.
7. Um consumidor autenticado consegue instalar globalmente `@schussler/k-toolkit` e executar `k-toolkit init` de
   outro diretório.
8. O README explica autenticação, instalação, atualização explícita e que merge não atualiza instalações existentes
   por mágica.

## Decisões

- **Patch automático no merge** (decisão da pessoa, 2026-12-08): todo merge elegível na `main` gera uma nova versão
  patch após os portões verdes. Rejeitado exigir uma Release manual para cada versão.
- **GitHub Packages como registry** (decisão da pessoa, 2026-12-08): o pacote será publicado em
  `npm.pkg.github.com`, não em npmjs.com. Rejeitado tratar uma Release/tarball como mecanismo principal de instalação.
- **Instalação existente não recebe auto-update silencioso** (decisão do fluxo atual): o usuário atualiza com pnpm
  explicitamente. Rejeitado fazer o CLI consultar o registry em todo `init`, por custo, credencial e surpresa de
  comportamento.
- **Visibilidade privada inicialmente** (decisão aprovada, 2026-12-08): limita o consumo a pessoas autorizadas
  enquanto o pacote e o processo de release amadurecem. Tornar público fica fora desta spec.
- **`contents: write` no workflow** (decisão aprovada, 2026-12-08): é a menor permissão que permite persistir o
  incremento de versão na `main`; `packages: write` publica o pacote. Rejeitado remover o commit automático para
  manter `contents: read`.
- **Bloqueio de incremento pendente** (decisão do agente): antes de gerar outra versão, o workflow compara a versão
  local com a última publicada e interrompe quando há uma publicação pendente. Rejeitado pular a versão para
  continuar o merge automaticamente.

## Fora de escopo / questões em aberto

- Publicação simultânea no npmjs.com.
- Atualização automática das instalações globais sem ação do usuário.
- Versionamento major/minor automático por Conventional Commits.
- Assinatura criptográfica adicional do tarball.
- Tornar o pacote público; a visibilidade privada foi aprovada para esta entrega.

## Notas de implementação

- **pnpm sem `version:` no `pnpm/action-setup`.** A versão vem exclusivamente de `packageManager` no
  `package.json`. Declarar as duas gera erro de configuração e o job `validate` morre no passo `Setup pnpm`
  (run 48054578563).
- **Chromium antes do E2E.** Os dois jobs que rodam `pnpm run e2e` instalam o navegador com
  `pnpm exec playwright install chromium --with-deps`: o job `validate` tem um passo próprio e o job `release`
  o executa dentro de `Revalidate refreshed main`. Sem isso o runner falha em `tests/e2e/versionado.test.mjs`
  com `chromium_headless_shell-1255` ausente (run 48055029440). O teste estático do workflow exige a instalação
  em cada job que roda E2E, antes do gate.
- **Primeira publicação real** (2026-12-08): run 48068199790 na `main`, versão 0.1.1 com anterior 0.1.0, e o
  passo `Publish package` registrando `Published package @schussler/k-toolkit@0.1.1`. O commit de versão
  (`chore(release): k-toolkit v0.1.1 [skip k-toolkit publish]`) fica na `main` com `package.json` e lockfile.
- **O push do commit de versão não dispara workflow**, porque é feito com `GITHUB_TOKEN`. A marca
  `[skip k-toolkit publish]` é defesa extra para uma execução disparada por outro caminho, não o mecanismo que
  impede a segunda publicação.
- **Leitura do registry exige credencial.** O registry npm do GitHub Packages responde 401 sem token, mesmo em
  pacote público. Sem `read:packages`, `pnpm view` e `pnpm add -g` falham com 401 ou 403; sem o escopo
  `@schussler` configurado, `pnpm view @schussler/k-toolkit` vai para o npm público e responde 404.
- **Autenticação do consumidor pelo `gh`.** O caminho documentado no `README.md` é
  `gh auth refresh -h github.com -s read:packages` seguido de `pnpm config set --location=user` para o escopo e
  para `$(gh auth token)`. `--location=user` evita o `pnpm config set --global`, que sai com erro e não grava
  quando o diretório global de binários não está no `PATH`.

## Estratégia de testes e verificação

- `tests/packages/github-packages-contract.test.mjs` confere nome escopado, metadados, registry, conteúdo do
  tarball, binário `k-toolkit` e o que o `README.md` documenta.
- `tests/packages/github-packages-workflow.test.mjs` confere o disparo na `main`, os portões antes da
  publicação, incremento só de patch, versão persistida, `GITHUB_TOKEN` com permissões mínimas, fail-fast,
  recuperação manual e a instalação do Chromium em cada job com E2E.
- `tests/packages/github-packages-verification.test.mjs` confere o preflight que separa versão ausente de falha
  do registry, o resumo sem credencial e a instalação global do tarball executando `init` fora do checkout.
- O workflow só roda na `main`: a prova de publicação é o run verde na `main` somado a uma leitura autenticada
  do registry, não o resultado de uma branch.
