---
name: k-paper-to-code
description: Implement in code only a Paper design revision that already has its final approval, then prove structural and pixel fidelity for every affected cell and consumer, with an evidence report per cell. Use after k-paper recorded the final approval. Not for logic with no visual effect, and never to decide appearance in code.
---

# k-paper-to-code

Code implements the approved Paper revision; it never decides appearance. A visual difference found here is
either an implementation defect (fix the code against the approved design) or a design problem (go back to
`k-paper` with a proposal and a new approval of the affected parts). The project declares the manifest, the
bridge commands and its fidelity gate in `AGENTS.md` and its runbook: use those, do not build a second
infrastructure.

## Preconditions (stop if any is missing)

- The functional approval the task requires, and the **final** visual approval of the complete set, recorded in
  the project's manifest for an identified revision.
- A live read of the base file through the Paper MCP in this session. Without it, do not start and do not claim
  code and Paper are in sync.
- The approved export committed before the UI code, read-only from here on.

## Steps and the reference each one loads

| Step | What happens | Load |
| --- | --- | --- |
| 1. Re-read and implement | Re-read the approved frames, components and tokens; confirm the revision; map to existing components and tokens; implement | [`references/implementation.md`](references/implementation.md) |
| 2. Consumers | Recompute who consumes what changed and add every reached screen to the verification | [`references/impact-analysis.md`](references/impact-analysis.md) |
| 3. Fidelity | Integrity, structure, pixels and execution for every applicable cell, then the report | [`references/visual-fidelity.md`](references/visual-fidelity.md) |

## Divergence routing

- Functional, technical or accessibility incompatibility with the approved design: stop that part, write the
  proposal and return to `k-paper` for a new approval of the affected cells.
- Deviation that exists only in the implementation: fix the code; never edit the reference, the hashes or a
  tolerance to make it pass.
- A 1 px change started in code without a matching frame and approval fails the delivery.

## Engineering beside fidelity

Fidelity is not the whole proof. When the project has them installed, the React engineering and test skills
(`k-react`, `k-react-test`) cover composition, render cost, forms and behaviour tests, and the `accessibility`
skill covers WCAG 2.2 and assistive technology in depth. Name in the report what none of them proved.

## Attribution

Some layout and content checks in [`references/visual-fidelity.md`](references/visual-fidelity.md) are adapted
from the toolkit's former UI skills: the design one derived from `frontend-design` by Paul Bakaus (Impeccable,
Apache-2.0), itself based on Anthropic's `frontend-design` (Apache-2.0) — notice in
[`LICENSE.upstream`](LICENSE.upstream) — and the review one that carried Vercel Labs' Web Interface Guidelines
(MIT) — notice in [`LICENSE.web-interface-guidelines`](LICENSE.web-interface-guidelines). No aesthetic guidance
from either source was kept.
