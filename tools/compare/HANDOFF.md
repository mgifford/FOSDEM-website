# Accessibility annotation lab: handover

Written on 2026-12-30, after the issue 49 follow-ups merged. Start here in a new session.
The durable review pack is [ANNOTATION-REVIEW.md](ANNOTATION-REVIEW.md); the manifest schema and
authoring rules are in [README.md](README.md). Earlier Phase 2 handoff text is in the git history
and in the issue #46 comments.

## Current state

- **Issues:** [#46](https://github.com/mgifford/FOSDEM-website/issues/46) is the open parent pilot.
  [#49](https://github.com/mgifford/FOSDEM-website/issues/49) is open for the remaining human
  validation of the finding navigator. Do not close either solely because CI passed.
- **Merged work:**
  - #47 — Phase 1 contrast-links annotations (merge `c6dd1ad`);
  - #48 — Phase 2 focus-visible, skipto, link-states, light-choice and `all` annotations (merge `20c83c9`);
  - #50 — comparison-wide finding inventory and navigation (merge `5f0c5ea`);
  - #51 — Locate waits for loading frames (merge `e3bf8d5`);
  - #52 — Locate feedback and hiding when scrolling cannot help (merge `58edac9`).
- **Live:** <https://mgifford.github.io/FOSDEM-website/compare/>. The last deployment verified was
  [Pages run 52725489040](https://github.com/mgifford/FOSDEM-website/actions/runs/52725489040),
  which succeeded for merge `58edac9`. It reported lab commit `58edac9`, upstream `a2c7bca`,
  `all` Before `a2c7bca` / After `d95ecf7`, and results generated at 2026-12-30T09:59:36Z
  (Chromium 158.0.8127.18).
- **Main:** includes upstream `a2c7bca` through merge `ed84bcc`; sync with upstream before a new
  change. `scripts/start-work.sh --sync-only` handles that and reports the still-open upstream PRs.
- **Branches:** the merged local lab branches were deleted; their origin branches were already
  removed on merge. Keep `demo/contrast-links` and `demo/native-skip-link` because `all` merges them.
  The upstream fix branches on origin were not changed.
- **Build output:** `_site/` and `data/pretalx/` are gitignored. `_site/` is disposable; `build.sh`
  replaces `_site/compare` wholesale and needs network and Hugo 0.167 extended.

## State of the annotation layer

- `tools/compare/annotations.json` is schema version 2 with 15 reviewed records: 13 apply to `all`.
  Current derived counts for `all`: Home 3 Light / 3 Dark; FAQ 6 / 4; Practical 1 / 2. These come
  from the manifest, not from a scan or a hardcoded UI string.
- The viewer's optional **Show accessibility issues** layer has **This view** (default: current
  page and site theme) and **All recorded findings for this comparison** scopes. Each record shows
  page, condition, classification, source and interaction. Inspect/Previous/Next navigate across
  pages and themes. Counts cover reviewed annotation records, resolved target elements, elements
  in view/offscreen and drawn marker rectangles separately.
- Deep links accept `variant`, `page`, `theme=light|dark`, `scope=all`, `issues=1`, `issue=<id>`
  and `os=dark` (the explicit CSS-only simulation). A selected finding whose recorded condition
  differs from the stored site theme for the page is preserved, explained, and offered an explicit
  switch — never silently replaced.
- `interaction`, target `state: "focus"`, target `outset` and `conditions.osThemeSimulation:
  "css-only"` are documented in README and exercised by the fixture and real-snapshot tests.
  The viewer never changes the tested DOM, tab order, focus, OS setting or site preference.
- **Locate selected issue** scrolls both frames independently to the first recorded target. If it is
  clicked during loading it waits for both frames and the intended theme. If scrolling cannot move
  anything, the adjacent message says why (already in view, hidden until focused, missing, ambiguous,
  invalid, unavailable, loading) and the button is hidden. When a just-clicked button needs to keep
  focus for keyboard users it stays focused while the message is read and hides once focus leaves.
- `build.sh` records `variants.json.lab` (`commit`, `short`, `built`), shown as **Lab build** in the
  footer separately from the Before/After snapshot SHAs. The provenance line also names the upstream
  commit, Pretalx data hash and Hugo version.

## What was run

On 2026-12-29/30, Chromium 159 locally (Chrome via `CHROMIUM_PATH`; CI used Chromium 158):

```sh
GOCACHE=/tmp/fosdem-go-build tools/compare/build.sh
node tools/compare/test.mjs
node tools/compare/annotations.test.mjs   # 198 targets across 6 variants
node tools/compare/inventory.test.mjs    # counts, navigation, deep-link and group-count checks
node tools/compare/viewer.test.mjs       # fixture interactions and accessibility states
cp tools/compare/pages-index.html _site/index.html
python3 tools/compare/validate.py _site
```

All passed. The Pages workflow runs the same gates plus `annotations.test.mjs` and
`inventory.test.mjs` before deploying. The live inventory test also passed against
`BASE_URL=https://mgifford.github.io/FOSDEM-website/compare/` after deployment.

**Not verified:** a real screen-reader session (VoiceOver, NVDA or JAWS); Firefox and WebKit;
forced-colours / reduced-motion emulation of the site frames; real browser zoom beyond the viewer's
320px reflow check; an automated browser Back/Forward traversal (iframe navigation adds joint
session-history entries, so the shared `hashchange` path is tested instead). These are recorded in
ANNOTATION-REVIEW.md and are the remaining acceptance gates.

## Next session

1. Confirm the latest Pages run is successful and the live `variants.json` names the expected lab
   commit and snapshots.
2. Complete the manual browser/AT checks above, including the issue 49 review steps in
   ANNOTATION-REVIEW.md: Home dark inventory, cross-page selection, Practical grouped counts and the
   real-Tab skip-link state.
3. If accepted, close #49 and #46 (leave a short comment recording what was verified).
   Drupal Core Lab [#203](https://github.com/mgifford/drupal-core-lab/issues/203) stays deferred
   until this pilot is accepted.
4. Housekeeping from the earlier handoff is still open: many superseded "upstream conflicts with
   main" issues (#26–#45 at that time), stale sync pull requests, and the TODO list's broader
   scanner/matrix work. Nothing there was changed by this cleanup.
5. Before any new change, run `scripts/start-work.sh <short-name>` (or `--sync-only` for main) and
   rebuild — upstream moves, and snapshot evidence needs to match the new `before/<sha>` pages.

## Files that matter

- `tools/compare/index.html` — dependency-free viewer: inventory, filters, detail, inert markers,
  Locate feedback and deep links.
- `tools/compare/annotations.json` — the reviewed presentation manifest (15 records, schema 2).
- `tools/compare/checks.mjs`, `test.mjs` — before/after mechanical checks and their `results.json`.
- `tools/compare/annotations.test.mjs` — real-snapshot target/condition resolution.
- `tools/compare/inventory.test.mjs` — derived counts, navigation, deep link, grouped counts.
- `tools/compare/viewer.test.mjs` — fixture interaction and accessibility regressions.
- `tools/compare/ANNOTATION-REVIEW.md` — manual review steps, screenshots, limits.
- `tools/compare/README.md` — schema, authoring rules and design.

## Lessons learned from issue 49

1. **A pending document is not a missing target.** Distinguish `loading` from missing/empty, and do
   not draw or locate against a frame that is on another route. Check both frame paths, loaded
   state, intended theme and snapshot before resolving.
2. **A control that can silently no-op is a defect.** Locate must wait for a loading frame, say what
   it is doing, and give a visible reason before hiding when there is nothing to scroll. The
   message must be near the button, not only in a distant status line.
3. **Never drop focus by removing a focused control.** After a successful Locate, keep the focused
   button through the message and hide it on blur; a plain `hidden`/`disabled` update loses the
   keyboard user's place.
4. **Counts describe different things.** Resolved target elements, elements in view, offscreen
   elements and marker rectangles are not interchangeable; an inline link can wrap into two
   rectangles while still being one element and one annotation record. Report them separately and
   recompute after scroll/resize.
5. **Visibility depends on the observed viewport.** The 8-target Practical group measured 4 in
   view, 4 offscreen and 5 marker rectangles after locating at 1280×1000. Do not hardcode those
   numbers in copy; use geometry and test at a declared viewport.
6. **Preserve a requested finding when conditions do not match.** Silently replacing
   `link-distinction-practical` with the first light finding made an old deep link irreproducible.
   Keep the selection, name the missing condition, offer a shareable `theme=` URL and an explicit
   condition change; never alter the OS preference to satisfy it.
7. **Derive the inventory from the manifest; keep identity stable.** Do not number findings by
   geometry or duplicate a group into eight findings. Deep links use the stable annotation `id`;
   the count assertions for `all` are separate from selector resolution.
8. **Tests that talk to a slow deployment need the document, not just state text.** Wait for the
   expected page path, both frames' `readyState`, both themes and the expected active ids. Wait for
   the async selection to finish (e.g. the Located status) before navigating again. Otherwise a
   local pass can become a CI timeout.
9. **Pass the lab commit through the build.** A snapshot date does not say which viewer code was
   deployed; `variants.json.lab` and the footer's **Lab build** line make that distinct and visible.
10. **Accessibility wording and UI state are part of the implementation.** Keep loading, resolved,
    offscreen, hidden-until-focus, missing, ambiguous, invalid and selected-outside-this-view
    distinct, and keep the keyboard focus/announcement path in every new interaction.

## Do not

- Do not push to the FOSDEM upstream forge, edit or force-push the upstream fix branches, or run
  deploy recipes.
- Do not base a `2027/*` change branch on `main`; use `scripts/start-work.sh`.
- Do not weaken axe rules, tests or "no matching violation" wording to make a run pass.
- Do not inject overlays or focus into the tested iframes; the overlay must remain
  `pointer-events: none; aria-hidden="true"` and the tested DOM/tab order untouched.
- Do not treat a missing marker, a neutral After marker or a clean automated run as a conformance
  claim or proof that a specific element is fixed.
- Do not add a runtime scanner, shared package or Drupal adapter before the pilot is accepted.
