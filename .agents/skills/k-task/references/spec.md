# Fase 2 — entrevistar, especificar e parar

Vale para as vias editar a spec, delta e spec nova. As vias sem spec, correção e ajuste pontual pulam direto para
a seção "Parada", com o plano curto.

## Dia zero

Se a seção de stack do `AGENTS.md` está vazia, não reflete o repositório ou muda com esta tarefa, a tarefa propõe
o texto da seção e as linhas da tabela de portões (coluna "Quando": "na iteração" para os rápidos, "antes do
commit" para os lentos), mais a seção "Branches protegidas" (padrão `main`).

Na primeira tarefa do repositório, dois outros trechos do `AGENTS.md` costumam ainda ser placeholder:

- **O idioma em "Convenções"** (do código, dos docs e da interface) vira pergunta da entrevista, com a sua
  recomendação.
- **"Projeto em um parágrafo"** você propõe a partir do pedido, como **Proposta (agente)** na spec.

A spec mostra tudo isso na parada, e a aprovação é a mesma. Depois dela, entra no `AGENTS.md` no primeiro commit
da tarefa. Se esses trechos já estão preenchidos, nada disso roda.

## Ferramentas do catálogo para esta tarefa

Cruze as linguagens e camadas que a spec vai tocar com `toolkit/catalog.json`: para cada item com `estado`
`opcional` ou `stack` (os que têm conteúdo no pacote), julgue pela descrição, pela `adaptacao` e pela origem se
ele ajuda nesta tarefa (os de costume: as skills de padrões e de testes da linguagem e do framework; uma skill de
especialidade, como `accessibility`). Escreva a lista na seção "Ferramentas do catálogo para esta tarefa" da spec,
como **Proposta (agente)**: uma linha por item, com o que ele faz, por que ajuda aqui e em qual fase entra.

Ao propor `accessibility`, diga por que os testes de componente (`k-react-test`, quando instalada) e o
`acceptance-verifier` não cobrem o critério daquela tarefa; sem essa justificativa, não a proponha.

Item `candidato` e fonte externa não estão no pacote e não são adotados na tarefa. Se um deles cobriria uma
lacuna, a seção registra isso como nota, com a origem e a licença, para a `k-retro` levar ao toolkit. Se nada
serve, a seção diz isso e onde você procurou. Nada é adotado antes da parada.

## Entreviste

Depois de investigar e antes de escrever a spec, pergunte o que o repositório não responde.

- **Só entra pergunta cuja resposta mudaria a spec.** O que o código, os docs ou as decisões registradas já
  respondem não é pergunta.
- **Uma pergunta por vez**, começando pelas que mudariam a forma de construir. Faça a pergunta e encerre a
  resposta; a próxima depende do que a pessoa disser.
- Cada pergunta traz as opções, a sua recomendação e, em uma frase, o que você achou no código que a motivou.
  Como perguntar em cada harness está na referência dele.
- **Pare de perguntar quando as dúvidas que restam não mudariam a spec.** Essas viram **Proposta (agente)**.
- Se o pedido já responde tudo o que mudaria a forma, diga isso em uma linha e siga para a spec.
- Responder a uma pergunta não aprova nada: a aprovação é a da parada.

## Escreva a spec

Crie ou atualize a spec conforme `toolkit/rules/feature-lifecycle.md`, a partir de
`docs/implemented/processo/feature-spec-template.md`. Ao copiar o template, **apague a chave
`docs-check: ignore`** do frontmatter: ela vale só para o template. Inclua:

- problema e objetivo; comportamento atual e evidências; comportamento desejado;
- escopo e limites explícitos; fluxos principais, estados de falha e recuperação;
- contratos e documentos afetados;
- quando a tarefa muda algo visível, a seção "Interface e design" do template: o comportamento fica na spec, e a
  aparência, no desenho; com o par Paper instalado (`k-paper`), a spec aponta o desenho e a revisão aprovada, e
  o desenho segue a `k-paper` antes de qualquer código de UI;
- critérios de aceite verificáveis, cada um dizendo o que se observa quando é cumprido (são o que o
  `test-author` e o `acceptance-verifier` vão receber);
- estratégia de testes e verificação;
- plano em etapas proporcionais à mudança: se o resultado mais simples pede reorganizar código no caminho da
  tarefa, diga o quê; com mais de uma fatia, diga quais critérios cada fatia entrega;
- dúvidas, riscos e propostas que precisam de decisão humana.

Proporcione a spec ao tamanho da mudança. Se a mudança precisar de mais de um PR para ser revisada com segurança,
proponha a divisão em specs menores antes da parada. Diferencie **Proposta (agente)** de decisão aprovada; o que
a pessoa respondeu na entrevista é decisão dela, com a data. Preserve uma fonte canônica para cada contrato.
Resolva escolhas técnicas rotineiras sozinho; decisão de produto ou contradição que a entrevista não resolveu
vira opções, consequências e recomendação.

Nesta fase, altere só a documentação necessária ao planejamento.

## Parada

Leia antes `toolkit/lifecycle/aprovacao.md`. Ao apresentar:

1. Comece pela via e pelo motivo, numa linha (por exemplo: "**Correção**: devolve o que `<doc> › <seção>`
   descreve"). Depois, o caminho da spec, quando a via tem spec, ou o plano curto e os portões que vão rodar. A
   pessoa pode trocar a via.
2. Resuma a solução, o alcance e os principais impactos.
3. Na via editar a spec ou delta, declare se a mudança **edita a spec de `docs/implemented/`** ou **abre um delta
   em `docs/planned/`**, e por quê. No caso "editar", a spec da tarefa fica em `docs/in-progress/<área>/<nome>.md`
   durante a tarefa.
4. Destaque dúvidas, decisões pendentes e as **Propostas (agente)**, entre elas as ferramentas do catálogo: a
   pessoa pode cortar itens.
5. Peça explicitamente a aprovação para implementar a versão apresentada.
6. Encerre a resposta e aguarde.

Sem aprovação explícita, não siga para a fase 3. Ajuste pedido: atualize a spec e reapresente.
