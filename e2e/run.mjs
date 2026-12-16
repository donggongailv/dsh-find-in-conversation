#!/usr/bin/env node
/* Headless Chrome regression suite for dsh-find-in-conversation. */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const CLIENT = process.env.FIC_CLIENT || path.join(ROOT, 'client.js');
const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].filter(Boolean);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
};

function serve(res, file) {
  try {
    const data = fs.readFileSync(file);
    res.writeHead(200, {
      'content-type': MIME[path.extname(file)] || 'application/octet-stream',
      'cache-control': 'no-store',
    });
    res.end(data);
  } catch (error) {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    res.end(`not found: ${file}\n${error}`);
  }
}

async function startServer() {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    if (url.pathname === '/' || url.pathname === '/page.html')
      return serve(res, path.join(HERE, 'page.html'));
    if (url.pathname === '/favicon.ico') {
      res.writeHead(204);
      res.end();
      return;
    }
    if (url.pathname === '/fixture.js') return serve(res, path.join(HERE, 'fixture.js'));
    if (url.pathname === '/plugin/client.js') return serve(res, CLIENT);
    if (url.pathname === '/vendor/react.js') {
      return serve(res, path.join(ROOT, 'node_modules/react/umd/react.development.js'));
    }
    if (url.pathname === '/vendor/react-dom.js') {
      return serve(res, path.join(ROOT, 'node_modules/react-dom/umd/react-dom.development.js'));
    }
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('not found');
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  return { server, baseUrl: `http://127.0.0.1:${port}` };
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function assertCount(snap, expected, label) {
  assert(snap.count.text === expected, `${label}: count "${snap.count.text}" != "${expected}"`);
}

const scenarios = [];
const scenario = (id, title, fn) => scenarios.push({ id, title, fn });

const mount = (page, options) => page.evaluate((opts) => window.__E2E__.mount(opts), options);
const snapshot = (page) => page.evaluate(() => window.__E2E__.snapshot());
const openSearch = (page, query, timeout) =>
  page.evaluate(([q, t]) => window.__E2E__.openSearch(q, t), [query, timeout ?? 6000]);
const search = (page, query, timeout) =>
  page.evaluate(([q, t]) => window.__E2E__.search(q, t), [query, timeout ?? 6000]);
const pressG = (page, options = {}) =>
  page.evaluate((opts) => window.__E2E__.pressG(opts), options);

scenario(
  'baseline',
  'Cmd+G reveals offscreen targets and wraps back to the first',
  async (page) => {
    await mount(page, { fixture: 'rows', rowCount: 4 });
    let snap = await openSearch(page, 'needle');
    assertCount(snap, '1 of 4', 'open');
    assert(snap.active?.rect?.width > 0, 'active range should have geometry');
    assert(snap.active?.fitsClip && snap.active?.visible, 'first match should be visible');
    await pressG(page);
    snap = await snapshot(page);
    assertCount(snap, '2 of 4', 'next');
    await pressG(page);
    snap = await snapshot(page);
    assertCount(snap, '3 of 4', 'next offscreen');
    assert(snap.scrollTop > 0, 'offscreen target should scroll');
    assert(snap.active?.fitsClip && snap.active?.visible, 'third match should be visible');
    await pressG(page);
    await pressG(page);
    snap = await snapshot(page);
    assertCount(snap, '1 of 4', 'wrap');
    assert(snap.toast, 'wrap should show the toast');
    assert(snap.scrollTop === 0, 'wrap should scroll back to the first match');
  },
);

scenario(
  'whitespace',
  'Whitespace-only nodes preserve phrases and do not join words',
  async (page) => {
    await mount(page, { fixture: 'phrase' });
    let snap = await openSearch(page, 'alpha beta');
    assertCount(snap, '1 of 1', 'inline phrase');
    assert(snap.active?.text === 'alpha beta', `active text "${snap.active?.text}"`);
    await search(page, 'alphabeta');
    snap = await snapshot(page);
    assertCount(snap, '0 of 0', 'joined words must not match');
    await search(page, 'gamma');
    snap = await snapshot(page);
    assertCount(snap, '1 of 1', 'code line');
    await search(page, 'gammadelta');
    snap = await snapshot(page);
    assertCount(snap, '0 of 0', 'joined code lines must not match');
  },
);

scenario(
  'nested-offscreen',
  'Nested scroller wholly outside the viewport still reveals its target',
  async (page) => {
    await mount(page, { fixture: 'nested', innerHeight: 200 });
    await openSearch(page, 'needle');
    await pressG(page);
    await pressG(page);
    await page.evaluate(() => {
      document.querySelector('[data-conversation-scroll]').scrollTop = 1500;
    });
    await page.evaluate(() => window.__E2E__.waitFrames(2));
    await pressG(page);
    const snap = await snapshot(page);
    assertCount(snap, '4 of 30', 'nested target');
    const inner = snap.inner[0];
    assert(inner && inner.scrollTop > 0, `inner scroller should move (was ${inner?.scrollTop})`);
    assert(snap.active?.fitsClip && snap.active?.visible, 'target should be visible');
    assert(
      snap.active?.rect.top >= inner.rect.top && snap.active?.rect.bottom <= inner.rect.bottom,
      'target should be inside the inner scroller',
    );
    assert(
      snap.active?.hit?.tag === 'P' && /fic-tall-p/.test(snap.active?.hit?.cls),
      `hit should be the target text, got ${JSON.stringify(snap.active?.hit)}`,
    );
  },
);

scenario(
  'inner-sticky',
  'Nested scroller reveals a target covered by its own sticky header',
  async (page) => {
    await mount(page, { fixture: 'nested', innerHeight: 260, innerSticky: true });
    await openSearch(page, 'needle');
    await pressG(page);
    await page.evaluate(() => {
      const inner = document.querySelector('[data-step-process-body]');
      const innerTop = inner.getBoundingClientRect().top;
      const target = window.__E2E__.textRanges('needle')[2];
      inner.scrollTop += target.getBoundingClientRect().top - (innerTop + 24);
    });
    await page.evaluate(() => window.__E2E__.waitFrames(2));
    await pressG(page);
    const snap = await snapshot(page);
    assertCount(snap, '3 of 30', 'sticky target');
    assert(snap.active?.fitsClip && snap.active?.visible, 'target should be visible');
    assert(
      !snap.active?.hit?.isInnerSticky,
      `target is still covered by ${JSON.stringify(snap.active?.hit)}`,
    );
    const overlapsBanner = await page.evaluate(() => {
      const banner = document.querySelector('.fic-inner-sticky');
      const highlight =
        CSS.highlights.get('dsh-fic-active-pulse') || CSS.highlights.get('dsh-fic-active');
      const range = highlight ? [...highlight][0] : null;
      if (!banner || !range) return true;
      const b = banner.getBoundingClientRect();
      const r = range.getBoundingClientRect();
      return r.top < b.bottom && r.bottom > b.top;
    });
    assert(!overlapsBanner, 'active range overlaps the inner sticky banner');
  },
);

scenario(
  'stale-streaming',
  'Cmd+G after a synchronous DOM replacement rescans and reveals the target',
  async (page) => {
    await mount(page, { fixture: 'rows', rowCount: 3 });
    await openSearch(page, 'needle');
    await pressG(page);
    await page.evaluate(() => {
      const row = document.querySelector('[data-row-index="2"] .fic-text');
      row.replaceChildren(document.createTextNode('row 2: needle'));
      // Dispatch in the same task so MutationObserver.takeRecords() handles it.
      window.__E2E__.pressKey('g');
    });
    await page.evaluate(() => window.__E2E__.waitFrames(2));
    await page.evaluate(() => window.__E2E__.sleep(60));
    const snap = await snapshot(page);
    assertCount(snap, '3 of 3', 'stale refresh');
    assert(snap.active?.text === 'needle', `active text "${snap.active?.text}"`);
    assert(
      snap.active?.rect?.width > 0 && snap.active?.fitsClip,
      'active range should be measurable',
    );
    assert(
      snap.active?.hit?.tag === 'P',
      `hit should be the target text, got ${JSON.stringify(snap.active?.hit)}`,
    );
  },
);

scenario(
  'scope-katex',
  'Search keeps visible KaTeX and excludes chrome and hidden math',
  async (page) => {
    await mount(page, { fixture: 'scope' });
    let snap = await openSearch(page, 'needle');
    assertCount(snap, '1 of 2', 'scope total');
    await search(page, 'needle_visible');
    snap = await snapshot(page);
    assertCount(snap, '1 of 1', 'visible math');
    assert(snap.active?.text === 'needle_visible', `visible math text "${snap.active?.text}"`);
    assert(snap.active?.fitsClip && snap.active?.visible, 'the math match should be visible');
    for (const query of [
      'needle_mathml',
      'needle_excluded',
      'needle_sr',
      'needle_vh',
      'needle_banner',
      'needle_history',
      'needle_toolbar',
      'needle_nav',
      'needle_tooltip',
      'needle aside',
      'needle panel',
    ]) {
      await search(page, query);
      snap = await snapshot(page);
      assertCount(snap, '0 of 0', `excluded "${query}"`);
    }
  },
);

scenario('focus', 'Bar buttons keep keyboard focus in the search input', async (page) => {
  await mount(page, { fixture: 'rows', rowCount: 3 });
  await openSearch(page, 'needle');
  await page.click('.dsh-fic-nav .dsh-fic-icon-button:last-child');
  await page.evaluate(() => window.__E2E__.waitFrames(2));
  let snap = await snapshot(page);
  assert(snap.inputFocused, `focus moved to ${JSON.stringify(snap.activeElement)} after next`);
  await page.click('.dsh-fic-options .dsh-fic-toggle:last-child');
  await page.evaluate(() => window.__E2E__.waitFrames(2));
  snap = await snapshot(page);
  assert(snap.inputFocused, `focus moved to ${JSON.stringify(snap.activeElement)} after toggle`);
});

scenario('cap', 'The 5000-match cap does not jump away or wrap', async (page) => {
  await mount(page, { fixture: 'cap', scrollToBottom: true });
  const before = await snapshot(page);
  let snap = await openSearch(page, 'needle', 15000);
  assert(snap.count.truncated, `count "${snap.count.text}" should be truncated`);
  assert(snap.count.current === 5000 && snap.count.total === 5000, `count "${snap.count.text}"`);
  assert(
    snap.scrollTop === before.scrollTop,
    `opening moved the viewport ${before.scrollTop} -> ${snap.scrollTop}`,
  );
  await pressG(page);
  snap = await snapshot(page);
  assertCount(snap, '5000 of 5000+', 'at cap next');
  assert(snap.scrollTop === before.scrollTop && !snap.toast, 'next at cap should be a no-op');
  await pressG(page, { shift: true });
  snap = await snapshot(page);
  assertCount(snap, '4999 of 5000+', 'at cap previous');
  assert(snap.scrollTop < before.scrollTop, 'previous at cap should scroll to the target');
});

async function main() {
  const filters = process.argv.slice(2).filter((arg) => !arg.startsWith('-'));
  const selected = scenarios.filter(
    (item) => filters.length === 0 || filters.some((filter) => item.id.startsWith(filter)),
  );
  if (selected.length === 0) {
    console.error(`No matching scenarios. Available: ${scenarios.map((s) => s.id).join(', ')}`);
    process.exit(2);
  }
  const chrome = CHROME_CANDIDATES.find((candidate) => fs.existsSync(candidate));
  if (!chrome) {
    console.error(
      `Chrome not found. Tried:\n  ${CHROME_CANDIDATES.join('\n  ')}\nSet CHROME_PATH.`,
    );
    process.exit(2);
  }
  const server = await startServer();
  const browser = await puppeteer.launch({
    executablePath: chrome,
    headless: true,
    defaultViewport: { width: 1280, height: 900, deviceScaleFactor: 1 },
    args: [
      '--no-sandbox',
      '--disable-gpu',
      '--window-size=1280,900',
      '--disable-background-timer-throttling',
      '--disable-backgrounding-occluded-windows',
      '--disable-renderer-backgrounding',
    ],
  });
  let failed = 0;
  try {
    for (const item of selected) {
      const started = Date.now();
      const page = await browser.newPage();
      const errors = [];
      page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
      page.on('console', (message) => {
        if (message.type() === 'error') errors.push(`console: ${message.text()}`);
      });
      await page.setViewport({ width: 1280, height: 900, deviceScaleFactor: 1 });
      try {
        await page.goto(server.baseUrl, { waitUntil: 'load', timeout: 20000 });
        await page.waitForFunction(
          () => !!(window.__E2E__ && window.__def && window.React && window.ReactDOM),
          { timeout: 20000 },
        );
        await item.fn(page);
        const stateErrors = await page.evaluate(() => window.__E2E__.snapshot().errors);
        assert(stateErrors.length === 0, `plugin errors: ${stateErrors.join(' | ')}`);
        assert(errors.length === 0, `browser errors: ${errors.join(' | ')}`);
        console.log(`PASS ${item.id} — ${item.title} (${Date.now() - started}ms)`);
      } catch (error) {
        failed += 1;
        console.error(`FAIL ${item.id} — ${item.title}\n  ${error.message}`);
        if (errors.length > 0) console.error(`  browser errors: ${errors.join(' | ')}`);
      } finally {
        await page.close();
      }
    }
  } finally {
    await browser.close();
    await new Promise((resolve) => server.server.close(resolve));
  }
  console.log(`\n${selected.length - failed}/${selected.length} scenarios passed`);
  process.exit(failed === 0 ? 0 : 1);
}

await main();
