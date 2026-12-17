---
codigo:
  - toolkit/opcional/k-paper/SKILL.md
  - toolkit/opcional/k-paper-to-code/SKILL.md
  - toolkit/opcional/accessibility/references/web-interface-checks.md
  - toolkit/stack/k-react/references/web-interface-checks.md
  - toolkit/stack/k-react-test/SKILL.md
  - scripts/install/payload.mjs
  - toolkit/catalog.json
  - tests/library/paper.test.mjs
  - tests/install/paper.test.mjs
conferido-em: 2026-12-16
---

# K Speckit — par Paper (`k-paper` e `k-paper-to-code`) no lugar de `k-ui-design` e `k-ui-review`

> Revisão canônica da fatia 4 da spec de produto da MN Clinic, `docs/in-progress/arquitetura/design-no-paper.md`
> (seção "Migração das skills e dos harnesses", âncora `skills-paper`, no repositório da MN). Aquela spec é o
> contrato de produto; este doc registra só o que muda no pacote, sem repeti-lo. Fica em `in-progress/` até a
> migração da MN fechar a fatia e a pessoa aprovar a graduação.

## Propósito

Trocar as duas skills de interface padrão por um par opcional, instalado só por quem adota o Paper como fonte da
verdade do visual: `k-paper` desenha e colhe os aceites no arquivo base; `k-paper-to-code` implementa só a revisão
aprovada e prova a fidelidade. Projetos que não usam Paper deixam de receber orientação estética externa e não
ganham obrigação nova.

## Comportamento

- **Opção do catálogo.** `k-paper` e `k-paper-to-code` são skills `opcional` em `toolkit/opcional/<id>/`, cada uma
  dependência da outra. `k-speckit init --with k-paper` (ou `--with k-paper-to-code`) instala as duas, e o campo
  `stack` do `toolkit/manifest.json` do projeto passa a guardar os dois ids. O `update` lê o campo e mantém o par; um
  manifesto com só um dos ids recebe o outro pela dependência.
- **Ativação.** O bloco gerenciado do `AGENTS.md` deixa de recomendar `k-ui-design`. Com o par instalado, ganha um
  parágrafo: mudança visível segue o arquivo base do Paper, `k-paper` desenha e colhe os aceites, `k-paper-to-code`
  implementa só a revisão com aceite final, e lógica sem efeito visual não carrega nenhuma das duas. Sem o par, o
  bloco não fala de design.
- **Carga progressiva.** Os `SKILL.md` são curtos e mandam ler uma referência por etapa: `k-paper` usa
  `mcp-operations.md`, `state-coverage.md`, `component-library.md`, `canvas-organization.md` e
  `approval-workflow.md`; `k-paper-to-code` usa `implementation.md`, `impact-analysis.md` e `visual-fidelity.md`.
  As descrições do frontmatter limitam a ativação a trabalho visível.
- **Agnósticas de projeto.** As skills não citam caminho nem comando de um projeto: o arquivo base, o manifesto de
  estados e aprovações, os comandos da ponte e o portão de fidelidade vêm do `AGENTS.md` e do runbook de quem
  instala. Sem essa declaração, a `k-paper` para e pergunta.
- **Portões humanos explícitos.** Aceite inicial do par claro Desktop e Mobile; autorização antes de componente,
  padrão ou variante estrutural nova e antes de qualquer mudança global ou compartilhada; aceite final do conjunto
  completo. A implementação nunca começa antes do aceite final. Só a mensagem da pessoa na conversa vale.
- **Sem estética externa.** Nenhuma das duas sugere fonte, paleta, espaçamento ou "direção"; a `k-paper` manda
  ignorar as sugestões estéticas do próprio guia do MCP do Paper. Só técnica operacional.
- **Ferramentas do MCP.** As skills só citam as ferramentas da lista conferida em 16/12/2026; um teste reprova nome
  fora dela.
- **Remoção.** `k-ui-design` e `k-ui-review` saem do pacote, do catálogo, dos links do Claude deste repositório e de
  toda instrução ativa. Num projeto instalado, o `update` as retira (`retirar`) se não foram editadas, ou as mantém
  e relata (`retirado-editado`) se foram; nunca as reinstala.
- **Template de spec.** A seção "Interface" virou "Interface e design": comportamento na spec; com o par instalado,
  referência ao arquivo base, matriz de cobertura, revisão aprovada e critério de fidelidade. O template é semente:
  o `update` não o regrava num projeto já instalado, então quem migra atualiza a cópia local à mão.

## Inventário da `k-ui-review` e da `k-ui-design` e destino {#inventario}

Regras da Vercel copiadas sem mudar o texto, com o aviso MIT em `LICENSE.web-interface-guidelines` no destino.
Texto do toolkit adaptado das duas skills vai para a `k-paper-to-code`, com `LICENSE.upstream` (Apache-2.0, da
cadeia Impeccable e Anthropic) e o aviso MIT da Vercel.

| Item inventariado | Origem | Destino |
| --- | --- | --- |
| `k-ui-review` SKILL.md, passos de revisão e "decisões do projeto vencem" | toolkit | `k-paper-to-code` › `visual-fidelity.md` (o desenho aprovado decide) |
| `k-ui-review` SKILL.md, mesma largura e estado, primeira região divergente, quebra, alinhamento, ação deslocada, estreito e os dois lados da quebra, conteúdo longo | toolkit | `k-paper-to-code` › `visual-fidelity.md`, "Layout checks" e etapa Execução |
| `k-ui-review` SKILL.md, `scrollWidth` × `clientWidth`, limites dos controles, overflow escondido, rolagem local intencional | toolkit | `k-paper-to-code` › `visual-fidelity.md`, "Layout checks" |
| `k-ui-review` SKILL.md, caminho de teclado, foco visível e não encoberto, viewport, estado e passos, evidência de fonte × não verificada | toolkit | `k-paper-to-code` › "Interaction path"; profundidade WCAG na `accessibility` |
| `k-ui-review` SKILL.md, achado fundamentado (arquivo:linha, regra, motivo, correção, "não conferido") | toolkit | `k-paper-to-code` › "Per-cell report" |
| `k-ui-review` SKILL.md, severidade sem veredito | toolkit | substituído: no fluxo Paper, divergência sem justificativa bloqueia; a priorização de achados de acesso fica com a `accessibility` |
| `guideline.md` › Accessibility e Focus States | Vercel (MIT) | `accessibility` › `references/web-interface-checks.md` |
| `guideline.md` › Forms: `autocomplete`/`name`, `type`/`inputmode`, colar, rótulo clicável, alvo compartilhado, erro junto do campo e foco no primeiro | Vercel (MIT) | `accessibility` › `web-interface-checks.md`; prova em teste: `k-react-test` › "UI Behaviour Worth a Test" |
| `guideline.md` › Forms: `spellCheck`, envio habilitado até o pedido, `autocomplete="off"`, aviso de alteração não salva | Vercel (MIT) | `k-react` › `references/web-interface-checks.md`; prova em teste: `k-react-test` |
| `guideline.md` › Forms: placeholder terminando em `…` | Vercel (MIT) | descartado: convenção editorial; o texto vem do desenho aprovado |
| `guideline.md` › Animation: `prefers-reduced-motion`, animação interrompível | Vercel (MIT) | `accessibility` › `web-interface-checks.md` |
| `guideline.md` › Animation: só `transform`/`opacity`, sem `transition: all`, `transform-origin`, SVG | Vercel (MIT) | `k-react` › `web-interface-checks.md` |
| `guideline.md` › Typography: `…`, aspas curvas, espaço inseparável, "Carregando…" | Vercel (MIT) | descartado: convenção editorial; a `k-paper-to-code` compara o texto exato do desenho |
| `guideline.md` › Typography: `tabular-nums`, `text-wrap` | Vercel (MIT) | `k-paper-to-code` › "Text and content checks", medido contra o desenho, não prescrito |
| `guideline.md` › Content Handling | Vercel (MIT) | `k-react` › `web-interface-checks.md`; estados aprovados na `k-paper-to-code`; dados extremos no `k-react-test` |
| `guideline.md` › Images, Performance, Hydration Safety, Dark Mode & Theming | Vercel (MIT) | `k-react` › `web-interface-checks.md` |
| `guideline.md` › Navigation & State | Vercel (MIT) | `k-react` › `web-interface-checks.md`; ação destrutiva provada no `k-react-test` |
| `guideline.md` › Touch & Interaction, menos a cor do realce de toque | Vercel (MIT) | `accessibility` › `web-interface-checks.md` |
| `guideline.md` › Touch & Interaction: `-webkit-tap-highlight-color` | Vercel (MIT) | descartado: é aparência do retorno de toque; o desenho aprovado decide |
| `guideline.md` › Safe Areas & Layout | Vercel (MIT) | `k-react` › `web-interface-checks.md`; overflow na `k-paper-to-code` |
| `guideline.md` › Locale & i18n | Vercel (MIT) | `k-react` › `web-interface-checks.md`; formatador provado no `k-react-test` |
| `guideline.md` › Hover & Interactive States | Vercel (MIT) | descartado como prescrição: os estados interativos são desenhados nas vitrines (`k-paper` › `component-library.md`) e conferidos pela `k-paper-to-code` |
| `guideline.md` › Content & Copy (voz ativa, Title Case, numerais, rótulos, erros, segunda pessoa, `&`) | Vercel (MIT) | descartado: editorial e contrário ao idioma de projetos pt-BR; o texto aprovado no desenho decide |
| `guideline.md` › Anti-patterns | Vercel (MIT) | dividido: os de acesso na `accessibility`, os de engenharia na `k-react` |
| `guideline.md` › Output Format (saída telegráfica) | Vercel (MIT) | descartado; o relatório por célula da `k-paper-to-code` substitui |
| `k-ui-design` SKILL.md, "Start from what exists" (design system, tokens, marca, telas vizinhas) | toolkit, derivado de Impeccable/Anthropic (Apache-2.0) | substituído pela `k-paper`: o arquivo base é a autoridade; inventário de Fundamentos, Componentes e telas análogas |
| `k-ui-design` SKILL.md, referência fornecida: regiões, ordem, proporções, empilhamento, linhas de base, quebras, acima da dobra, UI oculta | idem | `k-paper-to-code` › `visual-fidelity.md`, "Layout checks" |
| `k-ui-design` SKILL.md, orçamento de largura (padding, bordas, N−1 intervalos, trilha única, filhos flexíveis) | idem | `k-paper-to-code` › `visual-fidelity.md`, "Layout checks" |
| `k-ui-design` SKILL.md, composição nova (ação primária, direção coerente, remover decoração) | idem | descartado: decisão estética; a composição nasce no Paper, com aceite |
| `k-ui-design` SKILL.md, "Check the result": conteúdo realista em largura estreita e larga, mesma escala, ordem de leitura, densidade, texto longo, corte e rolagem | idem | `k-paper-to-code` › etapas Pixels e Estrutura |
| `k-ui-design` SKILL.md, teclado, foco, nomes, pendente, vazio, erro e recuperação; relatar larguras e evidência ausente | idem | `k-paper-to-code` › "Interaction path" e relatório; `k-react-test`; `accessibility` |
| `k-ui-design` referências de tipografia, cor, espaço, movimento, interação, responsivo e redação, parte estética (escala, pares de fontes, paleta, OKLCH, 60-30-10, ritmo, durações e curvas, "desfazer em vez de confirmar", voz e tom) | Impeccable/Anthropic (Apache-2.0) | descartada: orientação estética externa |
| idem, parte técnica já coberta: contraste 4.5:1 e 3:1, cor não é sinal único, foco visível, alvo de toque, movimento reduzido, reflow e zoom, conter o foco no modal | idem | `accessibility` › `SKILL.md` (conferido linha a linha em 2026-12-16) e `web-interface-checks.md` (skip link, `:focus-visible`) |
| idem, parte técnica que faltava: `inert` atrás do modal, roving `tabindex`, `aria-describedby` no erro, texto de link com sentido sozinho, nada só por hover ou gesto | idem | `accessibility` › `web-interface-checks.md`, "Toolkit additions", escrito pelo toolkit (técnicas WCAG/APG, sem texto copiado) |
| idem, áreas seguras, carga de fontes sem salto, `tabular-nums` | idem | `k-react` › `web-interface-checks.md`; `tabular-nums` na `k-paper-to-code` |
| idem, Popover API e "pointer/hover media queries" | idem | descartados: escolha de implementação de cada projeto, sem regra de acesso própria além da linha "nada só por hover" |

Licenças preservadas: `toolkit/opcional/k-paper-to-code/LICENSE.upstream` (Apache-2.0, a mesma da antiga
`k-ui-design`), e `LICENSE.web-interface-guidelines` (MIT, Vercel Labs) na `k-paper-to-code`, na `accessibility`
e na `k-react`; a `atribuicao` de cada item do catálogo diz o que veio de onde. O `ui-ux-pro-max` (MIT) só existe
na `ux-checklist` local da MN; aqui ela segue `rejeitado` e nada dela foi copiado.

## Critérios de aceite desta revisão

Recorte dos critérios 1–7, 33 e 35 da spec da MN que o pacote pode provar sozinho:

1. Pacote e catálogo sem `k-ui-design` e `k-ui-review`, e nenhuma instrução ativa as cita (teste
   `tests/library/paper.test.mjs`).
2. `init --with k-paper` instala as duas skills, registra os dois ids no manifesto e escreve o parágrafo do Paper
   no bloco; `init` sem a opção não instala nenhuma e não fala de design (teste `tests/install/paper.test.mjs`).
3. `update` sobre uma instalação com as skills antigas as retira, não as restaura e não perde a opção; o segundo
   `update` não muda nenhum byte; `doctor` sai com 0 (mesmo teste e ensaio abaixo).
4. As skills citam só ferramentas do MCP da lista conferida e carregam referências por etapa.
5. `k-react`, `k-react-test` e `accessibility` continuam instaláveis e recebem a parte técnica da `k-ui-review`.

## Decisões

- **Par `opcional`, não flag nova** (proposta do agente, 2026-12-16): reaproveita `--with`, o campo `stack` do
  manifesto e a expansão de dependências que o instalador já tem; nada muda no esquema do manifesto. Rejeitado:
  campo novo no manifesto ou par `padrao`, que obrigaria todo projeto a usar Paper.
- **Fonte em `toolkit/opcional/`** (proposta do agente, 2026-12-16): o `catalog-check` exige que o que fica em
  `.agents/skills/` seja `padrao`, ativo em toda sessão deste repositório; no projeto, a instalação continua em
  `.agents/skills/<id>`. Rejeitado: fonte em `.agents/skills/`, que instalaria o par para todos.
- **Critério para propor `accessibility`** (proposta do agente, 2026-12-16, aguarda o sim da pessoa): a spec diz
  por que os testes de componente (`k-react-test`) e o `acceptance-verifier` não cobrem o critério; antes, a
  comparação era com a `k-ui-review`, que saiu. Vale em `k-task/references/spec.md`, em
  `k-toolkit-revisores-e-portoes.md` e no `motivo` do candidato `a11y-architect`. Rejeitado: comparar com a
  `k-paper-to-code`, que só existe com o par instalado.
- **Remoção sem item `rejeitado`** (operador, 2026-12-16): as duas saem do catálogo; o teste de guarda impede a
  volta. Rejeitado: mantê-las como `rejeitado`, que deixaria o id vivo no catálogo.

## Ensaio

Em 2026-12-16, com `HOME` e `XDG_*` temporários, o pacote novo rodando desta árvore e o 0.1.10 real extraído por
`git archive 00ce7d4` (as duas skills antigas como `padrao`). Cada linha é um comando, com o código de saída visto.

| Cenário | Comando (`k` = pacote novo, `k0` = 0.1.10) | Saída | Observado |
| --- | --- | --- | --- |
| Init limpo | `k init --with k-paper --yes` | 0 | 26 skills, entre elas o par; `stack` = `k-paper`, `k-paper-to-code` |
| | `k update --yes`, duas vezes | 0, 0 | "Nada a fazer" nas duas; nenhum byte mudou |
| | `k doctor` | 0 | |
| Migração, três harnesses | `k0 init --harness claude,opencode,codex --yes`, `k0 doctor` | 0, 0 | `k-ui-design` e `k-ui-review` instaladas |
| | `k init --with k-paper --yes` | 0 | as antigas ficam até o update (`retirado-mantido`) |
| | `k update --yes` | 0 | 14 arquivos e links das antigas removidos; nenhuma pasta vazia sobra |
| | `k update --yes` | 0 | "Nada a fazer"; diff vazio |
| | `k doctor` | 0 | nenhum `k-ui-` na árvore instalada; o bloco cita o par |
| Interrupção | `K_TOOLKIT_FAIL_AFTER=5 k init --with k-paper --yes` sobre 0.1.10 | 2 | falha simulada depois de 5 artefatos |
| | `k init --with k-paper --yes` | 0 | retoma: 15 escritos, 4 adotados do diário |
| | `k update --yes` duas vezes, `k doctor` | 0, 0, 0 | segundo update nulo; antigas removidas; par no manifesto |

| Formato da MN | `k0 init --harness claude,opencode --with accessibility,deployment-patterns,k-react,k-react-test --yes` | 0 | o `stack` do manifesto da MN, lido sem alterá-lo |
| | `k init --with k-paper --yes`, `k update --yes` duas vezes, `k doctor` | 0, 0, 0, 0 | segundo update nulo; `stack` com os seis ids; `accessibility`, `k-react` e `k-react-test` instaladas iguais ao pacote; nenhum `k-ui-` |
| Antiga editada | `k0 init --yes`, linha local em `k-ui-review/SKILL.md`, `k init --with k-paper --yes` | 0, 0 | |
| | `k update --yes` duas vezes | 0, 0 | o arquivo editado fica e é relatado; o resto das antigas e os dois links saem; segundo update nulo |
| | `k doctor` | 1 | "divergente do manifesto" no arquivo editado. Controle: o `doctor` do 0.1.10 dá o mesmo 1 para o mesmo arquivo editado, então é o comportamento de sempre do instalador. As cópias da MN são idênticas às do 0.1.10 (conferido com `diff -rq`), então lá vale o caminho limpo |

O `doctor` classifica os três harnesses como `limited` antes e depois da migração, no mesmo ambiente temporário
(sem `@playwright/test` no projeto de ensaio): o nível não mudou com a migração. Os mesmos cenários, com a
instalação antiga simulada e a edição local numa skill antiga (mantida e relatada), estão em
`tests/install/paper.test.mjs`.

## Feito vs pendente

- Feito: skills, catálogo, bloco, template, referências ativas, testes e ensaio no pacote.
- Não provado aqui: descoberta e invocação reais das skills e acesso ao mesmo arquivo pelo MCP em cada harness
  (Claude Code, OpenCode e Codex); fica para o ensaio da MN, que tem o arquivo base e o Paper Desktop.
- Pendente (repositório da MN): fixar esta revisão do instalador, rodar `init --with k-paper` e `update`, atualizar
  a cópia local do template de spec e os contratos do projeto (fatia 4 da spec da MN).
