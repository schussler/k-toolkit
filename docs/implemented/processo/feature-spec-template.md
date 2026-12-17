---
docs-check: ignore   # só o template: a spec copiada daqui NÃO mantém esta chave (apague-a na cópia)
---

# Feature — <nome (como aparece na interface)>

> Sem bloco de metadados de status: a pasta de ciclo de vida declara o estado do código. Um doc
> `implemented/` parcial é dividido (a parte construída fica, a lacuna vira spec em `planned/`).

<!-- Ao copiar este template, apague a chave `docs-check: ignore` do frontmatter acima: ela vale só para o
     template. Na graduação para implemented/, o frontmatter da spec passa a ser o abaixo, sem este comentário.
     Regras: toolkit/rules/docs-writing.md.
---
codigo:                    # opcional: os arquivos que esta spec descreve, um por linha
  - caminho/relativo/arquivo.ext
conferido-em: AAAA-MM-DD   # a data da graduação: "o código citado não mudou desde esta data"
---
-->

## Propósito
<1–2 frases: o que o usuário realiza com esta feature.>

## Rotas e navegação
<caminhos, onde fica na navegação, como é alcançada.>

## Formato dos dados
<entidades e campos, onde ficam persistidos. Marque os valores derivados ou calculados que NÃO são persistidos.>

## Comportamento e fluxos
<passo a passo: entrada, edição, salvar, validação, casos de borda, mensagens de erro.>

## Interface e design
<Comportamento: o que a interface faz em cada estado (vazio, carregando, erro, sucesso), sem decidir aparência.
Componentes reaproveitados. Divergência de comportamento volta a esta spec, não ao desenho.>

<Só com o par Paper instalado (`k-toolkit init --with k-paper`); sem ele, apague este bloco e descreva o layout
acima:
- **Referência:** arquivo base, página e grupos do Paper que esta tarefa toca.
- **Matriz de cobertura:** estados × Desktop/Mobile × claro/escuro, com as exclusões justificadas (fonte única no
  manifesto de design do projeto; aqui, o link).
- **Revisão aprovada:** digest e commit da exportação com o aceite final; vazio até o aceite.
- **Critério de fidelidade:** o portão de fidelidade do projeto passa em toda célula aplicável e em toda tela
  consumidora atingida.>

## Privacidade e segurança (se houver)
<dados pessoais ou sensíveis que a feature toca; quem pode ler e escrever; segredos envolvidos; retenção e
exclusão; o que nunca pode ir para log, URL ou mensagem de erro.>

## Ferramentas do catálogo para esta tarefa

<Itens `opcional` ou `stack` do `toolkit/catalog.json` que ajudariam nesta tarefa, como **Proposta
(agente)**: uma linha por item, com o que faz, por que ajuda aqui e em qual etapa entra (revisão, testes,
código); a adoção é `k-toolkit init --with <id>`. Item `candidato` ou fonte externa não é adotado na tarefa:
uma lacuna vira nota, com origem e licença, para a `k-retro`. Se nada serve, diga isso e onde procurou. A
aprovação da spec aprova a adoção do que ficar.>

## Decisões
<o quê / por quê / alternativa rejeitada, 2–6 linhas cada. Decisão ainda não aprovada pela pessoa é
escrita como proposta.>

## Fora de escopo / questões em aberto
<o que esta spec não cobre e o que ainda falta decidir.>

<!-- Seções de plano: entram quando a spec vai para in-progress/ e saem na graduação.
## Plano de build
### Escopo e fatias
<com mais de uma fatia, cada uma diz quais critérios de aceite entrega: é o que o test-author da fatia recebe.>
### Definição de pronto
### Feito vs pendente
-->
