---
codigo:
  - .agents/skills/k-discover/SKILL.md
  - .agents/skills/k-discover/references/opencode.md
  - .agents/skills/k-task/SKILL.md
  - tests/lifecycle/k-discover.test.mjs
conferido-em: 2026-12-16
---

# K Toolkit — descoberta antes da tarefa

> Entregue em 2026-12-09. Uma skill que transforma um objetivo vago num bloco de entrada para a `k-task`, sem virar
> um segundo fluxo: `.agents/skills/k-discover/`, item `padrao` do catálogo.

## Propósito

Evitar que a exploração e a entrevista aconteçam no mesmo contexto que escreve a spec e implementa, e dar ao
objetivo vago um caminho: explorar, perguntar uma coisa por vez, registrar decisões e divergências, e entregar
o bloco que a `k-task` já espera.

## Estado anterior e evidências (antes desta mudança)

- A `k-task` carrega **exploração, entrevista, spec e implementação no mesmo contexto**. No ensaio com o toolkit
  ([`benchmark-de-harnesses.md`](../../implemented/processo/benchmark-de-harnesses.md)), o trabalho do agente
  principal foi 12,9 min de uma janela de 42 min — e é esse bloco que a descoberta tira de lá.
- A fase 1 da `k-task` **já reconcilia documentação**: roda `docs-check stale`, trata doc desatualizado como não
  confiável, compara com o código e separa comportamento confirmado, mudança pretendida, divergência
  preexistente e intenção a esclarecer. A descoberta não substitui isso; ela só confere os docs que usa para
  perguntar.
- A entrada da `k-task` já é **OBJETIVO / FLUXO DESEJADO / CRITÉRIOS DE ACEITE**, e a skill `prompts-de-tarefa`
  já produz esse formato. Falta a versão que **explora o repositório** antes de perguntar.
- Não existe skill de descoberta no catálogo. O `k-search` pesquisa o que já existe pronto, e delega a um
  subagente de pesquisa quando é não trivial; ele não entrevista nem escreve o bloco.
- O padrão de entrevista existe fora do toolkit: o `grill-me` e, no Matt Pocock (MIT), `grilling` e
  `grill-with-docs` — este último só encadeia `grilling` + `domain-modeling`.

## Comportamento desejado

### A skill `k-discover`

Entrada: um objetivo vago, em texto.

1. **Explora** o código e a documentação a fundo: caminhos de execução, contratos, telas, testes e os docs
   relacionados. Roda `docs-check stale`.
2. **Confere contra o código** os docs que vai usar para formular perguntas. Doc desatualizado ou nunca
   conferido não sustenta pergunta.
3. **Separa** o que o repositório já responde — e não pergunta — do que é lacuna.
4. **Entrevista uma por vez**, no formato: o problema em uma frase, sem jargão; duas ou três opções com a
   consequência prática no dia a dia; a recomendação com o porquê; a decisão registrada.
5. **Informa o operador** que julga o escopo fechado, lista o que ainda falta e pergunta se gera o bloco. Nunca
   emite sem o ok.
6. **Emite o bloco**, com as seções: `OBJETIVO`, `FLUXO DESEJADO`, `CRITÉRIOS DE ACEITE`, `DECISÕES`,
   `DIVERGÊNCIAS`, `LACUNAS`.

### Onde ela fica

- Antes da `k-task`, e só nas vias que escrevem spec: editar a spec, delta e spec nova. Nas vias sem spec,
  correção e ajuste pontual, a `k-task` resolve sozinha.
- O bloco é a **fronteira de contexto**: a descoberta roda numa sessão, a `k-task` começa em outra com o bloco
  colado na chamada (`/k-task <bloco>`). Na mesma sessão, o ganho desaparece.
- A skill pode adiantar a via que espera, mas quem classifica é a `k-task`.

### O que ela não faz

- Não escreve arquivo, não commita, não implementa, não gradua.
- Não aprova spec: a parada única continua sendo a da `k-task`.
- Não é um segundo corpo do fluxo — não nomeia as vias e não redefine fases.
- Não faz auditoria de docs fora do que usa: o que achar de fora vira `DIVERGÊNCIAS` com evidência, e depois
  backlog.

## Ferramentas do catálogo para esta tarefa

**Aprovado pela pessoa em 2026-12-09, por proposta do agente.** Nenhum item adotado. A técnica de entrevista se inspira no `grilling` e no
`grill-with-docs` do Matt Pocock (MIT), mas o texto é nosso: eles só encadeiam entrevista e modelagem de
domínio, e não cobrem exploração de código, validação de doc nem o bloco. Fica registrado como candidato para
quem quiser a versão original da entrevista.

## Critérios de aceite

1. A skill existe, com entrada, passos, formato de pergunta, condição de emissão e as seis seções do bloco.
2. Ela **não emite** o bloco sem o ok do operador, e diz o que ainda falta quando não emite.
3. O bloco emitido tem as seis seções e é colável como entrada da `k-task`.
4. A validação de documentação é limitada aos docs que ela usa, com a divergência citando arquivo e evidência.
5. A entrevista traz, por pergunta, o problema em linguagem simples, opções com consequência prática e
   recomendação com o porquê.
6. A skill não escreve arquivo, não commita, não aprova e não nomeia as vias — o teste que proíbe segundo corpo
   do fluxo continua verde.
7. O fluxo aparece documentado para quem usa: a seção "Entrada" do `SKILL.md` da `k-task` diz que a descoberta é opcional e quando
   vale, e a skill não é anunciada como substituta.
8. Um ensaio por subagente percorre o caminho: (a) a `k-discover` sobre um objetivo vago devolve uma pergunta
   no formato do critério 5 e não emite o bloco; (b) com as respostas e o ok do operador no brief, ela emite o
   bloco com as seis seções; (c) a `k-task`, recebendo esse bloco, classifica e chega à parada sem perguntar o
   que o bloco já responde. Nenhum dos três escreve arquivo (`git status` limpo depois de cada um). Os turnos
   humanos e o tempo da `k-task` não são medidos no ensaio: viram linha do backlog (decisão da pessoa,
   2026-12-09: "Ensaio por subagente").

## Verificação

- **Critérios 1 a 7:** testes de leitura em `tests/lifecycle/k-discover.test.mjs` e
  `tests/library/curadoria.test.mjs`, e o portão Catálogo; o `acceptance-verifier` os viu funcionando em
  2026-12-09 (2, 4 e 5 por leitura e teste de texto).
- **Critério 8, ensaio no Claude Code** (2026-12-09, subagente lendo a skill): (a) uma pergunta no formato do
  critério 5, sem bloco; (b) o bloco com as seis seções; (c) a `k-task` com o bloco classificou, não entrevistou e
  chegou à parada. Uma sonda com as respostas dadas e o ok retido não emitiu o bloco e listou o que faltava.
  `git status` sem arquivo novo depois de cada chamada. A invocação `/k-discover` em si não foi exercitada.
- **Critério 8, ensaio no OpenCode** (2026-12-09, `opencode run --standalone --format json`, 2.2.7, sem a
  configuração global, como os ensaios T1–T7): a ferramenta `skill` carregou a `k-discover` e a sessão leu
  `references/opencode.md`; (a) uma pergunta, sem bloco; (b) com as respostas e o ok antecipados, o bloco com as
  seis seções; nenhuma ferramenta de escrita e `git status` sem mudança. Codex: não testado.
- **Não medido:** os turnos humanos e o tempo da `k-task` com e sem a descoberta; está no
  [`backlog.md`](../../planned/backlog.md) ("Medir a descoberta numa tarefa real").
- As correções do `docs-check diff` entregues junto estão em [`verificacao-de-docs.md`](verificacao-de-docs.md).

## Decisões

- **Skill separada, não fase embutida na `k-task`** (proposta do agente, aprovada pela pessoa em 2026-12-09): só separada se ganha contexto limpo
  para implementar. Rejeitado embutir como fase, que não move a exploração para fora do contexto.
- **Emissão pelo operador, nunca automática** (proposta do agente, aprovada pela pessoa em 2026-12-09): o julgamento de "escopo fechado" é da
  pessoa, e a skill só informa o que falta. Rejeitado emitir ao detectar os três critérios.
- **Sem arquivo de rascunho** (proposta do agente, aprovada pela pessoa em 2026-12-09): a spec de verdade é a da `k-task`; um arquivo intermediário
  é descartável. Rejeitado criar `docs/planned/<área>/` na descoberta.
- **Validar só os docs usados** (proposta do agente, aprovada pela pessoa em 2026-12-09): a reconciliação completa é da fase 1 da `k-task`, e a
  auditoria de docs é da `k-audit-docs`. Rejeitado auditar o repositório na descoberta.
- **Bloco no formato da `k-task`** (proposta do agente, aprovada pela pessoa em 2026-12-09): é o que a entrada dela já consome, e `DECISÕES` e
  `LACUNAS` evitam a reexploração. Rejeitado um formato próprio de spec.
- **O bloco é colado na chamada da `k-task`** (decisão da pessoa, 2026-12-09): `/k-task <bloco>`. Rejeitado a
  `k-task` reconhecer o bloco automaticamente por marcador, que exigiria um parser e uma regra nova no contrato.
- **A skill entra no catálogo como `padrao`** (decisão da pessoa, 2026-12-09): qualquer projeto pode receber um
  objetivo vago. Rejeitado deixá-la `opcional`, que a esconderia justamente de quem mais precisa.

## Fora de escopo / questões em aberto

Nenhuma questão em aberto nesta spec.
