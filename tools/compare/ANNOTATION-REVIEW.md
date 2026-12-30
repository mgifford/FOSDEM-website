# Accessibility annotation pilot: review pack

This is the review packet for the accessibility annotation layer in the comparison lab for
[issue #46](https://github.com/mgifford/FOSDEM-website/issues/46). It helps a reviewer answer
**“where do I look to understand what this change improves?”** across the reviewed changes.
Phase 1, the colour-contrast pilot, shipped in
[PR #47](https://github.com/mgifford/FOSDEM-website/pull/47). Phase 2 adds reviewed findings for
`focus-visible`, `skipto`, `link-states`, `light-choice` and the union in `all`, plus a test that
resolves every target against the real built snapshots. The comparison is live at
<https://mgifford.github.io/FOSDEM-website/compare/#variant=contrast-links&page=>; pages rebuild
from `main`, so Phase 2 is visible there only after this branch merges.

It is an inspection and education layer over recorded evidence. It is not a scanner, a remediation
overlay or a conformance audit. The local build below is still the way to check a change to it; the
Pages site rebuilds from `main`.

The post-Phase 2 follow-up from
[issue #49](https://github.com/mgifford/FOSDEM-website/issues/49) adds the comparison-wide finding
navigator described below. Its production baseline was checked on 2026-12-29: [Pages run
110](https://github.com/mgifford/FOSDEM-website/actions/runs/52458328996) for merge `20c83c9`
completed successfully, and the live `all` comparison was Before `f92a032` / After `5271acb` with
results generated 2026-12-29. From this branch, `build.sh` also writes `variants.json.lab`
(`commit`, `short`, `built`), shown as **Lab build** in the footer separately from the Before/After
snapshot SHAs. The production URL is
<https://mgifford.github.io/FOSDEM-website/compare/>.

## Try it locally

```sh
npm ci --prefix tools/compare
npx --prefix tools/compare playwright install chromium
tools/compare/build.sh
node tools/compare/test.mjs
node tools/compare/annotations.test.mjs
node tools/compare/viewer.test.mjs
node tools/compare/serve.mjs
```

Open <http://127.0.0.1:8093/#variant=contrast-links&page=>. If the pinned Chromium cannot be downloaded,
set `CHROMIUM_PATH` to a local Chrome or Chromium executable for the Node test scripts.

### What to look for, step by step

1. **Off first.** Load the link above. Confirm **Show accessibility issues** is unchecked and the two
   frames look the same as the normal comparison. No outlines, panel or extra controls are visible.
2. **Turn it on with the keyboard.** Tab to **Show accessibility issues**, press Space. The panel
   appears between the controls and the frames; the checkbox state reads **On**. The visible focus ring
   stays on the checkbox.
3. **Light Home.** The panel should show one finding, **Footer licence text and CC BY 4.0 link**. Press
   **Locate selected issue** (or focus it and press Enter). The Before frame scrolls to the footer: the
   licence paragraph and CC BY 4.0 link get numbered dashed outlines (the paragraph and link share
   number 1). The After footer gets dotted **Compare** outlines. Focus stays on the button.
4. **Previous/Next.** Focus **Next issue** or **Previous issue** and press Enter. The selection changes
   in the list and detail; the status line says which issue was located; keyboard focus stays on the
   Previous/Next button. There is no focusable overlay and no tab stop is added to either frame.
5. **Dark Home.** Press **Dark** in Site theme. The only active Home finding becomes **Home page date line
   and logo suffix**. Its two targets are outlined in Before; the two matching After targets are marked
   **Compare**. The light finding is listed under “Recorded for other conditions — not highlighted in
   this view” rather than silently disappearing.
6. **Dark News, Practical or Support (and About in the older `contrast-links` snapshot).** Choose News
   with Dark. **Current top-navigation link in dark theme** is added when that page has a current
   top-navigation item. On a page without one, no marker is invented. The About entry is limited to
   `contrast-links` because the newer `all` snapshot no longer has About in that top navigation.
7. **Dark Calendar.** Choose Calendar with Dark. **Calendar in-text link relies on colour** points to
   “the news feed” paragraph link. The detail names `link-in-text-block` and WCAG 1.4.1; the After
   marker is neutral, not a claim that this specific element was re-tested. About, Practical and
   Support have the same kind of in-text-link finding in dark mode (Practical excludes the standalone
   transportation link, which axe does not flag because its paragraph has no surrounding text).
8. **Light News and FAQ.** On News, a second finding **News list link colour** groups the news-list links
   under one finding (all matching links are outlined with the same number). On FAQ, **FAQ contents
   links** groups the four contents links. The footer finding is also present in the light theme.
9. **Page, variant, width and theme changes.** Change the page or variant: stale outlines disappear.
   Choose Phone or Tablet, or resize the window to 320 CSS pixels: markers follow element rectangles and
   the detail states that this width has not been re-tested. The panel and controls reflow without
   horizontal scrolling.
10. **Off, then normal use.** Turn the checkbox off with Space. Every outline and the panel disappear;
    links in both frames still receive normal clicks; scrolling still works. The URL loses
    `issues=1`/`issue=…`, while the old `#variant=…&page=…` links still work.
11. **Preferences.** Turn on forced colours in the browser/DevTools (or Windows High Contrast) and
    reduce motion. Viewer chrome, focus rings and the dashed/dotted marker outlines remain visible;
    the viewer has no animation to disable. The site frames themselves are not forced-colour
    emulated by this lab.
12. **Status and evidence.** Check the detail text for: source and verification status, the WCAG
    criterion link, recorded conditions/browser/viewport, current view, measured colour values, the
    snapshot SHAs, the “not a conformance claim” wording, and the stale-width warning. On the
    current built comparison the expected `contrast-links` snapshots are before `e4c121c` / after
    `6038343`; `all` before `f92a032` — read its after SHA from `variants.json`, because the
    `all` build creates a new merge commit each time.

The fixture suite covers the failure paths that are hard to produce by hand: missing, ambiguous and
invalid selectors, offscreen targets, unavailable or stale `results.json`, legacy count-only results,
manual and region findings, repeated elements, iframe navigation/reload, sync scroll on/off, narrow
viewport, forced colours, reduced motion, focus-only targets revealed by real Tab presses, marker
outset and the CSS-only dark-OS condition.

### Phase 2: try the behavioural findings

13. **Focus-visible (Dark, Home or FAQ).** Choose **Visible keyboard focus**, then **Dark**. Focus a
    frame and press Tab until the first top-navigation link has focus (in FAQ, use
    `.topnav li:first-child a`; the FAQ question remains reachable later in the tab order). The
    numbered outline sits 8px outside the focused control, so it does not cover the real ring.
    Before has a thin browser default ring; After has a 3px ring, yellow in dark and blue in light.
    Try the first FAQ question summary too, and press Enter to expand it. The annotation meta reads
    **needs keyboard interaction**.
14. **Skip link (skipto).** Choose **Skip to main content** and Home. Tab in Before: focus goes
    straight into the header navigation (the marker is on the header region). Tab in After: the
    first stop is the Skip to main content link. It is clipped with `clip-path: inset(50%)` until
    focused, so there is no marker while it is hidden; focus it with a real Tab press and the After
    marker appears. Press Enter and focus is on main; press Tab again and the header is not visited.
    When focus leaves, the marker and the focused state disappear.
15. **Hover and visited (link-states).** Choose **Link hover and visited colours** and FAQ.
    **Hover** the CC BY 4.0 link in the footer: Before does not change; After changes colour and
    underlines by 2px. The annotation is **Enhancement — not a violation**, and its interaction
    says the visited colour cannot be read back by script; follow an in-text link and return to see
    it in the frame's own history. The automated check reads the declared visited token instead.
16. **Light choice under a simulated dark OS.** Choose **Light choice overrides a dark OS** and tick
    **Simulate a dark-mode OS (CSS only)** (or use an actual dark OS). With Light chosen, Before
    stays dark and After is light. The finding only becomes active when the condition is met; it is
    listed as not tested otherwise. **Current view** names the actual OS preference and says the
    CSS-only simulation rewrites the media query while page scripts still see the real setting.
    The historical variant's pages use its old layout. Current upstream main, shown in the third
    results column, already has the same fix.
17. **Union in `all`.** Choose **Everything together** and Home or FAQ. It carries the contrast
    findings plus the focus-visible, skip-link and link-states annotations, with the same stable
    ids and no duplicate markers. `all` merges the four change branches (contrast, focus, skipto and
    link-states); the historical `light-choice` variant is not part of that merge because upstream
    main already contains its fix.

### Issue 49: comparison-wide finding navigator

18. **All recorded findings.** Turn on **Show accessibility issues**, choose **Everything together**
    and Home, choose **Dark**, then choose the **All recorded findings for this comparison** radio.
    The summary derives `13 reviewed annotation records` for `all` and `3 applicable in This view
    (Home, dark site theme)`. The catalogue lists all 13 records with page scope, condition,
    classification, review/source and any interaction requirement; records on other pages or
    conditions say why they are not highlighted. The manifest is representative, not an exhaustive
    audit. See [the Home dark inventory](screenshots/issues-inventory-home-dark.png).
19. **Selection crosses page and theme.** From that All recorded findings list, select **Practical
    page in-text links rely on colour**: it opens Practical and keeps Dark. Next select **Footer
    licence text and CC BY 4.0 link**: the site theme changes to Light without leaving Practical.
    Next select the FAQ **Hover and visited feedback on text links**: it opens FAQ and the detail
    calls it an **Enhancement — not a violation**. Selection, page, theme, scope and issue are in
    the URL. Selecting from the inventory is a user-initiated page/site-theme change; it never
    changes the OS setting or simulates focus, hover or history. A finding that needs a dark-OS
    condition says so and offers the separate CSS-only simulation button instead of switching it
    silently.
20. **Target counts are not finding counts.** On Practical in Dark select **Practical page in-text
    links rely on colour** and press **Locate selected issue** at a 1280×1000 browser viewport.
    The detail shows one annotation record whose target is **8 targets; 4 in view, 4 offscreen; 5
    marker rectangles**. That is eight distinct HTML elements in one annotation; the 5 rectangles
    are because one wrapped link has two line boxes. The numbers change with viewport and scroll
    position: the viewer recalculates `in view` and `offscreen` without changing the resolved
    count. **Previous target / Next target** steps through the group without creating eight
    findings. See [the Practical group screenshot](screenshots/issues-inventory-practical-group.png).
21. **A requested finding in the “wrong” theme is not replaced.** Set Site theme to **Light**, then
    open a deep link such as
    `#variant=all&page=practical/&issues=1&issue=link-distinction-practical` (without a theme
    parameter). The requested dark-theme finding stays selected; the detail says it is not
    highlighted in this view and names the required site theme. A **Shareable link** includes
    `theme=dark`, and the explicit button switches the recorded site theme and locates it. The
    viewer never changes the OS setting. `theme=light|dark` and `scope=all` are optional shareable
    parameters; all old links and aliases still work.
22. **Keyboard behaviour is unchanged.** On Home Light select **No skip link before the header
    navigation**, then press Tab in the After frame: the skip link is clipped until focused and
    only then gets its After marker; Enter moves focus to `main`, and the marker disappears when
    focus leaves. This is the same real-keyboard state as Phase 2, now reachable from the full
    inventory. See [the focused skip-link screenshot](screenshots/issues-inventory-skip-link-focused.png).
23. **Locate during loading.** Open a comparison and press **Locate selected issue** while the
    frame still says **the frame has not finished loading**. The status line says it is waiting;
    when both frames have loaded, the locate continues and scrolls to the target. Previously this
    click resolved against a loading document and appeared to do nothing. The fixture regression
    holds the Before response behind a gate, clicks Locate, releases the gate, and asserts the
    `Located` status.
24. **No silent Locate.** With a target already in view, the Locate button is not offered; the
    message beside the controls says **The selected target is already in view.** Scroll the frame
    so the target is offscreen and the button reappears. After a successful Locate it remains on
    the focused control while the message changes, then disappears when Tab leaves it. For a
    missing, ambiguous, invalid or focus-clipped target the message begins **Cannot scroll to the
    selected target** and names the reason; it does not leave an inert button behind.

The count assertions for this follow-up are derived from the manifest in
`inventory.test.mjs`: for `all`, Home is 3 findings in both themes, FAQ is 6 Light / 4 Dark and
Practical is 1 Light / 2 Dark, with 13 distinct records in `all` and 15 in total. The test also
drives the six combinations through the real viewer, selects the Practical group and asserts that
8 resolved elements produce 4 in view, 4 offscreen and 5 marker rectangles at 1280×1000, then
recalculates after scrolling. A browser Back/Forward check is not automated: frame navigation
adds joint session-history entries, so the hashchange path is tested instead.

## Screenshots

These were captured from the local built comparison (Chromium 159, 1280 px wide). The first six are
from the colour-contrast pilot; the last four were captured after the Phase 2 annotations and
viewer changes. Each image includes the issue panel and the relevant part of the frames; the whole
page length above the “What differs” section is shown.

| State | Image |
| --- | --- |
| Off — Light Home, default | [issues-off.png](screenshots/issues-off.png) |
| On — Light Home footer, after Locate | [issues-on-light-footer.png](screenshots/issues-on-light-footer.png) |
| On — Dark Home date line and logo suffix | [issues-on-dark-home.png](screenshots/issues-on-dark-home.png) |
| On — Dark News current top-navigation link | [issues-on-dark-active-nav.png](screenshots/issues-on-dark-active-nav.png) |
| On — Dark Calendar in-text link distinction | [issues-on-dark-calendar-link.png](screenshots/issues-on-dark-calendar-link.png) |
| On — Light News grouped news-list links | [issues-on-light-news-links.png](screenshots/issues-on-light-news-links.png) |
| On — Dark Home focus ring after a real Tab press (focus-visible) | [issues-on-dark-focus-visible.png](screenshots/issues-on-dark-focus-visible.png) |
| On — Skip link revealed by Tab in After (skipto) | [issues-on-skip-link-focused.png](screenshots/issues-on-skip-link-focused.png) |
| On — Light chosen with a simulated dark OS (light-choice) | [issues-on-light-choice-dark-os.png](screenshots/issues-on-light-choice-dark-os.png) |
| On — FAQ footer link hover in After (link-states) | [issues-on-link-states-hover.png](screenshots/issues-on-link-states-hover.png) |
| On — All recorded findings for Everything together, Home dark | [issues-inventory-home-dark.png](screenshots/issues-inventory-home-dark.png) |
| On — Practical dark in-text group after Locate | [issues-inventory-practical-group.png](screenshots/issues-inventory-practical-group.png) |
| On — FAQ light link-states finding from the inventory | [issues-inventory-faq-light.png](screenshots/issues-inventory-faq-light.png) |
| On — After skip link revealed by a real Tab press | [issues-inventory-skip-link-focused.png](screenshots/issues-inventory-skip-link-focused.png) |

The Phase 1 enabled screenshots show the numeric Before markers, the neutral **Compare** After
markers, the selected finding list entry, and the explanatory detail. The disabled screenshot shows
the same viewer with no annotation UI present. The Phase 2 screenshots show the keyboard
interaction blocks, the focus ring with its marker kept outside it, the skip link only after a real
Tab press, the light-choice condition with its simulation note and the FAQ hover state in After.
They were captured from the local rebuilt comparison at 1280px, Chromium 159. The four inventory
images were captured at a 1280×1000 viewport after the issue 49 navigator work; they show the
13-record all comparison, the Practical `8 targets; 4 in view, 4 offscreen; 5 marker rectangles`
detail, the FAQ Light enhancement, and the focused After skip link.

## Structured finding examples

### An axe finding, as stored in `results.json`

This is a real node from the `contrast-links` before result (lightly wrapped for this page; full records
are in `_site/compare/results.json` after a build):

```json
{
  "id": "axe:color-contrast:light:/:violation:4",
  "source": "automated",
  "status": "violation",
  "engine": { "name": "axe-core", "version": "4.11.4" },
  "rule": {
    "id": "color-contrast",
    "helpUrl": "https://dequeuniversity.com/rules/axe/4.11/color-contrast?application=playwright",
    "wcagTags": ["wcag143"]
  },
  "impact": "serious",
  "page": "/",
  "theme": "light",
  "siteTheme": "light",
  "viewport": { "width": 1280, "height": 800 },
  "target": [".license:nth-child(2)"],
  "html": "<p class=\"license\">Content licensed <a href=\"https://creativecommons.org/licenses/by/4.0/deed.en\">CC BY 4.0</a>, … </p>",
  "message": "Element has insufficient color contrast of 4 (foreground color: #7f7f7f, background color: #ffffff, font size: 9.0pt (12px), font weight: normal). Expected contrast ratio of 4.5:1",
  "observed": {
    "fgColor": "#7f7f7f", "bgColor": "#ffffff", "contrastRatio": 4,
    "fontSize": "9.0pt (12px)", "fontWeight": "normal", "expectedContrastRatio": "4.5:1"
  }
}
```

`target` keeps axe's selector chain as an array (a frame/shadow chain can itself contain arrays). It is
never joined into a string. `incomplete` results use the same shape with `status: "incomplete"` and are
reported separately, not counted as violations. `details` still holds the human-readable summary lines
for compatibility.

### A manual annotation

Manual annotations use the same manifest shape without needing a scanner result. This one is the
manual-region fixture used by `viewer.test.mjs`; it is not added to the production manifest because it
has no corresponding FOSDEM finding:

```json
{
  "id": "manual-region",
  "variants": ["contrast-links"],
  "pages": [""],
  "conditions": { "siteTheme": "light" },
  "classification": "manual",
  "priority": 10,
  "title": "Manual region observation",
  "description": "A manual finding that is independent of axe.",
  "source": { "kind": "manual", "status": "reviewed" },
  "rule": { "wcag": ["1.3.1"] },
  "references": [
    { "label": "WAI-ARIA Authoring Practices", "url": "https://www.w3.org/WAI/ARIA/apg/" }
  ],
  "beforeTarget": { "kind": "region", "selector": ".region", "label": "Region target" },
  "afterTarget": { "kind": "region", "selector": ".region", "label": "Region target" },
  "steps": ["Look at the element."],
  "expectedAfter": "The fixture improves."
}
```

The viewer labels it **Manual observation**, renders its supporting link, and does not demand an axe
match. The other supported states are **Automated violation** (axe evidence),
**Reviewed violation** (curated manual evidence, not an axe match), **Needs review — not a
violation** (an incomplete engine result or a potential issue that must not be called a violation),
**Enhancement — not a violation** (not a WCAG failure), and **not tested in this view** when the
recorded theme/condition does not match the current view. A `missing` target kind records an
expected absence, such as a skip link that should not exist in Before.

### A state-dependent skip-link finding

The Phase 2 manifest uses the same shape for a target that only exists visually while focused:

```json
{
  "id": "skip-link-reveal",
  "variants": ["skipto", "all"],
  "pages": ["", "faq/"],
  "classification": "violation",
  "source": { "kind": "manual", "check": "skipto", "status": "reviewed" },
  "rule": { "wcag": ["2.4.1"] },
  "interaction": {
    "kind": "keyboard",
    "summary": "Press Tab in each frame. In After the Skip to main content link is revealed; Enter moves focus to main."
  },
  "beforeTargets": [
    { "kind": "region", "selector": ".site-header", "label": "Header navigation" },
    { "kind": "missing", "selector": "a.skip-link", "label": "No skip link exists in Before" }
  ],
  "afterTargets": [
    { "kind": "element", "selector": "a.skip-link", "state": "focus", "outset": 6 }
  ]
}
```

The Before target records both the header region (where the missing link would be) and the expected
absence. After's target exists in the DOM all the time but is clipped by
`clip-path: inset(50%)` until `:focus`. `getClientRects()` ignores clip-path, so the viewer checks
the computed clip, reports **hidden until it receives keyboard focus**, and draws no marker. It
never calls `.focus()`: the marker appears only after a real Tab press, and disappears after focus
leaves. The `interaction` object is structured, so the prerequisite is not only prose in `steps`.

### A focus-visible finding with an outset

The focus-visible annotations use `interaction.kind: "keyboard"` with a `summary` asking for real
Tab presses. Their target adds `"outset": 8`, which expands the annotation box on all sides. The
site's After focus ring is 3px at a 2px offset, so the numbered dashed outline sits outside it
rather than covering or imitating it. The viewer also reports `state: "focus"` targets as hidden
until focused and listens for real `focusin`/`focusout` events; it does not autofocus anything.

### Conditions and the CSS-only dark-OS simulation

`conditions.siteTheme` compares with the effective site theme and `conditions.osTheme` with the
actual OS preference. The historical `light-choice` finding adds
`"osThemeSimulation": "css-only"` to opt in to the **Simulate a dark-mode OS** checkbox. That
checkbox rewrites `prefers-color-scheme` media rules only; page scripts still read the real OS
setting. Because the light-choice bug is entirely in that media query, the simulation is enough to
reproduce it. Other findings are not satisfied by the simulation. **Recorded conditions** labels
the distinction and **Current view** always shows the actual OS value alongside the simulation
state. `annotations.test.mjs` checks both the emulated actual-dark-OS case and that a page really
applies the site theme named by the finding.

## Relationship to Sa11y

Sa11y is a content-author QA tool: it runs over one rendered page, injects annotation buttons and
tooltips next to content, reports page-level issues in a panel, and has an event-based custom-check API
that accepts external findings (including an axe integration). Its custom finding shape is an element
pointer plus content, type, inline/position and an optional dismissal key.

We evaluated it and did not add it. Its annotation model is tied to content authors editing one page,
and its annotations are inserted into the page being tested. In a Before/After lab that would change
the frame DOM and accessibility tree, can affect tab order/layout/measured contrast, and conflicts with
the rule that the tested pages stay untouched. It would also add a runtime dependency and a second
scanner UI for a task that is about displaying known findings, not discovering more. Its useful ideas
informed the design instead: locate by element rather than coordinates, keep the explanation next to
the finding, and provide Previous/Next navigation. The lab's renderer uses a parent-owned overlay and
its own small, dependency-free finding vocabulary. See
[Sa11y custom checks](https://sa11y.netlify.app/developers/custom-checks/).

## What could be reused in Drupal Core Lab

The part worth reusing is the separation of **finding data → target resolution → visual presentation**,
not the same-origin DOM calls:

- The annotation fields (`id`, variant/page, conditions, source and status, classification, before/after
  target kinds, steps, expected outcome, references) and the display-state vocabulary are
  source-independent. Drupal's existing `lab-a11y-finding/1` records should remain authoritative; an
  adapter should map their existing fields into this vocabulary rather than creating another finding
  store.
- The viewer chrome and interaction model—opt-in checkbox, accessible list, Previous/Next/Locate,
  textual detail, explicit missing/ambiguous/untested/stale states and an inert parent overlay—can be
  reused. The fixture tests describe the expected keyboard and cleanup behaviour.
- `resolveTargets`/`drawIssueMarkers` in `index.html` are separate from the annotation data and detail
  panel. FOSDEM's versions call same-origin `contentDocument`, `querySelectorAll` and `getClientRects`.
  Drupal Core Lab's distinct origins cannot use those calls. An adapter would instead ask its existing
  explicit-origin sync script for a bounded, read-only locator/geometry response, validate origin,
  source window, side, variant and request ID, then feed rectangles to the same rendering primitives.
  No wildcard messaging, arbitrary selector evaluation, shared npm package or cross-origin DOM access
  is proposed here.
- Drupal also needs more than FOSDEM: re-resolve after AJAX, dialogs and preference changes; use the
  Lab's recorded states/checkpoints rather than assuming a static page; keep unrelated findings
  distinguishable. The current viewer is not that adapter and no other repository was changed.
- The issue 49 finding navigator is a projection of the existing FOSDEM manifest: two scopes, derived
  counts, cross-page/theme selection, explicit conditions and occurrence controls. Drupal Core Lab
  should derive its own inventory from its authoritative records; the FOSDEM annotation IDs,
  conditions and counts are not a shared schema or canonical fingerprint. The navigation and
  presentation vocabulary can transfer, but its same-origin target geometry and count semantics must
  be rebuilt on the Lab's bounded locator transport and recorded checkpoints. No shared package or
  cross-repository implementation is proposed.

## Unresolved limitations and unverified conditions

- No real screen-reader session (VoiceOver, NVDA or JAWS) has been run. The text interface has
  accessible names, labels and a live status region tested in Chromium; actual AT announcements
  have not been verified with assistive technology.
- Automated runs are Chromium only, at 1280×800 for the recorded axe evidence. The viewer checks a
  320 CSS px viewport, forced colours and reduced motion for its own chrome, but it does not emulate
  forced colours or reduced motion inside the FOSDEM frames and has not been tested in Firefox/Safari
  or at browser zoom beyond the narrow viewport.
- Annotations are representative, not an exhaustive inventory. New upstream findings such as the
  Privacy Policy link and the new `hero-stats` links are intentionally not in the default pilot view;
  the `all` comparison also contains axe findings without an annotation. A missing highlight is not a
  clean bill of health.
- The After marker is a neutral comparison location. “No matching violation recorded” is evidence from
  the saved axe run at that snapshot and condition, not proof that the specific element was retested or
  fixed.
- The recorded conditions are a fresh profile at 1280×800 in Chromium 159 with axe-core 4.11.4. Any
  other width, browser, theme or assistive technology is outside that evidence; the viewer shows a
  warning when the width differs.
- Phase 2 adds reviewed manual-evidence findings for focus, the skip link, hover/visited and the
  explicit Light choice. They are practised in the fixture suite and resolved against the real
  snapshots by `annotations.test.mjs`; they are still not a human screen-reader or keyboard
  attestation. No VoiceOver/NVDA session has been run.
- The CSS-only dark-OS simulation is not an operating-system setting. The real-dark-OS path and
  the annotated themes are exercised under Chromium emulation in the annotation test, but not on a
  Windows High Contrast desktop or a real browser zoom above the 320px reflow check.
- Browser Back/Forward across the hash links was not exhaustively automated: the iframes add
  joint session-history entries, so an automated `goBack()` test can step through frame history
  rather than top-level states. The shared `hashchange` path is exercised by the viewer fixture.
  The issue 49 screenshots and counts are from Chromium 159 at 1280×1000 (a 624px Half frame);
  other sizes change the in-view/offscreen split even though the resolved count stays eight.
- No Sa11y or other third-party annotation library or shared package is included.
- These screenshots came from the local built comparison before merge; the same viewer is now
  deployed on Pages and the main workflow has rebuilt and validated it.
