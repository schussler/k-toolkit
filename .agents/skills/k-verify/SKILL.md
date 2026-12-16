---
name: k-verify
description: "Verify complex gate sets or uncertain diff boundaries. For routine checks use the project gate table directly."
license: MIT
metadata:
  origin: ECC
---

# Verify the task

Read **Portões de verificação** in AGENTS.md and consult toolkit/lifecycle/portoes.md only for unresolved gate policy.
From the project root run each applicable iteration gate once per revision and all required
gates before commit. Skip n/a. Ask for missing placeholder commands. Preserve each exit
code before reading its log. Never pipe a gate to tail, head or grep.

Use the project's affected tests during iteration when available. Check their scope against
the task, including earlier commits. Escalate uncertain impact to the full suite. A partial
run never satisfies the final test gate. Skip a redundant subset when running its full suite.

Review the actual task scope. For local work use `git diff HEAD` (includes staged changes)
and `git status --short` for new files. For a branch use `git diff <task-base>` against the
recorded starting commit, plus status. On an unborn branch inspect the index and working
tree separately. Exclude unrelated edits. Check acceptance, error paths, secrets and debug
output in changed files without printing sensitive values.

Report each gate's exit code, failures, skipped checks and uncovered risks. Include coverage
when measured. Missing evidence stays unverified. Fix failures and rerun affected checks
before claiming readiness. Recheck at meaningful changes, without a timer.
