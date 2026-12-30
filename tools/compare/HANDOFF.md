# Phase 2 handoff: accessibility annotations for the comparison lab

Written after Phase 1 shipped. Start here in a new session.

## Phase 2 implementation (branch `lab/issue-46-phase2`)

The plan below was implemented on the lab branch after syncing `main` to `upstream/main`:

- `annotations.test.mjs` resolves every annotation target in the real built
  `before/<sha>` and `after/<slug>` pages in Chromium, checks the recorded site theme and OS
  condition, covers every automated check with an annotation, and uses real Tab presses to prove a
  `state: "focus"` target is clipped before focus and revealed after it. Pages workflow runs it
  after `test.mjs`.
- `annotations.json` is schema version 2 with 15 reviewed findings. New: two focus-visible
  findings, one skip-link finding, one hover/visited enhancement and one light-choice finding.
  New annotations also apply to `all`, where the merged snapshots contain the relevant targets.
- New optional manifest fields: `interaction` (`kind` + `summary`); target `state: "focus"`;
  target `outset`; and `conditions.osThemeSimulation: "css-only"`, an explicit opt-in for the
  CSS-only dark-OS simulation. The viewer now distinguishes loading from a missing target, refuses
  to mark clipped targets, re-resolves after real focus events and keeps an annotation outline
  outside the site's focus ring.
- `viewer.test.mjs` adds fixture cases for the focus state, marker outset, simulated-OS condition
  and loading state. The README and `ANNOTATION-REVIEW.md` describe the new fields, steps and
  screenshots.

Run locally after the changes: `tools/compare/build.sh`, `node tools/compare/test.mjs`,
`node tools/compare/annotations.test.mjs`, `node tools/compare/viewer.test.mjs` and
`python3 tools/compare/validate.py _site` (after copying `pages-index.html` to `_site/index.html`).
They passed on 2026-12-28 with Chromium 159 and the rebuilt snapshots. Manual VoiceOver/NVDA,
Firefox/WebKit, forced-colours simulation of the site frames and real browser zoom were still
not run. The rest of this file is the original Phase 2 plan and its background.

## Issue 49 follow-up (branch `lab/issue-49-finding-inventory`)

Phase 2 merged in #48. The post-deployment review then opened
[issue #49](https://github.com/mgifford/FOSDEM-website/issues/49) for finding discovery and
navigation. The follow-up adds:

- a comparison-wide finding navigator in `index.html`, with **This view** (default) and **All
  recorded findings for this comparison** scopes, derived review/target/marker counts, page and
  condition details, one Inspect action per record, cross-page Previous/Next, and grouped-target
  Previous target/Next target controls;
- `theme=light|dark` and `scope=all` deep-link parameters. A requested finding is preserved when the
  stored site theme differs from its recorded condition; the detail explains the condition and
  offers an explicit switch and a shareable URL instead of silently choosing another finding;
- separate resolved-target, in-view and marker-rectangle counts. `targetStateText` now says, for
  example, `8 targets; 4 in view, 4 offscreen; 5 marker rectangles`, and recalculates after scroll;
- `inventory.test.mjs`: manifest-only count assertions (all 13; Home 3/3, FAQ 6/4, Practical 1/2;
  15 total), real-viewer page/theme navigation, the stored-theme deep-link regression, grouped
  target counts and independent Before/After scroll positions;
- a `lab` object in `variants.json` (`commit`, `short`, `built`) and a **Lab build** provenance
  line, shown separately from the Before/After SHAs. The Pages workflow runs the inventory test.
- `openIssue` also waits for both frames before locating when Locate is used during a first load
  or frame navigation. This was a follow-up after the merged follow-up: a click while the frame
  was still loading used to resolve to nothing and appear inert.
- The Locate control is now hidden when no scroll is possible, with a nearby message (already in
  view, hidden until focused, missing, ambiguous, invalid, etc.). If the button was activated it
  retains focus while the message is read, then is hidden when focus leaves.

Run all checks after building: `node tools/compare/test.mjs`, `node tools/compare/annotations.test.mjs`,
`node tools/compare/inventory.test.mjs`, `node tools/compare/viewer.test.mjs`, then
`python3 tools/compare/validate.py _site`. Browser Back/Forward across hash links and the manual
screen-reader/browser matrix remain manual verification notes; see `ANNOTATION-REVIEW.md`.

## Status

- **Issue:** [FOSDEM-website#46](https://github.com/mgifford/FOSDEM-website/issues/46) is still
  open; the comment on it records the Phase 1 rollout and says Phase 2 remains.
- **Phase 1 shipped:** PR [#47](https://github.com/mgifford/FOSDEM-website/pull/47) merged into
  `main` as `c6dd1ad`. The feature branch was deleted.
- **Live:** <https://mgifford.github.io/FOSDEM-website/compare/#variant=contrast-links&page=>.
  The Pages workflow built, tested, deployed and validated this after the merge.
- **Covered in Phase 1:** 10 reviewed findings for `contrast-links` (and the matching `all` findings):
  footer licence text/CC BY link, news-list links, FAQ contents links, dark-themed hero date and
  logo suffix, dark current top-navigation links (including the older About nav item), and
  dark in-text links on Calendar, About, Practical and Support.
- **Covered in Phase 2:** `focus-visible`, `skipto`, `link-states`, `light-choice`, and the union
  of the four merged changes in `all` (see the implementation note above).
- **Still unverified:** real screen-reader output, non-Chromium engines, forced-colours /
  reduced-motion emulation of the site frames, and real browser zoom beyond the 320px reflow check.

The durable review pack and limitations are in
[`ANNOTATION-REVIEW.md`](ANNOTATION-REVIEW.md). The schema and authoring rules are in
[`README.md`](README.md). This handoff adds the state and the lessons that are not in either.

## First 10 minutes in the new session

```sh
git switch main
git pull --ff-only
sed -n '1,240p' AGENTS.md
sed -n '1,240p' tools/compare/HANDOFF.md
sed -n '1,260p' tools/compare/ANNOTATION-REVIEW.md
sed -n '50,190p' tools/compare/README.md
```

Then read issue #46 and the current `variants.json` / `annotations.json`. Check whether upstream has
moved:

```sh
git fetch upstream main
git log --oneline HEAD..upstream/main
scripts/check-upstream-prs.py
```

Follow the normal sync flow from `AGENTS.md` (`scripts/start-work.sh --sync-only` for main) before
starting a new change branch. A Phase 2 branch is a **lab** branch from the synced `main`; do not
base an upstream fix branch on `main`.

## Build and test on a clean checkout

```sh
npm ci --prefix tools/compare
npx --prefix tools/compare playwright install chromium
tools/compare/build.sh                 # needs network + Hugo 0.167 extended; writes _site/compare
node tools/compare/test.mjs            # existing checks must still fail on Before / pass After
node tools/compare/viewer.test.mjs     # 80 assertions on the real viewer with fixtures
cp tools/compare/pages-index.html _site/index.html
python3 tools/compare/validate.py _site
node tools/compare/serve.mjs           # http://127.0.0.1:8093/
```

Local environment notes from the rollout (not needed in CI):

- The sandbox could not write Go's default cache; `GOCACHE=/tmp/fosdem-go-build` made the legacy
  `light-choice` builds succeed.
- The Playwright browser download could not create `~/Library/Caches/ms-playwright/__dirlock`.
  The Node test scripts accept `CHROMIUM_PATH`; for example
  `CHROMIUM_PATH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'`.
- `build.sh` replaces `_site/compare` wholesale. The Pages workflow runs the landing-page copy
  before `validate.py`; locally `validate.py` fails with `missing _site/index.html` if you skip it.
- `all` is built by merging its refs into upstream, so its after SHA is a new merge commit on every
  build. Read it from `variants.json`; never hardcode a previous `all` SHA.

## How the feature is put together

```
checks.mjs (detection)  ->  test.mjs adds snapshot SHA  ->  _site/compare/results.json
annotations.json (curated evidence)  -------------------->  viewer (index.html) reads both
```

- `tools/compare/checks.mjs`: `contrast-links` now returns `findings` in addition to
  `pass`/`summary`/`details`. Each finding keeps axe's `target` as an array selector chain, rule
  metadata / WCAG tags, impact, failure message, `observed` data (fg/bg/ratio/font), page, OS scheme,
  effective site theme, viewport, engine version. `incomplete` is a status, not a violation.
  `axeFindings()` is the translation point for new scanner shapes.
- `tools/compare/test.mjs`: adds each side's snapshot SHA and the top-level engine list. It also
  accepts `CHROMIUM_PATH` locally.
- `tools/compare/annotations.json`: 10 reviewed entries. A finding has a stable `id`, `variants`
  (or `checks`), `pages`, `conditions.siteTheme`, `classification`, `priority`, `title`,
  `description`, `source` (kind/check/rule/status), `rule.wcag`, optional `references`,
  `beforeTarget`/`beforeTargets`, `afterTarget`/`afterTargets`, `steps`, `expectedAfter`.
  Target kinds: `element` (must be exactly one), `elements` (group), `region`, `missing`.
- `tools/compare/index.html`: one inline-script, dependency-free viewer. Important functions:
  - `evidenceFor(a, side)` matches `results.json` by check, rule, page and theme, then narrows to
    the nodes the annotation targets resolve to by comparing resolved DOM nodes, not selector text.
    It also reports `stale` when `result.snapshot` differs from the variant SHA.
  - `resolveTargets(side, targets)` uses same-origin `contentDocument`, `querySelectorAll` and
    returns `unavailable` / `invalid` / `missing` / `ambiguous` / `ok` / `none`.
  - `drawIssueMarkers` / `drawMarkers` use `getClientRects()` for wrapped text, convert to
    parent-relative coordinates and draw into a pointer-events-none, aria-hidden layer.
  - `refreshIssues` filters by variant, page and effective site theme; `applyIssuesVisibility`
    owns toggling/cleanup. `load()` and the iframe `load` handlers re-resolve.
  - Deep link: `#variant=…&page=…&issues=1&issue=<id>`. Old links/aliases are unchanged.
  - The viewer reads `data-theme` for the effective theme. `conditionMismatch` handles
    `siteTheme` and `osTheme`; only `siteTheme` is used by the pilot.
- `tools/compare/validate.py`: validates the manifest structure (ids, variants, targets,
  classification, references) plus build completeness. It does **not** resolve selectors.
- `tools/compare/build.sh`: copies `index.html` and `annotations.json` into the output.
- `.github/workflows/pages.yml`: runs build, `test.mjs`, `viewer.test.mjs`, landing-page copy,
  validator, then deploy.
- `tools/compare/ANNOTATION-REVIEW.md`: screenshots, manual walk-through, examples, Sa11y
  evaluation, Drupal reuse notes, limitations.

### Why the design is shaped this way

- The annotation model is independent of how a finding is discovered (`source.kind` axe/manual,
  later adapters). An annotation can exist without an axe match, and a manual-region finding is
  tested in `viewer.test.mjs`.
- We did **not** use Sa11y. Its annotations are inserted into the page under test (DOM, tab order,
  layout), while the lab needs an inert layer in the parent. Read the Sa11y evaluation in
  `ANNOTATION-REVIEW.md` before reconsidering.
- We do not auto-perform interactions. For behavioural findings the correct annotation may be a
  region plus an instruction to use real keyboard input.

## Phase 2: what to build

### A. Close the verification gap first

There is currently no CI check that production annotations still resolve against the built
snapshots. `viewer.test.mjs` uses fixtures; `test.mjs` only runs checks, not annotations. Add a small
real-snapshot annotation test (probably after `test.mjs`, before upload) that reads
`variants.json`, `annotations.json` and each built `before/<sha>` + `after/<slug>`, resolves every
applicable target in a real Chromium page, and fails on unexpected missing/ambiguous/invalid or
wrong condition coverage. This protects future upstream syncs and Phase 2 work.

### B. Add findings for the remaining variants

Use the same manifest and viewer. Do not change the upstream fix branches. Do not invent a node
that is not present. Start with a branch such as `lab/issue-46-phase2` from synced `main`.

| Variant | Before target idea | After target / instruction | Watch out |
| --- | --- | --- | --- |
| `focus-visible` | Representative focusable controls in the header and FAQ; use real Tab presses. | Same controls; instruct the reviewer to Tab in each frame | Marker must not cover or imitate the real focus outline. The issue asks for real focus-stop evidence, not autofocus or fake focus. Consider a region target or offset outlines. |
| `skipto` | Header/navigation region, not a missing skip-link node (or `kind: "missing"` for the expected absence). | The skip link only appears after Tab; Enter moves focus to main. | `clip-path: inset(50%)` hides it while its element box may still have a rect. Do not point at a hidden element as if it were visible. A state-aware hidden state or region/instruction is needed. |
| `link-states` | Footer and in-text links. | Hover/visited state requires interaction; explain that browsers hide `:visited` from scripts. | The existing check reads declared CSS, not rendered visited colour. Classify as **enhancement** where appropriate, not a WCAG violation. The check has no structured findings yet; annotations may be manual/declared-CSS evidence. |
| `light-choice` | The page/background region in the historical layout, with the required `OS dark + Light chosen` condition. | Same region; describe actual light background. | This variant has its own historical pages and start page. The lab's “Simulate dark-mode OS” is CSS-only and site scripts read the real setting; check how `data-theme` affects `conditionMismatch` before relying on it. Distinguish actual vs simulated. |
| `all` | Union of the four changes' findings. | Same findings, validated on the merged snapshot. | No duplicate markers; same IDs/provenance; conditions and page filters must match merged content. At the time of handoff `all` only has contrast annotations. |

Design changes probably needed while doing Phase 2:

- Consider an optional structured `interaction` / `state` field so prerequisites no longer live only
  in `steps` prose. The current viewer does not know what state is required; it only shows text.
- Decide how to represent hidden/state-dependent targets; `getClientRects` can still return a
  clipped skip link. A “requires Tab/Enter” state must not look like a confirmed visible target.
- Keep enhancement, needs-review, violation and untested-condition wording distinct.
- Update the review packet/screenshots and the README "Add a finding" section with behavioural
  examples.
- Add regression coverage for real Tab/Enter/keyboard and for the new state/region cases, plus
  real-snapshot annotation resolution. Keep the existing checks passing.

### C. Manual validation after Phase 2

- VoiceOver at least (macOS, Safari/Chrome) or NVDA; verify buttons, names, heading hierarchy,
  reading of the detail, and that selection does not cause confusing announcements.
- Firefox and WebKit, real zoom (200/400%), Windows High Contrast / forced colours, reduced motion.
- Check the deployed `/FOSDEM-website/compare/` URL and deep links after merge.

### D. After this pilot is reviewed in use

The Drupal Core Lab follows up in
[drupal-core-lab#203](https://github.com/mgifford/drupal-core-lab/issues/203). Stage A there is
portability assessment, not implementation. Read
[`ANNOTATION-REVIEW.md`](ANNOTATION-REVIEW.md) for the reuse boundary: the data/state vocabulary,
viewer chrome and renderer can transfer; same-origin `contentDocument`/`getClientRects` must be
replaced by bounded explicit-origin locator/geometry messages, reusing that Lab's existing finding
store and sync transport. No wildcard messaging, no shared package, no adapter yet.

## Lessons learned

1. **Evidence is per node, not per page.** An early annotation evidence line showed all seven
   `color-contrast` nodes on Home when only the two footer targets belonged to the finding. The
   viewer now narrows matches by resolving annotation selectors to DOM nodes and intersecting with
   axe's recorded target chain. Do not summarise page-wide counts as per-issue evidence.
2. **Keep discovery, evidence and visualization separate.** Detection stays in axe/checks; annotated
   evidence is curated JSON; rendering lives in the parent viewer. This is what makes a manual
   finding and a future engine adapter possible without changing the renderer.
3. **Never inject into the frame.** Sa11y-style source annotations are appropriate for content
   authors, but would modify the page under test and its accessibility tree. Use a parent layer,
   `pointer-events: none`, `aria-hidden`, `getClientRects` for wrapped text, and compute from real
   element geometry. Verify no frame DOM/tab order/focus indicator change.
4. **Fixtures must look like the real pages.** The first fixture had short variant labels/pages, so
   the 320 px suite passed while the real viewer still overflowed horizontally due to the `<select>`
   width. We fixed the CSS and made the fixture labels/pages realistically long. Test the real build
   too.
5. **Loading is an evidence state.** Live smoke testing saw a brief “target not found” before both
   frames finished loading. The code currently resolves as documents become available but does not
   yet distinguish loading from a confirmed miss in the issue state. Fix this while adding Phase 2
   state handling. Tests that wait only on the list can race the frame load.
6. **Conditions are part of the finding.** Recorded axe data is for 1280×800, fresh profile,
   Chromium 159, axe 4.11.4. An annotation disappears from the active list when its site theme does
   not match, and the current width is shown as unretested. Never imply that a 1280 px run was
   re-executed at another width or theme.
7. **After does not mean fixed.** The After marker is a neutral “Compare” location. “No matching
   violation recorded” is evidence from a particular check/snapshot/condition, not proof that a
   specific element is fixed, and never a WCAG conformance claim.
8. **Snapshots expire when the build moves.** `test.mjs` attaches snapshot SHAs; the viewer reports
   stale evidence if they differ. Rebuild and rerun tests after an upstream sync. `all` gets a new
   merge-commit SHA on every build, so read it from `variants.json`.
9. **Upstream sync can break the `all` merge independently of `main`.** Merging upstream `f92a032`
   into `main` only required keeping both CSS additions in `assets/css/050-components.css`. The
   `all` variant still failed because the lab-only `demo/contrast-links` and
   `demo/native-skip-link` branches conflicted. We fast-forwarded those two branches to include
   upstream (map tooltip uses `--c-accent-text`; keep the schedule CSS and skip-link CSS) and pushed
   them. The open forge/GitHub PR branches were left untouched. Do not silently reset/drop the
   variant; resolve or report the sync.
10. **Environment/cache gotchas waste time.** Use `GOCACHE` and `CHROMIUM_PATH` as above. Build
    with the pinned Hugo 0.167.0 extended. `build.sh` replaces `_site/compare`; remember the landing
    page copy before validation. `npm ci` is required before `test.mjs`/viewer tests.
11. **Test timing: use DOM/readyState waits, not `networkidle`.** Hash-only navigation in the viewer
    and same-document changes can make `waitForLoadState('networkidle')` hang. The fixture tests wait
    for the intro text, list counts, specific marker counts and frame `readyState`.
12. **A narrow screenshot can hide structure.** The screenshot tool showed the list but not the
    frames on a 1250px-high viewport; capture a clipped full-page region (panel + panes) so both the
    control and the highlighted iframes are visible. The committed screenshots are 1280 px wide.
13. **Small accessibility details need explicit tests.** We added assertions for named checkbox
    buttons, numbered Before badges, neutral “Compare” After badges, reused accessible names,
    focus staying on Previous/Next and DOM/tab-order unchanged. Do not rely only on screenshot
    inspection.
14. **Validation does not equal conformance.** `validate.py` checks structure/completeness;
    `test.mjs` checks narrow mechanical properties; `viewer.test.mjs` checks viewer behaviour.
    None is a human-accessibility or WCAG conformance verdict. Say what was not run.

## Open housekeeping queue

- Close the many superseded “upstream conflicts with main” issues (#26–#45 at the time of the
  rollout) after confirming current `main` contains the upstream commit and the build is green.
  They were produced by repeated scheduled-sync failures; some predate `f92a032`.
- Update `TODO.md` to mark the annotation pilot landed and add the Phase 2/real-snapshot verification
  work. Several older TODO bullets are now partially covered by the viewer (for example forced
  colours for viewer chrome).
- Add a short pointer to this handoff from `AGENTS.md` or `TODO.md` for the next session.
- The PR review pack and screenshots still say "PR #47" / current snapshot SHAs; refresh only if
  Phase 2 changes them.
- Manual AT review has not been recorded by a human; do not mark it verified from automated checks.

## Do not

- Do not edit or force-push the upstream fix branches on the forge/GitHub; do not push to
  `git.fosdem.org`.
- Do not base a `2027/*` change branch on `main`; lab work branches from synced `main`, upstream
  fixes branch from `upstream/main` via `scripts/start-work.sh`.
- Do not weaken checks, remove rules or hide failures to make the viewer pass.
- Do not inject overlays into the iframes, change their DOM/styles, focus them, intercept clicks or
  trigger site interactions.
- Do not add Sa11y or another runtime dependency, a shared npm package, a Drupal adapter or
  wildcard `postMessage` before the pilot/Stage A review.
- Do not treat a missing highlight or an After marker as proof of accessibility or of a fix.

## Links

- Issue #46: <https://github.com/mgifford/FOSDEM-website/issues/46>
- PR #47: <https://github.com/mgifford/FOSDEM-website/pull/47>
- Live comparison: <https://mgifford.github.io/FOSDEM-website/compare/#variant=contrast-links&page=>
- Drupal Core Lab follow-up: <https://github.com/mgifford/drupal-core-lab/issues/203>
- Sa11y: <https://sa11y.netlify.app/developers/custom-checks/>,
  <https://github.com/ryersondmp/sa11y>
