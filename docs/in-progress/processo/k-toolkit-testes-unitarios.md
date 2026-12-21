# Feature — Toolkit mínimo: testes unitários

> A pasta de ciclo de vida declara o estado do código; não há bloco de status aqui.

## Propósito
Cada critério de aceite ganha um teste escrito antes do código, por quem não viu a implementação, sem multiplicar
casos. Vale para testes unitários e de integração; o E2E está em
[`k-toolkit-testes-e2e.md`](k-toolkit-testes-e2e.md).

## Rotas e navegação
Não se aplica. As regras vivem no agent `test-author`, no `acceptance-verifier` e em ~6 linhas do `AGENTS.md`.

## Formato dos dados
- **Na spec**, cada critério de aceite diz o que se observa quando ele é cumprido e **a camada** do teste:
  unitário, integração ou E2E (a mais baixa que observa o contrato).
- **Relatório do `test-author`:** uma linha por critério (número → arquivo e nome do teste); o que não virou teste
  e por quê; lacunas da spec; comando, código de saída e os testes não vistos falhando. Não é persistido.

## Comportamento e fluxos

### Quem escreve o teste
- **Via spec:** o `test-author`, com contexto limpo, recebe só o caminho da spec e o nome da fatia, e escreve os
  testes da fatia antes do código dela.
- **Vias sem spec e correção:** a própria sessão escreve o teste e o vê falhando contra o código de antes.

### O que o `test-author` faz
1. Um teste por critério, na camada da spec; mais de um só quando a spec nomeia casos distintos.
2. Começa pelos caminhos de exceção.
3. Segue as convenções de teste que já existem no projeto (runner, nomes, onde ficam).
4. Antes de entregar, roda os testes e confere três coisas:
   - cada um falha pelo motivo certo (o comportamento não existe), não por sintaxe, import ou montagem;
   - o teste distingue a recusa que a spec descreve de uma quebra qualquer;
   - o fixture monta a situação que o nome do teste anuncia.
5. Critério que não dá para testar automaticamente não vira teste fraco: vai para o relatório com o porquê.

Não escreve código de implementação, não altera a spec, não faz commit.

### Quando os testes rodam
| Momento | O que roda |
| --- | --- |
| Iteração | Os testes afetados pela mudança |
| Antes de cada commit | A suíte unitária inteira |
| `acceptance-verifier` | Os testes ligados a cada critério; ele roda e confere, não escreve teste |
| CI | A suíte inteira |

### Regras da sessão (no `AGENTS.md`)
- Nunca mascarar o código de saída: a saída do teste vai para arquivo e o agente lê o resumo e a falha.
- Nenhuma espera fixa de relógio: relógio controlado ou espera por condição com prazo curto e nomeado.
- Teste isolado da máquina da pessoa (sem foco, som, cursor ou perfil real); execução interrompida não deixa
  resíduo.
- Seleção de testes vazia não conta como verde.
- Teste instável: repete só a suíte que falhou, com a evidência no commit e uma linha no backlog; quarentena só
  explícita, com dono e prazo.
- Dublê nasce do contrato real (Decisões).

## Interface
Não se aplica.

## Privacidade e segurança (se houver)
Teste não usa dado pessoal real nem credencial real; fixtures usam dados fictícios.

## Critérios de aceite
1. O agent `test-author` tem no máximo ~40 linhas e diz "um teste por critério, na camada da spec".
2. Numa tarefa via spec, os testes de cada fatia existem e falham antes do primeiro commit de código da fatia.
3. O relatório do `test-author` tem uma linha por critério e lista os testes não vistos falhando.
4. As regras da sessão ocupam no máximo ~6 linhas no `AGENTS.md`.
5. Nenhum arquivo do núcleo exige cobertura mínima.

## Decisões
- **Dublê nasce do contrato real.** Mock, stub ou fake usa o tipo real da dependência (linguagem tipada, sem
  conversão que apague o tipo) ou é derivado dele (`spec=`/autospec em linguagem dinâmica). Remover do contrato
  um membro usado pelo teste tem de quebrar o teste ou o typecheck. Por quê: teste escrito por IA tende a
  inventar a forma do dublê e passa validando o dublê. Origem: `schussler/ai-squad`, `workflow.md` §6.
  Aprovado pela pessoa, 2026-12-21.
- **Rejeitadas do ai-squad:** prova por mutação de todo teste novo (redundante com o teste vermelho antes do
  código), cinco repetições de cada teste novo (custo; a regra de teste instável cobre) e teste-guarda com duas
  violações (caso raro). Decisão humana, 2026-12-21.
- **Um teste por critério de aceite, numa camada só.** Mais de um teste só quando a spec nomeia casos distintos;
  cada critério é testado na camada mais baixa que observa o contrato, e E2E só quando o critério é uma jornada de
  usuário na tela. Por quê: no benchmark do toolkit antigo o `test-author` foi o maior bloco de tempo (10 min de
  E2E + 10 min de unitários, Claude medium), e os testes foram de 16 para até 88 com o mesmo 7/7. Decisão humana,
  2026-12-21. Alternativa rejeitada: "um ou mais testes por critério", como no `test-author` antigo.
- **Sem cobertura mínima no núcleo.** Saem a meta de 80%, a `k-coverage`, a `k-tdd` e o `tdd-guide`. Projeto que
  quiser cobertura mínima põe na própria tabela de portões. Por quê: meta numérica multiplica testes, e nenhuma
  medição mostrou que ela pega defeito. Decisão humana, 2026-12-21.
- **O fluxo de testes acima** (camada na spec, `test-author` antes do código, verificador que roda e não escreve,
  suíte inteira antes do commit e no CI, regras da sessão no `AGENTS.md`). Aprovado pela pessoa, 2026-12-21.
- **Regra de banco por arquivo de teste vai para a skill de stack** (`k-postgres` no catálogo), não para o núcleo.
  Por quê: é regra de uma stack. Aprovado pela pessoa, 2026-12-21, com o fluxo.

## Fora de escopo / questões em aberto
- A economia do formato novo não foi medida; confirmar numa corrida real.
- Exemplos de estrutura (AAA) e de nomes de teste saem do núcleo.

## Plano de build
Implementada junto com as outras 9 specs do toolkit mínimo; fatias, definição de pronto e andamento em
[`k-toolkit-estrutura.md` › Plano de build](../arquitetura/k-toolkit-estrutura.md#plano-de-build).
