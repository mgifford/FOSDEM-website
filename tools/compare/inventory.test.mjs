// SPDX-License-Identifier: MIT
// Inventory and navigation checks for issue #49.
//
// First part: derive the current comparison-wide numbers from annotations.json and assert the
// reviewed baseline (Home/FAQ/Practical, light/dark, all = 13). This is deliberately independent
// of the selector-resolution test in annotations.test.mjs.
//
// Second part: use the real built viewer to check the finding list scope, cross-page and
// cross-theme selection, the stored-theme deep-link regression and the dynamic target counts.
//
//   node tools/compare/inventory.test.mjs
//   CHROMIUM_PATH=/path/to/chrome node tools/compare/inventory.test.mjs
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(process.env.OUT || path.join(here, '../../_site/compare'));
const failures = [];
const fail = (message) => { failures.push(message); console.error(`FAIL ${message}`); };
const pass = (message) => console.log(`ok   ${message}`);
const eq = (name, actual, expected) => {
  if (actual === expected) pass(name);
  else fail(`${name}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
};
let base = process.env.BASE_URL && process.env.BASE_URL.replace(/\/?$/, '/');
let server;

const norm = (value = '') => {
  let text = String(value).split(/[?#]/)[0].replace(/^\/+/, '');
  if (text && !text.endsWith('/')) text += '/';
  return text;
};
const matchesVariant = (annotation, variant) => {
  if (Array.isArray(annotation.variants)) return annotation.variants.includes(variant.slug);
  if (Array.isArray(annotation.checks)) return annotation.checks.some((id) => (variant.checks || []).includes(id));
  return false;
};
const matchesPage = (annotation, page) => !Array.isArray(annotation.pages) || annotation.pages.includes('*') ||
  annotation.pages.some((p) => norm(p) === norm(page));
// The inventory counts below are for a light OS with no dark-OS simulation. No reviewed record
// applicable to `all` requires a dark OS; light-choice is intentionally only in its own variant.
const matchesTheme = (annotation, siteTheme) => {
  const conditions = annotation.conditions || {};
  if (conditions.siteTheme && conditions.siteTheme !== siteTheme) return false;
  if (conditions.osTheme && conditions.osTheme !== 'light') return false;
  return true;
};
const applicableFor = (annotations, variant, page, siteTheme) =>
  annotations.filter((a) => matchesVariant(a, variant) && matchesPage(a, page) && matchesTheme(a, siteTheme));

function addServer(publicBase) {
  const port = 8095 + Math.floor(Math.random() * 500);
  const prefix = new URL(publicBase).pathname.replace(/\/+$/, '');
  server = spawn(process.execPath, [path.join(here, 'serve.mjs'), outDir, String(port)], { stdio: 'ignore', env: { ...process.env, PREFIX: prefix } });
  base = `http://127.0.0.1:${port}${prefix}/`;
  return (async () => {
    for (let i = 0; i < 50; i++) {
      try { if ((await fetch(base + 'variants.json')).ok) return; } catch {}
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error('could not start the local server');
  })();
}

try {
  const data = JSON.parse(fs.readFileSync(path.join(outDir, 'variants.json'), 'utf8'));
  const manifest = JSON.parse(fs.readFileSync(path.join(outDir, 'annotations.json'), 'utf8'));
  const annotations = manifest.annotations;
  const allVariant = data.variants.find((v) => v.slug === 'all');
  if (!allVariant) throw new Error('variants.json has no all comparison');

  // --- manifest-only counts (independent of selectors and the browser) -------------------------
  const allRecords = annotations.filter((a) => matchesVariant(a, allVariant));
  eq('all has 13 distinct reviewed annotation records', new Set(allRecords.map((a) => a.id)).size, 13);
  eq('the manifest has 15 reviewed records in total', new Set(annotations.map((a) => a.id)).size, 15);
  const expected = [
    ['', 'light', 3], ['', 'dark', 3],
    ['faq/', 'light', 6], ['faq/', 'dark', 4],
    ['practical/', 'light', 1], ['practical/', 'dark', 2],
  ];
  const expectedIds = new Map();
  for (const [page, theme, count] of expected) {
    const items = applicableFor(annotations, allVariant, page, theme);
    expectedIds.set(`${page}|${theme}`, items.map((a) => a.id).sort());
    eq(`manifest: ${page || 'Home'} ${theme} = ${count}`, items.length, count);
  }
  eq('manifest: Home dark has the reviewed date/logo, focus and skip-link findings',
    expectedIds.get('|dark').join(','), 'contrast-dark-brand-text,focus-visible-nav,skip-link-reveal');
  if (!expectedIds.get('faq/|light').includes('link-hover-visited')) fail('FAQ light does not include the link-states enhancement');

  // Every one of the 15 records can be found in at least one comparison's catalogue.
  const union = new Set();
  for (const v of data.variants) for (const a of annotations) if (matchesVariant(a, v)) union.add(a.id);
  eq('all 15 records are reachable through the comparison catalogues', union.size, 15);
  if (allRecords.some((a) => a.id === 'light-choice-prefers-light')) fail('the historical light-choice finding should not be in all');

  // The lab revision is persisted independently of the upstream/after snapshot SHAs.
  if (!data.lab || !/^[0-9a-f]{40}$/.test(data.lab.commit || '')) fail('variants.json has no full lab commit identifier');
  else {
    eq('the lab commit short form is recorded', data.lab.short, data.lab.commit.slice(0, 7));
    pass('variants.json records a distinct lab build revision');
  }

  if (!base) await addServer(data.public_base || 'http://127.0.0.1/');
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  const context = await browser.newContext({ viewport: { width: 1280, height: 1000 }, colorScheme: 'light' });
  const page = await context.newPage();
  page.on('pageerror', (error) => fail(`viewer page error: ${error.message}`));
  const viewer = `${base}#variant=all&page=&issues=1`;
  await page.goto(viewer, { waitUntil: 'load' });
  await page.waitForFunction(() => document.querySelector('#intro')?.textContent.startsWith('Left:'), null, { timeout: 15000 });
  await page.waitForFunction(() => document.querySelectorAll('#issue-list .issue-item').length === 3, null, { timeout: 15000 });

  const expectedFor = (pagePath, theme) => applicableFor(annotations, allVariant, pagePath, theme).map((a) => a.id).sort();
  const currentIds = () => page.locator('#issue-list .issue-item').evaluateAll((els) => els.map((e) => e.dataset.issueId).sort());
  eq('real viewer: Home light active ids match the manifest', (await currentIds()).join(','), expectedFor('', 'light').join(','));
  okCounts('Home light', 3);
  if (!(await page.locator('#issues-counts').innerText()).includes('13 reviewed annotation records')) fail('the comparison-wide inventory count is not shown');

  async function waitForView(pagePath, theme) {
    const ids = expectedFor(pagePath, theme);
    const joined = ids.join(',');
    const beforePath = `/before/${allVariant.before_sha}/${pagePath}`;
    const afterPath = `/after/${allVariant.slug}/${pagePath}`;
    await page.waitForFunction(({ pagePath, theme, joined, beforePath, afterPath }) => {
      const beforeFrame = document.getElementById('before');
      const afterFrame = document.getElementById('after');
      const before = beforeFrame.contentDocument;
      const after = afterFrame.contentDocument;
      const current = [...document.querySelectorAll('#issue-list .issue-item')]
        .map((item) => item.dataset.issueId).sort().join(',');
      return document.getElementById('page').value === pagePath &&
        beforeFrame.contentWindow.location.pathname.endsWith(beforePath) &&
        afterFrame.contentWindow.location.pathname.endsWith(afterPath) &&
        before?.readyState === 'complete' && after?.readyState === 'complete' &&
        before?.documentElement?.getAttribute('data-theme') === theme &&
        after?.documentElement?.getAttribute('data-theme') === theme && current === joined;
    }, { pagePath, theme, joined, beforePath, afterPath }, { timeout: 15000 });
  }
  function okCounts(label, count) {
    pass(`${label}: ${count} applicable reviewed annotation record${count === 1 ? '' : 's'}`);
  }

  // Exercise all six page/theme combinations through the viewer controls, not direct URLs.
  await page.locator('button[data-theme="dark"]').click();
  await waitForView('', 'dark');
  eq('real viewer: Home dark active ids', (await currentIds()).join(','), expectedFor('', 'dark').join(','));
  await page.locator('#page').selectOption('practical/');
  await waitForView('practical/', 'dark');
  eq('real viewer: Practical dark active ids', (await currentIds()).join(','), expectedFor('practical/', 'dark').join(','));
  await page.locator('button[data-theme="light"]').click();
  await waitForView('practical/', 'light');
  eq('real viewer: Practical light active ids', (await currentIds()).join(','), expectedFor('practical/', 'light').join(','));
  await page.locator('#page').selectOption('faq/');
  await waitForView('faq/', 'light');
  eq('real viewer: FAQ light active ids', (await currentIds()).join(','), expectedFor('faq/', 'light').join(','));
  await page.locator('button[data-theme="dark"]').click();
  await waitForView('faq/', 'dark');
  eq('real viewer: FAQ dark active ids', (await currentIds()).join(','), expectedFor('faq/', 'dark').join(','));

  // From page/theme controls, use the full inventory to move across pages and themes.
  await page.locator('#page').selectOption('');
  await waitForView('', 'dark');
  await page.locator('input[name=issue-scope][value=all]').check();
  await page.waitForFunction(() => document.querySelectorAll('#issue-list .issue-item').length === 13, null, { timeout: 10000 });
  pass('the all-recorded catalogue lists 13 records');

  await page.locator('[data-issue-id="link-distinction-practical"] .issue-jump').click();
  await page.waitForFunction(() => document.getElementById('page').value === 'practical/' &&
    document.querySelector('[data-issue-id="link-distinction-practical"] .issue-jump')?.getAttribute('aria-pressed') === 'true' &&
    document.getElementById('before').contentDocument?.documentElement?.getAttribute('data-theme') === 'dark', null, { timeout: 15000 });
  await page.waitForFunction(() => document.getElementById('status').textContent.includes('Practical page in-text links rely on colour'), null, { timeout: 15000 });
  pass('from Home dark the inventory selects and opens the Practical in-text finding');

  await page.locator('[data-issue-id="contrast-footer-license"] .issue-jump').click();
  await page.waitForFunction(() => document.getElementById('page').value === 'practical/' &&
    document.querySelector('[data-issue-id="contrast-footer-license"] .issue-jump')?.getAttribute('aria-pressed') === 'true' &&
    document.getElementById('before').contentDocument?.documentElement?.getAttribute('data-theme') === 'light', null, { timeout: 15000 });
  await page.waitForFunction(() => document.getElementById('status').textContent.includes('Footer licence text and CC BY 4.0 link'), null, { timeout: 15000 });
  pass('the inventory applies the recorded Light theme for the footer finding without changing page');

  await page.locator('[data-issue-id="link-hover-visited"] .issue-jump').click();
  await page.waitForFunction(() => document.getElementById('page').value === 'faq/' &&
    document.querySelector('[data-issue-id="link-hover-visited"] .issue-jump')?.getAttribute('aria-pressed') === 'true', null, { timeout: 15000 });
  await page.waitForFunction(() => document.getElementById('status').textContent.includes('Hover and visited feedback on text links'), null, { timeout: 15000 });
  pass('the inventory reaches the FAQ link-states finding from the Home dark starting point');
  if (!(await page.locator('#issue-detail').innerText()).includes('Enhancement — not a violation')) fail('the FAQ link-states finding is not labelled as an enhancement');

  // Confirmed deep-link bug: a light stored theme must not silently replace the requested dark
  // finding. Apply the recorded theme explicitly, then check the grouped target counts.
  await page.evaluate(() => { try { localStorage.setItem('theme', 'light'); } catch {} });
  await page.goto(`${base}#variant=all&page=practical/&issues=1&issue=link-distinction-practical`, { waitUntil: 'load' });
  await page.waitForFunction(() => document.querySelector('#intro')?.textContent.startsWith('Left:'), null, { timeout: 15000 });
  await page.waitForFunction(() => document.getElementById('issue-detail').textContent.includes('Practical page in-text links rely on colour'), null, { timeout: 15000 });
  const deep = await page.evaluate(() => new URLSearchParams(location.hash.slice(1)).get('issue'));
  eq('a requested dark finding is preserved in a light session', deep, 'link-distinction-practical');
  if (!(await page.locator('#issue-detail').innerText()).includes('Not highlighted in this view')) fail('the requested dark finding does not explain its required condition');
  if (!(await page.locator('#issue-detail').innerText()).includes('site theme dark')) fail('the requested dark finding does not name the required site theme');
  await page.waitForFunction(() => document.getElementById('apply-recorded-conditions') !== null, null, { timeout: 5000 });
  await page.locator('#apply-recorded-conditions').click();
  await waitForView('practical/', 'dark');
  await page.waitForFunction(() => document.getElementById('status').textContent.startsWith('Located'), null, { timeout: 15000 });
  await page.waitForFunction(() => document.querySelector('[data-issue-id="link-distinction-practical"] .issue-state')?.textContent.startsWith('Before:'), null, { timeout: 15000 });
  await page.waitForTimeout(500);
  pass('applying the recorded site theme fixes the deep-link selection and locates the finding');

  // Exact counts: the group is one annotation record with eight target elements.
  const group = annotations.find((a) => a.id === 'link-distinction-practical');
  const beforeTarget = group.beforeTarget || group.beforeTargets?.[0];
  const elementCount = await page.evaluate((selector) => document.getElementById('before').contentDocument.querySelectorAll(selector).length, beforeTarget.selector);
  eq('the Practical in-text annotation remains one record (not eight findings)', await page.locator('#issue-list .issue-item[data-issue-id="link-distinction-practical"]').count(), 1);
  eq('the Practical in-text annotation resolves eight distinct target elements', elementCount, 8);
  const stateText = await page.locator('[data-issue-id="link-distinction-practical"] .issue-state').innerText();
  const counts = /^Before: (\d+) targets; (\d+) in view, (\d+) offscreen; (\d+) marker rectangles\./.exec(stateText);
  if (!counts) fail(`the grouped target counts are not in the expected wording: ${stateText}`);
  else {
    const [, resolved, inView, offscreen, rects] = counts.map(Number);
    eq('resolved target count is the eight elements, not the marker count', resolved, 8);
    eq('in view plus offscreen equals resolved targets', inView + offscreen, resolved);
    eq('at the reviewed 1280x1000 viewport, 4 of 8 target elements are in view', inView, 4);
    eq('at the reviewed 1280x1000 viewport, 4 of 8 target elements are offscreen', offscreen, 4);
    eq('the 8 elements produce 5 marker rectangles because one link wraps', rects, 5);
    eq('marker rectangles do not invent separate findings', await page.locator('#markers-before .issue-mark[data-issue="link-distinction-practical"]').count(), rects);
  }
  const visibleElements = await page.evaluate((selector) => {
    const d = document.getElementById('before').contentDocument;
    return [...d.querySelectorAll(selector)].filter((el) => {
      const r = el.getBoundingClientRect();
      return r.bottom > 0 && r.top < d.defaultView.innerHeight && r.right > 0 && r.left < d.defaultView.innerWidth;
    }).length;
  }, beforeTarget.selector);
  if (counts && Number(counts[2]) !== visibleElements) fail(`in-view count ${counts[2]} does not match the ${visibleElements} intersecting elements`);

  // Counts follow scrolling: the same eight elements, a different in-view/offscreen split.
  await page.evaluate(() => document.getElementById('before').contentWindow.scrollTo(0, 0));
  await page.waitForFunction((oldText) => document.querySelector('[data-issue-id="link-distinction-practical"] .issue-state')?.textContent !== oldText, stateText, { timeout: 8000 });
  const afterScroll = await page.locator('[data-issue-id="link-distinction-practical"] .issue-state').innerText();
  if (!/^Before: 8 targets; \d+ in view, \d+ offscreen; \d+ marker rectangles\./.test(afterScroll)) fail(`counts did not remain accurate after scrolling: ${afterScroll}`);
  pass('the visible/offscreen split is recalculated after scrolling while the group stays one record');

  await browser.close();

  if (failures.length) {
    console.error(`\n${failures.length} inventory test${failures.length === 1 ? '' : 's'} failed`);
    process.exitCode = 1;
  } else {
    console.log('\nall inventory and navigation tests passed');
  }
} finally {
  if (server) server.kill();
}
