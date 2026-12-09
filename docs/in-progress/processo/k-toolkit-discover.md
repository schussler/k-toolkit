---
codigo:
  - scripts/docs-check/docs-check.mjs
  - scripts/docs-check/docs-check-doc-movido.test.mjs
  - .agents/skills/k-discover/SKILL.md
  - .agents/skills/k-task/SKILL.md
  - tests/lifecycle/k-discover.test.mjs
conferido-em: 2026-12-09
---

# K Toolkit — descoberta antes da tarefa

> Spec nova, em código desde 2026-12-09. Uma skill que transforma um objetivo vago num bloco de entrada para a `k-task`, sem virar um
> segundo fluxo.

## Propósito

Evitar que a exploração e a entrevista aconteçam no mesmo contexto que escreve a spec e implementa, e dar ao
objetivo vago um caminho: explorar, perguntar uma coisa por vez, registrar decisões e divergências, e entregar
o bloco que a `k-task` já espera.

## Comportamento atual e evidências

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
7. O fluxo aparece documentado para quem usa: a referência da `k-task` diz que a descoberta é opcional e quando
   vale, e a skill não é anunciada como substituta.
8. Um ensaio por subagente percorre o caminho: (a) a `k-discover` sobre um objetivo vago devolve uma pergunta
   no formato do critério 5 e não emite o bloco; (b) com as respostas e o ok do operador no brief, ela emite o
   bloco com as seis seções; (c) a `k-task`, recebendo esse bloco, classifica e chega à parada sem perguntar o
   que o bloco já responde. Nenhum dos três escreve arquivo (`git status` limpo depois de cada um). Os turnos
   humanos e o tempo da `k-task` não são medidos no ensaio: viram linha do backlog (decisão da pessoa,
   2026-12-09: "Ensaio por subagente").

<!-- Critérios 9 a 13: correções que entram junto (decisão da pessoa no pedido da tarefa, 2026-12-09). O
comportamento durável dos critérios 9 a 11 vai para verificacao-de-docs.md; aqui eles são seção de plano. -->

9. **`docs-check diff` e o doc movido.** Base com `docs/implemented/p/d.md` (`conferido-em` antigo, cita
   `scripts/a.mjs`); na branch, `git mv` para `docs/in-progress/p/d.md` e mudança em `scripts/a.mjs`, sem mexer
   no `conferido-em`: o doc sai **SEM RESOLVER** e o exit é 1. O mesmo cenário com o `conferido-em` mudado sai
   **resolvido**. O texto da base é lido pelo caminho de origem: primeiro pela renomeação que o git detecta;
   se ele não detectar (doc movido e muito reescrito), pelo mesmo caminho relativo em outra pasta de estado
   (`docs/<estado>/<área>/x.md`); entre homônimos em duas pastas, vale o que saiu do working tree (caso de borda
   decidido na implementação, 2026-12-09).
10. **Erro do git não vira "doc novo".** Um doc só conta como novo quando ele não existe na base; uma falha do
    `git show` por outro motivo sai com exit 2 e a mensagem do git, em vez de resolver o doc.
11. **Data esperada e o caso de hoje.** Cada doc **SEM RESOLVER** ganha, na linha seguinte, `esperado
    conferido-em <data de referência>`. Quando algum arquivo ligado não tem data de autor no log e caiu em hoje
    (fora do working tree), a saída diz quantos e quais; e, quando algum doc da base sumiu sem par, um doc ausente da
    base resolvido só pelo `conferido-em` gera aviso com os dois nomes (caso de borda decidido na implementação, 2026-12-09: o detector do doc renomeado
    sem par). A linha `- [estado] doc ← arquivos` não muda de forma.
12. **`tarefa-autonoma.md` reconciliado.** Cada afirmação do backlog sobre ele foi conferida no disco: as que
    valem estão corrigidas no padrão do doc ("antes, no `CLAUDE.md`"), as que não valem estão na entrega com o
    motivo, e as seções **Decisões** e as linhas de tabela não foram reescritas nem fundidas. O doc cita a
    descoberta como opcional, no fluxo da seção 2.
13. As três linhas do backlog (`tarefa-autonoma.md`, doc movido, data esperada) saem no commit que as resolve.

## Estratégia de testes e verificação

- **Critérios 1 a 7 (texto de skill e de doc):** testes de leitura em `tests/lifecycle/` (a skill existe, tem as
  seis seções, a condição de emissão, o formato de pergunta, não escreve arquivo, não nomeia as cinco vias; a
  `k-task` cita a descoberta como opcional) e o `catalog-check`.
- **Critério 8:** o ensaio por subagente, com `git status` depois de cada chamada; a saída vai para a entrega.
- **Critérios 9 a 11:** testes de integração no padrão de `scripts/docs-check/docs-check-data-autor.test.mjs`
  (repositório git temporário), o vermelho no cenário exato do backlog (`implemented/` → `in-progress/`).
- **Critérios 12 e 13:** conferência por leitura, pelo `acceptance-verifier`.

## Plano de build {#plano}

<!-- Seção de plano: aparada na graduação. -->

**Fatias** (uma branch, commit e push por fatia, todos os portões verdes antes de cada commit):

| Fatia | Entrega | Critérios |
| --- | --- | --- |
| A. `docs-check` | Leitura da base pelo caminho de origem (`--name-status -M` só para o texto da base; o conjunto `changed` continua `--no-renames`, para o código movido ligar o caminho antigo), fallback pela pasta de estado, "ausente na base" separado de erro do git, data esperada e aviso de hoje; `verificacao-de-docs.md` atualizado; `guarda-de-entrada-dos-scripts.md` conferido (está desatualizado e liga o `docs-check.mjs`); duas linhas do backlog saem | 9, 10, 11, 13 |
| B. `k-discover` | `.agents/skills/k-discover/` (`SKILL.md` e `references/claude.md`, `opencode.md`, `codex.md` com o jeito de perguntar), item `padrao` no `catalog.json`, link `.claude/skills/k-discover`, inventários (`.claude/README.md`, `README.md` da raiz), a linha da descoberta na seção "Entrada" do `SKILL.md` da `k-task` (sem nomear as vias na skill nova; a frase com as vias fica na `k-task`) e o conjunto `padrao` de `tests/library/curadoria.test.mjs` | 1 a 7 |
| C. `tarefa-autonoma.md` | Reconciliação (lista abaixo) e a descoberta na seção 2; a linha do backlog sai | 12, 13 |
| D. Ensaio | Três chamadas de subagente (critério 8); a linha "medir turnos e tempo numa tarefa real" entra no backlog | 8 |

**Reconciliação do `tarefa-autonoma.md`, conferida no disco em 2026-12-09:**

- "Como trabalhar", a `## Stack`, a tabela de portões e o gatilho da stack estão no `AGENTS.md`; o doc os situa
  no `CLAUDE.md` em frases no presente (seções 1, 3, 6, 10, critérios 3, 7, 19 e afins). Corrigir as que
  afirmam o estado de hoje; as que registram o que a mudança fez na época ganham "(hoje no `AGENTS.md`)".
- "Etapa 2/3" da `/k0d3r-task`: na `k-task`, fases 3 (construir) e 4 (verificar). Mesma regra.
- "O `acceptance-verifier` corre em paralelo com os reviewers": **vale** nos dois harnesses (o OpenCode chama
  revisores por `subagent`, `references/opencode.md`); a afirmação do backlog está velha e fica sem mudança.
- "A adoção do catálogo fica fora da tarefa": as seções 7 e 12 já estão marcadas como registro; conferir se
  alguma frase no presente ainda diz isso (`references/construir.md`, "Adote as ferramentas aprovadas", adota).
- A frase da entrevista citada na terceira conferência ("Use a ferramenta de pergunta à pessoa…") está hoje em
  `references/claude.md`, não no corpo da `k-task`; anotar onde mora.
- Fora do escopo: Decisões, linhas de tabela e critérios históricos não mudam.

**Definição de pronto:** portões do `AGENTS.md` verdes; `acceptance-verifier` sem **falhou**; revisores
(`code-reviewer`, `typescript-reviewer`, `silent-failure-hunter` no `docs-check`); todo doc do `docs-check diff`
lido, inclusive os `[resolvido]` (vários têm `conferido-em` de hoje e passam sem olhar).

**Checklist:**

- [x] A — `docs-check`
- [x] B — `k-discover`
- [x] C — `tarefa-autonoma.md`
- [ ] Na graduação: tirar os testes de preservação do critério 12 (`tests/lifecycle/tarefa-autonoma.test.mjs`,
  hash das linhas da base), que são da reconciliação desta tarefa e travariam edição legítima depois.
- [x] D — ensaio. Objetivo: "quero que o doctor ajude mais quem acabou de instalar o toolkit num projeto".
  (a) uma pergunta no formato do critério 5, sem bloco; (b) cinco perguntas com as recomendações aceitas, o que
  faltava e o bloco com as seis seções; (c) a `k-task` com o bloco classificou em "editar a spec", não
  entrevistou ("a entrada já respondia tudo o que mudaria a forma") e chegou à parada. `git status` sem arquivo
  novo depois de cada chamada.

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
