---
name: k-postgres
description: Índice da stack PostgreSQL do K Toolkit. Use quando o projeto usa PostgreSQL, para saber qual skill e qual revisor da stack servem à tarefa (consulta e esquema, migração, revisão do diff de banco).
---

# k-postgres

Stack PostgreSQL. `k-toolkit init --with k-postgres` instala esta skill, as duas abaixo e o revisor da stack.

| Quando | Use |
| --- | --- |
| Escrever ou revisar consulta, índice, tipo de dado, RLS, conexão, concorrência, JSONB, busca textual | a skill `postgres-patterns` |
| Criar, alterar ou revisar migração: mudança só para a frente, renome sem parada, índice concorrente, backfill em lote | a skill `database-migrations` |
| Revisar um diff que escreve SQL, adiciona migração ou muda esquema | o agent `database-reviewer`, ao lado do `code-reviewer` |

O banco de teste segue a regra de isolamento de `toolkit/rules/testing.md`: um banco lógico por arquivo de teste,
criado de um banco modelo com as migrações aplicadas uma vez por rodada.
