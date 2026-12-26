# Blender Lanternwood kit — Neon Hall source

Current branch: `feature/neon-hall-polish`. The editable source and runtime assets below describe the current ridge-Z Hall candidate, not the historical first-slice deployment at the end of this document.

## Editable source and runtime assets
- `art/blender/lanternwood-kit.blend`: Blender 5.2.1 source with named individual parts and editable curve/bevel modifiers; Hall and two trees arranged as a kit lineup.
- `art/blender/build_lanternwood.py`: repeatable custom modeling/export script. These are script-authored Blender meshes, not manually sculpted human artwork.
- `public/art/lanternwood/hall.glb`, `tree-0.glb`, `tree-1.glb`: runtime meshes, consolidated into material batches.
- `public/art/lanternwood/manifest.json`: export bounds, geometry counts and byte sizes.

Rebuilding overwrites generated assets. Save manual Blender edits under a different filename first. Source lineup offsets are removed from export copies to retain local ground pivots.

## Regeneration and independent verification

Run commands from the repository root. A full default rebuild regenerates the source, Hall, both trees and manifest:

`"C:/Users/futur/AppData/Local/Programs/Blender-5.2.1/blender.exe" --background --factory-startup --python-exit-code 1 --python art/blender/build_lanternwood.py`

Regenerate only the Hall export while preserving the existing tree GLBs and their manifest records:

`LANTERNWOOD_HALL_ONLY=1 "C:/Users/futur/AppData/Local/Programs/Blender-5.2.1/blender.exe" --background --factory-startup --python-exit-code 1 --python art/blender/build_lanternwood.py`

Hall-only mode still rebuilds the complete editable `.blend` lineup. It requires an existing manifest containing `tree-0` and `tree-1`; it exports only `hall.glb` and carries the tree manifest records forward.

Independently reopen the saved source without saving or exporting:

`"C:/Users/futur/AppData/Local/Programs/Blender-5.2.1/blender.exe" --background --factory-startup --python-exit-code 1 --python art/blender/verify_lanternwood_hall.py`

Verify default-rebuild tree-byte preservation with system Python:

`python art/blender/verify_lanternwood_rebuild.py`

The standalone verifier copies only the current generator into a fresh temporary `art/blender` repository layout, explicitly removes `LANTERNWOOD_HALL_ONLY`, runs a full Blender regeneration with `--background --factory-startup --python-exit-code 1`, and SHA-256-compares both regenerated trees with the committed public GLBs. It prints actual and committed hashes, exits nonzero on mismatch, and never writes into the repository's `public/` or `art/blender` assets. `BLENDER_EXE` optionally overrides the verified default Blender path.

## Current source contracts
- The great-hall roof is a continuous bowed ridge-Z shell with varied scalloped shingles; saved-source roof and shingle normals must point upward.
- Sixteen closed six-quad plaster prisms form the front gable. One pointed central gable lancet must be hit as honey glass before roof or plaster.
- Five named stone treads rise from front to doorway at their declared heights. Nine doorway rays remain clear and six side-window rays reach honey glass first.
- No tower or battlement source parts remain. The old twin-battlement/tower assertions and counts do not describe this candidate.
- All 26 editable trunk, bough and root-flare parts use the original `carved walnut` material with linear base color `(.15, .075, .038)` within `1e-6`.
- Every declared Hall wood part uses the separate `hall carved walnut` material with linear base color `(.13, .060, .030)`; Hall and trees must not share that material.
- The standalone default-rebuild verifier requires exact SHA-256 equality for both tree GLBs, not just matching geometry counts or bounds.

The two branching broadleaf variants remain small non-resource garden trees with deterministic variation. Original voxel building meshes remain as invisible picking layers outdoors and visible cutaway presentation indoors. Authored meshes do not raycast; load failure retains the original presentation. These integration contracts are source/test coverage, not a fresh browser, deployment, network-fault or hardware-performance claim for this material-separation fix.

## Remaining work
This is not a completed Tiny Glade-quality world makeover. Interiors retain original voxel appearance; most woodland/resource trees, other buildings and characters remain prior art. Character art, larger forest replacement, material/junction refinement and hardware-performance acceptance are separate slices.

## Historical first-slice preview/deployment — not this candidate
The following readback belongs to the earlier `feature/emberhall-blender-courtyard` slice and must not be interpreted as a preview or deployment of the current Neon Hall candidate or this fix:

- Preview: https://emberhall-vale-8xm6v7zds-andrews-projects-ffe8a9fd.vercel.app
- Deployment: `dpl_9VBPkUJzRnecF4u62LvrWW41YzC2` (historically read back as Preview / Ready; no production promotion or merge).
- Historical evidence references: profile `lanternwood-review/blender-before-*`, `blender-final-*`, `blender-live-*`; repository `blender-*.log`.

No new preview, deployment, browser capture or runtime-performance result is claimed by the current source/material verification.
