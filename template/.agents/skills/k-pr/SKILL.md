---
name: k-pr
description: "Escreve o corpo de um pull request em pt-BR: o menor visual da mudança, a evidência antes e depois, o risco do merge (porta e raio de impacto), o que o deploy precisa, os docs e de quem são as decisões, e o que ficou pendente. Use quando um PR é aberto ou o corpo é reescrito. Não decide QUANDO abrir: só quando a pessoa pede."
---

# k-pr — o corpo do PR

Adaptada da skill `pr` de Matt Pocock (`mattpocock/skills`, MIT), cujo menu do Resumo vem do `show-me` de Dex
Horthy (`humanlayer`, MIT); aviso em [`LICENSE.upstream`](LICENSE.upstream). Mantido: as seções e a regra do
"menor visual". Acrescentado: deploy, docs e decisões, pendências. Mudado: títulos em pt-BR.

**Quando:** só depois de a pessoa pedir o PR na conversa, com todos os portões de CI do `AGENTS.md` verdes
localmente. Portão de CI vermelho ou não rodado: não abra o PR, e diga qual. Esta skill escreve o corpo; nunca
abre PR por conta própria.

**Regras:** sem preâmbulo, prosa curta, o vocabulário do projeto. Toda afirmação é algo que você rodou ou leu
nesta sessão; portão não rodado aparece como "não rodado", nunca omitido. Sem segredo, token ou dado pessoal no
corpo. Termine com a linha de atribuição que a sessão der.

## Modelo

```markdown
## Resumo

<um visual + uma ou duas linhas por item>

## Evidência

- **Antes:** <o teste que falhava, ou a medida que mostrava o defeito>
  **Depois:** <o mesmo teste passando / a mesma medida corrigida>
- Portões: <cada portão do CI: comando → código de saída local, uma linha>

## Risco do merge

**Porta:** <mão dupla | mão única> — <por quê, uma linha>

**Raio de impacto:** <quem e o que pode quebrar: usuários, dinheiro, acesso, dados pessoais, serviços externos>

## Deploy

- O que sobe: <serviços, jobs, migrações, configuração — ou "nada além do merge">
- Infra / esquema / configuração: <nenhum, ou qual>
- Sondas pós-deploy: <como provar que está no ar sem tocar dados de usuários reais>

## Docs e decisões

- <uma linha por doc tocado: "atualizado" ou "conferido, sem mudança: <o que foi olhado>">
- <movimentos de ciclo de vida da spec>
- <decisão → de quem: pessoa (data) ou do agente>

## Pendências

- <limitações, riscos aceitos, perguntas abertas, PRs seguintes>
```

## Resumo — o menor visual

Um, às vezes dois; nunca todos. Só as chamadas, arquivos, estados e fronteiras de que quem revisa precisa.

- **Diff-sketch** quando a forma ao redor existe e o ponto é o que muda:

  ```diff
   decide(order)
     failed
  +    isPending(order)?          # lido ANTES de reservar a entrega
  +      publishFailed → libera o cupom → sai da lista de pendentes
  ```

- **Árvore de chamadas** para fluxo em execução, **árvore de arquivos** para mudança de layout ou refactor,
  **pseudocódigo** para uma regra, **Mermaid** (`sequenceDiagram`) quando várias unidades conversam.
- Vários itens: uma linha cada com o sha do commit, e o visual só do mais difícil de ler no diff.

## Evidência — antes e depois

1. **Execução (padrão):** o teste que falhava antes e passa agora, com o nome que tem no código, mais os portões
   com o código de saída. Teste escrito depois do código: diga, e diga como provou que falha no código antigo.
2. **Medido num ambiente:** o que você leu num ambiente com deploy (busca no bundle, registro gravado, linha de
   log), com a hora, e o que a sonda não distingue.
3. **Captura de tela:** a mais forte para mudança visual, quando um navegador rodou na sessão. Sem navegador:
   "sem navegador nesta sessão" e o que ainda precisa de olhar humano.

## Risco do merge — porta e raio

- **Mão dupla:** reverter o deploy desfaz (código, interface, logs).
- **Mão única:** algo gravado no primeiro uso sobrevive ao revert — permissão concedida, cobrança, e-mail enviado,
  migração de dados, registro apagado, objeto criado num serviço externo. Diga qual é o primeiro passo
  irreversível.
- **Raio de impacto:** concreto sobre dinheiro, acesso, dados pessoais e serviços externos.

## Deploy — o que precisa quem aperta o botão

- Que peças mudam, e se uma precisa da outra no mesmo deploy (tela que chama endpoint novo precisa do serviço dono).
- Diga explicitamente quando mudou infra, esquema, índice, configuração ou segredo.
- Sondas que não tocam dados reais: um trecho literal no artefato publicado (com o controle negativo antes do
  deploy), uma chamada sem autenticação respondendo 401/403, uma linha de log.
