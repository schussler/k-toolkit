# Development Workflow

Follow selective activation in AGENTS.md. For k-task use [feature-lifecycle.md](feature-lifecycle.md). Start with the affected path,
existing tests and local components. Consult primary docs for uncertain API behavior.
Research external alternatives only for a real gap, keeping private context local.

Keep the plan in the approved spec or the route’s short plan. For complex changes, identify
dependencies, risks and independently testable slices. Use a planner when it resolves a
specific uncertainty. Follow the route’s approval and independent review requirements.

1. **TDD Approach**
   - In a `k-task` with a spec, the failing tests come from the **test-author** agent, written from the
     approved spec alone, slice by slice in a task with more than one slice, and the slice's code waits for
     them; outside the command, drive the cycle yourself, with the **tdd-guide** agent when it helps
   - Write tests first (RED)
   - Implement to pass tests (GREEN)
   - Refactor (IMPROVE)
   - Check the project coverage policy

2. **Code Review**
   - Review local edits directly. Use **code-reviewer** for k-task or a concrete review risk
   - In a `k-task`, the **acceptance-verifier** agent checks each acceptance criterion with a clean context
   - Address CRITICAL and HIGH issues
   - Fix MEDIUM issues when possible

3. **Delivery**
   - Follow [verification.md](verification.md) and [git-workflow.md](git-workflow.md).
   - Check CI and conflicts before requesting review. Open a PR only on explicit request.
