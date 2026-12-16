/* Browser-side fixture and helpers for the find plugin e2e suite. */
(() => {
  const SESSION_ID = 'e2e-session';
  const NS = 'dsh-find-in-conversation';
  const ROW_HEIGHT = 520;
  const ROW_COUNT = 4;
  const DICTS = {
    'search.placeholder': 'Search this conversation',
    'search.label': 'Search this conversation',
    'search.open': 'Search conversation',
    'search.previous': 'Previous match',
    'search.next': 'Next match',
    'search.matchCase': 'Match case',
    'search.highlightAll': 'Highlight all',
    'search.close': 'Close search',
    'search.count': '{current}/{total}',
    'search.countLabel': '{current} of {total}',
    'search.wrappedToFirst': 'Looped to first match',
    'search.wrappedToLast': 'Looped to last match',
  };

  const CSS = `
    html, body { margin: 0; height: 100%; overflow: hidden; }
    *, *::before, *::after { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Helvetica Neue", Arial, sans-serif;
      font-size: 15px; line-height: 24px; color: #111827; background: #fff;
    }
    #app { height: 100vh; width: 100vw; display: flex; overflow: hidden; }
    .sidebar { width: 240px; flex: none; background: #f6f7f8; border-right: 1px solid #e5e7eb; }
    .main { flex: 1; min-width: 0; min-height: 0; display: flex; flex-direction: column; }
    .topbar { height: 48px; flex: none; border-bottom: 1px solid #e5e7eb; }
    .panel { flex: 1; min-height: 0; display: flex; flex-direction: column; padding: 0 24px 24px; }
    .conversation-root {
      position: relative; flex: 1; min-height: 0; display: flex; flex-direction: column;
      overflow: visible clip;
    }
    .chat-frame { position: relative; flex: 1; min-height: 0; min-width: 0; display: flex; flex-direction: column; }
    .scroll-body {
      min-height: 0; flex: 1; overflow-y: auto; overflow-x: clip; display: flex; flex-direction: column;
      padding: 64px 32px 0;
    }
    .views { flex: none; display: flex; flex-direction: column; }
    .column { width: 100%; max-width: 880px; margin: 0 auto; display: flex; flex-direction: column; }
    .fic-row { flex: none; height: ${ROW_HEIGHT}px; padding: 24px 0 0; }
    .fic-row.auto { height: auto; padding: 24px 0; }
    .fic-text { margin: 0; font-size: 15px; line-height: 24px; }
    .composer-seat {
      flex: none; position: sticky; bottom: 0; z-index: 9; height: 120px; margin-top: auto;
      background: linear-gradient(180deg, rgba(255,255,255,0) 0px, #fff 36px);
      display: flex; align-items: flex-end; padding: 0 0 16px;
    }
    .composer-card {
      width: 100%; height: 64px; border: 1px solid #d1d5db; border-radius: 16px; background: #fff;
      padding: 12px 16px; color: #6b7280; font-size: 14px;
    }
    .fic-group { flex: none; margin: 0 0 20px; }
    .fic-group-header { height: 36px; display: flex; align-items: center; color: #374151; font-size: 13px; }
    .fic-inner {
      max-height: 200px; overflow-y: auto; overflow-x: hidden; border: 1px solid #d1d5db;
      border-radius: 8px; background: #fafafa;
    }
    .fic-tall-p, .fic-tall-pre { margin: 0; padding: 0; font-size: 15px; line-height: 24px; white-space: pre-wrap; }
    .fic-inner-sticky {
      position: sticky; top: 0; z-index: 30; height: 44px; display: flex; align-items: center;
      padding: 0 14px; background: #fff; border-bottom: 1px solid #cbd5e1;
      font-size: 13px; line-height: 20px; color: #334155;
    }
    .fic-panel {
      position: absolute; right: 12px; width: 190px; background: #fff; border: 1px solid #cbd5e1;
      border-radius: 8px; padding: 10px; z-index: 8; font-size: 13px; line-height: 20px; color: #334155;
    }
    .fic-chrome { flex: none; padding: 8px 0; color: #64748b; font-size: 13px; }
    .fic-chrome > * { margin: 4px 0; }
    .katex-mathml {
      position: absolute; clip: rect(1px, 1px, 1px, 1px);
      padding: 0; border: 0; height: 1px; width: 1px; overflow: hidden;
    }
  `;

  const state = {
    mounted: false,
    reactRoot: null,
    component: null,
    disposers: [],
    shell: null,
    fixture: null,
    errors: [],
  };

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const waitFrames = (count = 2) =>
    new Promise((resolve) => {
      let left = count;
      const step = () => {
        left -= 1;
        if (left <= 0) resolve();
        else requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });

  // Mirrors DSH's useDocumentPortal: a body-level [data-document-portal] layer.
  const DocumentPortal = ({ children }) => {
    const [layer] = window.React.useState(() => {
      const element = document.createElement('div');
      element.setAttribute('data-document-portal', '');
      element.style.display = 'contents';
      return element;
    });
    window.React.useLayoutEffect(() => {
      document.body.append(layer);
      return () => layer.remove();
    }, [layer]);
    return window.ReactDOM.createPortal(children, layer);
  };
  const useDocumentPortal = () => DocumentPortal;

  function isApple() {
    return (
      /Mac|iPhone|iPad|iPod/.test(navigator.platform || '') || /Mac OS X/.test(navigator.userAgent)
    );
  }

  function ensureStyle() {
    let style = document.getElementById('e2e-style');
    if (!style) {
      style = document.createElement('style');
      style.id = 'e2e-style';
      document.head.appendChild(style);
    }
    style.textContent = CSS;
  }

  function makeShell() {
    ensureStyle();
    const app = document.createElement('div');
    app.id = 'app';
    app.innerHTML = `
      <aside class="sidebar"></aside>
      <div class="main">
        <header class="topbar"></header>
        <div class="panel">
          <div class="conversation-root" data-conversation-content="" data-conversation-session="${SESSION_ID}" data-conversation-region="chat" data-content-phase="active">
            <div class="chat-frame">
              <div class="scroll-body" data-conversation-scroll="" tabindex="-1">
                <div class="views" data-slot="conversation.view">
                  <div class="column" data-chat-flow=""></div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>`;
    document.body.appendChild(app);
    const scrollBody = app.querySelector('[data-conversation-scroll]');
    const column = app.querySelector('.column');
    const root = app.querySelector('[data-conversation-session]');
    const composer = document.createElement('div');
    composer.className = 'composer-seat';
    composer.setAttribute('data-composer-seat', '');
    composer.setAttribute('data-conversation-region', 'composer');
    composer.innerHTML = '<div class="composer-card">Ask anything...</div>';
    scrollBody.appendChild(composer);
    return { app, scrollBody, column, root, composer };
  }

  function appendRow(column, index, opts = {}) {
    const row = document.createElement('div');
    row.className = 'fic-row';
    row.dataset.rowIndex = String(index);
    if (opts.height) row.style.height = `${opts.height}px`;
    const p = document.createElement('p');
    p.className = 'fic-text';
    p.textContent = opts.text ?? `row ${index}: needle`;
    row.appendChild(p);
    column.appendChild(row);
    return row;
  }

  function buildRows(column, options) {
    const count = options.rowCount ?? ROW_COUNT;
    for (let index = 0; index < count; index += 1) appendRow(column, index);
    return { kind: 'rows', rowCount: count };
  }

  function tallText(matchLines, lineCount) {
    const lines = [];
    for (let line = 0; line < lineCount; line += 1) {
      lines.push(
        matchLines.includes(line)
          ? `line ${String(line).padStart(2, '0')}: needle inside a tall block`
          : `line ${String(line).padStart(2, '0')}: ordinary output text`,
      );
    }
    return lines.join('\n');
  }

  function buildNested(column, options) {
    const innerHeight = options.innerHeight ?? 200;
    const lineCount = options.lineCount ?? 30;
    const matchLines = options.matchLines ?? [2, 6, 20, 27];
    appendRow(column, 0, { height: 300 });
    const group = document.createElement('div');
    group.className = 'fic-group';
    const header = document.createElement('div');
    header.className = 'fic-group-header';
    header.textContent = 'Process group (thinking / tool output)';
    group.appendChild(header);
    const inner = document.createElement('div');
    inner.className = 'fic-inner';
    inner.setAttribute('data-step-process-body', '');
    inner.style.maxHeight = `${innerHeight}px`;
    if (options.innerSticky) {
      const banner = document.createElement('div');
      banner.className = 'fic-inner-sticky';
      banner.textContent = 'code.ts - sticky banner';
      inner.appendChild(banner);
    }
    const content = document.createElement('div');
    content.setAttribute('data-step-process-content', '');
    content.setAttribute('data-chat-flow', '');
    const tall = document.createElement('p');
    tall.className = 'fic-tall-p';
    tall.textContent = tallText(matchLines, lineCount);
    content.appendChild(tall);
    inner.appendChild(content);
    group.appendChild(inner);
    column.appendChild(group);
    const afterCount = options.afterCount ?? 25;
    for (
      let index = 1 + matchLines.length;
      index < 1 + matchLines.length + afterCount;
      index += 1
    ) {
      appendRow(column, index);
    }
    return { kind: 'nested', innerHeight, matchLines, lineCount };
  }

  function buildPhrase(column) {
    const inline = document.createElement('div');
    inline.className = 'fic-row auto';
    inline.innerHTML =
      '<p class="fic-text"><span>alpha</span> <span>beta</span></p>' +
      '<p class="fic-text"><span>needle</span></p>';
    column.appendChild(inline);
    const code = document.createElement('div');
    code.className = 'fic-row auto';
    code.innerHTML =
      '<pre class="fic-tall-pre"><code><span class="line">gamma</span>\n<span class="line">delta</span></code></pre>';
    column.appendChild(code);
    return { kind: 'phrase' };
  }

  function buildScope(column, root) {
    const row = document.createElement('div');
    row.className = 'fic-row auto';
    row.innerHTML =
      '<p class="fic-text">needle row' +
      '<span data-text-interaction-exclude="">needle_excluded</span>' +
      '<span class="sr-only">needle_sr</span>' +
      '<span class="zzz_visuallyHidden">needle_vh</span>' +
      '</p>';
    column.appendChild(row);
    const mathRow = document.createElement('div');
    mathRow.className = 'fic-row auto';
    mathRow.innerHTML =
      '<p class="fic-text"><span class="katex">' +
      '<span class="katex-mathml"><math><mi>needle_mathml</mi></math></span>' +
      '<span class="katex-html" aria-hidden="true">needle_visible</span>' +
      '</span></p>';
    column.appendChild(mathRow);
    const chrome = document.createElement('div');
    chrome.className = 'fic-chrome';
    chrome.innerHTML =
      '<div data-code-block-banner="">code.ts Copy needle_banner</div>' +
      '<div data-chat-history="">Load older needle_history</div>' +
      '<div role="toolbar">Filter needle_toolbar</div>' +
      '<nav>needle_nav</nav>' +
      '<div role="tooltip">needle_tooltip</div>';
    column.appendChild(chrome);
    const outside = document.createElement('div');
    outside.className = 'fic-chrome';
    outside.textContent = 'needle_outside_flow';
    column.parentElement.appendChild(outside);
    const aside = document.createElement('aside');
    aside.className = 'fic-panel';
    aside.setAttribute('data-chat-aside', '');
    aside.textContent = 'needle aside';
    aside.style.top = '140px';
    root.appendChild(aside);
    const panel = document.createElement('div');
    panel.className = 'fic-panel';
    panel.setAttribute('data-session-panel', '');
    panel.textContent = 'needle panel';
    panel.style.top = '300px';
    root.appendChild(panel);
    return { kind: 'scope' };
  }

  function buildCap(column) {
    const blockA = document.createElement('div');
    blockA.className = 'fic-row auto';
    blockA.innerHTML = '<p class="fic-text"></p>';
    blockA.querySelector('p').textContent = Array.from({ length: 5000 }, () => 'needle').join(' ');
    const gap = document.createElement('div');
    gap.style.height = '2000px';
    const blockB = document.createElement('div');
    blockB.className = 'fic-row auto';
    blockB.innerHTML = '<p class="fic-text"></p>';
    blockB.querySelector('p').textContent = Array.from({ length: 10 }, () => 'needle').join(' ');
    column.append(blockA, gap, blockB);
    return { kind: 'cap' };
  }

  function makeCtx() {
    const locale = {
      register: () => () => {},
      subscribe: () => () => {},
      bind: () => (key, params) => {
        let text = DICTS[key] ?? key;
        if (params) {
          for (const [name, value] of Object.entries(params)) {
            text = text.replace(`{${name}}`, String(value));
          }
        }
        return text;
      },
    };
    const slots = {
      inject: (_slot, callback) => callback(),
      register: (_meta, Component) => {
        state.component = Component;
        return () => {
          if (state.component === Component) state.component = null;
        };
      },
    };
    const effect = (fn) => {
      try {
        const result = fn();
        if (result && typeof result.next === 'function') {
          for (let step = result.next(); !step.done; step = result.next()) {
            if (typeof step.value === 'function') state.disposers.push(step.value);
          }
        } else if (typeof result === 'function') {
          state.disposers.push(result);
        }
      } catch (error) {
        state.errors.push(String(error && error.stack ? error.stack : error));
      }
      return () => {};
    };
    return { effect, locale, slots };
  }

  function cleanup() {
    if (state.reactRoot) {
      try {
        state.reactRoot.unmount();
      } catch (error) {
        state.errors.push(String(error));
      }
      state.reactRoot = null;
    }
    for (const dispose of state.disposers.reverse()) {
      try {
        dispose();
      } catch (error) {
        state.errors.push(String(error));
      }
    }
    state.disposers = [];
    state.component = null;
    state.mounted = false;
    state.shell = null;
    state.fixture = null;
    document.getElementById('e2e-mount')?.remove();
    document.getElementById('app')?.remove();
  }

  async function mount(options = {}) {
    if (state.mounted) cleanup();
    state.errors = [];
    state.shell = makeShell();
    const { column, root } = state.shell;
    const fixture = options.fixture || 'rows';
    state.fixture = {
      rows: () => buildRows(column, options),
      nested: () => buildNested(column, options),
      phrase: () => buildPhrase(column),
      scope: () => buildScope(column, root),
      cap: () => buildCap(column),
    }[fixture]();
    const mountContainer = document.createElement('div');
    mountContainer.id = 'e2e-mount';
    mountContainer.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;z-index:1000';
    document.body.appendChild(mountContainer);
    if (!window.__def || typeof window.__def.factory !== 'function') {
      throw new Error('client.js did not register a module');
    }
    const plugin = window.__def.factory((name) => {
      if (name === 'react') return window.React;
      if (name === 'react-dom') return window.ReactDOM;
      throw new Error(`unexpected require(${name})`);
    });
    const config = options.config
      ? Object.fromEntries(
          Object.entries(options.config).map(([key, value]) => [key, { get: () => value }]),
        )
      : undefined;
    plugin.apply(makeCtx(), config);
    if (!state.component) throw new Error('plugin did not register a slot component');
    state.reactRoot = window.ReactDOM.createRoot(mountContainer);
    const component = window.React.createElement(state.component, {
      sessionId: SESSION_ID,
      useDocumentPortal,
    });
    state.reactRoot.render(
      options.strict
        ? window.React.createElement(window.React.StrictMode, null, component)
        : component,
    );
    state.mounted = true;
    await waitFrames(3);
    await sleep(20);
    if (options.scrollToBottom) {
      const scroller = root.querySelector('[data-conversation-scroll]');
      scroller.scrollTop = scroller.scrollHeight - scroller.clientHeight;
      await waitFrames(2);
    }
    return state.fixture;
  }

  function rootEl() {
    return document.querySelector(`[data-conversation-session="${SESSION_ID}"]`);
  }
  function scrollerEl() {
    return rootEl()?.querySelector('[data-conversation-scroll]') || null;
  }
  function inputEl() {
    return document.querySelector('.dsh-fic-input');
  }
  function barEl() {
    return document.querySelector('.dsh-fic-bar');
  }
  function countText() {
    return document.querySelector('.dsh-fic-count')?.textContent ?? '';
  }

  function plainRect(rect) {
    return rect
      ? {
          left: Math.round(rect.left),
          top: Math.round(rect.top),
          right: Math.round(rect.right),
          bottom: Math.round(rect.bottom),
          width: Math.round(rect.width),
          height: Math.round(rect.height),
        }
      : null;
  }

  function viewport() {
    const scroller = scrollerEl();
    if (!scroller) return { top: 0, bottom: 0 };
    const box = scroller.getBoundingClientRect();
    let bottom = box.bottom;
    const composer = rootEl()?.querySelector('[data-conversation-region="composer"]');
    if (composer) {
      const composerBox = composer.getBoundingClientRect();
      if (composerBox.height > 0 && composerBox.top > box.top && composerBox.top < bottom) {
        bottom = composerBox.top;
      }
    }
    return { top: Math.round(box.top), bottom: Math.round(bottom) };
  }

  function clipForRange(range, env) {
    const root = rootEl();
    if (!range || !root || !range.startContainer?.isConnected) return null;
    const start = range.startContainer;
    const element = start.nodeType === Node.ELEMENT_NODE ? start : start.parentElement;
    if (!element) return null;
    const rootBox = root.getBoundingClientRect();
    let left = Math.max(0, rootBox.left);
    let right = Math.min(window.innerWidth, rootBox.right);
    let top = env.top;
    let bottom = env.bottom;
    for (let node = element; node && node !== root.parentElement; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.display === 'none' || style.visibility === 'hidden') return null;
      if (style.overflowX !== 'visible' || style.overflowY !== 'visible') {
        const box = node.getBoundingClientRect();
        if (style.overflowX !== 'visible') {
          left = Math.max(left, box.left);
          right = Math.min(right, box.right);
        }
        if (style.overflowY !== 'visible') {
          top = Math.max(top, box.top);
          bottom = Math.min(bottom, box.bottom);
        }
      }
    }
    if (right <= left || bottom <= top) return null;
    return {
      left: Math.round(left),
      right: Math.round(right),
      top: Math.round(top),
      bottom: Math.round(bottom),
    };
  }

  function highlightRanges() {
    const api = window.CSS?.highlights;
    if (!api) return { all: 0, active: 0, pulse: 0, range: null };
    const read = (name) => {
      const highlight = api.get(name);
      return highlight ? [...highlight] : [];
    };
    const all = read('dsh-fic-all');
    const active = read('dsh-fic-active');
    const pulse = read('dsh-fic-active-pulse');
    return {
      all: all.length,
      active: active.length,
      pulse: pulse.length,
      range: pulse[0] || active[0] || null,
    };
  }

  function describeRange(range) {
    if (!range) return null;
    const rect = range.getBoundingClientRect();
    const env = viewport();
    const clip = clipForRange(range, env);
    const plain = plainRect(rect);
    const fitsClip = !!(
      plain &&
      clip &&
      plain.left >= clip.left &&
      plain.right <= clip.right &&
      plain.top >= clip.top &&
      plain.bottom <= clip.bottom
    );
    const bar = barEl()?.getBoundingClientRect();
    const barOverlap = !!(
      plain &&
      bar &&
      plain.left < bar.right &&
      plain.right > bar.left &&
      plain.top < bar.bottom &&
      plain.bottom > bar.top
    );
    const x = plain ? (plain.left + plain.right) / 2 : -1;
    const y = plain ? (plain.top + plain.bottom) / 2 : -1;
    const inWindow = x >= 0 && y >= 0 && x < window.innerWidth && y < window.innerHeight;
    const hitEl = inWindow ? document.elementFromPoint(x, y) : null;
    return {
      text: range.toString(),
      connected: !!range.startContainer?.isConnected,
      rect: plain,
      clip,
      fitsClip,
      barOverlap,
      visible:
        fitsClip && !barOverlap && !!hitEl && !hitEl.closest('.dsh-fic-bar, .dsh-fic-pulse-ring'),
      hit: hitEl
        ? {
            tag: hitEl.tagName,
            cls: String(hitEl.className || ''),
            id: hitEl.id || '',
            isBar: !!hitEl.closest('.dsh-fic-bar'),
            isInnerSticky: !!hitEl.closest('.fic-inner-sticky'),
            isStickyBanner: !!hitEl.closest('.fic-sticky-banner'),
          }
        : null,
    };
  }

  function snapshot() {
    const scroller = scrollerEl();
    const countEl = document.querySelector('.dsh-fic-count');
    const count = countEl?.textContent ?? '';
    const match = /^(\d+)\/(\d+)(\+?)$/.exec(count);
    const highlights = highlightRanges();
    const activeEl = document.activeElement;
    return {
      count: {
        text: count,
        label: countEl?.getAttribute('aria-label') ?? null,
        current: match ? Number(match[1]) : null,
        total: match ? Number(match[2]) : null,
        truncated: !!match?.[3],
      },
      activeIndex: match ? Number(match[1]) - 1 : null,
      active: describeRange(highlights.range),
      highlights: { all: highlights.all, active: highlights.active, pulse: highlights.pulse },
      scrollTop: scroller ? Math.round(scroller.scrollTop) : null,
      viewport: viewport(),
      bar: plainRect(barEl()?.getBoundingClientRect()),
      toast: !!document.querySelector('.dsh-fic-wrap-toast'),
      inner: [...document.querySelectorAll('[data-step-process-body]')].map((el) => ({
        scrollTop: Math.round(el.scrollTop),
        scrollHeight: el.scrollHeight,
        clientHeight: el.clientHeight,
        rect: plainRect(el.getBoundingClientRect()),
      })),
      inputFocused: activeEl === inputEl(),
      documentPortal: !!document.querySelector('[data-document-portal]'),
      barInPortal: !!document.querySelector('[data-document-portal] .dsh-fic-bar'),
      tooltip: (() => {
        const element = document.querySelector('.dsh-fic-tooltip');
        if (!element) return null;
        const rect = element.getBoundingClientRect();
        return {
          text: element.textContent,
          visible: getComputedStyle(element).visibility !== 'hidden' && rect.width > 0,
          rect: plainRect(rect),
        };
      })(),
      activeElement: activeEl
        ? { tag: activeEl.tagName, cls: String(activeEl.className || '') }
        : null,
      errors: state.errors.slice(),
    };
  }

  function pressKey(key, opts = {}) {
    const target = document.activeElement || document.body;
    const apple = isApple();
    const findKey = key === 'g' || key === 'f';
    const code = { g: 'KeyG', f: 'KeyF', Escape: 'Escape', Enter: 'Enter' }[key] || '';
    const event = new KeyboardEvent('keydown', {
      key,
      code,
      bubbles: true,
      cancelable: true,
      composed: true,
      metaKey: opts.meta ?? (findKey && apple && !opts.ctrl),
      ctrlKey: opts.ctrl ?? (findKey && !apple && opts.meta === undefined),
      shiftKey: !!opts.shift,
      altKey: false,
      repeat: false,
    });
    target.dispatchEvent(event);
    return { defaultPrevented: event.defaultPrevented, target: target.tagName };
  }

  async function waitFor(predicate, timeout = 6000, label = 'condition') {
    const started = performance.now();
    while (performance.now() - started < timeout) {
      if (predicate()) return;
      await sleep(20);
    }
    throw new Error(`waitFor(${label}) timed out; count="${countText()}"`);
  }

  async function typeQuery(query) {
    const input = inputEl();
    if (!input) throw new Error('find input is not open');
    input.focus();
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(input, query);
    input.dispatchEvent(new Event('input', { bubbles: true, cancelable: false }));
    await waitFrames(1);
  }

  async function search(query, timeout = 6000) {
    await typeQuery(query);
    // Let the query effect replace the previous result before polling it.
    await waitFrames(2);
    await sleep(20);
    await waitFor(
      () => {
        const text = countText();
        if (!/^\d+\/\d+\+?$/.test(text)) return false;
        if (text.startsWith('0/')) return true;
        return (
          snapshot().highlights.all + snapshot().highlights.active + snapshot().highlights.pulse > 0
        );
      },
      timeout,
      `search "${query}"`,
    );
    await sleep(30);
  }

  async function openSearch(query, timeout = 6000) {
    const scroller = scrollerEl();
    if (scroller) scroller.focus({ preventScroll: true });
    await sleep(10);
    pressKey('f');
    await waitFor(
      () => !!barEl() && !!inputEl() && document.activeElement === inputEl(),
      2500,
      'open bar',
    );
    await search(query, timeout);
    return snapshot();
  }

  async function pressG(opts = {}) {
    pressKey('g', { shift: !!opts.shift });
    await waitFrames(2);
    await sleep(40);
  }

  function textRanges(query) {
    const root = rootEl();
    if (!root) return [];
    const blocked = [
      '[data-step-process-body] [hidden]',
      '.katex-mathml',
      '[data-code-block-banner]',
      '[data-chat-history]',
      '[role="toolbar"]',
      '[data-text-interaction-exclude]',
      '[data-chat-aside]',
      '[data-session-panel]',
      'nav',
      '[role="tooltip"]',
    ].join(', ');
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        const parent = node.parentElement;
        if (!parent) return NodeFilter.FILTER_REJECT;
        if (parent.closest(blocked)) return NodeFilter.FILTER_REJECT;
        if (parent.closest('[aria-hidden="true"]') && !parent.closest('.katex-html')) {
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      },
    });
    const segments = [];
    let text = '';
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      segments.push({ node, start: text.length, end: text.length + node.data.length });
      text += node.data;
    }
    const ranges = [];
    let at = 0;
    for (;;) {
      const index = text.indexOf(query, at);
      if (index < 0) break;
      const end = index + query.length;
      const startSeg = segments.find((s) => index >= s.start && index < s.end);
      const endSeg = segments.find((s) => end - 1 >= s.start && end - 1 < s.end);
      if (startSeg && endSeg) {
        const range = document.createRange();
        range.setStart(startSeg.node, index - startSeg.start);
        range.setEnd(endSeg.node, end - endSeg.start);
        ranges.push(range);
      }
      at = end;
    }
    return ranges;
  }

  function scrollTo(scrollTop) {
    const scroller = scrollerEl();
    if (scroller) scroller.scrollTop = scrollTop;
  }

  function scrollToBottom() {
    const scroller = scrollerEl();
    if (scroller) scroller.scrollTop = scroller.scrollHeight - scroller.clientHeight;
  }

  function setInnerScrollTop(index, top) {
    const inner = document.querySelectorAll('[data-step-process-body]')[index];
    if (inner) inner.scrollTop = top;
  }

  window.__E2E__ = {
    SESSION_ID,
    mount,
    snapshot,
    openSearch,
    search,
    typeQuery,
    pressKey,
    pressG,
    waitFor,
    waitFrames,
    sleep,
    textRanges,
    scrollTo,
    scrollToBottom,
    setInnerScrollTop,
    rootEl,
    scrollerEl,
    inputEl,
    barEl,
    isApple,
  };
})();
