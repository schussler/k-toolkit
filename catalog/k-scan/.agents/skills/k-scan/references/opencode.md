# k-scan no OpenCode

O AgentShield audita a configuração do Claude Code; ele não lê o `.opencode/opencode.jsonc` nem os agents de
`.opencode/agents/`. Num projeto só com OpenCode, diga isso e pare. Para revisar a configuração do OpenCode, use o
subagent `security-reviewer` (ferramenta `subagent`, `agent: "security-reviewer"`) sobre esses arquivos.
