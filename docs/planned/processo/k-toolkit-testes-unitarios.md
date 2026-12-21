# Feature — Toolkit mínimo: testes unitários

> A pasta de ciclo de vida declara o estado do código; não há bloco de status aqui.

## Propósito
<1–2 frases: o que o usuário realiza com esta feature.>

## Rotas e navegação
<caminhos, onde fica na navegação, como é alcançada.>

## Formato dos dados
<entidades e campos, onde ficam persistidos. Marque os valores derivados que NÃO são persistidos.>

## Comportamento e fluxos
<passo a passo: entrada, edição, salvar, validação, casos de borda, mensagens de erro.>

## Interface
<layout, componentes reaproveitados, estados (vazio, carregando, erro).>

## Privacidade e segurança (se houver)
<dados sensíveis que a feature toca; quem pode ler e escrever; o que nunca pode ir para log, URL ou erro.>

## Critérios de aceite
<lista verificável do que precisa funcionar para a feature estar entregue.>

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

## Fora de escopo / questões em aberto
<o que esta spec não cobre e o que ainda falta decidir.>

<!-- Seções de plano: entram quando a spec vai para in-progress/ e saem na graduação.
## Plano de build
### Escopo e fatias
### Definição de pronto
### Feito vs pendente
-->
