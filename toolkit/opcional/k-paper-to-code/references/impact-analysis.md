# Consumer verification

`k-paper` computed the impact before the shared change was approved. Here the same graph is recomputed on the
implemented code, so that every screen the change reaches is verified, not only the ones in the diff.

## Recompute the reached set

- Start from what the implementation changed: components, variants, tokens, CSS, palette copies.
- Follow exports, re-exports, imports and wrappers up to the routes and states that render them, including calls
  without a direct import. Reuse the project's test-selection graph where it exists.
- Compare with the set recorded at approval time and with the manifest. A screen that appears only now, a
  dynamic dependency or a route without a reference is a gap: resolve it, or bring it back to `k-paper` when it
  has no approved frame.

## What each reached screen needs

- Both proofs of the fidelity reference (structure and pixels) for every applicable cell, even with no direct
  diff on that screen.
- The execution checks of the journeys that use it.

Missing or outdated evidence for a reached screen leaves the acceptance pending and blocks the delivery.

## Report

One table per task: changed definition, reached screens and cells, evidence per cell (fresh, outdated, missing)
and what stayed without proof, with the reason.
