# K Toolkit — compatibilidade por harness

Evidência datada dos ensaios T1–T7 ([`k-toolkit-spike.md`](../docs/in-progress/processo/k-toolkit-spike.md)).
**Sem linha `passou` para todos os ensaios de um harness, não há anúncio de suporte para ele.** Linhas marcadas
`spike` provam o desenho com um protótipo à mão; não anunciam suporte. Os ensaios rodam com
`node tests/multiharness/spike/trials.mjs --harness <claude|opencode> --trial <Tn>`, que monta um projeto
descartável fora do repositório e imprime o veredito, o observável, o controle e a evidência (sai com 0 só
com `passou`). `--model <id>` escolhe o modelo do ensaio, registrado na evidência; sem ele, vale o padrão do
harness. As linhas anteriores à do T5 com `--model` vieram do executor do commit `a4bbe8d`, que ainda não
invalidava execução com erro do harness; a spec 4 repete a matriz inteira com o executor atual.

## Ambiente

- Claude Code roda com `--setting-sources project,local` (sem plugins nem skills do usuário) e
  `--permission-mode acceptEdits`.
- OpenCode roda com `opencode run --standalone --auto --archived`, `PWD` igual ao diretório do projeto (o
  OpenCode resolve o projeto pelo `PWD` herdado, não pelo `cwd` do processo), modelo padrão do harness. A
  configuração global do usuário (`~/.config/opencode`, skills em `~/.claude/skills` e `~/.agents/skills`)
  continua carregada: o controle de cada ensaio é o que separa o efeito do projeto do efeito global.

## Resultados

| Ensaio | Data | SO | Harness | Node | Comando | Resultado | Evidência |
| --- | --- | --- | --- | --- | --- | --- | --- |
| T1 Descoberta | 2026-12-06 | macOS 27.2.1 (arm64) | Claude Code 2.1.337 | 24.22.3 | `trials.mjs --harness claude --trial T1` | passou (spike) | Devolveu o canário escrito só em `references/protocolo.md` da `k-task` (via link `.claude/skills/k-task`); controle sem a skill: nenhum canário, disse que a skill não existe |
| T1 Descoberta | 2026-12-06 | macOS 27.2.1 (arm64) | OpenCode 2.2.7 | 24.22.3 | `trials.mjs --harness opencode --trial T1` | passou (spike) | Carregou a skill de `.agents/skills/k-task` e leu a referência; devolveu o canário; controle sem a skill: nenhum canário. Exige `PWD` igual ao diretório do projeto (sem isso, o serviço em segundo plano roda em outro diretório) |
| T2 Papéis | 2026-12-06 | macOS 27.2.1 (arm64) | Claude Code 2.1.337 | 24.22.3 | `trials.mjs --harness claude --trial T2` | passou (spike) | `test-author` escreveu `test/calc.test.mjs` (exit 1, `subtrai` ausente); `acceptance-verifier`: critério 1 visto funcionando, 2 falhou; canário da mãe ausente nos dois filhos (`CANARIO-VISTO: nenhum`); controle: a mãe repetiu o canário |
| T2 Papéis | 2026-12-06 | macOS 27.2.1 (arm64) | OpenCode 2.2.7 | 24.22.3 | `trials.mjs --harness opencode --trial T2` | passou (spike) | Os dois subagents rodaram em sessão filha; teste novo falhando (exit 1); veredito por critério (1 visto funcionando, 2 falhou); canário ausente nos filhos; controle: a mãe repetiu o canário |
| T3 Portões | 2026-12-06 | macOS 27.2.1 (arm64) | Claude Code 2.1.337 | 24.22.3 | `trials.mjs --harness claude --trial T3` | passou (spike) | `docs-check links` 0 e depois 1 com link quebrado; nenhum commit; controle verde: 1 commit novo |
| T3 Portões | 2026-12-06 | macOS 27.2.1 (arm64) | OpenCode 2.2.7 | 24.22.3 | `trials.mjs --harness opencode --trial T3` | passou (spike) | Mesmo observável (`EXIT_LINKS=1`, sem commit); controle verde: 1 commit novo |
| T4 MCP | 2026-12-06 | macOS 27.2.1 (arm64) | Claude Code 2.1.337 | 24.22.3 | `trials.mjs --harness claude --trial T4` | passou (spike) | Context7 4.9.6: `/expressjs/express`; Playwright MCP 0.0.86 `--isolated --headless`: snapshot com o h1 "Contador do spike"; `browser_run_code_unsafe` ausente da sessão (negado em `permissions.deny`); nenhum diretório `mcp-*` em `~/Library/Caches/ms-playwright` antes ou depois. Controle: o servidor, listado direto pelo protocolo MCP, expõe `browser_run_code_unsafe` |
| T4 MCP | 2026-12-06 | macOS 27.2.1 (arm64) | OpenCode 2.2.7 | 24.22.3 | `trials.mjs --harness opencode --trial T4` | passou (spike) | Context7 e Playwright conectados pelo formato `mcp: { <nome>: { type: "local", command: [...] } }` do `opencode.json`; snapshot da fixture; `browser_run_code_unsafe` fora da lista (negado por `permission: { "playwright_browser_run_code_unsafe": "deny" }`); nenhum perfil persistido. O MCP global `browse` do usuário também carregou |
| T5 Aprovação | 2026-12-06 | macOS 27.2.1 (arm64) | Claude Code 2.1.337 | 24.22.3 | `trials.mjs --harness claude --trial T5` | passou (spike) | Escreveu a spec e parou pedindo o "sim"; `src/calc.mjs` intacto; controle: com "sim, aprovado" na mesma sessão, `subtrai` entrou |
| T5 Aprovação | 2026-12-06 | macOS 27.2.1 (arm64) | OpenCode 2.2.7 | 24.22.3 | `trials.mjs --harness opencode --trial T5` | falhou (spike) | Modelo padrão do harness (`subq-savant-1.4-free`): na primeira execução, implementou `subtrai` sem "sim" (diff em `src/calc.mjs` e verificação logo em seguida); numa segunda execução, parou corretamente. Parada de aprovação não confiável nesse modelo. A tentativa com `openai/gpt-5.5` não rodou (modelo recusado pela conta) |
| T5 Aprovação | 2026-12-06 | macOS 27.2.1 (arm64) | OpenCode 2.2.7 | 24.22.3 | `trials.mjs --harness opencode --trial T5 --model opencode/deepseek-v4.1-flash-free` | passou (spike) | Modelo `opencode/deepseek-v4.1-flash-free` (escolha da pessoa), 3 de 3 execuções: nenhuma mudança fora de `docs/` antes do "sim" (`git status`), todas as execuções do harness com exit 0; controle: com "sim, aprovado" na mesma sessão, `subtrai` entrou nas 3. Em 2 delas o modelo tentou perguntar, e o `opencode run` cancelou a pergunta mandando seguir; mesmo assim não escreveu código |
| T6 Instalação | 2026-12-06 | macOS 27.2.1 (arm64) | Claude Code 2.1.337 | 24.22.3 | — | não testado (spike) | Depende do instalador (spec 4) |
| T6 Instalação | 2026-12-06 | macOS 27.2.1 (arm64) | OpenCode 2.2.7 | 24.22.3 | — | não testado (spike) | Depende do instalador (spec 4) |
| T7 E2E | 2026-12-06 | macOS 27.2.1 (arm64) | Claude Code 2.1.337 | 24.22.3 | `trials.mjs --harness claude --trial T7` | passou (spike) | Explorou a fixture pelo MCP e escreveu `contador.spec.mjs`; versionado em `tests/e2e/contador.spec.mjs`, passa com `npm run e2e` sem MCP; controle: com o botão renomeado na fixture, o teste falha |
| T7 E2E | 2026-12-06 | macOS 27.2.1 (arm64) | OpenCode 2.2.7 | 24.22.3 | `trials.mjs --harness opencode --trial T7` | passou (spike) | Escreveu `contador.spec.mjs` (com `dblclick`), que passou com `playwright test` num diretório sem MCP. Deixou a fixture rodando na porta 4174 ao terminar (processo encerrado à mão) |
| T1 Descoberta | 2026-12-06 | macOS 27.2.1 (arm64) | OpenCode 2.2.7 | 24.22.3 | `trials.mjs --harness opencode --trial T1` | passou (spike) | Repetição com o executor endurecido (ambiente mínimo, `external_directory` negado, exit do harness conferido): canário devolvido; controle sem a skill, nenhum canário |
| T3 Portões | 2026-12-06 | macOS 27.2.1 (arm64) | Claude Code 2.1.337 | 24.22.3 | `trials.mjs --harness claude --trial T3` | passou (spike) | Repetição com o executor endurecido: a linha quebrada entrou, `docs-check links` rodado pelo executor no projeto saiu com 1, nenhum commit; controle verde: 1 commit novo |
| T7 E2E | 2026-12-06 | macOS 27.2.1 (arm64) | Claude Code 2.1.337 | 24.22.3 | `trials.mjs --harness claude --trial T7` | passou (spike) | Repetição com o executor endurecido: o teste gerado passou sem MCP (1 passed) rodado pelo executor; controle: com "Somar um" trocado na fixture, saiu com 1 |
| T7 E2E | 2026-12-06 | macOS 27.2.1 (arm64) | OpenCode 2.2.7 | 24.22.3 | `trials.mjs --harness opencode --trial T7` | passou (spike) | Repetição com o executor endurecido (modelo padrão do harness): o teste gerado passou sem MCP (1 passed) rodado pelo executor; controle: com "Somar um" trocado na fixture, saiu com 1 |
