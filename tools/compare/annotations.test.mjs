// SPDX-License-Identifier: MIT
// Resolve the curated annotations against the real built snapshots in Chromium.
//
// The fixture suite (viewer.test.mjs) tests the viewer mechanics. This test is the other half:
// every target in annotations.json must still resolve to the right number of nodes in each
// variant's built before/<sha> and after/<slug> page, in the condition it was reviewed for. It
// also checks that every automated check has an annotation and that a checkbox helper is only
// used where the built page really applies the requested site theme.
//
//   node tools/compare/annotations.test.mjs
//   CHROMIUM_PATH=/path/to/chrome node tools/compare/annotations.test.mjs
//   ONLY=focus-visible node tools/compare/annotations.test.mjs
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(process.env.OUT || path.join(here, '../../_site/compare'));
const only = process.env.ONLY;
let base = process.env.BASE_URL && process.env.BASE_URL.replace(/\/?$/, '/');
let server;

// Kept in sync with PAGES in index.html. Variants with their own historical layout list pages in
// variants.json instead.
const VIEWER_PAGES = ['', 'news/', 'calendar/', 'about/', 'faq/', 'practical/', 'practical/conduct/', 'support/', 'contact/', 'archives/'];
const failures = [];
const fail = (message) => { failures.push(message); console.error(`FAIL ${message}`); };
const pass = (message) => console.log(`ok   ${message}`);

function normPath(value = '') {
  let text = String(value).split(/[?#]/)[0].replace(/^\/+/, '');
  if (text && !text.endsWith('/')) text += '/';
  return text;
}

function matchesVariant(annotation, variant) {
  if (Array.isArray(annotation.variants)) return annotation.variants.includes(variant.slug);
  if (Array.isArray(annotation.checks)) return annotation.checks.some((id) => (variant.checks || []).includes(id));
  return false;
}

function variantPages(variant) {
  return (variant.pages || VIEWER_PAGES.map((page) => [page])).map(([page]) => normPath(page));
}

function annotationPages(annotation, variant) {
  if (!Array.isArray(annotation.pages) || annotation.pages.includes('*')) return variantPages(variant);
  return annotation.pages.map(normPath);
}

function targetsOf(annotation, side) {
  const plural = annotation[`${side}Targets`];
  const single = annotation[`${side}Target`];
  const list = Array.isArray(plural) ? plural : (plural ? [plural] : (single ? [single] : []));
  return list.map((target) => typeof target === 'string' ? { kind: 'element', selector: target } : (target || {}));
}

// A condition-free finding is reviewed for both site themes. A condition with siteTheme is tested
// in that theme only. The light-choice finding opts into the CSS-only dark-OS simulation, which is
// represented here by actually emulating a dark OS as well: the built page must apply the stored
// Light choice either way.
function conditionsFor(annotation) {
  const conditions = annotation.conditions || {};
  if (conditions.siteTheme) return [conditions];
  return [{ siteTheme: 'light' }, { siteTheme: 'dark' }];
}

const conditionKey = (conditions) => JSON.stringify(conditions);

function clippedByInset(el, getComputedStyle) {
  const clip = getComputedStyle(el).clipPath || '';
  const match = /^inset\(([^)]+)\)$/.exec(clip.trim());
  if (!match) return false;
  const parts = match[1].split(/\s+/).filter(Boolean);
  if (!parts.length || parts.some((part) => !part.endsWith('%'))) return false;
  const values = parts.map(parseFloat);
  let top, right, bottom, left;
  if (values.length === 1) [top, right, bottom, left] = [values[0], values[0], values[0], values[0]];
  else if (values.length === 2) [top, right, bottom, left] = [values[0], values[1], values[0], values[1]];
  else if (values.length === 3) [top, right, bottom, left] = [values[0], values[1], values[2], values[1]];
  else [top, right, bottom, left] = values;
  return top + bottom >= 100 || left + right >= 100;
}

async function startServer(publicBase) {
  const port = 8095 + Math.floor(Math.random() * 500);
  const prefix = new URL(publicBase).pathname.replace(/\/+$/, '');
  server = spawn(process.execPath, [path.join(here, 'serve.mjs'), outDir, String(port)], { stdio: 'ignore', env: { ...process.env, PREFIX: prefix } });
  base = `http://127.0.0.1:${port}${prefix}/`;
  for (let i = 0; i < 50; i++) {
    try { if ((await fetch(base + 'variants.json')).ok) return; } catch {}
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error('could not start the local server');
}

function addTargetCheck(jobs, annotation, side, page, conditions) {
  const id = `${side}|${page}|${conditionKey(conditions)}`;
  if (!jobs.has(id)) jobs.set(id, { side, page, conditions, entries: [] });
  for (const target of targetsOf(annotation, side)) {
    jobs.get(id).entries.push({ id: annotation.id, target });
  }
}

try {
  const data = JSON.parse(fs.readFileSync(path.join(outDir, 'variants.json'), 'utf8'));
  const manifest = JSON.parse(fs.readFileSync(path.join(outDir, 'annotations.json'), 'utf8'));
  const annotations = Array.isArray(manifest.annotations) ? manifest.annotations : [];
  if (!base) await startServer(data.public_base || 'http://127.0.0.1/');
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  let checked = 0;

  for (const variant of data.variants) {
    if (only && variant.slug !== only) continue;
    const applicable = annotations.filter((annotation) => matchesVariant(annotation, variant));

    // Every automated check should have at least one reviewed annotation in this variant; otherwise
    // "Show accessibility issues" silently covers less than the change claims.
    for (const checkId of variant.checks || []) {
      if (!applicable.some((annotation) => annotation.source && annotation.source.check === checkId)) {
        fail(`${variant.slug}: check ${checkId} has no annotation`);
      }
    }

    const jobs = new Map();
    for (const annotation of applicable) {
      for (const page of annotationPages(annotation, variant)) {
        for (const conditions of conditionsFor(annotation)) {
          addTargetCheck(jobs, annotation, 'before', page, conditions);
          addTargetCheck(jobs, annotation, 'after', page, conditions);
        }
      }
    }

    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await context.addInitScript(() => {
      const value = new URLSearchParams(location.search).get('__lab_theme');
      try {
        if (value === 'light' || value === 'dark') localStorage.setItem('theme', value);
        else if (value === 'follow') localStorage.removeItem('theme');
      } catch {}
    });
    const page = await context.newPage();
    page.on('pageerror', (error) => fail(`${variant.slug}: page error: ${error.message}`));

    for (const job of jobs.values()) {
      const { side, page: pagePath, conditions } = job;
      const root = side === 'before' ? `${base}before/${variant.before_sha}/` : `${base}after/${variant.slug}/`;
      await page.emulateMedia({ colorScheme: conditions.osTheme === 'dark' ? 'dark' : 'light' });
      await page.goto(`${root}${pagePath}?__lab_theme=${encodeURIComponent(conditions.siteTheme || 'follow')}`, { waitUntil: 'load' });

      // Wrong-condition coverage: the built page must really be in the site theme the annotation
      // was reviewed for, and the emulated OS must match when the finding records it.
      const applied = await page.evaluate(() => ({
        siteTheme: document.documentElement.getAttribute('data-theme'),
        osTheme: matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light',
      }));
      if (conditions.siteTheme && applied.siteTheme !== conditions.siteTheme) {
        fail(`${variant.slug} ${side} /${pagePath} ${conditionKey(conditions)}: page has data-theme=${applied.siteTheme}, expected ${conditions.siteTheme}`);
      }
      if (conditions.osTheme && applied.osTheme !== conditions.osTheme) {
        fail(`${variant.slug} ${side} /${pagePath} ${conditionKey(conditions)}: browser reports OS theme ${applied.osTheme}, expected ${conditions.osTheme}`);
      }

      const results = await page.evaluate((entries) => {
        const clipped = (el) => {
          const clip = getComputedStyle(el).clipPath || '';
          const match = /^inset\(([^)]+)\)$/.exec(clip.trim());
          if (!match) return false;
          const parts = match[1].split(/\s+/).filter(Boolean);
          if (!parts.length || parts.some((part) => !part.endsWith('%'))) return false;
          const values = parts.map(parseFloat);
          let top, right, bottom, left;
          if (values.length === 1) [top, right, bottom, left] = [values[0], values[0], values[0], values[0]];
          else if (values.length === 2) [top, right, bottom, left] = [values[0], values[1], values[0], values[1]];
          else if (values.length === 3) [top, right, bottom, left] = [values[0], values[1], values[2], values[1]];
          else [top, right, bottom, left] = values;
          return top + bottom >= 100 || left + right >= 100;
        };
        return entries.map(({ id, target }) => {
        const kind = target.kind || 'element';
        let els;
        try { els = [...document.querySelectorAll(target.selector)]; }
        catch { return { id, kind, selector: target.selector, state: 'invalid' }; }
        if (kind === 'missing') return { id, kind, selector: target.selector, count: els.length, state: els.length === 0 ? 'ok' : 'unexpected' };
        if (!els.length) return { id, kind, selector: target.selector, count: 0, state: 'missing' };
        if ((kind === 'element' || kind === 'region') && els.length !== 1) return { id, kind, selector: target.selector, count: els.length, state: 'ambiguous' };
        if (target.state === 'focus') {
          const active = els.includes(document.activeElement);
          const hidden = els.every((el) => clipped(el));
          return { id, kind, selector: target.selector, count: els.length, state: 'focus', active, clipped: hidden };
        }
        const invisible = els.filter((el) => {
          const style = getComputedStyle(el);
          const rect = el.getBoundingClientRect();
          return style.display === 'none' || style.visibility === 'hidden' || clipped(el) || rect.width <= 0 || rect.height <= 0;
        }).length;
        return { id, kind, selector: target.selector, count: els.length, state: invisible ? 'hidden' : 'ok', invisible };
        });
      }, job.entries);

      for (const result of results) {
        checked += 1;
        const where = `${variant.slug} ${side} /${pagePath} ${result.id}`;
        if (result.state === 'invalid') { fail(`${where}: invalid selector ${result.selector}`); continue; }
        if (result.state === 'unexpected') { fail(`${where}: expected no match for ${result.selector}, found ${result.count}`); continue; }
        if (result.state === 'missing') { fail(`${where}: target not found: ${result.selector}`); continue; }
        if (result.state === 'ambiguous') { fail(`${where}: selector matched ${result.count} elements: ${result.selector}`); continue; }
        if (result.state === 'hidden') { fail(`${where}: target is clipped or has no box: ${result.selector}`); continue; }
        if (result.state === 'focus') {
          if (!result.active) {
            // The state-dependent target must begin clipped and must be reachable with real Tab
            // presses. Never call .focus(): that would fake the state the reviewer is asked to test.
            if (!result.clipped) fail(`${where}: focus-only target is not clipped before it is focused: ${result.selector}`);
            let reached = false;
            for (let press = 0; press < 40 && !reached; press++) {
              await page.keyboard.press('Tab');
              reached = await page.evaluate((selector) => {
                try { return [...document.querySelectorAll(selector)].includes(document.activeElement); } catch { return false; }
              }, result.selector);
            }
            if (!reached) { fail(`${where}: no Tab stop reached the focus-only target: ${result.selector}`); continue; }
            const focused = await page.evaluate((selector) => {
              const el = [...document.querySelectorAll(selector)].find((candidate) => candidate === document.activeElement);
              if (!el) return null;
              const style = getComputedStyle(el);
              const rect = el.getBoundingClientRect();
              return { clipPath: style.clipPath, width: rect.width, height: rect.height };
            }, result.selector);
            if (!focused || focused.width <= 0 || focused.height <= 0 || (focused.clipPath && focused.clipPath !== 'none' && clippedByInset({ clipPath: focused.clipPath }, () => ({ clipPath: focused.clipPath })))) {
              fail(`${where}: focus did not reveal the target: ${result.selector}`);
            }
          }
        }
      }
    }

    await context.close();
    pass(`${variant.slug}: ${applicable.length} annotations resolved in the built before/after snapshots`);
  }

  await browser.close();
  if (failures.length) {
    console.error(`\n${failures.length} annotation test${failures.length === 1 ? '' : 's'} failed`);
    process.exitCode = 1;
  } else {
    console.log(`\nall ${checked} annotation targets resolved (${annotations.length} annotations, ${data.variants.length} variants)`);
  }
} finally {
  if (server) server.kill();
}
