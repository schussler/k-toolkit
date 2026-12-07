# k-compact no Claude Code

In this template the hook is already registered: `scripts/hooks/suggest-compact.js` runs on `PreToolUse` for
`Edit` and `Write`, from the project's `.claude/settings.json`:

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Edit|Write",
        "hooks": [{ "type": "command", "command": "command -v node >/dev/null 2>&1 || { echo '[k-compact] Node não encontrado no PATH; sugestão de /compact desativada' >&2; exit 0; }; node \"$CLAUDE_PROJECT_DIR/scripts/hooks/suggest-compact.js\"", "timeout": 10 }]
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
