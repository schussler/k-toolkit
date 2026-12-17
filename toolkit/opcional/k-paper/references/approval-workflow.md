# Approvals, revisions and invalidation

Three human gates, each tied to an identified revision of the design. An approval binds to what was shown, not to
a frame id or a token hash.

## Gate 1 — initial approval of the light pair

- Show the light Desktop and light Mobile frames of each flow together (reduced screenshot of both, plus detail
  where asked).
- Iterate until the person explicitly approves **both** in the same revision. One alone does not unlock the
  expansion.

## Gate 2 — authorisation before library or shared changes

- Before adding a component, pattern or structural variant, or changing a token, a component definition or
  Foundations: present the proposal or the impact analysis (component library reference) and wait.
- Authorisation covers what was presented. A wider change needs a new authorisation.

## Gate 3 — final approval of the complete set

Present, together:

- every frame of the task, organised on its pages;
- the coverage matrix: expected, present, missing, excluded with justification;
- the shared impact (screens, instances, variants and consumers reached by a shared change);
- the result of the consistency check (texts, hierarchy, links, overrides, tokens).

Ask for the final explicit yes only when coverage is complete. Adjust and repeat what changed.

## Revision digest and record

- Use the project's bridge to compute the candidate revision: a digest over a canonical representation of the
  inventory, ids, trees, text, styles, images, references, the transitive versions of the components and tokens
  used, overrides, crops and data. Volatile metadata and the frame's external translation stay out; page
  geometry is controlled separately.
- Show the digest summary to the person with the request for approval.
- Record in the project's manifest: stage, author, date, scope, the digest presented and the evidence of the
  explicit yes (where it was given), with a reference to the decision in Paper and to the export base.
- The bridge writes candidates to a temporary area. After the yes and a re-read without drift, the export is
  promoted in its own commit, before any UI code; the functional spec links that immutable commit.

## Invalidation

- Detect changes between the read, the approval, the start of implementation and the delivery.
- A change to a frame or a dependency, even keeping its id, invalidates the approvals that depend on it. A pure
  external move of a frame keeps the visual revision.
- If the approved pair changed, renew gate 1 before expanding again. Any visual change needs a new gate 3 for
  the affected set.

## Hand-off

After gate 3 (and the functional approval the task requires), hand off to `k-paper-to-code` with the approved
revision. Nothing visual is implemented from an unapproved, partial or functional-only approval.
