# k-compact no Claude Code

In this template the hook is already registered: `scripts/hooks/suggest-compact.cjs` runs on `PreToolUse` for
`Edit` and `Write`, from the project's `.claude/settings.json`:

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Edit|Write",
        "hooks": [{ "type": "command", "command": "command -v node >/dev/null 2>&1 || { echo '[k-compact] Node não encontrado no PATH; sugestão de /compact desativada' >&2; exit 0; }; node \"$CLAUDE_PROJECT_DIR/scripts/hooks/suggest-compact.cjs\"", "timeout": 10 }]
      }
    ]
  }
}
```

The hook is advisory: it never blocks an edit, and without Node it exits 0 with a note on stderr. It is a
single file with only `node:*` imports (the helpers it used from ECC's `scripts/lib/` are pasted into it), so
it needs no install step. Do not also register it in `~/.claude/settings.json`: a duplicate registration runs
it twice.

O que sobrevive ao `/compact` no Claude Code: o `CLAUDE.md` e os arquivos de memória (`~/.claude/memory/`).

## Janela de contexto e lista de tarefas no Claude Code

- `CLAUDE_CODE_AUTO_COMPACT_WINDOW` é o override nativo do tamanho da janela, em tokens; o hook o usa quando
  `ECC_CONTEXT_WINDOW_TOKENS` não está definido.
- O Claude Code **2.1.233 tirou as ferramentas de todo/tarefa por padrão** no Opus 4.8, Sonnet 5, Fable 5,
  Mythos 5 e modelos mais novos (`TodoWrite`, `TaskCreate/Get/Update/List`). `CLAUDE_CODE_ENABLE_TODO_TOOLS=1`
  as traz de volta, mas é configuração da máquina: escreva o plano num arquivo antes do `/compact`.
