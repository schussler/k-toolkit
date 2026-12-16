---
name: k-verify
description: Verify the task diff and report results against the project gate table. Use when verifying work after completing a feature or refactor, before creating a PR, or when quality gates must pass.
license: MIT
metadata:
  origin: ECC
---

# Verify the task

Read **Portões de verificação** in AGENTS.md and follow toolkit/lifecycle/portoes.md.
From the project root run each applicable iteration gate once per revision and all required
gates before commit. Skip n/a. Ask for missing placeholder commands. Preserve each exit
code before reading its log. Never pipe a gate to tail, head or grep.

Review the actual task scope. For local work use `git diff HEAD` (includes staged changes)
and `git status --short` for new files. For a branch use `git diff <task-base>` against the
recorded starting commit, plus status. On an unborn branch inspect the index and working
tree separately. Exclude unrelated edits. Check acceptance, error paths, secrets and debug
output in changed files without printing sensitive values.

Report each gate's exit code, failures, skipped checks and uncovered risks. Include coverage
when measured. Missing evidence stays unverified. Fix failures and rerun affected checks
before claiming readiness. Recheck at meaningful changes, without a timer.
