# Neon court-readability preview — gate report

Date: 2026-12-26
Base: `77b88d25c9eb4cdc7506d381002dc26df2290a66`
Candidate renderer: `9b0c3d95dc166d325b8d21cae495bacbd3fbbec6`
Branch: `feature/neon-art-preview`

## Verdict

**Preview-ready with disclosed inherited baseline failures. Not production-approved.**

The three renderer passes are deliberately small and reversible: bounded court-sightline tree ghosting, local court-ground calibration, and one bounded shadowless daylight point light. No building moves, terrain/collision/gameplay RNG, camera control, save format, global frozen-lighting source, or production deployment changed.

## Automated gates

- Full ESLint: PASS. The hosted-smoke script added afterward also passed targeted ESLint with zero warnings.
- Focused Lanternwood art suite: **31/31 PASS**.
- Script suite: **567/573 PASS**.
- Source suite: **1710 tests; 1704 PASS, 6 FAIL**.
- TypeScript `tsc --noEmit`: PASS.
- Production Vite + Nitro Build Output build and migration step: PASS.
- Dev/build auth consistency against the owned `:5601` server: PASS; sign-in off for this disposable preview.

All 12 failures were separately rerun on unchanged parent `77b88d2` and reproduce there:

- `audit-ui-classic-frame`: floating chrome tokenized/no carved frame.
- `audit-ui-viewport-bounds`: Looking Glass card bound; decorative mirror short-height clamp.
- `underground-readability`: three stale/frozen lighting-fixture checks.
- `architecture-kit`: canonical `pickOnly` count.
- `lanternwood-kit`: original building `pickOnly` count.
- `settlement-kit`: cutaway/pick-proxy `pickOnly` count.
- `stylized-shading`: curved-blade vertex-count expectation.
- `emberhall-pond`: inherited terrain hash expectation.
- `frontier-river`: inherited terrain hash expectation.

These are not claimed as fixed and did not conceal later gates: source tests, typecheck, build, and auth were run separately after the script suite returned nonzero.

## Runtime interaction proof

Evidence: `interaction-local-v4/results.json` and PNGs.

Using the unchanged disposable review save on local candidate `:5601`:

- Native desktop mouse walk: PASS; arrived at `(257,300)`.
- Native desktop tavern entry: PASS; arrived at `(262,302)` through the ordinary pointer dispatch, no handler fallback needed.
- Real tree `(264,294)` satisfied the court sightline ghost predicate before selection.
- Native right-click selected that exact ghosted tree; native **Chop** menu dispatch passed.
- Ordinary production ticks completed the harvest: tile `tree → dirt`, two choice oak logs gained, terrain rebuild count `10 → 11`.
- Native emulated `390×844` touch walk: PASS; arrived at `(257,300)`.
- No page exceptions or WebGL/shader errors. Existing auth/CORS console noise is retained in the raw results.

Scope: fixture repositioning and supplied hatchet/lumberjack skill are explicit test setup. Ticks were bounded production handler calls; RNG was not replaced. Emulated mobile is not a physical-phone journey.

## Matched visual and render-cost proof

Evidence:

- `final-baseline/` — unchanged main on `:5600`.
- `final-candidate/` — candidate on `:5601`.
- `final-comparison.json`.
- `final-desktop-comparison.jpg` and `final-mobile-comparison.jpg`.

Both runs used the same capture harness, fresh contexts, identical save hash, player `(256,290)`, hour `10.5`, weather, panel, and settled camera. Mounted figure identity and loaded body heights stabilized before capture; animated height ranges and far-tree counts are retained rather than treated as frozen.

Desktop `1440×960`:

- Draw calls `1402 → 1442`; triangles `1,548,095 → 1,516,600`.
- Paused RAF median `16.6667 ms` unchanged; p95 `16.7 → 16.8 ms`.

Phone-size `390×844`:

- Draw calls `599 → 613`; triangles `754,317 → 788,468`.
- Paused RAF median `16.6667 ms` unchanged; p95 `16.8 → 16.7 ms`.

Visual QC: desktop preview PASS; phone-size mild PASS. Court/routes/folk and entrance/material separation improve, with no overexposure or new clipping. Strong foreground-crown ghosting is an intentional trade-off, not a subtle effect. Phone ground flecks and some entrance/folk separation limits remain.

These are draw submission and RAF-cadence measurements, not GPU elapsed time or physical-phone FPS. No dusk palette, hero-building replacement, complete multi-region temporal QA, or production approval is claimed.

## Reproduce

From the feature worktree, with its own dependencies:

```sh
npm run lint
npm test
npm run typecheck
npm run build
npm run check:auth -- --dev-url http://127.0.0.1:5601
node scripts/neon-art-preview-capture.mjs http://127.0.0.1:5601 <new-output-dir>
node scripts/neon-art-interaction-qa.mjs http://127.0.0.1:5601 <new-output-dir>
```

`npm test` stops after the inherited script failures. To run the source suite independently, execute the second command in `package.json` `scripts.test` (the `node --experimental-strip-types --test ...` portion). Harness output must be a new directory outside the watched repository during interaction runs; otherwise Vite can reload between scenarios.

## Deployed preview verification

- Preview: https://emberhall-vale-b5lzyxobn-andrews-projects-ffe8a9fd.vercel.app
- Deployment: `dpl_DauDnBRje3KWQVZf9PbwaZGaKAkA`, target `preview`, state `READY`.
- Deployed source: `7a3b3796c12bef303af97e5bb893839d0315759d` (renderer `9b0c3d9` plus QA/evidence only).
- Root document: HTTP 200, `text/html`.
- Production alias still resolves to unchanged `dpl_AMViSGnsLYUU3wP4ge3KPpSih65T`, target `production`, state `READY`.

Evidence: `hosted-smoke/` and `hosted-capture/`.

- Built-preview native desktop mouse walk: PASS; exact intent `(257,300)`, arrival `(257,300)` after 18 bounded production ticks.
- Built-preview native `390×844` touch walk: PASS; same exact intent and arrival.
- Hosted two-viewport capture: PASS; mounted adventurer and nonzero folk heights stabilized, no horizontal overflow, no failed responses, page exceptions, WebGL/shader errors, or missing visual assets.
- Existing auth/CORS console errors remain recorded. Existing phone HUD crowding/edge cropping and the subtle court-readability limits are not claimed as fixed.
- The first hosted-smoke attempt used raw tile height instead of smoothed render height and clicked valid but wrong actions. The QA projection was corrected to the existing ground-smoothing formula; only the harness changed, and the successful run is preserved separately. This was not an application fix or a hidden retry.

## Production release

- Approved merge: `d590b8f4044f013513849a16832c5df9c1572e6a` on `main`.
- Production deployment: `dpl_7VC95pGJ4cQG5ZpSJK8QrPtxbDrp`, `READY`, replacing the previous production identity after approval.
- Exact deployment tested: https://emberhall-vale-2qdlg6e76-andrews-projects-ffe8a9fd.vercel.app
- Public production alias: https://emberhall-vale.vercel.app
- Evidence: `production-smoke/` and `production-capture/`.
- Native desktop and `390×844` touch walking: PASS on the exact production deployment.
- Two-viewport production captures: PASS with stable loaded assets and no page, shader, failed-response, or horizontal-overflow failures.
- The production smoke uses a disposable injected review save in a fresh browser context; it does not read or modify a player's real save.

## Pass 2 Hall-polish preview — acceptance pending

- Source/reviewed HEAD: `881cf0b501c6b2e85ae2f8520ef6af48843453fd` on `feature/neon-hall-polish`.
- Preview: https://emberhall-vale-2ezb4d2ou-andrews-projects-ffe8a9fd.vercel.app
- Deployment: `dpl_6oJtv4NvgW4Fm6BENFc9tFgbCFKA`, target `preview`, state `READY`.
- Production remains unchanged at `dpl_7VC95pGJ4cQG5ZpSJK8QrPtxbDrp`; no Hall production promotion is claimed.
- Implementation: authored Hall mount `fd2dcaf`, refined geometry `184ebdb`, exact legacy-envelope correction `ef7bf28`, and tree-source/default-rebuild preservation `881cf0b`. Final spec review PASS and code-quality review APPROVED.
- Final Hall bounds: X `[-2.6894858, 3.1894858]`, Z `[-2.6193477, 2.7799999]`, Y `[0, 5.0400001]`; 18,830 triangles, 23,014 vertices, 11 meshes, 857,732 bytes. It fits the measured parent envelope and all old cost ceilings.
- Both tree GLBs are byte-identical to the parent and to an independent clean DEFAULT rebuild. Saved-source verification passes roof normals, gable closure, lancet/windows, doorway rays, five treads, material ownership and bounds.
- Candidate build, typecheck, full zero-warning lint and Foreman: PASS. Focused Hall file: 10/11, with only the previously classified inherited `pickOnly` `1 !== 2` failure.
- Built and hosted Hall GLBs match the reviewed public GLB byte-for-byte (SHA-256 `447781888b41f9cb2b933591889c5675606b53b85106088c2d6faf1a6767824f`).
- Hosted native desktop and `390×844` touch walking: PASS. Hosted desktop/mobile capture: PASS with stable assets and no page, shader, failed-response or overflow failure. Evidence: `hall-hosted-smoke/`, `hall-hosted-capture/` and `hall-local-capture/`.
- Visual QC: qualified meaningful improvement in the large roof/timber forms and grounded entry; no blocking static render defect. The amber lancet, cream gable and small cloth details remain compressed at the ordinary camera. Phone evidence is emulated on a desktop GPU, not physical-phone acceptance.
- Local final interaction run: native desktop walk, native tavern entry and native mobile walk PASS. The native ghost-tree context check FAILED: all three projected attempts selected nearby hut `b-193`, not intended tree `(251,300)`, so chop dispatch/completion also did not occur. The failed evidence is preserved in `hall-interaction-final/`; it is not counted as a pass or attributed to the Hall without a clean parent control. Chop-picking acceptance remains OPEN.
