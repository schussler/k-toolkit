---
name: k-scan
description: Runs AgentShield, pinned to an exact version, against the Claude Code configuration (agents, hooks, MCP servers, permissions, secrets) and turns the findings into a prioritized remediation plan. Use when auditing that configuration before a release or after changing it. It does not audit the OpenCode configuration.
license: MIT
metadata:
  origin: ECC
---

# Security scan

Run AgentShield against the current project or a target path, then turn the findings into a prioritized remediation plan.

**What it audits:** the Claude Code configuration surface — agents, hooks, MCP servers, permissions and secrets in
the Claude configuration directory (paths in [`references/claude.md`](references/claude.md)). It does not read
the OpenCode configuration; in a project that only uses OpenCode, say so and stop
([`references/opencode.md`](references/opencode.md)).

## Input

What the person gave: an optional target path (defaults to the current project) and optional AgentShield flags:

- `--format text|json|markdown|html`: use `json` for CI, `markdown` for handoffs, and `html` for standalone review reports.
- `--min-severity low|medium|high|critical`: filters lower-priority findings.
- `--fix`: applies only AgentShield fixes explicitly marked as safe and auto-fixable.

## Deterministic Engine

Use the packaged scanner, always with this exact version (never `latest` or a range):

```bash
npx ecc-agentshield@1.6.0 scan --path "${TARGET_PATH:-.}" --format text
```

For local AgentShield development, run from the AgentShield checkout:

```bash
npm run scan -- --path "${TARGET_PATH:-.}" --format text
```

Do not invent findings. Use AgentShield output as the source of truth and separate scanner facts from follow-up judgment.

## Review Checklist

1. Identify active runtime findings first:
   - hardcoded secrets
   - broad permissions
   - executable hooks
   - MCP servers with shell, filesystem, remote transport, or unpinned `npx`
   - agent prompts that handle untrusted content without defenses
2. Separate lower-confidence inventory:
   - docs examples
   - template examples
   - plugin manifests
   - project-local optional settings
3. For each critical or high finding, return:
   - file path
   - severity
   - runtime confidence
   - why it matters
   - exact remediation
   - whether it is safe to auto-fix
4. If `--fix` is requested, state the planned edits before applying fixes.
5. Re-run the scan after fixes and report the before/after score.

## Output Contract

Return:

1. Security grade and score.
2. Counts by severity and runtime confidence.
3. Critical/high findings with exact paths.
4. Lower-confidence findings grouped separately.
5. A remediation order.
6. Commands run and whether the scan was local, CI, or npx-backed.

## CI Pattern (optional)

If the project wants AgentShield as an enforced gate in GitHub Actions, pin the action to a commit SHA, never
to a floating tag (this SHA is the `v1.6.0` tag, matching the `npx` version above):

```yaml
- uses: affaan-m/agentshield@b0891303bdcd6037376a94263d45cfd2ff3dfb98 # v1.6.0
  with:
    path: "."
    min-severity: "medium"
    fail-on-findings: true
```

## Links

- Agent: `security-reviewer`, for the follow-up judgment on the findings.
- Scanner: <https://github.com/affaan-m/agentshield>
