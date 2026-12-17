# Canvas organisation by navigation and geometry

The canvas is reviewed by people, so its order is part of the deliverable. Organise by the product's navigation
and compute positions from measured geometry, never by eye.

## Layout of the file

- Components and Foundations at the top; a divider between applications.
- One page per main screen, named by its navigation path. Modals and subordinate actions live on the page of the
  screen that owns them, even when they also open elsewhere.
- Inside a page, groups follow the user journey (`01 · List`, `02 · New`, `03 · Delete`, …) and share the four
  matrix columns (Desktop light, Desktop dark, Mobile light, Mobile dark). One row per state. Titles and
  identifiers are visible; layers have semantic names.

## When to run

Run the project's deterministic planner (declared in its runbook) at the end of every logical create or change
operation, when resuming work done outside the session, when entering a page, and before asking for approval or
delivering. The MCP has no trigger for manual edits made outside the session: reconcile the whole page instead of
promising a permanent watcher. If the project has no planner, propose one before moving anything.

## Procedure

1. **Read.** Page, roots, real dimensions, global position, names, titles, comments (resolved included),
   annotations, links and content. Classify each root by stable id: delivery frames, history, showcases, titles
   and notes. Resolve ambiguity, orphans, repeated keys, unknown sizes and comments without a safe anchor before
   writing. Measure rendered `fit-content` heights; never use zero as a stand-in height.
2. **Name.** A short deterministic name per frame (for example `02.03 · Future date · Desktop light`), keyed by
   the stable cell key, independent of current order. Reserve titles and row labels outside the drawings. Measure
   the full text and the identifier band at review zoom, including the space above frames. Abbreviate
   unambiguously when needed, keeping the full description on the row. Check native titles on the canvas: a
   frame PNG does not capture them.
3. **Place.** Start from a fixed page origin, independent of current positions. Order groups and states by
   explicit order and key. Use the reserves the planner declares (side band, gaps, group header, space between
   groups) and enlarge them for measured titles and notes. Each column takes the page maximum for its device in
   both themes, header and gaps included; each row takes its largest frame or label. Advance by cumulative sums
   and leave missing cells empty. Free notes reserve area; attached notes follow their target.
4. **Write and verify.** Detect intersections before and after writing, titles, labels and notes included. Move
   only the coordinates that differ, in `update_styles` batches, without reparenting, recreating, rescaling or
   changing content. Do renames and new identifiers as a separate step from pure moves. Compare by id before and
   after: tree, inner pixels, links and annotations must be unchanged. Review the overview and the details.
   Recompute from the real read; **the second pass must send zero writes**.

The same shuffled input must produce the same plan. A move that changes anything but position is a defect.
