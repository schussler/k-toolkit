# Backlog do projeto

O que ficou para depois e ainda não tem desenho: a parte de uma feature que não entrou na entrega, um defeito
achado fora do caminho de uma tarefa. Uma linha por item. Quando alguém pega o item, a `/k0d3r-task` o classifica
(correção, ajuste pontual, delta ou spec nova) e a linha sai daqui no mesmo commit.

O que já tem desenho escrito e aprovado fica como spec em `planned/`, não aqui. O backlog do toolset `.claude/`
fica em [`processo/toolset-backlog.md`](processo/toolset-backlog.md).

| Item | Reprodução ou o que falta | Origem (tarefa e data) |
| --- | --- | --- |
| CLI `k0d3r`: links do lado do pacote | com `.agents/skills/k0d3r-task` ou `harness/adapters/x.json` do pacote como link, o `release` lista e assina o conteúdo de fora, e o `install` o copia para o projeto; com `harness` como link, o `release` grava o `release.json` fora do pacote | correções do harness (`bot/hybrid-harness-spec`), revisão de 2026-12-03 |
| CLI `k0d3r`: `resolve --take-incoming` não confere o hash do `.incoming` | um `.k0d3r/conflicts/<caminho>.incoming` plantado é aplicado sem comparar com o que o pacote trouxe | correções do harness (`bot/hybrid-harness-spec`), revisão de 2026-12-03 |
| `routing-policy`: caracteres de controle nas mensagens | `effort`, chaves desconhecidas e nomes de perfil e de fallback da política vão crus para o stderr | correções do harness (`bot/hybrid-harness-spec`), revisão de 2026-12-03 |
| CLI `k0d3r`: corrida entre a conferência de links e a gravação | a CLI confere de novo depois da confirmação, mas um processo local que troca um diretório por link entre essa conferência e o `writeAtomic` ainda grava fora da raiz; fechar de vez pede abrir cada componente sem seguir link (`O_NOFOLLOW` por componente) | correções do harness (`bot/hybrid-harness-spec`), revisão de 2026-12-03 |
| CLI `k0d3r`: nomes que o Windows ou o HFS+ reescrevem | `.git.`, `.git ` (espaço), `GIT~1`, `x::$DATA` e caracteres invisíveis (`\u200c`) passam pela lista de permitidos; só importam em NTFS e HFS+, não testados | correções do harness (`bot/hybrid-harness-spec`), revisão de 2026-12-03 |
| CLI `k0d3r`: hard link no projeto | `rename` e `unlink` não escrevem através de hard link pela leitura do código; não testado | correções do harness (`bot/hybrid-harness-spec`), revisão de 2026-12-03 |
| CLI `k0d3r`: `status` esconde erro do pacote | `cmdStatus` envolve `loadPackage` num `catch {}`: um pacote corrompido some da saída em vez de virar aviso | correções do harness (`bot/hybrid-harness-spec`), revisão de 2026-12-03 |
| CLI `k0d3r`: erro ao ler a base vira base ausente | `baseContent` troca qualquer `Fail` por `null`, e o merge segue como se não houvesse base | correções do harness (`bot/hybrid-harness-spec`), revisão de 2026-12-03 |
| CLI `k0d3r`: `.merge` em LF para arquivo CRLF e conflito falso em arquivo misto | o `.merge` de um arquivo CRLF sai em LF; um arquivo com fins de linha mistos é comparado byte a byte e pode dar conflito só por fim de linha | correções do harness (`bot/hybrid-harness-spec`), revisão de 2026-12-03 |
| `routing-policy resolve --json` não diz que os níveis ficaram sem conferência | sem `.claude/model-routing.json`, o aviso vai para o stderr e o JSON não traz um campo que diga isso | correções do harness (`bot/hybrid-harness-spec`), revisão de 2026-12-03 |
