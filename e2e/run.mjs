#!/usr/bin/env node
/* Headless Chrome regression suite for dsh-find-in-conversation. */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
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

async function buildBrowserRuntime() {
  const result = await build({
    stdin: {
      contents: `import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { createRoot } from 'react-dom/client';
window.React = React;
window.ReactDOM = { ...ReactDOM, createRoot };`,
      resolveDir: ROOT,
      sourcefile: 'e2e/browser-runtime.js',
      loader: 'js',
    },
    bundle: true,
    format: 'iife',
    platform: 'browser',
    define: { 'process.env.NODE_ENV': '"development"' },
    write: false,
    logLevel: 'silent',
  });
  return result.outputFiles[0].text;
}

async function startServer(browserRuntime) {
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
      res.writeHead(200, {
        'content-type': 'text/javascript; charset=utf-8',
        'cache-control': 'no-store',
      });
      return res.end(browserRuntime);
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
    assertCount(snap, '1/4', 'open');
    assert(snap.active?.rect?.width > 0, 'active range should have geometry');
    assert(snap.active?.fitsClip && snap.active?.visible, 'first match should be visible');
    assert(
      snap.documentPortal && snap.barInPortal,
      'bar should render through the document portal',
    );
    assert(snap.highlights.all === 4, `all-match highlight count ${snap.highlights.all} != 4`);
    assert(
      snap.highlights.active + snap.highlights.pulse === 1,
      'exactly one active/pulse overlay highlight',
    );
    await pressG(page);
    snap = await snapshot(page);
    assertCount(snap, '2/4', 'next');
    assert(snap.highlights.all === 4, 'active change must not rebuild the all-match highlight');
    await pressG(page);
    snap = await snapshot(page);
    assertCount(snap, '3/4', 'next offscreen');
    assert(snap.scrollTop > 0, 'offscreen target should scroll');
    assert(snap.active?.fitsClip && snap.active?.visible, 'third match should be visible');
    await pressG(page);
    await pressG(page);
    snap = await snapshot(page);
    assertCount(snap, '1/4', 'wrap');
    assert(snap.toast, 'wrap should show the toast');
    assert(snap.scrollTop === 0, 'wrap should scroll back to the first match');
  },
);

scenario(
  'strict-mode',
  'Controller lifecycle survives StrictMode remounts and reopening keeps the query',
  async (page) => {
    await mount(page, { fixture: 'rows', rowCount: 4, strict: true });
    let snap = await openSearch(page, 'needle');
    assertCount(snap, '1/4', 'strict open');
    assert(snap.highlights.all === 4, `strict all highlight count ${snap.highlights.all} != 4`);
    await pressG(page);
    snap = await snapshot(page);
    assertCount(snap, '2/4', 'strict next');
    await page.evaluate(() => window.__E2E__.pressKey('Escape'));
    await page.evaluate(() =>
      window.__E2E__.waitFor(() => !document.querySelector('.dsh-fic-bar'), 2500, 'bar closed'),
    );
    await page.evaluate(() => window.__E2E__.pressKey('f'));
    await page.evaluate(() =>
      window.__E2E__.waitFor(
        () =>
          !!document.querySelector('.dsh-fic-input') &&
          document.activeElement === document.querySelector('.dsh-fic-input'),
        2500,
        'strict reopened',
      ),
    );
    snap = await snapshot(page);
    assertCount(snap, '1/4', 'strict reopened');
    assert(snap.highlights.all === 4, 'reopened highlight count');
  },
);

scenario(
  'whitespace',
  'Whitespace-only nodes preserve phrases and do not join words',
  async (page) => {
    await mount(page, { fixture: 'phrase' });
    let snap = await openSearch(page, 'alpha beta');
    assertCount(snap, '1/1', 'inline phrase');
    assert(snap.active?.text === 'alpha beta', `active text "${snap.active?.text}"`);
    await search(page, 'alphabeta');
    snap = await snapshot(page);
    assertCount(snap, '0/0', 'joined words must not match');
    await search(page, 'gamma');
    snap = await snapshot(page);
    assertCount(snap, '1/1', 'code line');
    await search(page, 'gammadelta');
    snap = await snapshot(page);
    assertCount(snap, '0/0', 'joined code lines must not match');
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
    assertCount(snap, '4/30', 'nested target');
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
    assertCount(snap, '3/30', 'sticky target');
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
  'inner-sticky-partial',
  'A match only partly covered by a sticky header still scrolls clear',
  async (page) => {
    await mount(page, { fixture: 'nested', innerHeight: 260, innerSticky: true });
    await openSearch(page, 'needle');
    await pressG(page);
    await page.evaluate(() => {
      const inner = document.querySelector('[data-step-process-body]');
      const innerTop = inner.getBoundingClientRect().top;
      const target = window.__E2E__.textRanges('needle')[2];
      // Target top overlaps the 44px banner by 6px; its center stays below the banner.
      inner.scrollTop += target.getBoundingClientRect().top - (innerTop + 39);
    });
    await page.evaluate(() => window.__E2E__.waitFrames(2));
    await pressG(page);
    const snap = await snapshot(page);
    assertCount(snap, '3/30', 'partial sticky target');
    assert(snap.active?.fitsClip && snap.active?.visible, 'target should be visible');
    const state = await page.evaluate(() => {
      const banner = document.querySelector('.fic-inner-sticky');
      const highlight =
        CSS.highlights.get('dsh-fic-active-pulse') || CSS.highlights.get('dsh-fic-active');
      const range = highlight ? [...highlight][0] : null;
      if (!banner || !range) return { overlaps: true, hitBanner: true };
      const b = banner.getBoundingClientRect();
      const r = range.getBoundingClientRect();
      const hit = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2);
      return {
        overlaps: r.top < b.bottom && r.bottom > b.top,
        hitBanner: !!(hit && hit.closest('.fic-inner-sticky')),
      };
    });
    assert(!state.overlaps, 'active range still overlaps the inner sticky banner');
    assert(!state.hitBanner, 'active range center is hit-tested on the inner sticky banner');
  },
);

scenario(
  'shortcuts',
  'Shortcut and Escape ownership respects overlays, composer, header and other inputs',
  async (page) => {
    await mount(page, { fixture: 'rows', rowCount: 4 });
    // Cmd/Ctrl+F from a conversation header button opens the bar. Mirror DSH's
    // structure where the header and session root share an ancestor two levels up.
    await page.evaluate(() => {
      const panel = document.querySelector('.panel');
      const root = panel.querySelector('.conversation-root');
      const outer = document.createElement('div');
      outer.style.display = 'contents';
      const slot = document.createElement('div');
      slot.style.display = 'contents';
      const header = document.createElement('header');
      header.setAttribute('data-window-drag', '');
      const button = document.createElement('button');
      button.id = 'header-button';
      button.textContent = 'header action';
      header.appendChild(button);
      outer.append(header, slot);
      slot.append(root);
      panel.prepend(outer);
      button.focus();
    });
    await page.evaluate(() => window.__E2E__.pressKey('f'));
    await page.evaluate(() =>
      window.__E2E__.waitFor(
        () =>
          !!document.querySelector('.dsh-fic-input') &&
          document.activeElement === document.querySelector('.dsh-fic-input'),
        2500,
        'bar opened from header',
      ),
    );
    await search(page, 'needle');
    let snap = await snapshot(page);
    assertCount(snap, '1/4', 'opened from header');

    // Escape inside the composer belongs to the composer.
    await page.evaluate(() => {
      const card = document.querySelector('.composer-card');
      card.tabIndex = -1;
      card.focus();
    });
    await page.evaluate(() => window.__E2E__.pressKey('Escape'));
    await page.evaluate(() => window.__E2E__.waitFrames(2));
    snap = await snapshot(page);
    assert(snap.bar, 'Escape in the composer must not close the find bar');

    // Escape inside a modal dialog belongs to the dialog.
    await page.evaluate(() => {
      const dialog = document.createElement('div');
      dialog.id = 'modal';
      dialog.setAttribute('role', 'dialog');
      dialog.setAttribute('aria-modal', 'true');
      dialog.tabIndex = -1;
      dialog.textContent = 'dialog';
      document.body.appendChild(dialog);
      dialog.focus();
    });
    await page.evaluate(() => window.__E2E__.pressKey('Escape'));
    await page.evaluate(() => window.__E2E__.waitFrames(2));
    snap = await snapshot(page);
    assert(snap.bar, 'Escape in a dialog must not close the find bar');

    // Cmd/Ctrl+G while focus is in another input leaves the count alone.
    await page.evaluate(() => {
      const input = document.createElement('input');
      input.id = 'outside-input';
      document.body.appendChild(input);
      input.focus();
    });
    await page.evaluate(() => window.__E2E__.pressKey('g'));
    await page.evaluate(() => window.__E2E__.waitFrames(2));
    snap = await snapshot(page);
    assertCount(snap, '1/4', 'Cmd+G outside conversation');
    // Cmd/Ctrl+F from another input neither closes nor steals focus.
    await page.evaluate(() => window.__E2E__.pressKey('f'));
    await page.evaluate(() => window.__E2E__.waitFrames(2));
    const activeId = await page.evaluate(() => document.activeElement?.id);
    assert(activeId === 'outside-input', `focus moved to "${activeId}"`);
    snap = await snapshot(page);
    assert(snap.bar, 'find bar should stay open');

    // Escape in the find bar itself closes it.
    await page.evaluate(() => document.querySelector('.dsh-fic-input').focus());
    await page.evaluate(() => window.__E2E__.pressKey('Escape'));
    await page.evaluate(() =>
      window.__E2E__.waitFor(() => !document.querySelector('.dsh-fic-bar'), 2500, 'bar closed'),
    );
    snap = await snapshot(page);
    assert(snap.bar === null, 'Escape in the find bar should close it');
  },
);

scenario(
  'turn-rail',
  'Clicking a turn-rail mark re-anchors the next Cmd+G from the new viewport',
  async (page) => {
    await mount(page, { fixture: 'rows', rowCount: 8 });
    await openSearch(page, 'needle');
    await pressG(page);
    await page.evaluate(() => {
      const nav = document.createElement('nav');
      const button = document.createElement('button');
      button.id = 'rail-button';
      button.textContent = 'turn 1';
      button.style.cssText =
        'position:fixed;left:10px;top:10px;width:80px;height:24px;z-index:1000';
      button.addEventListener('click', () => {
        document.querySelector('[data-conversation-scroll]').scrollTop = 2000;
      });
      nav.appendChild(button);
      window.__E2E__.rootEl().appendChild(nav);
    });
    await page.click('#rail-button');
    await page.evaluate(() => window.__E2E__.waitFrames(2));
    await page.evaluate(() => window.__E2E__.sleep(60));
    await pressG(page);
    const snap = await snapshot(page);
    assertCount(snap, '6/8', 'after turn-rail jump');
    assert(
      snap.scrollTop >= 2000,
      `viewport should stay at the rail target, got ${snap.scrollTop}`,
    );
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
      // Dispatch in the same task so navigation rescans before moving.
      window.__E2E__.pressKey('g');
    });
    await page.evaluate(() => window.__E2E__.waitFrames(2));
    await page.evaluate(() => window.__E2E__.sleep(60));
    const snap = await snapshot(page);
    assertCount(snap, '3/3', 'stale refresh');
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
    assertCount(snap, '1/2', 'scope total');
    await search(page, 'needle_visible');
    snap = await snapshot(page);
    assertCount(snap, '1/1', 'visible math');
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
      'needle_outside_flow',
    ]) {
      await search(page, query);
      snap = await snapshot(page);
      assertCount(snap, '0/0', `excluded "${query}"`);
    }
  },
);

scenario('focus', 'Bar buttons keep keyboard focus in the search input', async (page) => {
  await mount(page, { fixture: 'rows', rowCount: 3 });
  await openSearch(page, 'needle');
  const controls = await page.evaluate(() =>
    [...document.querySelectorAll('.dsh-fic-options .dsh-fic-toggle')].map((button) => ({
      title: button.getAttribute('title'),
      ariaLabel: button.getAttribute('aria-label'),
      pressed: button.getAttribute('aria-pressed'),
      text: button.textContent.trim(),
      svg: !!button.querySelector('svg'),
    })),
  );
  assert(controls.length === 2, `expected two option toggles, got ${controls.length}`);
  assert(
    controls[0].title === null &&
      controls[0].ariaLabel === 'Highlight all' &&
      controls[0].pressed === 'true' &&
      controls[0].svg &&
      controls[0].text === '',
    `highlight-all toggle: ${JSON.stringify(controls[0])}`,
  );
  assert(
    controls[1].title === null &&
      controls[1].ariaLabel === 'Match case' &&
      controls[1].pressed === 'false' &&
      controls[1].svg &&
      controls[1].text === '',
    `match-case toggle: ${JSON.stringify(controls[1])}`,
  );
  let snap = await snapshot(page);
  assert(
    snap.count.text === '1/3' && snap.count.label === '1 of 3',
    `count should be compact with a full aria label: ${JSON.stringify(snap.count)}`,
  );
  await page.click('.dsh-fic-nav .dsh-fic-icon-button:last-child');
  await page.evaluate(() => window.__E2E__.waitFrames(2));
  snap = await snapshot(page);
  assert(snap.inputFocused, `focus moved to ${JSON.stringify(snap.activeElement)} after next`);
  await page.click('.dsh-fic-options .dsh-fic-toggle:last-child');
  await page.evaluate(() => window.__E2E__.waitFrames(2));
  snap = await snapshot(page);
  assert(snap.inputFocused, `focus moved to ${JSON.stringify(snap.activeElement)} after toggle`);
  const pressed = await page.evaluate(() =>
    [...document.querySelectorAll('.dsh-fic-options .dsh-fic-toggle')].map((button) =>
      button.getAttribute('aria-pressed'),
    ),
  );
  assert(
    pressed[1] === 'true',
    `match-case toggle should be pressed, got ${JSON.stringify(pressed)}`,
  );
});

scenario('tooltips', 'All icon buttons show immediate custom tooltips', async (page) => {
  const waitForTooltip = async (predicate, label, timeout = 2500) => {
    const started = Date.now();
    for (;;) {
      const snap = await snapshot(page);
      if (snap.tooltip && snap.tooltip.visible && predicate(snap.tooltip.text)) return snap.tooltip;
      if (Date.now() - started > timeout) {
        throw new Error(`tooltip "${label}" timed out: ${JSON.stringify(snap.tooltip)}`);
      }
      await page.evaluate(() => window.__E2E__.sleep(25));
    }
  };
  const hoverAndCheck = async (selector, predicate, label) => {
    await page.mouse.move(640, 500);
    await page.hover(selector);
    const tip = await waitForTooltip(predicate, label);
    assert(
      tip.rect.left >= 0 && tip.rect.right <= 1280 && tip.rect.top >= 0 && tip.rect.bottom <= 900,
      `tooltip "${label}" out of viewport: ${JSON.stringify(tip.rect)}`,
    );
    await page.mouse.move(640, 500);
    await page.evaluate(
      (name) =>
        window.__E2E__.waitFor(
          () => !document.querySelector('.dsh-fic-tooltip'),
          2000,
          `tooltip "${name}" hidden`,
        ),
      label,
    );
    return tip;
  };

  await mount(page, { fixture: 'rows', rowCount: 3 });
  const triggerTip = await hoverAndCheck(
    '.dsh-fic-trigger',
    (text) => /^Search conversation \((⌘F|Ctrl\+F)\)$/.test(text),
    'trigger',
  );
  assert(triggerTip.text.includes('Search conversation'), `trigger tip "${triggerTip.text}"`);
  let snap = await snapshot(page);
  assert(!snap.bar, 'hovering the trigger must not open the bar');

  await openSearch(page, 'needle');
  await hoverAndCheck(
    '.dsh-fic-nav .dsh-fic-icon-button:first-child',
    (text) => /^Previous match \((⇧⌘G|Ctrl\+Shift\+G)\)$/.test(text),
    'previous',
  );
  await hoverAndCheck(
    '.dsh-fic-nav .dsh-fic-icon-button:last-child',
    (text) => /^Next match \((⌘G|Ctrl\+G)\)$/.test(text),
    'next',
  );
  await hoverAndCheck(
    '.dsh-fic-options .dsh-fic-toggle:first-child',
    (text) => text === 'Highlight all',
    'highlight all',
  );
  await hoverAndCheck(
    '.dsh-fic-options .dsh-fic-toggle:last-child',
    (text) => text === 'Match case',
    'match case',
  );
  await hoverAndCheck(
    '.dsh-fic-bar > .dsh-fic-icon-button:last-child',
    (text) => text === 'Close search',
    'close',
  );

  // Keyboard focus shows the same tooltip.
  await page.evaluate(() =>
    document.querySelector('.dsh-fic-options .dsh-fic-toggle:first-child').focus(),
  );
  await waitForTooltip((text) => text === 'Highlight all', 'focused highlight all');
  await page.evaluate(() => document.activeElement.blur());
  await page.evaluate(() =>
    window.__E2E__.waitFor(
      () => !document.querySelector('.dsh-fic-tooltip'),
      2000,
      'focus tooltip hidden',
    ),
  );

  // Disabled previous/next remain hoverable for their tooltips.
  await search(page, 'missing');
  await page.mouse.move(640, 500);
  const prevState = await page.evaluate(() => {
    const button = document.querySelector('.dsh-fic-nav .dsh-fic-icon-button:first-child');
    return { ariaDisabled: button.getAttribute('aria-disabled'), disabled: button.disabled };
  });
  assert(
    prevState.ariaDisabled === 'true' && prevState.disabled === false,
    `disabled prev should stay hoverable: ${JSON.stringify(prevState)}`,
  );
  await hoverAndCheck(
    '.dsh-fic-nav .dsh-fic-icon-button:first-child',
    (text) => /^Previous match \((⇧⌘G|Ctrl\+Shift\+G)\)$/.test(text),
    'disabled previous',
  );
  snap = await snapshot(page);
  assert(snap.count.text === '0/0', `disabled buttons should not navigate: ${snap.count.text}`);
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
  assertCount(snap, '5000/5000+', 'at cap next');
  assert(snap.scrollTop === before.scrollTop && !snap.toast, 'next at cap should be a no-op');
  await pressG(page, { shift: true });
  snap = await snapshot(page);
  assertCount(snap, '4999/5000+', 'at cap previous');
  assert(snap.scrollTop < before.scrollTop, 'previous at cap should scroll to the target');
});

scenario(
  'config-cap',
  'The maxMatches config limits indexing and keeps cap navigation bounded',
  async (page) => {
    await mount(page, {
      fixture: 'cap',
      scrollToBottom: true,
      config: { maxMatches: 12 },
    });
    const before = await snapshot(page);
    let snap = await openSearch(page, 'needle', 15000);
    assertCount(snap, '12/12+', 'config cap open');
    assert(snap.scrollTop === before.scrollTop, 'config cap must not jump the viewport');
    await pressG(page);
    snap = await snapshot(page);
    assertCount(snap, '12/12+', 'config cap next');
    assert(snap.scrollTop === before.scrollTop && !snap.toast, 'config cap next should be a no-op');
  },
);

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
  const server = await startServer(await buildBrowserRuntime());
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
        const reactVersion = await page.evaluate(() => window.React?.version);
        assert(
          /^19\./.test(reactVersion || ''),
          `e2e runtime should match DSH React 19, got ${reactVersion}`,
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
