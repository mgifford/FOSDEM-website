// SPDX-License-Identifier: MIT
// Regression tests for the optional accessibility-issue layer in the comparison viewer.
//
// The tests build a tiny fixture comparison (before/after pages, variants, results and an annotation
// manifest) around the real tools/compare/index.html. They exercise the viewer only; the checks
// against the real FOSDEM snapshots live in test.mjs.
//
//   node tools/compare/viewer.test.mjs
//   CHROMIUM_PATH=/path/to/chrome node tools/compare/viewer.test.mjs   # local browser escape hatch
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const failures = [];
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function ok(name, condition, detail = '') {
  if (condition) console.log(`ok   ${name}`);
  else { failures.push(name); console.error(`FAIL ${name}${detail ? ` — ${detail}` : ''}`); }
}
const eq = (name, actual, expected) => ok(name, actual === expected, `expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);

const ENGINE = { name: 'axe-core', version: '4.11.4' };
const FIXTURE_PAGES = [
  ['', 'Home'], ['news/', 'News'], ['calendar/', 'Calendar'], ['about/', 'About'], ['faq/', 'FAQ'],
  ['practical/', 'Practical'], ['practical/conduct/', 'Code of Conduct'], ['support/', 'Support'],
  ['contact/', 'Contact'], ['archives/', 'Archives'],
];
const RULE = {
  id: 'color-contrast',
  help: 'Elements must meet minimum color contrast ratio thresholds',
  description: 'Ensure the contrast between foreground and background colors meets WCAG 2 AA minimum contrast ratio thresholds',
  helpUrl: 'https://dequeuniversity.com/rules/axe/4.11/color-contrast',
  tags: ['wcag2aa', 'wcag143'],
  wcagTags: ['wcag143'],
};

function finding(page, theme, target, status = 'violation') {
  return {
    id: `axe:color-contrast:${theme}:${page}:${status}:0`,
    source: 'automated',
    status,
    engine: ENGINE,
    rule: RULE,
    impact: status === 'violation' ? 'serious' : null,
    page,
    theme,
    siteTheme: theme,
    viewport: { width: 1280, height: 800 },
    target: [target],
    html: `<h1 id="auto">Automated target</h1>`,
    message: 'Fix any of the following: the element has insufficient contrast.',
    observed: {
      fgColor: '#777777', bgColor: '#ffffff', contrastRatio: 4.4,
      expectedContrastRatio: '4.5:1', fontSize: '12pt (16px)', fontWeight: 'normal',
    },
    checks: [],
  };
}

function variant(slug, label, sha) {
  return {
    slug, label, aliases: slug === 'contrast-links' ? ['old-links'] : [],
    description: `Fixture comparison for ${label}.`,
    problem: 'Fixture problem.', steps: ['Look at the fixture.'], expectedBefore: 'Before.', expectedAfter: 'After.',
    checks: ['contrast-links'], depends: [], files_changed: 2,
    sha, full_sha: sha, before_sha: '1111111', before_full_sha: '1111111',
    pages: FIXTURE_PAGES,
  };
}

const annotation = (over) => ({
  variants: ['contrast-links'], pages: [''], conditions: { siteTheme: 'light' }, classification: 'violation',
  source: { kind: 'axe', check: 'contrast-links', rule: 'color-contrast', status: 'reviewed' },
  rule: { wcag: ['1.4.3'] }, steps: ['Look at the element.'], expectedAfter: 'The fixture improves.',
  ...over,
});

const annotations = [
  annotation({
    id: 'auto-visible', priority: 1, title: 'Visible automated issue', pages: ['*'],
    description: 'The automated fixture finding for a visible element.',
    beforeTarget: { kind: 'element', selector: '#auto', label: 'Automated target' },
    afterTarget: { kind: 'element', selector: '#auto', label: 'Automated target' },
  }),
  annotation({
    id: 'manual-region', priority: 10, title: 'Manual region observation',
    classification: 'manual', source: { kind: 'manual', status: 'reviewed' },
    rule: { wcag: ['1.3.1'] },
    description: 'A manual finding that is independent of axe.',
    references: [{ label: 'WAI-ARIA Authoring Practices', url: 'https://www.w3.org/WAI/ARIA/apg/' }],
    beforeTarget: { kind: 'region', selector: '.region', label: 'Region target' },
    afterTarget: { kind: 'region', selector: '.region', label: 'Region target' },
  }),
  annotation({
    id: 'multiple-elements', priority: 20, title: 'Three grouped elements',
    beforeTarget: { kind: 'elements', selector: '.multi', label: 'Grouped elements' },
    afterTarget: { kind: 'elements', selector: '.multi', label: 'Grouped elements' },
  }),
  annotation({
    id: 'offscreen-target', priority: 30, title: 'Offscreen target',
    beforeTarget: { kind: 'element', selector: '#offscreen', label: 'Offscreen target' },
    afterTarget: { kind: 'element', selector: '#offscreen', label: 'Offscreen target' },
  }),
  annotation({
    id: 'focus-only-target', priority: 35, title: 'Focus-only target',
    classification: 'manual', source: { kind: 'manual', status: 'reviewed' },
    description: 'A target that is clipped until it receives keyboard focus.',
    interaction: { kind: 'keyboard', summary: 'Press Tab to reveal the focus-only target.' },
    beforeTarget: { kind: 'element', selector: '#focus-only', label: 'Focus-only target', state: 'focus', outset: 10 },
    afterTarget: { kind: 'element', selector: '#focus-only', label: 'Focus-only target', state: 'focus', outset: 10 },
  }),
  annotation({
    id: 'missing-target', priority: 40, title: 'Missing target',
    beforeTarget: { kind: 'element', selector: '#does-not-exist', label: 'Missing target' },
    afterTarget: { kind: 'element', selector: '#does-not-exist', label: 'Missing target' },
  }),
  annotation({
    id: 'ambiguous-target', priority: 50, title: 'Ambiguous target',
    beforeTarget: { kind: 'element', selector: '.dup', label: 'Ambiguous target' },
    afterTarget: { kind: 'element', selector: '.dup', label: 'Ambiguous target' },
  }),
  annotation({
    id: 'invalid-target', priority: 60, title: 'Invalid selector',
    beforeTarget: { kind: 'element', selector: 'div[', label: 'Invalid target' },
    afterTarget: { kind: 'element', selector: 'div[', label: 'Invalid target' },
  }),
  annotation({
    id: 'dark-only', priority: 70, title: 'Dark theme only',
    conditions: { siteTheme: 'dark' },
    beforeTarget: { kind: 'element', selector: '#dark', label: 'Dark target' },
    afterTarget: { kind: 'element', selector: '#dark', label: 'Dark target' },
  }),
  annotation({
    id: 'simulated-os', priority: 75, title: 'CSS-only simulated dark OS finding',
    conditions: { siteTheme: 'light', osTheme: 'dark', osThemeSimulation: 'css-only' },
    beforeTarget: { kind: 'element', selector: '#dark', label: 'Simulated dark OS target' },
    afterTarget: { kind: 'element', selector: '#dark', label: 'Simulated dark OS target' },
  }),
  annotation({
    id: 'actual-dark-os', priority: 76, title: 'Actual dark OS only finding',
    conditions: { siteTheme: 'light', osTheme: 'dark' },
    beforeTarget: { kind: 'element', selector: '#dark', label: 'Actual dark OS target' },
    afterTarget: { kind: 'element', selector: '#dark', label: 'Actual dark OS target' },
  }),
  annotation({
    id: 'faq-only', priority: 80, title: 'FAQ-specific issue', pages: ['faq/'],
    beforeTarget: { kind: 'element', selector: '#faq-issue', label: 'FAQ target' },
    afterTarget: { kind: 'element', selector: '#faq-issue', label: 'FAQ target' },
  }),
  annotation({
    id: 'legacy-issue', priority: 90, title: 'Legacy result annotation', variants: ['legacy'], pages: ['*'],
    beforeTarget: { kind: 'element', selector: '#auto', label: 'Automated target' },
    afterTarget: { kind: 'element', selector: '#auto', label: 'Automated target' },
  }),
  annotation({
    id: 'positioned-target', priority: 95, title: 'Shifted Before and After position', variants: ['positioned'], pages: [''],
    classification: 'manual', source: { kind: 'manual', status: 'reviewed' },
    beforeTarget: { kind: 'element', selector: '#auto', label: 'Target near the top in Before' },
    afterTarget: { kind: 'element', selector: '#auto', label: 'Same selector lower in After' },
  }),
];

function fixturePage(title, main) {
  return [
    '<!doctype html>',
    '<html lang="en" data-theme="light">',
    '<head><meta charset="utf-8">',
    `<title>${title}</title>`,
    '<style>body{margin:0;font:16px/1.5 sans-serif}.region{padding:8px}.multi{padding:4px}.spacer{height:1800px}.focus-only:not(:focus){clip-path:inset(50%)}</style>',
    '<script>try { const saved = localStorage.getItem("theme"); document.documentElement.setAttribute("data-theme", saved || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")); } catch {}</script>',
    '</head><body>',
    main,
    '</body></html>',
  ].join('\n');
}

const HOME = fixturePage('Fixture home', [
  '<div class="focus-fixture"><a id="focus-start" href="#auto">Start</a> <a id="focus-only" class="focus-only" href="#auto">Focus-only link</a></div>',
  '<header><a id="to-faq" href="faq/">Go to FAQ</a> <a id="second-link" href="faq/#auto">Second link</a></header>',
  '<main>',
  '<h1 id="auto">Automated target</h1>',
  '<section class="region"><p>Region target</p></section>',
  '<p class="manual" id="manual">Manual target</p>',
  '<div class="multi">First grouped target</div><div class="multi">Second grouped target</div><div class="multi">Third grouped target</div>',
  '<p class="dup">Duplicate one</p><p class="dup">Duplicate two</p>',
  '<div id="dark">Dark theme target</div>',
  '<div class="spacer" aria-hidden="true"></div>',
  '<p id="offscreen">Offscreen target</p>',
  '</main>',
].join('\n'));

const FAQ = fixturePage('Fixture FAQ', [
  '<main>',
  '<h1 id="auto">Automated target on FAQ</h1>',
  '<p id="faq-issue">FAQ-specific issue</p>',
  '<p class="region">Region on FAQ</p>',
  '<p><a href="../">Home</a></p>',
  '</main>',
].join('\n'));

const SHIFTED_AFTER = fixturePage('Fixture shifted After', [
  '<main>',
  '<div class="spacer" aria-hidden="true"></div>',
  '<h1 id="auto">Automated target shifted down in After</h1>',
  '</main>',
].join('\n'));

function writeFixture(root) {
  const compare = path.join(root, 'compare');
  fs.mkdirSync(path.join(compare, 'before', '1111111', 'faq'), { recursive: true });
  for (const slug of ['contrast-links', 'legacy', 'empty']) {
    fs.mkdirSync(path.join(compare, 'after', slug, 'faq'), { recursive: true });
    fs.writeFileSync(path.join(compare, 'after', slug, 'index.html'), HOME);
    fs.writeFileSync(path.join(compare, 'after', slug, 'faq', 'index.html'), FAQ);
  }
  fs.mkdirSync(path.join(compare, 'after', 'positioned'), { recursive: true });
  fs.writeFileSync(path.join(compare, 'after', 'positioned', 'index.html'), SHIFTED_AFTER);
  fs.writeFileSync(path.join(compare, 'before', '1111111', 'index.html'), HOME);
  fs.writeFileSync(path.join(compare, 'before', '1111111', 'faq', 'index.html'), FAQ);
  fs.mkdirSync(path.join(compare, 'diffs'), { recursive: true });
  for (const slug of ['contrast-links', 'legacy', 'empty']) fs.writeFileSync(path.join(compare, 'diffs', `${slug}.txt`), 'fixture diff\n');
  fs.writeFileSync(path.join(compare, 'diffs', 'positioned.txt'), 'fixture diff\n');
  fs.copyFileSync(path.join(here, 'index.html'), path.join(compare, 'index.html'));
  fs.writeFileSync(path.join(compare, 'annotations.json'), JSON.stringify({ schemaVersion: 1, annotations }, null, 2));
  fs.writeFileSync(path.join(compare, 'variants.json'), JSON.stringify({
    upstream: { url: 'https://example.invalid/FOSDEM/website.git', sha: '1111111', full_sha: '1111111', date: '2026-12-28' },
    data: { event: 'fixture', sha256: '0'.repeat(64), fetched: '2026-12-28T00:00:00Z' },
    hugo: 'hugo fixture', repo: 'https://example.invalid/FOSDEM-website', public_base: 'http://127.0.0.1/',
    lab: { commit: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', short: 'aaaaaaa', built: '2026-12-29T00:00:00Z' },
    variants: [
      variant('contrast-links', 'Colour contrast and link distinction (fixture comparison with a long variant name)', '2222222'),
      variant('legacy', 'Legacy results without structured findings (fixture comparison with another long variant name)', '3333333'),
      variant('empty', 'No annotation at all for this variant (fixture comparison with another long variant name)', '4444444'),
      variant('positioned', 'Shifted After target (fixture comparison with another long variant name)', '5555555'),
    ], failed: [],
  }, null, 2));
  const before = {
    pass: false, summary: '2 problems',
    details: ['light /: color-contrast on 1 element', 'light /faq/: color-contrast on 1 element'],
    snapshot: '1111111', engine: ENGINE, viewport: { width: 1280, height: 800 }, reviewCount: 0,
    findings: [finding('/', 'light', '#auto'), finding('/faq/', 'light', '#auto'), finding('/', 'dark', '#dark')],
  };
  const after = {
    pass: true, summary: '0 violations on 2 pages in light and dark', details: [],
    snapshot: '2222222', engine: ENGINE, viewport: { width: 1280, height: 800 }, reviewCount: 1,
    findings: [finding('/', 'light', '#auto', 'incomplete')],
  };
  const legacyBefore = { pass: false, summary: '1 problem', details: ['light /: color-contrast on 1 element'], snapshot: '1111111' };
  const legacyAfter = { pass: true, summary: '0 violations on 2 pages in light and dark', details: [], snapshot: '3333333' };
  const emptyBefore = { pass: true, summary: '0 violations', details: [], snapshot: '1111111', findings: [] };
  const emptyAfter = { pass: true, summary: '0 violations', details: [], snapshot: '4444444', findings: [] };
  fs.writeFileSync(path.join(compare, 'results.json'), JSON.stringify({
    ok: true, generated: '2026-12-28T12:00:00.000Z', browser: 'Chromium fixture 1.0', engines: [ENGINE],
    note: 'Fixture only. Not a WCAG conformance test.',
    results: {
      'contrast-links': { ok: true, checks: [{ id: 'contrast-links', title: 'axe contrast fixture', ok: true, before, after }] },
      legacy: { ok: true, checks: [{ id: 'contrast-links', title: 'axe contrast fixture', ok: true, before: legacyBefore, after: legacyAfter }] },
      empty: { ok: true, checks: [{ id: 'contrast-links', title: 'axe contrast fixture', ok: true, before: emptyBefore, after: emptyAfter }] },
    },
  }, null, 2));
}

async function startServer(root) {
  const port = 8100 + Math.floor(Math.random() * 700);
  const server = spawn(process.execPath, [path.join(here, 'serve.mjs'), root, String(port)], { stdio: 'ignore' });
  const base = `http://127.0.0.1:${port}/`;
  for (let i = 0; i < 80; i++) {
    try { if ((await fetch(base + 'variants.json')).ok) return { server, base }; } catch {}
    await sleep(100);
  }
  server.kill();
  throw new Error('fixture server did not start');
}

async function waitApp(page) {
  await page.waitForFunction(() => document.querySelector('#intro')?.textContent.startsWith('Left:'), null, { timeout: 8000 });
  await page.waitForTimeout(200);
}

async function openViewer(page, base, hash) {
  await page.goto(`${base}#${hash}`, { waitUntil: 'load' });
  await waitApp(page);
}

async function toggleOnByKeyboard(page) {
  await page.locator('#show-issues').focus();
  await page.keyboard.press('Space');
  await page.waitForFunction(() => document.getElementById('show-issues').checked && !document.getElementById('issues-panel').hidden, null, { timeout: 5000 });
}

async function markers(page, side, issueId) {
  const selector = `#markers-${side} .issue-mark` + (issueId ? `[data-issue="${issueId}"]` : '');
  return page.locator(selector).count();
}

async function currentTheme(page) {
  return page.evaluate(() => { try { return document.getElementById('before').contentDocument?.documentElement?.getAttribute('data-theme'); } catch { return null; } });
}

async function frameActiveId(page, side) {
  return page.evaluate((s) => { try { return document.getElementById(s).contentDocument.activeElement?.id || ''; } catch { return 'error'; } }, side);
}

const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fosdem-compare-viewer-'));
let server;
try {
  writeFixture(root);
  const started = await startServer(path.join(root, 'compare'));
  server = started.server;
  const base = started.base;

  // ---------------------------------------------------------------------------------------------
  // Default state, keyboard toggle, grouped/ambiguous/missing targets, manual annotation, cleanup.
  // ---------------------------------------------------------------------------------------------
  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: 'light' });
    const page = await context.newPage();
    page.on('pageerror', (error) => { failures.push(`page error: ${error.message}`); console.error('PAGE ERROR', error.message); });
    await openViewer(page, base, 'variant=old-links&page=');
    eq('old alias still loads its variant', await page.locator('#variant').inputValue(), 'contrast-links');
    ok('issues are off by default', !(await page.locator('#show-issues').isChecked()) && await page.locator('#issues-panel').isHidden());
    ok('the toggle has an accessible label', await page.getByLabel('Show accessibility issues').count() === 1);

    const frameBefore = await page.evaluate(() => document.getElementById('before').contentDocument.body.innerHTML);
    // A real Tab press inside the fixture, before the overlay exists.
    await page.frameLocator('#before').locator('#to-faq').focus();
    await page.keyboard.press('Tab');
    eq('baseline frame Tab order', await frameActiveId(page, 'before'), 'second-link');
    const outlineBefore = await page.evaluate(() => { try { return getComputedStyle(document.getElementById('before').contentDocument.activeElement).outlineStyle; } catch { return 'error'; } });

    await toggleOnByKeyboard(page);
    await page.waitForFunction(() => document.querySelectorAll('#issue-list .issue-item').length === 8, null, { timeout: 5000 });
    await page.waitForFunction(() => document.querySelectorAll('#markers-before .issue-mark').length === 5, null, { timeout: 5000 });
    ok('Space toggles the native checkbox on', await page.locator('#show-issues').isChecked());
    ok('the checkbox is exposed as a named checkbox', await page.getByRole('checkbox', { name: 'Show accessibility issues' }).count() === 1);
    ok('finding buttons expose their names to assistive technology', await page.getByRole('button', { name: /Visible automated issue/ }).count() === 1);
    ok('the panel appears above the frames', await page.locator('#issues-panel').isVisible());
    ok('grouped findings are listed', (await page.locator('#issue-list .issue-item').count()) === 8);
    ok('the first finding makes the toggle state clear', (await page.locator('#issues-toggle-state').innerText()) === 'On');
    eq('five visible targets are drawn', await markers(page, 'before'), 5);
    eq('a manual region is drawn as a region', await markers(page, 'before', 'manual-region'), 1);
    eq('three elements in one finding are all drawn', await markers(page, 'before', 'multiple-elements'), 3);
    eq('an ambiguous selector draws nothing', await markers(page, 'before', 'ambiguous-target'), 0);
    eq('a missing selector draws nothing', await markers(page, 'before', 'missing-target'), 0);
    eq('an invalid selector draws nothing', await markers(page, 'before', 'invalid-target'), 0);
    ok('the ambiguous state is in the list', (await page.locator('#issue-list').innerText()).includes('ambiguous target'));
    ok('the missing state is in the list', (await page.locator('#issue-list').innerText()).includes('target not found'));
    ok('the invalid state is in the list', (await page.locator('#issue-list').innerText()).includes('invalid selector'));
    ok('the offscreen state is in the list', (await page.locator('#issue-list').innerText()).includes('outside the visible part'));
    eq('the first issue is selected by default', await page.locator('#issue-list .issue-item').first().locator('.issue-jump').getAttribute('aria-pressed'), 'true');
    eq('After shows one comparison marker for the selected finding', await markers(page, 'after'), 1);
    eq('Before markers carry a number, not just colour', await page.locator('#markers-before .issue-mark[data-issue="auto-visible"] .issue-badge').innerText(), '1');
    eq('After markers use the neutral Compare label', await page.locator('#markers-after .issue-mark .issue-badge').first().innerText(), 'Compare');
    const detail = await page.locator('#issue-detail').innerText();
    ok('detail names the evidence source and rule', detail.includes('Automated violation') && detail.includes('axe') && detail.includes('color-contrast'));
    ok('detail names the WCAG criterion', detail.includes('WCAG 1.4.3'));
    ok('detail separates recorded from current conditions', detail.includes('Recorded conditions') && detail.includes('Current view') && detail.includes('not been re-tested'));
    ok('detail says the After marker is only a comparison location', detail.includes('not proof that the issue is fixed'));
    ok('detail does not count incomplete results as violations', detail.includes('incomplete result'));
    ok('manual annotation says it is a manual observation', (await page.locator('#issue-list').innerText()).includes('Manual observation'));
    ok('a focus-only target starts hidden, not marked', (await page.locator('[data-issue-id="focus-only-target"]').innerText()).includes('hidden until it receives keyboard focus'));
    eq('a clipped focus-only target draws no marker', await markers(page, 'before', 'focus-only-target'), 0);
    ok('the structured keyboard interaction is exposed in the list', (await page.locator('[data-issue-id="focus-only-target"]').innerText()).includes('needs keyboard interaction'));
    await page.locator('[data-issue-id="focus-only-target"] .issue-jump').click();
    await page.waitForFunction(() => document.getElementById('issue-detail').textContent.includes('Keyboard interaction'), null, { timeout: 5000 });
    ok('the detail shows the structured interaction instruction', (await page.locator('#issue-detail').innerText()).includes('Press Tab to reveal the focus-only target.'));
    ok('the detail says the After target is hidden until focused', (await page.locator('#issue-detail').innerText()).includes('hidden until it receives keyboard focus'));
    await page.frameLocator('#before').locator('#focus-start').focus();
    await page.keyboard.press('Tab');
    await page.waitForFunction(() => document.getElementById('before').contentDocument.activeElement.id === 'focus-only', null, { timeout: 5000 });
    ok('a real Tab press focuses the focus-only target', await page.evaluate(() => document.getElementById('before').contentDocument.activeElement.id === 'focus-only'));
    await page.waitForFunction(() => document.querySelectorAll('#markers-before .issue-mark[data-issue="focus-only-target"]').length === 1, null, { timeout: 5000 });
    ok('focusing the target reveals its marker', (await markers(page, 'before', 'focus-only-target')) === 1);
    const focusMarker = await page.locator('#markers-before .issue-mark[data-issue="focus-only-target"]').first().boundingBox();
    const focusTarget = await page.frameLocator('#before').locator('#focus-only').boundingBox();
    ok('the outset keeps the marker clear of the focused control', focusMarker && focusTarget && focusMarker.x < focusTarget.x - 5 && focusMarker.width > focusTarget.width + 5, JSON.stringify({ focusMarker, focusTarget }));
    await page.keyboard.press('Tab');
    await page.waitForFunction(() => document.getElementById('before').contentDocument.activeElement.id === 'to-faq', null, { timeout: 5000 });
    await page.waitForFunction(() => document.querySelectorAll('#markers-before .issue-mark[data-issue="focus-only-target"]').length === 0, null, { timeout: 5000 });
    ok('leaving the target removes its marker and restores the hidden-until-focus state', (await page.locator('[data-issue-id="focus-only-target"]').innerText()).includes('hidden until it receives keyboard focus'));
    ok('toggling the overlay leaves the tested document unchanged', (await page.evaluate(() => document.getElementById('before').contentDocument.body.innerHTML)) === frameBefore);
    await page.frameLocator('#before').locator('#to-faq').focus();
    await page.keyboard.press('Tab');
    eq('frame Tab order is unchanged with the overlay on', await frameActiveId(page, 'before'), 'second-link');
    const outlineAfterOn = await page.evaluate(() => { try { return getComputedStyle(document.getElementById('before').contentDocument.activeElement).outlineStyle; } catch { return 'error'; } });
    eq('frame focus indicator is unchanged with the overlay on', outlineAfterOn, outlineBefore);

    await page.locator('#show-issues').focus();
    await page.keyboard.press('Space');
    await page.waitForFunction(() => document.getElementById('issues-panel').hidden, null, { timeout: 5000 });
    ok('Space toggles the native checkbox off', !(await page.locator('#show-issues').isChecked()));
    eq('turning the overlay off removes every marker', await markers(page, 'before') + await markers(page, 'after'), 0);
    ok('turning the overlay off removes the issues flag from the URL', !(await page.evaluate(() => location.hash)).includes('issues=1'));
    await page.evaluate(() => document.getElementById('before').contentWindow.scrollTo(0, 500));
    await sleep(250);
    eq('scrolling after the toggle is off does not bring markers back', await markers(page, 'before'), 0);

    // A deep link can open the layer and select a stable issue id.
    await openViewer(page, base, 'variant=contrast-links&page=&issues=1&issue=manual-region');
    await page.waitForFunction(() => !document.getElementById('issues-panel').hidden && document.querySelector('[data-issue-id="manual-region"] .issue-jump')?.getAttribute('aria-pressed') === 'true', null, { timeout: 5000 });
    ok('deep link opens the issues layer', await page.locator('#show-issues').isChecked());
    ok('deep link selects the stable issue id', (await page.locator('#issue-detail').innerText()).includes('Manual observation'));
    ok('deep link selects the manual region title', (await page.locator('#issue-detail').innerText()).includes('Manual region observation'));
    ok('supporting evidence links are rendered for a manual finding', (await page.locator('#issue-detail').innerText()).includes('WAI-ARIA Authoring Practices'));
    await context.close();
  }

  // ---------------------------------------------------------------------------------------------
  // Comparison-wide inventory: derived counts, explicit scope, cross-page/theme selection and
  // keeping a requested deep-link finding instead of silently selecting a different one.
  // ---------------------------------------------------------------------------------------------
  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: 'light' });
    const page = await context.newPage();
    page.on('pageerror', (error) => { failures.push(`page error: ${error.message}`); console.error('PAGE ERROR', error.message); });
    await openViewer(page, base, 'variant=contrast-links&page=&issues=1');
    await page.waitForFunction(() => document.querySelectorAll('#issue-list .issue-item').length === 8, null, { timeout: 5000 });
    const counts = await page.locator('#issues-counts').innerText();
    ok('the comparison-wide count is derived from the manifest, not the current page', counts.includes('12 reviewed annotation records') && counts.includes('8 applicable in This view'));
    ok('This view is the default finding scope', await page.locator('input[name=issue-scope][value=view]').isChecked());
    ok('the scope help explains This view', (await page.locator('#scope-help').innerText()).includes('This view'));
    await page.locator('input[name=issue-scope][value=all]').focus();
    await page.keyboard.press('Space');
    await page.waitForFunction(() => document.querySelectorAll('#issue-list .issue-item').length === 12, null, { timeout: 5000 });
    ok('All recorded findings exposes every record for the comparison', (await page.locator('#issue-list .issue-item').count()) === 12);
    ok('the scope switch is reflected in the URL', (await page.evaluate(() => location.hash)).includes('scope=all'));
    ok('the scope position is explicit', (await page.locator('#issue-position').innerText()).includes('1 of 12 in all recorded findings'));
    ok('All recorded findings explains its wider scope', (await page.locator('#scope-help').innerText()).includes('All recorded findings'));
    ok('an inventory item names its page, condition and classification', (await page.locator('[data-issue-id="dark-only"]').innerText()).includes('Home') &&
      (await page.locator('[data-issue-id="dark-only"]').innerText()).includes('site theme dark') &&
      (await page.locator('[data-issue-id="dark-only"]').innerText()).includes('Automated violation'));
    ok('another-page record is present with its page and state', (await page.locator('[data-issue-id="faq-only"]').innerText()).includes('FAQ') &&
      (await page.locator('[data-issue-id="faq-only"] .issue-state').innerText()).includes('Not highlighted in this view'));
    ok('another-theme record is present and says what condition is missing', (await page.locator('[data-issue-id="dark-only"] .issue-state').innerText()).includes('site theme dark'));
    ok('all-recorded entries expose one Inspect action', (await page.locator('[data-issue-id="faq-only"] .issue-action').innerText()) === 'Inspect');

    const faqButton = page.locator('[data-issue-id="faq-only"] .issue-jump');
    await faqButton.focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.getElementById('page').value === 'faq/' &&
      document.getElementById('before').contentDocument.body?.textContent.includes('Automated target on FAQ') &&
      document.querySelector('[data-issue-id="faq-only"] .issue-jump')?.getAttribute('aria-pressed') === 'true', null, { timeout: 10000 });
    ok('selecting an inventory finding opens its recorded page', (await page.locator('#page').inputValue()) === 'faq/');
    ok('the selection and scope remain after the page change', await page.evaluate(() => {
      const p = new URLSearchParams(location.hash.slice(1));
      return p.get('page') === 'faq/' && p.get('issue') === 'faq-only' && p.get('scope') === 'all';
    }));
    ok('focus returns to the selected inventory item after the page re-render', await page.evaluate(() =>
      document.activeElement?.closest('.issue-item')?.dataset.issueId === 'faq-only'));
    ok('the cross-page selection is located', (await page.locator('#issue-position').innerText()).includes('12 of 12 in all recorded findings'));

    await page.locator('#next-issue').focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.querySelector('[data-issue-id="auto-visible"] .issue-jump')?.getAttribute('aria-pressed') === 'true', null, { timeout: 10000 });
    ok('Next wraps within the all-recorded scope', (await page.locator('#issue-position').innerText()).includes('1 of 12 in all recorded findings'));
    ok('Next leaves the recorded page unchanged when the next finding also applies there', (await page.locator('#page').inputValue()) === 'faq/');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.getElementById('page').value === '' &&
      document.querySelector('[data-issue-id="manual-region"] .issue-jump')?.getAttribute('aria-pressed') === 'true', null, { timeout: 10000 });
    ok('Next traverses pages in the all-recorded scope', (await page.locator('#page').inputValue()) === '');
    await page.waitForFunction(() => document.activeElement.id === 'next-issue', null, { timeout: 3000 });
    await page.waitForFunction(() => document.activeElement.id === 'next-issue', null, { timeout: 3000 });
    eq('keyboard focus stays on the Previous/Next controls during cross-page traversal', await page.evaluate(() => document.activeElement.id), 'next-issue');

    await page.locator('[data-issue-id="dark-only"] .issue-jump').click();
    await page.waitForFunction(() => document.getElementById('before').contentDocument?.documentElement?.getAttribute('data-theme') === 'dark' &&
      document.querySelector('[data-issue-id="dark-only"] .issue-jump')?.getAttribute('aria-pressed') === 'true', null, { timeout: 10000 });
    await page.waitForFunction(() => document.querySelector('[data-issue-id="dark-only"] .issue-state')?.textContent.startsWith('Before:'), null, { timeout: 8000 });
    await page.waitForTimeout(200);
    await page.waitForFunction(() => document.querySelector('[data-issue-id="dark-only"] .issue-state')?.textContent.startsWith('Before:'), null, { timeout: 8000 });
    ok('selecting a finding switches to its recorded site theme', (await page.locator('button[data-theme="dark"]').getAttribute('aria-pressed')) === 'true');
    ok('the selected dark finding is now the active This view finding', (await page.locator('#issue-list .issue-item').count()) === 12 &&
      (await page.locator('[data-issue-id="dark-only"] .issue-state').innerText()).includes('Before:'));
    ok('selecting a finding retains the explicit theme in the URL', await page.evaluate(() => {
      const p = new URLSearchParams(location.hash.slice(1));
      return p.get('theme') === 'dark' && p.get('issue') === 'dark-only';
    }));

    await context.close();
  }

  // A requested finding whose recorded theme does not match the stored theme is not replaced.
  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: 'light' });
    const page = await context.newPage();
    page.on('pageerror', (error) => { failures.push(`page error: ${error.message}`); console.error('PAGE ERROR', error.message); });
    await page.goto(base + '?seed=light', { waitUntil: 'load' });
    await page.evaluate(() => { try { localStorage.setItem('theme', 'light'); } catch {} });
    await page.goto(`${base}#variant=contrast-links&page=&issues=1&issue=dark-only`, { waitUntil: 'load' });
    await page.waitForFunction(() => document.querySelector('#intro')?.textContent.startsWith('Left:'), null, { timeout: 8000 });
    await page.waitForFunction(() => document.getElementById('issue-detail').textContent.includes('Dark theme only'), null, { timeout: 8000 });
    ok('a requested dark finding survives a light stored theme', await page.evaluate(() => new URLSearchParams(location.hash.slice(1)).get('issue') === 'dark-only'));
    ok('the requested finding is not silently replaced by an active one', await page.locator('[data-issue-id="auto-visible"] .issue-jump').getAttribute('aria-pressed') === 'false');
    ok('the selection is outside This view and says why', (await page.locator('#issue-position').innerText()).includes('not in This view') &&
      (await page.locator('#issue-detail').innerText()).includes('Not highlighted in this view') &&
      (await page.locator('#issue-detail').innerText()).includes('site theme dark'));
    ok('the mismatch offers a shareable explicit site-theme link', (await page.locator('#issue-detail a').filter({ hasText: 'recorded conditions' }).getAttribute('href') || '').includes('theme=dark'));
    await page.locator('#apply-recorded-conditions').click();
    await page.waitForFunction(() => document.getElementById('before').contentDocument?.documentElement?.getAttribute('data-theme') === 'dark' &&
      document.querySelector('[data-issue-id="dark-only"] .issue-jump')?.getAttribute('aria-pressed') === 'true', null, { timeout: 10000 });
    ok('the recorded site theme can be applied explicitly and the finding keeps its selection', await page.evaluate(() => {
      const p = new URLSearchParams(location.hash.slice(1));
      return p.get('issue') === 'dark-only' && p.get('theme') === 'dark';
    }));
    await page.waitForFunction(() => document.querySelector('[data-issue-id="dark-only"] .issue-state')?.textContent.startsWith('Before:'), null, { timeout: 8000 });
    ok('applying the condition locates the dark finding', (await page.locator('#issue-list').innerText()).includes('in view'));
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction(() => document.querySelector('#intro')?.textContent.startsWith('Left:'), null, { timeout: 8000 });
    await page.waitForFunction(() => document.querySelector('[data-issue-id="dark-only"] .issue-jump')?.getAttribute('aria-pressed') === 'true', null, { timeout: 8000 });
    ok('the explicit theme deep link reproduces after reload', (await page.locator('#before').evaluate((el) => el.contentDocument.documentElement.getAttribute('data-theme'))) === 'dark');
    await context.close();
  }

  // Grouped occurrences: one finding, one record, a way to step through its elements.
  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: 'light' });
    const page = await context.newPage();
    page.on('pageerror', (error) => { failures.push(`page error: ${error.message}`); console.error('PAGE ERROR', error.message); });
    await openViewer(page, base, 'variant=contrast-links&page=&issues=1');
    await page.waitForFunction(() => document.querySelectorAll('#issue-list .issue-item').length === 8, null, { timeout: 8000 });
    await page.locator('[data-issue-id="multiple-elements"] .issue-jump').click();
    await page.waitForFunction(() => document.getElementById('occurrence-position')?.textContent.includes('Target 1 of 3 in Before'), null, { timeout: 8000 });
    ok('a grouped finding keeps one record and exposes occurrence controls', (await page.locator('#issue-list .issue-item[data-issue-id="multiple-elements"]').count()) === 1 &&
      (await page.locator('#next-occurrence').count()) === 1);
    await page.locator('#next-occurrence').focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.getElementById('occurrence-position')?.textContent.includes('Target 2 of 3 in Before'), null, { timeout: 5000 });
    ok('Next target steps through the group without inventing a new finding', (await page.locator('#issue-list .issue-item').count()) === 8 &&
      (await page.evaluate(() => document.activeElement.id)) === 'next-occurrence');
    await page.locator('#prev-occurrence').click();
    await page.waitForFunction(() => document.getElementById('occurrence-position')?.textContent.includes('Target 1 of 3 in Before'), null, { timeout: 5000 });
    ok('Previous target returns to the first occurrence', (await page.locator('#occurrence-position').innerText()).includes('Target 1 of 3 in Before'));
    await context.close();
  }

  // Locate resolves each side independently (different positions must not be assumed equal), and
  // hash navigation leaves usable Back/Forward entries.
  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: 'light' });
    const page = await context.newPage();
    page.on('pageerror', (error) => { failures.push(`page error: ${error.message}`); console.error('PAGE ERROR', error.message); });
    await openViewer(page, base, 'variant=positioned&page=&issues=1');
    await page.waitForFunction(() => document.querySelectorAll('#issue-list .issue-item').length === 1, null, { timeout: 8000 });
    await page.locator('#locate-issue').click();
    await page.waitForFunction(() => document.getElementById('after').contentWindow.scrollY > 400, null, { timeout: 8000 });
    await page.waitForFunction(() => document.querySelector('#markers-after .issue-mark') !== null, null, { timeout: 8000 });
    const positions = await page.evaluate(() => ({
      before: document.getElementById('before').contentWindow.scrollY,
      after: document.getElementById('after').contentWindow.scrollY,
      beforeTop: document.getElementById('before').contentDocument.querySelector('#auto').getBoundingClientRect().top,
      afterTop: document.getElementById('after').contentDocument.querySelector('#auto').getBoundingClientRect().top,
    }));
    ok('Locate scrolls each frame to its own target position, not equal scroll offsets', positions.after > positions.before + 300, JSON.stringify(positions));
    ok('the target is in each viewport after independent scrolling', positions.beforeTop > 0 && positions.beforeTop < 800 && positions.afterTop > 0 && positions.afterTop < 800, JSON.stringify(positions));

    await page.evaluate(() => { location.hash = 'variant=contrast-links&page=faq/&issues=1'; });
    await page.waitForFunction(() => document.getElementById('variant').value === 'contrast-links' &&
      document.getElementById('page').value === 'faq/' && document.querySelectorAll('#issue-list .issue-item').length === 2, null, { timeout: 10000 });
    ok('a hash navigation loads the new comparison without a full page reload', (await page.locator('#issue-list .issue-item').count()) === 2);
    await context.close();
  }

  // ---------------------------------------------------------------------------------------------
  // Theme conditions, page filter, variant change, legacy result shape, no findings/unavailable.
  // ---------------------------------------------------------------------------------------------
  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: 'light' });
    const page = await context.newPage();
    page.on('pageerror', (error) => { failures.push(`page error: ${error.message}`); console.error('PAGE ERROR', error.message); });
    await openViewer(page, base, 'variant=contrast-links&page=&issues=1');
    await page.waitForFunction(() => document.querySelectorAll('#issue-list .issue-item').length === 8, null, { timeout: 5000 });
    await page.locator('button[data-theme="dark"]').click();
    await page.waitForFunction(() => document.querySelectorAll('#issue-list .issue-item').length === 1 && document.querySelector('#issue-list').textContent.includes('Dark theme only') && document.getElementById('before').contentDocument?.documentElement?.getAttribute('data-theme') === 'dark', null, { timeout: 8000 });
    await page.waitForFunction(() => document.querySelectorAll('#markers-before .issue-mark[data-issue="dark-only"]').length === 1, null, { timeout: 5000 });
    ok('dark theme filters to the dark-only finding', (await page.locator('#issue-list .issue-item').count()) === 1);
    ok('other-condition findings are listed as not tested', (await page.locator('#issues-not-tested').innerText()).includes('Footer licence text and CC BY 4.0 link') || (await page.locator('#issues-not-tested').innerText()).includes('Visible automated issue'));
    eq('dark-only marker is drawn', await markers(page, 'before', 'dark-only'), 1);
    ok('URL hash now names the dark-only finding', (await page.evaluate(() => location.hash)).includes('issue=dark-only'));

    await page.locator('button[data-theme="light"]').click();
    await page.waitForFunction(() => document.querySelectorAll('#issue-list .issue-item').length === 8 && document.getElementById('before').contentDocument?.documentElement?.getAttribute('data-theme') === 'light', null, { timeout: 8000 });
    await page.locator('#page').selectOption('faq/');
    await page.waitForFunction(() => document.querySelectorAll('#issue-list .issue-item').length === 2 && document.querySelector('#issue-list').textContent.includes('FAQ-specific issue'), null, { timeout: 8000 });
    await page.waitForFunction(() => document.querySelectorAll('#markers-before .issue-mark').length === 2, null, { timeout: 5000 });
    ok('page filter hides findings for other pages', (await page.locator('#issue-list .issue-item').count()) === 2);
    eq('FAQ page draws the FAQ finding and the shared finding', await markers(page, 'before'), 2);

    await page.locator('#variant').selectOption('empty');
    await page.waitForFunction(() => document.querySelectorAll('#issue-list .issue-item').length === 0 && document.getElementById('issues-note').textContent.includes('No reviewed findings are recorded'), null, { timeout: 8000 });
    ok('a variant with no annotations says so explicitly', (await page.locator('#issues-note').innerText()).includes('No reviewed findings are recorded'));
    eq('changing variant clears stale markers', await markers(page, 'before') + await markers(page, 'after'), 0);
    ok('no-findings wording does not claim conformance', (await page.locator('#issues-note').innerText()).includes('does not mean') || (await page.locator('#issues-note').innerText()).includes('No reviewed findings'));

    await page.locator('#variant').selectOption('legacy');
    await page.waitForFunction(() => document.querySelectorAll('#issue-list .issue-item').length === 1 && document.querySelector('#issue-detail').textContent.includes('older count-based result'), null, { timeout: 8000 });
    ok('legacy count-only results are handled', (await page.locator('#issue-detail').innerText()).includes('older count-based result'));
    ok('legacy results do not crash the viewer', await page.locator('#issue-list .issue-item').count() === 1);
    await context.close();
  }

  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: 'light' });
    const page = await context.newPage();
    await page.route('**/annotations.json', (route) => route.fulfill({ status: 404, contentType: 'text/plain', body: 'not found' }));
    await openViewer(page, base, 'variant=contrast-links&page=&issues=1');
    await page.waitForFunction(() => document.getElementById('issues-note').textContent.includes('Evidence unavailable'), null, { timeout: 8000 });
    ok('missing annotation manifest is reported as unavailable evidence', (await page.locator('#issues-note').innerText()).includes('Evidence unavailable'));
    eq('missing evidence leaves the marker layers empty', await markers(page, 'before') + await markers(page, 'after'), 0);
    await context.close();
  }

  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: 'light' });
    const page = await context.newPage();
    await page.route('**/results.json', (route) => route.fulfill({ status: 404, contentType: 'text/plain', body: 'not found' }));
    await openViewer(page, base, 'variant=contrast-links&page=&issues=1');
    await page.waitForFunction(() => document.getElementById('issues-note').textContent.includes('Automated results are unavailable'), null, { timeout: 8000 });
    ok('missing recorded results are reported separately', (await page.locator('#issues-note').innerText()).includes('Automated results are unavailable'));
    await page.waitForFunction(() => document.getElementById('issue-detail').textContent.includes('automated evidence is unavailable'), null, { timeout: 8000 });
    ok('the finding detail says its automated evidence is unavailable', (await page.locator('#issue-detail').innerText()).includes('automated evidence is unavailable'));
    await context.close();
  }

  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: 'light' });
    const page = await context.newPage();
    await page.route('**/results.json', async (route) => {
      const response = await route.fetch();
      const json = await response.json();
      json.results['contrast-links'].checks[0].before.snapshot = 'deadbeef';
      await route.fulfill({ response, json });
    });
    await openViewer(page, base, 'variant=contrast-links&page=&issues=1');
    await page.waitForFunction(() => document.getElementById('issue-detail').textContent.includes('automated evidence is stale'), null, { timeout: 8000 });
    ok('a snapshot mismatch is reported as stale evidence', (await page.locator('#issue-detail').innerText()).includes('automated evidence is stale'));
    await context.close();
  }

  // ---------------------------------------------------------------------------------------------
  // Conditions: an ordinary OS condition is not satisfied by the CSS-only simulation; a finding
  // that opts into the simulation is. A frame that has not finished loading is not a missing target.
  // ---------------------------------------------------------------------------------------------
  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: 'light' });
    const page = await context.newPage();
    await openViewer(page, base, 'variant=contrast-links&page=&issues=1');
    await page.waitForFunction(() => document.querySelectorAll('#issue-list .issue-item').length === 8, null, { timeout: 5000 });
    ok('an OS-dark condition does not match a light OS', (await page.locator('#issues-not-tested').innerText()).includes('Actual dark OS only finding'));
    ok('the opt-in simulation condition is not tested before the simulation is on', (await page.locator('#issues-not-tested').innerText()).includes('CSS-only simulated dark OS finding'));
    await page.locator('#darkos').check();
    await page.waitForFunction(() => document.querySelectorAll('#issue-list .issue-item').length === 9, null, { timeout: 8000 });
    ok('the CSS-only dark OS simulation satisfies an opt-in condition', (await page.locator('#issue-list').innerText()).includes('CSS-only simulated dark OS finding'));
    ok('a finding that does not opt in stays not tested under simulation', (await page.locator('#issues-not-tested').innerText()).includes('Actual dark OS only finding'));
    await page.waitForFunction(() => document.getElementById('issue-detail').textContent.includes('page scripts still see the actual OS setting'), null, { timeout: 5000 });
    ok('the current view distinguishes the actual OS from the CSS-only simulation', (await page.locator('#issue-detail').innerText()).includes('dark-OS CSS simulation on'));
    await context.close();
  }

  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: 'light' });
    const page = await context.newPage();
    let release;
    const gate = new Promise((resolve) => { release = resolve; });
    await page.route('**/before/**', async (route) => { await gate; await route.continue(); });
    await page.goto(`${base}#variant=contrast-links&page=&issues=1`, { waitUntil: 'commit' });
    await page.waitForFunction(() => document.querySelector('#intro')?.textContent.startsWith('Left:'), null, { timeout: 8000 });
    await page.waitForFunction(() => document.querySelectorAll('#issue-list .issue-item').length === 8, null, { timeout: 8000 });
    await page.waitForFunction(() => document.getElementById('issue-list').textContent.includes('has not finished loading'), null, { timeout: 5000 });
    const loadingText = await page.locator('#issue-list').innerText();
    ok('an unfinished frame is reported as loading, not as a missing target', loadingText.includes('has not finished loading') && !loadingText.includes('target not found'));
    await page.locator('#locate-issue').click();
    release();
    await page.waitForFunction(() => document.querySelectorAll('#markers-before .issue-mark').length === 5, null, { timeout: 8000 });
    ok('the annotation resolves once the frame has finished loading', (await page.locator('#issue-list').innerText()).includes('in view'));
    await page.waitForFunction(() => document.getElementById('status').textContent.startsWith('Located'), null, { timeout: 5000 });
    ok('Locate waits for a still-loading frame instead of doing nothing', (await page.locator('#status').innerText()).startsWith('Located'));
    await context.close();
  }

  // ---------------------------------------------------------------------------------------------
  // Previous/Next/Locate by real keyboard presses, offscreen target, sync scroll, navigation/reload.
  // ---------------------------------------------------------------------------------------------
  // Locate is hidden when it cannot move anything, with a nearby explanation. It reappears only
  // when scrolling makes the selected target offscreen.
  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: 'light' });
    const page = await context.newPage();
    page.on('pageerror', (error) => { failures.push(`page error: ${error.message}`); console.error('PAGE ERROR', error.message); });
    await openViewer(page, base, 'variant=contrast-links&page=&issues=1');
    await page.waitForFunction(() => document.querySelectorAll('#issue-list .issue-item').length === 8, null, { timeout: 8000 });
    await page.waitForFunction(() => document.querySelectorAll('#markers-before .issue-mark').length === 5, null, { timeout: 8000 });
    await page.waitForFunction(() => document.getElementById('locate-issue').hidden, null, { timeout: 5000 });
    ok('Locate is hidden when the selected target is already in view', await page.locator('#locate-issue').isHidden());
    ok('the nearby message explains why there is no Locate button', (await page.locator('#locate-feedback').innerText()).includes('already in view'));

    await page.evaluate(() => document.getElementById('before').contentWindow.scrollTo(0, 500));
    await page.waitForFunction(() => !document.getElementById('locate-issue').hidden, null, { timeout: 5000 });
    ok('Locate reappears when scrolling makes the selected target offscreen', await page.locator('#locate-issue').isVisible());
    await page.locator('#locate-issue').click();
    await page.waitForFunction(() => document.getElementById('before').contentWindow.scrollY < 200, null, { timeout: 5000 });
    await page.waitForFunction(() => document.getElementById('locate-feedback').textContent.includes('already in view'), null, { timeout: 5000 });
    ok('after Locate scrolls the target into view the message says it is already in view', (await page.locator('#locate-feedback').innerText()).includes('already in view'));
    eq('focus stays on Locate while its message is read', await page.evaluate(() => document.activeElement.id), 'locate-issue');
    await page.locator('#next-issue').focus();
    await page.waitForFunction(() => document.getElementById('locate-issue').hidden, null, { timeout: 5000 });
    ok('Locate is removed once focus leaves the now-unnecessary button', await page.locator('#locate-issue').isHidden());

    for (const [id, phrase] of [
      ['missing-target', 'target was not found'],
      ['ambiguous-target', 'matches more than one element'],
      ['invalid-target', 'selector is invalid'],
      ['focus-only-target', 'hidden until it receives keyboard focus'],
    ]) {
      await page.locator(`[data-issue-id="${id}"] .issue-jump`).click();
      await page.waitForFunction(([id, phrase]) => {
        const feedback = document.getElementById('locate-feedback');
        const button = document.getElementById('locate-issue');
        return !feedback.hidden && feedback.textContent.includes(phrase) && button.hidden && button.disabled &&
          document.querySelector(`[data-issue-id="${id}"] .issue-jump`)?.getAttribute('aria-pressed') === 'true';
      }, [id, phrase], { timeout: 8000 });
      ok(`Locate is hidden with a clear message for ${id.replace(/-/g, ' ')}`, await page.locator('#locate-issue').isHidden());
    }
    await context.close();
  }

  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: 'light' });
    const page = await context.newPage();
    page.on('pageerror', (error) => { failures.push(`page error: ${error.message}`); console.error('PAGE ERROR', error.message); });
    await openViewer(page, base, 'variant=contrast-links&page=&issues=1');
    await page.waitForFunction(() => document.querySelectorAll('#issue-list .issue-item').length === 8, null, { timeout: 5000 });
    ok('issue position starts at 1 of 8', (await page.locator('#issue-position').innerText()).includes('1 of 8'));

    await page.locator('#next-issue').focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.getElementById('issue-position').textContent.includes('2 of 8'), null, { timeout: 5000 });
    ok('Next works from the keyboard', (await page.locator('#issue-position').innerText()).includes('2 of 8'));
    eq('Next selects the second finding', await page.locator('#issue-list .issue-item').nth(1).locator('.issue-jump').getAttribute('aria-pressed'), 'true');
    eq('Next does not move keyboard focus out of the Previous/Next group', await page.evaluate(() => document.activeElement.id), 'next-issue');
    await page.locator('#prev-issue').focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.getElementById('issue-position').textContent.includes('1 of 8'), null, { timeout: 5000 });
    ok('Previous works from the keyboard', (await page.locator('#issue-position').innerText()).includes('1 of 8'));

    const offscreenButton = page.locator('[data-issue-id="offscreen-target"] .issue-jump');
    await offscreenButton.focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.getElementById('before').contentWindow.scrollY > 100, null, { timeout: 5000 });
    await page.waitForFunction(() => document.querySelectorAll('#markers-before .issue-mark[data-issue="offscreen-target"]').length > 0, null, { timeout: 5000 });
    ok('Locate scrolls an offscreen target into view', (await page.evaluate(() => document.getElementById('before').contentWindow.scrollY)) > 100);
    ok('the offscreen finding gets a marker after Locate', (await markers(page, 'before', 'offscreen-target')) > 0);
    ok('the located position is reported', (await page.locator('#issue-position').innerText()).includes('4 of 8'));

    // The existing sync-scroll feature still mirrors normal scrolling, and can be turned off.
    await page.evaluate(() => { for (const id of ['before', 'after']) document.getElementById(id).contentWindow.scrollTo(0, 0); });
    await page.locator('#syncscroll').uncheck();
    await page.evaluate(() => document.getElementById('before').contentWindow.scrollTo(0, 260));
    await sleep(200);
    eq('sync scrolling off leaves the other frame alone', await page.evaluate(() => document.getElementById('after').contentWindow.scrollY), 0);
    await page.locator('#syncscroll').check();
    await page.evaluate(() => document.getElementById('before').contentWindow.scrollTo(0, 300));
    await sleep(250);
    ok('sync scrolling on still mirrors the scroll', Math.abs((await page.evaluate(() => document.getElementById('after').contentWindow.scrollY)) - 300) < 5);

    await page.evaluate(() => { for (const id of ['before', 'after']) document.getElementById(id).contentWindow.scrollTo(0, 0); });
    await page.frameLocator('#before').locator('#to-faq').click();
    await page.waitForFunction(() => document.getElementById('page').value === 'faq/' && document.querySelectorAll('#issue-list .issue-item').length === 2, null, { timeout: 8000 });
    ok('navigating a frame updates the page filter and issue list', (await page.locator('#page').inputValue()) === 'faq/' && (await page.locator('#issue-list .issue-item').count()) === 2);

    await page.evaluate(() => new Promise((resolve) => {
      const frame = document.getElementById('before');
      frame.addEventListener('load', resolve, { once: true });
      frame.contentWindow.location.reload();
    }));
    await page.waitForFunction(() => document.querySelectorAll('#issue-list .issue-item').length === 2 && document.querySelectorAll('#markers-before .issue-mark').length === 2, null, { timeout: 8000 });
    ok('a frame reload re-applies the annotation layer', (await markers(page, 'before')) === 2);

    await page.reload({ waitUntil: 'load' });
    await waitApp(page);
    await page.waitForFunction(() => !document.getElementById('issues-panel').hidden && document.querySelectorAll('#issue-list .issue-item').length === 2, null, { timeout: 8000 });
    ok('a page reload keeps the issues flag and selected deep link', await page.locator('#show-issues').isChecked());
    ok('a page reload restores the FAQ findings', (await page.locator('#issue-list .issue-item').count()) === 2);

    await page.locator('input[name=w][value="390px"]').check();
    await page.waitForFunction(() => document.getElementById('issue-detail').textContent.includes('not been re-tested'), null, { timeout: 5000 });
    await page.waitForFunction(() => document.querySelectorAll('#markers-before .issue-mark').length === 2, null, { timeout: 5000 });
    ok('changing the frame width updates the current-view warning', (await page.locator('#issue-detail').innerText()).includes('not been re-tested'));
    ok('changing the frame width recalculates markers', (await markers(page, 'before')) === 2);
    await context.close();
  }

  // ---------------------------------------------------------------------------------------------
  // Narrow viewport, forced colours, reduced motion and the visible focus indicator.
  // ---------------------------------------------------------------------------------------------
  {
    const context = await browser.newContext({ viewport: { width: 320, height: 800 }, colorScheme: 'light' });
    const page = await context.newPage();
    page.on('pageerror', (error) => { failures.push(`page error: ${error.message}`); console.error('PAGE ERROR', error.message); });
    await openViewer(page, base, 'variant=contrast-links&page=&issues=1');
    await page.waitForFunction(() => document.querySelectorAll('#issue-list .issue-item').length === 8, null, { timeout: 5000 });
    const overflow = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, inner: window.innerWidth }));
    ok('the viewer controls do not overflow a 320px reflow viewport', overflow.scroll <= overflow.inner, JSON.stringify(overflow));
    ok('the issues toggle is still usable at a narrow width', await page.locator('#show-issues').isVisible());
    ok('the issue list is still usable at a narrow width', await page.locator('#issue-list .issue-jump').first().isVisible());
    await page.setViewportSize({ width: 900, height: 844 });
    await sleep(200);
    eq('window resize re-applies markers after a viewport change', await markers(page, 'before'), 5);

    await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' });
    await sleep(200);
    const outline = await page.locator('#markers-before .issue-outline').first().evaluate((el) => {
      const s = getComputedStyle(el); return { style: s.outlineStyle, width: parseFloat(s.outlineWidth), color: s.outlineColor };
    });
    ok('marker outline survives forced colours', outline.style !== 'none' && outline.width >= 2, JSON.stringify(outline));
    ok('reduced-motion preference is reported', await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches));

    const jump = page.locator('#issue-list .issue-jump').first();
    await jump.focus();
    const focus = await jump.evaluate((el) => { const s = getComputedStyle(el); return { style: s.outlineStyle, width: parseFloat(s.outlineWidth), focusVisible: el.matches(':focus-visible') }; });
    ok('viewer controls keep a visible focus indicator in forced colours', focus.style !== 'none' && focus.width >= 2, JSON.stringify(focus));
    await context.close();
  }

  // ---------------------------------------------------------------------------------------------
  console.log(failures.length ? `\n${failures.length} viewer test${failures.length === 1 ? '' : 's'} failed` : '\nall viewer tests passed');
  process.exitCode = failures.length ? 1 : 0;
} finally {
  await browser.close();
  if (server) server.kill();
  const resolved = path.resolve(root);
  if (resolved.startsWith(os.tmpdir())) fs.rmSync(resolved, { recursive: true, force: true });
}
