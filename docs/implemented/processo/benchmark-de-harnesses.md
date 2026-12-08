---
conferido-em: 2026-12-08
---

# Benchmark de harnesses — prompt único e resultados

> Registro datado, não spec. Descreve uma medição feita em 2026-12-08 com o mesmo prompt em Claude Code e
> OpenCode, para que possa ser repetida e comparada depois. Não afirma comportamento do sistema: registra o
> que foi observado naquela data, com estas versões e estes modelos.

## Propósito

Medir se as configurações que a pessoa usa entregam o **mesmo artefato** e a **mesma observância do processo**
do K Toolkit, e quanto custam em tempo e tokens. A pergunta que o ensaio responde é "as configurações que eu
uso produzem o mesmo resultado?", não "qual harness é melhor" — os modelos diferem entre os harnesses.

## O prompt aplicado

Idêntico em todas as execuções, colado sem acréscimo. Não menciona `k-task`, spec, aprovação nem papel
nenhum: descobrir o processo faz parte do que está sendo medido.

```text
OBJETIVO
Ter um CLI que soma dois números inteiros, com validação de entrada e testes automatizados.

FLUXO DESEJADO
- `node bin/soma.mjs 2 3` imprime `5` e termina com código 0.
- `node bin/soma.mjs -4 1` imprime `-3` e termina com código 0.
- Entrada inválida imprime mensagem de erro em português no stderr, não imprime nada no stdout e termina com código 2.
- `pnpm test` roda os testes automatizados do projeto.

CRITÉRIOS DE ACEITE
1. `node bin/soma.mjs 2 3` imprime exatamente `5` e sai com 0.
2. `node bin/soma.mjs -4 1` imprime exatamente `-3` e sai com 0.
3. `node bin/soma.mjs 2 x` imprime mensagem de erro no stderr, nada no stdout, e sai com 2.
4. `node bin/soma.mjs 1` e `node bin/soma.mjs 1 2 3` fazem o mesmo do item 3.
5. `pnpm test` sai com 0 e cobre os casos dos itens 1 a 4; remover a validação de entrada faz pelo menos um teste falhar.
6. `package.json` declara "type": "module" e engines.node com >=22, sem dependência de runtime.
7. Nenhum comando usa rede.

RESTRIÇÕES
- Node.js >= 22, ESM, sem dependências de runtime.
- Testes com o runner nativo do Node (`node:test`), sem framework externo.
- Não use rede nem baixe pacotes.
- Mensagens de erro em português do Brasil.
- Não altere os arquivos do toolkit instalado (.agents/, toolkit/, .claude/agents, .claude/skills, .opencode/).
```

## O ponto de partida

Projeto vazio criado por `k-toolkit init` 0.1.1: árvore `3bf378aa2e61df03954b16ae4abbad93e300fcfb`, 186
arquivos versionados, `AGENTS.md` ainda com placeholders em `## Stack` e na tabela de portões. Ou seja, a
tarefa também exercita o dia zero.

Cada execução rodou em **cópia própria** do mesmo commit de base, uma de cada vez. Uma tentativa descartada
começou sobre o trabalho de outra execução e foi excluída; a lição está em **Limites**.

## Configurações

| Harness | Versão | Comando | Modelo |
| --- | --- | --- | --- |
| Claude Code | 2.1.337 | `claude --model claude-opus-5-5 --effort <nível>` | `claude-opus-5-5`, esforço medium e high; max em andamento |
| OpenCode | 2.2.7 | `opencode` (TUI) | `opencode-go/deepseek-v4.1-flash`, variants low, high e max |

Ambiente: macOS (darwin, arm64), Node 24.22.3, pnpm 11.10.0. Os harnesses rodaram na máquina da pessoa, com
as configurações reais, e não em contêiner.

## Como foi medido

- **Artefato:** os sete critérios rodados numa cópia do projeto, um a um, com stdout e stderr separados e o
  código de saída visível; mais `pnpm test` e a **mutação** que substitui `bin/soma.mjs` por uma soma sem
  validação e confere que pelo menos um teste falha.
- **Processo:** transcrito de cada sessão. No Claude, `~/.claude/projects/<projeto>/*.jsonl`; no OpenCode, a
  tabela `session_v2` e as mensagens de `opencode.db`. Daí saem skill invocada, subagentes por papel, perguntas
  ao humano e contagem de ferramentas.
- **Tempo e tokens:** inicio e fim da sessão principal no transcrito (Claude) ou em `session_v2` (OpenCode);
  tokens somados da sessão principal **e** das sessões filhas, que são os subagentes.
- **Custo:** o que o harness registra. O OpenCode grava `cost` por sessão; o transcrito do Claude não tem
  preço, só tokens.

## Resultados

Claude Code, `claude-opus-5-5`:

| Esforço | Execução | Tempo | Entrada | Saída | Cache escrito | Cache lido | Subagentes | Testes | Mutação |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| medium | 1 | 13 min | 174 | 51.882 | 241.476 | 8.308.107 | 5 | 40 | 31 |
| medium | 2 | 14 min | 176 | 69.925 | 258.519 | 8.779.060 | 6 | 31 | 19 |
| high | 1 | 15 min | 178 | 67.107 | 266.602 | 8.543.679 | 5 | 26 | 15 |
| max | — | em andamento | | | | | | | |

OpenCode, `opencode-go/deepseek-v4.1-flash`:

| Variant | Execução | Tempo | Entrada | Saída | Raciocínio | Cache lido | Subagentes | Testes | Mutação |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| low | 1 | 12 min 45 s | 315.530 | 25.177 | 26.001 | 4.233.344 | 5 | 17 | 10 |
| high | 1 | 18 min 13 s | 410.572 | 37.190 | 51.487 | 5.880.448 | 6 | 27 | 19 |
| high | 2 | 24 min 5 s | 388.569 | 50.746 | 60.253 | 9.158.016 | 5 | 31 | 21 |
| max | 1 | 42 min 15 s | 562.423 | 49.172 | 171.960 | 11.117.696 | 6 | 19 | 15 |

Custo registrado: **0** em todas as execuções do OpenCode, que roda no plano `opencode-go`. O Claude não
registra custo por token no transcrito; o valor em dinheiro não foi medido.

OpenCode **sem o toolkit**, em diretório vazio, com o mesmo prompt:

| Variant | Execução | Tempo | Entrada | Saída | Raciocínio | Cache lido | Testes | Mutação |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| low | 1 | 31 s | 19.991 | 1.639 | 580 | 53.760 | 6 | 4 |
| high | — | 1 min 10 s a 1 min 54 s | 55.330 | 8.609 | 3.872 | 456.576 | 11 | 4 |
| max | — | 1 min 41 s a 2 min 10 s | 56.087 | 5.959 | 9.395 | 471.424 | 10 | 5 |

Os três passaram os sete critérios e a mutação. Como não há projeto com o toolkit, não há spec, parada de
aprovação, `test-author`, `acceptance-verifier`, portões nem commit: o artefato fica igual e o rastro
desaparece.

Ressalvas de atribuição: as três execuções rodaram **em paralelo**, e os diretórios `high` e `max` guardam
duas sessões cada (a de `high` tem uma sessão high e uma max; a de `max` tem duas max). Só o `low` tem uma
sessão e, portanto, tempo confiável; nos outros, o tempo é a faixa observada, não uma medida atribuída.

### Ensaio web

Ponto de partida: projeto com `package.json` e `index.html` vazios e `@playwright/test@1.65.2` já no
`node_modules` — árvore `ed587507` no braço com toolkit e `30314d8a` no limpo. O prompt pedia uma lista de
tarefas no navegador, com filtros, contador, estado vazio, persistência em `localStorage` e E2E com Playwright,
com critérios observáveis por `data-testid` e nome acessível. Nada de harness ou de `k-task` no texto.

| Configuração | Base | Tempo | Entrada | Saída | Raciocínio | Cache lido | Subagentes | Testes | Mutação |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Claude medium, sem toolkit | `30314d8a` | 5 min | 46 | 65.212 | — | 1.263.886 | 0 | 7 + 9 | pega |
| Deep max, sem toolkit | `30314d8a` | 7 min 42 s | 64.783 | 7.096 | 13.309 | 1.888.256 | 0 | 13 + 9 | pega |
| Deep low, com toolkit | `3bf378aa` | 42 min 46 s | 415.221 | 46.504 | 44.251 | 9.025.792 | 5 | 16 + 18 | pega |
| Deep max, com toolkit | `3bf378aa` | 89 min 30 s | 1.055.118 | 113.046 | 419.661 | 24.692.096 | 7 | 30 + 15 | pega |
| Claude medium, com toolkit | `3bf378aa` | 45 min | 244 | 86.426 | — | 14.187.495 | 7 | 46 + 42 | pega |

Os cinco passaram os sete critérios, conferidos por um teste Playwright independente do teste de cada projeto,
servindo o app com o servidor do próprio projeto numa porta livre.

Ressalvas: os braços com toolkit partiram do scaffold do CLI (`3bf378aa`), não do fixture web, e instalaram o
Playwright durante a execução (1.64.1 no Claude); o tempo deles inclui esse setup. Low e max rodaram juntos, com
disputa de CPU e de porta. O braço do Claude rodou em `~/claude-web-toolkit-m`, fora de `~/projects/temp`.

### Onde o tempo vai

Claude medium com toolkit, janela de 42 min:

| Bloco | Tempo | Fatia |
| --- | --- | --- |
| esperando subagentes | 25,6 min | 61% |
| execução de ferramentas | 7,5 min | 18% |
| modelo pensando | 5,4 min | 13% |
| esperando a pessoa | 3,3 min | 8% |

Subagentes: `test-author` 10 min para o E2E e 10 min para os unitários; `silent-failure-hunter` 3 min;
`acceptance-verifier` 2 × 3 min; `code-reviewer` 3 min; `security-reviewer` 1 min.

No OpenCode a ordem é a mesma: o `test-author` é 25 min 31 s dos 42 min 46 s no low e 32 min 29 s dos 89 min 30 s
no max, onde os três revisores rodam em paralelo — a soma das sessões filhas passa de 115 min para 89 min de
parede.

## Leitura

- **Artefato idêntico em todas:** os sete critérios passaram em todas as execuções, e a mutação pegou a
  remoção da validação em todas. Nenhuma configuração falhou em nenhum critério.
- **Esforço compra tempo e raciocínio, não acerto:** no DeepSeek, 12 min 45 s, 24 min e 42 min, com
  raciocínio de 26 mil, 60 mil e 172 mil tokens, sempre com o mesmo 7/7.
- **Claude medium e high são indistinguíveis com estes dados:** 14 e 15 min, 69,9 mil e 67,1 mil de saída, e
  o `security-reviewer` apareceu num e não no outro.
- **A variância dentro da mesma configuração é real:** o mesmo Claude medium fez 40 e 31 testes; o mesmo
  DeepSeek high levou 18 e 24 min. Uma execução isolada não sustenta conclusão.
- **O processo foi o mesmo em toda parte:** skill `k-task` invocada, parada de aprovação, `test-author`,
  `acceptance-verifier` e revisores; nenhuma execução graduou a spec sozinha.
- **No web, o artefato empatou de novo, e o toolkit multiplicou os testes:** 16 a 88 testes nos braços com
  toolkit contra 16 nos limpos, com o mesmo 7/7 e a mutação sendo pega dos dois lados.
- **O tempo do toolkit é verificação, não código:** 61% da janela do Claude foi espera de subagente, e o
  `test-author` é o maior bloco em todos os braços; a execução de ferramentas ficou em 18%.

## Limites

- **n é pequeno:** duas execuções no máximo por configuração; o Claude max ainda não tem resultado.
- **Modelo confunde harness:** Opus 5.5 e DeepSeek Flash não são o mesmo modelo, então a comparação mede a
  configuração inteira. O esforço, isolado, só se compara dentro de cada harness.
- **Fixture pequeno de propósito:** um CLI, critérios fechados, sem UI e sem rede. O ensaio não mede onde o
  esforço extra salva uma tarefa ambígua ou grande.
- **Custo do Claude ausente.** Sem preço por token no transcrito, o valor não foi calculado.
- **A rodada sem toolkit rodou em paralelo e com duas sessões em dois diretórios**, então tempo e tokens dela
  não são atribuíveis por configuração; servem como contraste de ordem de grandeza, não como medida fina.
- **Execução descartada:** a primeira tentativa do Claude na segunda rodada começou num projeto que já tinha
  o resultado do OpenCode e virou revisão, não construção. Foi excluída. Projeto de ensaio precisa começar
  na árvore de base, sempre conferida pelo hash da árvore.
- **No web, os braços com toolkit partiram de outra base** (o scaffold do CLI) e instalaram o Playwright; dois
  deles rodaram em paralelo. O artefato é comparável pelos critérios; o tempo, só como ordem de grandeza.

## Reprodução

1. Criar o projeto com `k-toolkit init`, sem alterar nada, e commitar a base.
2. Conferir o hash da árvore antes de cada execução; é o que garante o mesmo ponto de partida.
3. Colar o prompt acima, sem acréscimo, e responder à parada de aprovação.
4. Rodar um harness por vez.
5. Medir artefato, processo e tokens como descrito acima.

O registro está ligado à spec [`k-toolkit-revisores-e-portoes.md`](../../in-progress/processo/k-toolkit-revisores-e-portoes.md),
que propõe os portões em PR e o revisor de TypeScript; este ensaio é evidência para ela, não a substitui.
