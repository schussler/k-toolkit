# Backlog do projeto

O que ficou para depois e ainda não tem desenho. Uma linha por item; quando alguém pega o item, a linha sai daqui
no mesmo commit. O que já tem desenho aprovado fica como spec em `planned/`.

| Item | Reprodução ou o que falta | Origem (tarefa e data) |
| --- | --- | --- |
| Roteamento de modelo dos agents | Reabrir só se uma corrida real mostrar os subagentes (`test-author`, `acceptance-verifier`) com peso relevante no custo. Desenho candidato: níveis por função (`forte`/`padrao`/`rapido`), apelido no Claude Code, herança no Codex e no OpenCode. Ver `in-progress/arquitetura/k-toolkit-estrutura.md` › Decisões | Planejamento do toolkit mínimo, 2026-12-21 |
| Skills de stack no catálogo (Go, React, Vue, Postgres, migrações) | Fora do pacote mínimo; o conteúdo está em `00ce7d4:toolkit/stack/`. Inclui a regra de banco lógico por arquivo de teste, que a spec de testes unitários manda para a skill de Postgres | Implementação do toolkit mínimo, 2026-12-21 |
