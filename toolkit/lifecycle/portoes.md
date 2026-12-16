# Contrato — portões

Regra normativa. O detalhe de uso está em `toolkit/rules/verification.md`; o de branch e commit, em
`toolkit/rules/git-workflow.md`.

- **Fonte única dos comandos:** a tabela "Portões de verificação" do `AGENTS.md`. Nenhuma skill ou referência
  repete os comandos; tabela ainda em placeholder vira pergunta à pessoa, não chute.
- **Na iteração, só os portões marcados "na iteração"; antes de qualquer commit, todos**, mais
  `node scripts/docs-check/docs-check.mjs diff` e `node scripts/docs-check/docs-check.mjs links`, ambos com 0.
- **Exceção local só para o alcance de Teste.** Se a tabela autorizar expressamente, um commit
  intermediário de uma mudança isolada pode usar `--commit` no seletor instalado para testar
  o pacote e seus dependentes. Os outros portões continuam obrigatórios. Exija suíte completa
  em mudanças clínicas, segurança, dados, contratos compartilhados, impacto incerto, antes do
  PR, na entrega final e no CI. Sem autorização explícita, mantenha a suíte completa por commit.
- Na iteração, use o recorte de testes definido pelo projeto quando existir. Na dúvida sobre
  o impacto, rode a suíte completa. O recorte não substitui o portão final nem o aceite independente.
- **Nunca mascare o código de saída.** Nada de pipe para `tail`, `head` ou `grep` num portão: redirecione para
  arquivo, imprima o código e só então leia o log. Rode da raiz do repositório.
- **Commit só com todos os portões verdes**, condicionado ao código de saída de cada um, não à leitura do eco.
- **Uma branch por sessão, commit por fatia e push depois de cada commit.** Nunca push em branch protegida (a
  seção `Branches protegidas` do `AGENTS.md`; `main` por padrão), nunca `--no-verify`, nunca force-push.
- **A regra vale com ou sem hook.** Um harness pode ter hook que barra parte disto; onde não há, a sessão cumpre
  a regra pelas instruções e pelos scripts. Comando barrado por hook é bloqueio deliberado: não contorne.
- **Portões verdes antes da entrega.** O `acceptance-verifier` só é chamado com os portões verdes
  (`toolkit/lifecycle/papeis.md`).
