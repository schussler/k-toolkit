# State inventory, coverage matrix and expansion

The inventory decides which frames must exist. It is built from the feature's rules, not from the frames that
happen to be on the canvas, and it lives in the project's manifest (one source; no copy in the task or tests).

## Inventory per feature

Record, for each feature the task touches:

- the functional source (spec section) and the test that proves the behaviour;
- the inputs and the state dimensions (for example: empty, filled, invalid, loading, error, read-only), their
  values, compatibility constraints and order;
- the synthetic data used to draw each state (never real personal data).

Enumerate the valid combinations, simultaneous errors included, and cross each one with the four columns:
**Desktop light, Desktop dark, Mobile light, Mobile dark**.

- Every applicable visual combination needs its own frame and, later, its own fidelity run.
- A data variation with no visual effect needs a demonstrated equivalence and a behaviour test, not a frame.
- An exclusion carries the condition and a verifiable justification. Do not drop combinations for cost.
- Something with no visual surface of its own (permission, offline, pending sync) names its real owner and the
  test that proves it.
- An existing screen without a frame gets a record of the real "before", taken from the running app with
  synthetic data. It is historical evidence, not a design to copy.

## Cells

A cell has a stable key (screen, group, composite state, device, theme) and a status: absent, drawn, approved,
outdated or not applicable. The project's bridge stores the frame, dimensions, region, viewport, route, test
fixture, clock, time zone, dependencies, artefact paths and hashes.

Missing cells are the difference between the inventory and the export. The following block completion:
a duplicated key, an exclusion without reason, an empty selection, or an expected universe that shrank
silently.

## Expansion after the initial approval

Start only after the light Desktop and light Mobile pair is approved in the same revision.

1. For a **new** cell, duplicate the approved composition (`duplicate_nodes`) and keep instances linked. For an
   existing cell, edit in place.
2. Apply state and theme properties with `update_props`, nested components included. Dark is the dark tokens,
   not an inversion.
3. Check texts, hierarchy, links, local overrides and tokens of every created cell against the pair.
4. Reorganise the page after each batch (canvas organisation reference).
5. Recompute the matrix. Repeat until no applicable cell is missing.
