# Before/after comparison of the 2027 site

Builds the upstream FOSDEM site and one "after" per proposed change, then serves them side by side in
iframes. Navigation, scrolling and the theme toggle stay in step, so you can click through the real
site and see exactly what a change does. Under each pair is a diff of the **built** output.

- Live: `https://<user>.github.io/<repo>/compare/` (built by `.github/workflows/pages.yml`)
- Each change is listed on that page and has a stable link:
  `.../compare/#variant=focus-visible&page=`. Older `pr03-focus-visible` style links still work
  (`aliases` in `variants.json`).

## How a comparison is built

- Every change is a branch (`2027/NN-name`) made **from `FOSDEM/website` main**, so it contains only
  the change. Its "before" is the commit it forked from (`git merge-base <branch> upstream/main`),
  so the diff is that change and nothing else, even after upstream moves on.
- The `all` entry has `"merge": [...]`: upstream's tip with those branches merged in. If they stop
  fitting together, the build fails, which is the signal to rebase one.
- All trees use the same Pretalx data, fetched once with `scripts/fetch-pretalx.py`. Its hash and
  fetch time are shown in the page footer and in `variants.json`.
- Each tree is built a second time with a neutral base URL; only those builds are diffed, so base
  URLs cannot appear as differences. Pages link to a fingerprinted stylesheet, so a CSS change
  touches every page's `<link>`.
- **Nothing is dropped silently.** A branch that is missing, does not merge or does not build fails
  the run, and `validate.py` re-checks the output before Pages publishes it.

## Run it locally

Needs `git`, `hugo` (extended), `python3` and network access to `git.fosdem.org` and
`pretalx.fosdem.org`. Node is only needed to serve.

```sh
tools/compare/build.sh                 # writes _site/compare
python3 tools/compare/validate.py      # checks it is complete
node tools/compare/serve.mjs           # http://127.0.0.1:8093/, caching off
```

`NO_FETCH=1` skips fetching upstream; `UPSTREAM_REF` and `EVENT` override the upstream ref and the
Pretalx slug (default `fosdem-2027`). For a hosted copy set `PUBLIC_BASE` to the URL prefix (no
trailing slash).

## Pull requests on the FOSDEM forge

A variant can point at a pull request on `git.fosdem.org` with `"forgePr": N` instead of a branch. The
build fetches `refs/pull/N/head` and tests that exact commit against its own fork point, so it shows the
pull request as submitted. If that commit is from before upstream's restructure (2026-10-26) it is built
with the old recipe (`go run . testdata/schedule.json`, then `hugo.landing.yaml`), which is why such a
variant has its own `startPage` and `pages`. `pr` and `githubPr` link the forge pull request and its GitHub
mirror in the viewer. `"alsoOnCurrentUpstream": true` runs the checks on current upstream main as well and
shows it as a third column, which is how a pull request that upstream has already absorbed is shown.

## Automated checks

Every change lists `checks` in `variants.json`; the check code is in `checks.mjs`. `test.mjs` runs
each one in Chromium against that change's before and after and records `_site/compare/results.json`,
which the viewer shows under the steps. A check **must fail on upstream** (otherwise it cannot see the
problem) **and pass after the change**; anything else, or an error, fails the run and blocks publishing.

```sh
npm ci --prefix tools/compare && npx --prefix tools/compare playwright install chromium
node tools/compare/test.mjs                       # serves _site/compare itself
BASE_URL=https://user.github.io/repo/compare/ node tools/compare/test.mjs   # test a deployment
ONLY=skipto node tools/compare/test.mjs
```

These are narrow mechanical checks (axe `color-contrast` and `link-in-text-block`, real Tab key presses and
computed focus outlines, hover styles, native skip-link behaviour). They are not a WCAG conformance test.
Browsers hide `:visited` from scripts, so the visited-colour check reads the declared colour instead of
the rendered one.

`contrast-links` also keeps the per-node evidence it used to count a result: `before.findings` and
`after.findings` in `results.json`. Each record has the raw axe selector chain (`target`, not a joined
string), rule id and WCAG tags, impact, the failure message, measured values such as contrast ratio and
foreground/background colour, page path, OS colour scheme, effective site theme, viewport and axe
version. `incomplete` axe results are stored with `status: "incomplete"` and are never counted as
violations. Each side also records the snapshot SHA it describes, the engine version and a review count.
`pass`, `summary` and `details` are unchanged, so older results and other checks keep working.

## Show accessibility issues

The viewer has an opt-in **Show accessibility issues** checkbox above the frames. It is off by default.
When on, it reads `tools/compare/annotations.json` (copied to `annotations.json` by the build) and the
recorded findings in `results.json`, then:

- shows a comparison-wide finding navigator with two explicit scopes: **This view** (the default,
  showing records for the current page and site theme) and **All recorded findings for this
  comparison** (every reviewed record for the selected change, including other pages, themes and
  interaction states);
- derives its summary from the manifest: distinct reviewed annotation records for this comparison,
  records applicable in This view, and for a target the separate counts of resolved target elements,
  elements in view/offscreen, and marker rectangles drawn. These are never added to axe failure or
  incomplete counts;
- gives each finding a title, page scope, recorded theme/OS condition, classification, source and
  interaction requirement. Activating **Inspect** from All recorded findings opens the recorded page
  and applies its recorded site theme when needed. Previous and Next traverse the selected scope
  across pages and conditions; This view keeps its local traversal;
- draws numbered, non-interactive outlines in the parent page over visible targets in Before, and a
  neutral dotted "Compare" outline for the matching After target of the selected finding;
- explains the issue, its source, WCAG criterion, recorded conditions, current view, expected
  improvement and matching recorded evidence; and
- offers separate Previous target / Next target controls for a group, for example the eight
  Practical in-text links in one annotation record; and
- keeps a deep link: `#variant=contrast-links&page=&issues=1&issue=contrast-footer-license`. A
  shared link can add `theme=light|dark` (the site's explicit theme, not the OS setting) and
  `scope=all` for the full inventory: `#variant=all&page=practical/&theme=dark&issues=1&scope=all&issue=link-distinction-practical`.
  All old `#variant=…&page=…` links and aliases still work; the extra parameters are optional.
  If a requested finding needs a different recorded condition, its selection is preserved and the
  detail says what is missing, offers a link with the condition, and an explicit button switches the
  recorded page/site theme. It never silently substitutes another annotation. Activating Locate
  while either frame is still loading waits for both frames, then scrolls to the target instead of
  doing nothing. The Locate button is shown only when it can move a frame.
- If the selected target is already in view, clipped until focus, missing, ambiguous, invalid or
  otherwise unavailable, the message beside the controls says why there is no Locate action (for
  example **Cannot scroll to the selected target: the After target is hidden until it receives
  keyboard focus**). The hidden button control returns when scrolling makes the target offscreen
  again. After a successful Locate the focus stays on the button while the message is read; it is
  removed from the tab order once focus leaves.

The overlays live in a `pointer-events: none; aria-hidden="true"` layer owned by the viewer. They do not
change the tested site's DOM, tab order, focus indicator or layout. Turning the toggle off removes the
markers and the annotation-specific scroll, resize, theme and media listeners.

Annotations cover the Phase 1 colour-contrast findings and the Phase 2 findings for
`focus-visible`, `skipto`, `link-states`, `light-choice` and their union in `all`. The catalogue is
comparison-wide for the reviewed manifest, but the manifest is representative and not an exhaustive
audit: a missing recorded finding is not evidence that the page is fine. This is recorded evidence,
not a scanner and not a conformance audit.
The viewer distinguishes no annotations, wrong conditions (the finding is listed as not tested), a
missing selector, an ambiguous selector, an invalid selector, an offscreen target, a clipped or
focus-only target, a frame that is still loading, unavailable results, stale results and legacy
count-only results. It shows the tested viewport/browser/theme separately from the current frame
width and theme, and says when the current width has not been tested.

### Behavioural findings and state

Some findings only make sense after a reviewer acts on the frame. The viewer never performs that
action: it shows the instruction and reacts to the real state that follows.

- `interaction` is an optional object: `{ "kind": "keyboard" | "pointer" | "history" | "preference",
  "summary": "…" }`. The summary is rendered as an interaction instruction in the detail. Keyboard
  focus is not mirrored between the frames, so say which frame to test.
- A target can add `"state": "focus"`. That means the target is clipped until it receives keyboard
  focus, as with the After skip link (`clip-path: inset(50%)` until `:focus`). The viewer reports it
  as hidden until focused and draws no marker; a `focusin` listener re-resolves after a real Tab
  press, so the marker appears only while the link is focused and disappears again after focus leaves.
  Do not use this state to fake focus; tests use real Tab presses.
- A target can add `"outset": 8` to expand its marker box by that many pixels. The `focus-visible`
  findings use this so their numbered annotation outline sits outside the site's 3px focus ring and
  does not cover or imitate the real indicator.
- `conditions.osTheme: "dark"` normally compares against the real OS preference. Adding
  `"osThemeSimulation": "css-only"` opts a finding into also matching the **Simulate a dark-mode
  OS** checkbox. That checkbox rewrites the `prefers-color-scheme` CSS only; page scripts still read
  the real setting, and the viewer says so in **Current view**. Only the historical `light-choice`
  finding opts in, because its bug is entirely inside that CSS media query. Other findings are not
  satisfied by the simulation.
- **Recorded conditions** labels actual and simulated values separately. A finding for a different
  site theme or OS condition is listed under “not highlighted in this view”, never silently hidden.
- A missing target is only reported after the frame has loaded. While a frame is unfinished its
  targets say **the frame has not finished loading; the target has not been checked yet**.

`tools/compare/annotations.test.mjs` resolves every target against each variant's real built
`before/<sha>` and `after/<slug>` pages in Chromium, in the condition it was reviewed for. It fails
on an invalid, missing, ambiguous or clipped default target, on a wrong viewport/theme condition,
when a `state: "focus"` target is not revealed by real Tab presses, and when an automated check has
no annotation in that variant. Run it after `test.mjs`.

`tools/compare/inventory.test.mjs` is independent of target resolution for its count assertions. It
derives the reviewed baseline from the manifest (`all` = 13 records; Home 3/3, FAQ 6/4, Practical
1/2 across light/dark), then drives the real built viewer: six page/theme combinations, the
all-recorded inventory, cross-page and cross-theme selection, the stored-theme deep-link regression,
the eight-target Practical group and its changing in-view count after scrolling. The build records
the lab commit in `variants.json`; the footer shows it separately from the Before/After snapshot SHAs.

See [ANNOTATION-REVIEW.md](ANNOTATION-REVIEW.md) for screenshots, the manual review walk-through,
structured axe and manual examples, the Sa11y evaluation, Drupal Core Lab reuse notes and the
unverified conditions.

### Add a finding

Add an entry to `annotations.json` (schema version 1):

```json
{
  "id": "contrast-footer-license",
  "variants": ["contrast-links", "all"],
  "pages": ["*"],
  "conditions": { "siteTheme": "light" },
  "classification": "violation",
  "priority": 10,
  "title": "Footer licence text and CC BY 4.0 link",
  "description": "What is wrong and where, in plain language.",
  "source": { "kind": "axe", "check": "contrast-links", "rule": "color-contrast", "status": "reviewed" },
  "rule": { "wcag": ["1.4.3"] },
  "beforeTargets": [
    { "kind": "element", "selector": "footer .license:first-of-type", "label": "Licence paragraph" },
    { "kind": "element", "selector": "footer .license a", "label": "CC BY 4.0 link" }
  ],
  "afterTargets": [{ "kind": "element", "selector": "footer .license a", "label": "CC BY 4.0 link" }],
  "steps": ["Choose Light and inspect the footer."],
  "expectedAfter": "The link meets the contrast threshold and axe records no violation."
}
```

- `id` is stable and appears in deep links; `variants` (or `checks`) and `pages` select where it is
  relevant. `pages` accepts `"*"`, `""` for Home and paths such as `"news/"`. `conditions.siteTheme`
  must match the effective site theme; a non-matching finding is listed as not tested, not hidden.
- A target is an element, a `region`, a list of `elements` (used for a group such as every news-list
  link) or `missing`. An `element`/`region` selector must match exactly one node; multiple matches are
  reported as ambiguous and nothing is highlighted. Missing, invalid and ambiguous targets are all
  explicit states.
- `beforeTarget`/`afterTarget` (one) and `beforeTargets`/`afterTargets` (one or more) are both
  accepted. Give different selectors on either side if the fix changed the DOM.
- A target can add `"state": "focus"` (clipped until focused; only for a single `element` or
  `region`) and `"outset": 8` (pixels added around the marker rectangle). Add a top-level
  `interaction: { "kind": "keyboard", "summary": "Press Tab in each frame…" }` so the prerequisite is
  structured, not only prose in `steps`.
- A finding whose cause is only a CSS media query can record
  `"conditions": { "siteTheme": "light", "osTheme": "dark", "osThemeSimulation": "css-only" }`.
  Anything less explicit must not match the CSS-only OS simulation.
- `source.kind` can be `axe`, `manual` or another adapter name. `classification` is `violation`,
  `needs-review`, `enhancement` or `manual`; `manual` is shown as a manual observation and needs no
  scanner result. A manual-evidence finding with classification `violation` is labelled **Reviewed
  violation**, distinct from an **Automated violation** and from **Enhancement — not a violation** or
  **Needs review — not a violation**. `source.status` is displayed with the source. Never map an
  incomplete axe result to `violation`.
- Optional `references` are `{ "label": "…", "url": "https://…" }` links to supporting evidence. `steps`
  carries any interaction prerequisite; the viewer does not perform the interaction for the reviewer.
- Add steps a person can follow and a measurable expected result. Do not copy contrast ratios from
  variant prose: the viewer shows the measured values from the matching evidence.

Verify every selector against both built themes and both sides before marking it reviewed. Run the
comparison build and automated checks, then the viewer fixtures:

```sh
node tools/compare/test.mjs
node tools/compare/annotations.test.mjs
node tools/compare/inventory.test.mjs
node tools/compare/viewer.test.mjs
```

`viewer.test.mjs` builds a tiny fixture comparison around the real `index.html`; it does not need a
full site build. It covers the keyboard toggle, Previous/Next/Locate, page/variant/theme filtering,
iframe navigation and reload, sync scroll on/off, offscreen/missing/ambiguous/invalid targets,
multiple matches, manual and region annotations, unavailable/stale/legacy evidence, old deep links,
focus-only targets revealed and hidden by real Tab presses, the marker outset, the CSS-only OS
simulation condition, an unfinished frame's loading state, the This view / All recorded findings
scopes, cross-page/theme selection, the requested-finding deep link, grouped occurrence controls,
independent Before/After scrolling, the Locate availability message and its focus-preserving
hiding rules, a hash-navigation reload, narrow viewports, forced colours, reduced motion, and
cleaning up when the toggle is switched off.
Locally, set `CHROMIUM_PATH=/path/to/chrome` if the pinned Playwright Chromium cannot be downloaded.

### Adapt another scanner

Keep `pass`, `summary` and `details`, and add `findings` to the check's before/after result in
`checks.mjs` (or add a new check). A finding is an ordinary object: `source: "automated"`, `status`
(`"violation"` or `"incomplete"`), `engine: { name, version }`, `rule` with `id`/`helpUrl`/`tags`,
`impact`, `page` (leading slash), `theme`, `siteTheme`, `viewport`, `target` as the scanner's selector
chain array, `html`, `message`, and `observed`. `test.mjs` adds the snapshot SHA to each side. The
viewer matches evidence by `source.check`, `source.rule`, page and theme, then narrows it to the nodes
the annotation targets resolve to; selectors do not have to be spelled the same way. A manual entry is
independent of this shape.

## Add a change

```sh
scripts/start-work.sh my-change        # merges upstream into main, branches 2027/my-change from upstream
```

Commit the change on that branch, then add an entry to `variants.json` (`slug`, `ref`, `label`,
`description`, `problem`, `steps` (how to replicate by hand), `expectedBefore`, `expectedAfter`,
`checks`, optionally `pr` with the pull request URL, and add it to the `all` merge list). Write a check
in `checks.mjs` if none of the existing ones fits.
Push the branch: CI resolves refs as `origin/<ref>`.

## Keeping up with upstream

`scripts/start-work.sh` fetches `https://git.fosdem.org/FOSDEM/website` as `upstream` and merges it
into `main` before every new change. `.github/workflows/sync-upstream.yml` does the same daily and
opens a pull request (or an issue if the merge conflicts).

## Limits

- Frames are same-origin, because everything is served from one host, so the theme setting
  (`localStorage`) is shared by both sides and all previews.
- *Simulate a dark-mode OS* rewrites the `prefers-color-scheme: dark` media query in both frames. It
  is CSS only; the pages' scripts still read your real setting. It does not change your OS.
- Mirrored scroll and navigation are not keyboard testing: press Tab in each frame yourself.
- It compares built HTML/CSS/JS. It is not a conformance claim and does not replace testing with a
  keyboard and assistive technology.
- The old Playwright/axe/Guidepup suite from the 2026 fork is not ported to this site yet.
- Each side can be opened without the frame with the "Open in a new window" links, which follow the
  page you are on. The dark-OS simulation applies only inside the frames.
- The viewer chrome and markers respond to forced colours and reduced motion, but the underlying site
  frames are not emulated with forced colours, reduced motion or contrast preferences yet (see
  `TODO.md`).

## Hugo version compatibility

The comparison workflow pins Hugo to 0.167.0 (extended).
Use the same version for local builds.

Hugo 0.171.0 removes support for deprecated features
used by historical FOSDEM snapshots, including
cascade._target and .Site.Data.

Do not upgrade Hugo without verifying that every
historical baseline and comparison still builds.
