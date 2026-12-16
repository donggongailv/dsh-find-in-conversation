/**
 * DeepSeek Harness client bundle for Conversation find.
 *
 * The module loader supplies React and react-dom as platform seeds. Everything
 * else is self-contained: the find bar is rendered through a body portal, and
 * search highlights use the CSS Custom Highlight API instead of mutating the
 * conversation DOM.
 */
window.__ModuleLoader__.load({
  id: 'dsh-find-in-conversation',
  factory(require) {
    const React = require('react');
    const { createPortal } = require('react-dom');
    const h = React.createElement;

    const SLOT = 'conversation.session.header.actions';
    const NS = 'dsh-find-in-conversation';
    const MAX_MATCHES = 5000;
    const PULSE_MS = 500;
    const WRAP_TOAST_MS = 1400;
    const SCAN_DEBOUNCE_MS = 140;
    const SCAN_MAX_WAIT_MS = 400;
    const SEARCH_RETRY_MS = 100;
    const SEARCH_RETRY_LIMIT = 20;
    const VIEWPORT_MARGIN = 10;
    const SCROLL_SUPPRESS_MS = 160;
    const USER_SCROLL_WINDOW_MS = 300;
    const SCROLL_KEYS = new Set(['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' ']);
    const WRAP_TOAST_SIZE = 152;
    const TOAST_OFFSET_Y = WRAP_TOAST_SIZE / 2 + 40;
    const TOAST_TOP_INSET = WRAP_TOAST_SIZE / 2 + 12;
    const ALL_HIGHLIGHT = 'dsh-fic-all';
    const ACTIVE_HIGHLIGHT = 'dsh-fic-active';
    const PULSE_HIGHLIGHT = 'dsh-fic-active-pulse';
    const CHROME_SELECTOR = [
      '[data-chat-aside]',
      '[data-session-panel]',
      '[data-session-panel-probe]',
      '[data-text-interaction-surface]',
      'nav',
      '[role="tooltip"]',
    ].join(', ');
    const EDITABLE_SELECTOR =
      'input, textarea, select, [contenteditable="true"], [contenteditable=""], [data-conversation-region="composer"], [data-composer-seat]';
    const OVERLAY_SELECTOR =
      '[role="dialog"], [role="menu"], [role="listbox"], [aria-modal="true"], [data-shortcut-modal], iframe, .xterm, [inert]';
    const EXCLUDED_TEXT_SELECTOR = [
      '[data-conversation-region="composer"]',
      '[data-composer-seat]',
      '[data-code-block-banner]',
      '[data-text-interaction-exclude]',
      '[data-chat-history]',
      '[role="toolbar"]',
      '.katex-mathml',
      '.sr-only',
      '[class*="srOnly"]',
      '[class*="visuallyHidden"]',
      'script',
      'style',
      'noscript',
      '[hidden]',
      CHROME_SELECTOR,
    ].join(', ');
    const IS_APPLE = (() => {
      try {
        return (
          /Mac|iPhone|iPad|iPod/.test(navigator.platform || '') ||
          /Mac OS X/.test(navigator.userAgent)
        );
      } catch {
        return false;
      }
    })();
    const OPEN_CHORD = IS_APPLE ? '⌘F' : 'Ctrl+F';
    const NEXT_CHORD = IS_APPLE ? '⌘G' : 'Ctrl+G';
    const PREV_CHORD = IS_APPLE ? '⇧⌘G' : 'Ctrl+Shift+G';

    // Client-side strings. The plugin metadata lives in locale/*.json.
    const DICTS = {
      en: {
        'search.placeholder': 'Search this conversation',
        'search.label': 'Search this conversation',
        'search.open': 'Search conversation',
        'search.previous': 'Previous match',
        'search.next': 'Next match',
        'search.matchCase': 'Match case',
        'search.highlightAll': 'Highlight all',
        'search.close': 'Close search',
        'search.count': '{current} of {total}',
        'search.wrappedToFirst': 'Looped to first match',
        'search.wrappedToLast': 'Looped to last match',
      },
      zh: {
        'search.placeholder': '在会话中查找',
        'search.label': '在会话中查找',
        'search.open': '在会话中查找',
        'search.previous': '上一项',
        'search.next': '下一项',
        'search.matchCase': '区分大小写',
        'search.highlightAll': '高亮全部',
        'search.close': '关闭查找',
        'search.count': '第 {current} 项，共 {total} 项',
        'search.wrappedToFirst': '已循环到第一项',
        'search.wrappedToLast': '已循环到末项',
      },
    };

    // All plugin styles are scoped under dsh-fic-* and removed with the plugin.
    const STYLE = `
.dsh-fic-trigger {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 1px solid transparent;
  border-radius: 7px;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
  font: inherit;
}
.dsh-fic-trigger:hover,
.dsh-fic-trigger[aria-expanded="true"] {
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
}
.dsh-fic-trigger:focus-visible,
.dsh-fic-bar button:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 1px;
}
.dsh-fic-bar {
  position: fixed;
  z-index: 900;
  display: flex;
  align-items: center;
  gap: 6px;
  box-sizing: border-box;
  flex-wrap: wrap;
  width: min(650px, calc(100vw - 24px));
  padding: 6px 7px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 12px;
  background: var(--dsw-alias-bg-overlay);
  color: var(--dsw-alias-label-primary);
  box-shadow:
    0 10px 32px color-mix(in srgb, var(--dsw-alias-label-primary) 16%, transparent),
    0 1px 3px color-mix(in srgb, var(--dsw-alias-label-primary) 10%, transparent);
  font: inherit;
  font-size: 13px;
  line-height: 1.35;
}
.dsh-fic-bar:focus-within {
  border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 55%, var(--dsw-alias-border-l1));
}
.dsh-fic-leading {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 20px;
  color: var(--dsw-alias-label-secondary);
}
.dsh-fic-input {
  flex: 1 1 160px;
  min-width: 90px;
  height: 26px;
  padding: 0 4px;
  border: 0;
  outline: 0;
  background: transparent;
  color: inherit;
  font: inherit;
}
.dsh-fic-input::placeholder {
  color: var(--dsw-alias-label-secondary);
}
.dsh-fic-count {
  flex: none;
  min-width: 96px;
  padding: 0 2px;
  text-align: right;
  color: var(--dsw-alias-label-secondary);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.dsh-fic-count[data-empty="true"] {
  opacity: .72;
}
.dsh-fic-nav,
.dsh-fic-options {
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 1px;
}
.dsh-fic-icon-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  padding: 0;
  border: 1px solid transparent;
  border-radius: 6px;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
  font: inherit;
}
.dsh-fic-icon-button:hover:not(:disabled) {
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
}
.dsh-fic-icon-button:disabled {
  opacity: .35;
  cursor: default;
}
.dsh-fic-divider {
  flex: none;
  width: 1px;
  height: 16px;
  margin: 0 2px;
  background: var(--dsw-alias-border-l1);
}
.dsh-fic-toggle {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 26px;
  padding: 0 8px;
  border: 1px solid transparent;
  border-radius: 6px;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
  font: inherit;
  font-size: 12px;
  white-space: nowrap;
}
.dsh-fic-toggle:hover {
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
}
.dsh-fic-toggle[aria-pressed="true"] {
  border-color: var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
}
.dsh-fic-check {
  display: inline-block;
  width: 9px;
  overflow: hidden;
  font-size: 11px;
  line-height: 1;
  text-align: center;
  visibility: hidden;
}
.dsh-fic-toggle[aria-pressed="true"] .dsh-fic-check {
  visibility: visible;
}
.dsh-fic-wrap-toast {
  position: fixed;
  z-index: 950;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  box-sizing: border-box;
  width: min(${WRAP_TOAST_SIZE}px, calc(100vw - 32px));
  height: min(${WRAP_TOAST_SIZE}px, calc(100vw - 32px));
  padding: 18px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 22px;
  background: var(--dsw-alias-bg-overlay);
  color: var(--dsw-alias-label-primary);
  box-shadow: 0 10px 30px color-mix(in srgb, var(--dsw-alias-label-primary) 22%, transparent);
  font: inherit;
  font-size: 16px;
  font-weight: 500;
  line-height: 1.35;
  text-align: center;
  white-space: normal;
  pointer-events: none;
  transform: translate(-50%, -50%);
  animation:
    dsh-fic-wrap-toast-in 160ms ease-out,
    dsh-fic-wrap-toast-out 200ms ease-in 1200ms forwards;
}
.dsh-fic-wrap-icon {
  color: inherit;
  font-size: 32px;
  line-height: 1;
}
.dsh-fic-wrap-text {
  display: block;
  max-width: 100%;
}
@keyframes dsh-fic-wrap-toast-in {
  from {
    opacity: 0;
    transform: translate(-50%, -50%) scale(.94);
  }
  to {
    opacity: 1;
    transform: translate(-50%, -50%) scale(1);
  }
}
@keyframes dsh-fic-wrap-toast-out {
  to {
    opacity: 0;
    transform: translate(-50%, -50%) scale(.97);
  }
}
@media (prefers-reduced-motion: reduce) {
  .dsh-fic-wrap-toast,
  .dsh-fic-pulse-ring {
    animation: none;
  }
  .dsh-fic-pulse-ring {
    display: none;
  }
}
.dsh-fic-pulse-ring {
  position: fixed;
  z-index: 940;
  box-sizing: border-box;
  border: 2px solid #FFFB00;
  border-radius: 5px;
  box-shadow:
    0 0 0 1px rgba(0, 0, 0, .35),
    0 0 16px rgba(255, 251, 0, .55);
  pointer-events: none;
  transform-origin: center;
  animation: dsh-fic-pulse-ring ${PULSE_MS}ms cubic-bezier(.2, .8, .2, 1) forwards;
}
@keyframes dsh-fic-pulse-ring {
  0% {
    opacity: 0;
    transform: scale(.96);
  }
  20% {
    opacity: 1;
  }
  55% {
    opacity: 1;
    transform: scale(1.08);
  }
  100% {
    opacity: 0;
    transform: scale(1.02);
  }
}
::highlight(dsh-fic-all) {
  background-color: #FFFB00;
  color: #000;
}
::highlight(dsh-fic-active-pulse) {
  background-color: #FFFB00;
  color: #000;
}
::highlight(dsh-fic-active) {
  background-color: #B4D8FD;
  color: #000;
}
@media (max-width: 720px) {
  .dsh-fic-bar {
    flex-wrap: wrap;
    width: calc(100vw - 16px);
  }
  .dsh-fic-count {
    min-width: 0;
  }
}
`;

    // Text indexing and geometry helpers.
    function escapeRegExp(value) {
      return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }

    function keepInputFocus(event) {
      event.preventDefault();
    }

    // Match DSH's selectable text: aria-hidden is excluded except the visible KaTeX arm.
    function textNodeExcluded(parent) {
      for (let node = parent; node; node = node.parentElement) {
        if (node.matches(EXCLUDED_TEXT_SELECTOR)) return true;
        if (node.matches('[aria-hidden="true"]') && !node.matches('.katex-html')) return true;
      }
      return false;
    }

    function sessionRoot(sessionId) {
      if (typeof document === 'undefined') return undefined;
      const nodes = document.querySelectorAll('[data-conversation-session]');
      let best;
      let bestArea = -1;
      for (const node of nodes) {
        if (
          !(node instanceof HTMLElement) ||
          node.getAttribute('data-conversation-session') !== sessionId
        )
          continue;
        const rect = node.getBoundingClientRect();
        const area = Math.max(0, rect.width) * Math.max(0, rect.height);
        if (area > bestArea) {
          best = node;
          bestArea = area;
        }
      }
      return best;
    }

    function isActiveConversation(sessionId) {
      if (typeof document === 'undefined') return false;
      const roots = [...document.querySelectorAll('[data-conversation-session]')].filter((node) => {
        if (!(node instanceof HTMLElement)) return false;
        const rect = node.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0;
      });
      const matching = roots.filter(
        (node) => node.getAttribute('data-conversation-session') === sessionId,
      );
      if (matching.length === 0) return false;
      if (roots.length === 1) return true;
      const active = document.activeElement;
      const focusedRoot =
        active && typeof active.closest === 'function'
          ? active.closest('[data-conversation-session]')
          : null;
      if (focusedRoot) return focusedRoot.getAttribute('data-conversation-session') === sessionId;
      let best;
      let bestArea = -1;
      for (const node of roots) {
        const rect = node.getBoundingClientRect();
        const area = Math.max(0, rect.width) * Math.max(0, rect.height);
        if (area > bestArea) {
          best = node;
          bestArea = area;
        }
      }
      return best !== undefined && best.getAttribute('data-conversation-session') === sessionId;
    }

    function inSessionScope(sessionId, target = document.activeElement) {
      if (
        !target ||
        target === window ||
        target === document ||
        target === document.body ||
        target === document.documentElement
      ) {
        return true;
      }
      if (!(target instanceof Element)) return false;
      if (target.closest('.dsh-fic-bar, .dsh-fic-trigger') !== null) return true;
      if (target.closest(OVERLAY_SELECTOR) !== null) return false;
      const root = sessionRoot(sessionId);
      if (!root) return false;
      if (root.contains(target)) return true;
      const header = target.closest('header');
      return !!(header && header.parentElement && header.parentElement.contains(root));
    }

    function shouldCloseFindOnEscape(sessionId, target = document.activeElement) {
      if (!(target instanceof Element)) return true;
      if (target.closest('.dsh-fic-bar, .dsh-fic-trigger') !== null) return true;
      if (target.closest(EDITABLE_SELECTOR + ', ' + OVERLAY_SELECTOR) !== null) return false;
      return inSessionScope(sessionId, target);
    }

    function shouldHandleFindShortcut(sessionId, open) {
      if (typeof document === 'undefined') return false;
      if (open) return inSessionScope(sessionId);
      const active = document.activeElement;
      if (!active || active === document.body || active === document.documentElement) {
        return isActiveConversation(sessionId);
      }
      if (!(active instanceof Element)) return false;
      if (active.closest('.dsh-fic-trigger') !== null) return true;
      return inSessionScope(sessionId, active);
    }

    function nearestBlock(element, root, cache) {
      let current = element;
      while (current && current !== root) {
        const cached = cache.get(current);
        if (cached !== undefined) return cached;
        const display = getComputedStyle(current).display;
        if (
          display &&
          display !== 'contents' &&
          display !== 'none' &&
          !display.startsWith('inline')
        ) {
          cache.set(element, current);
          return current;
        }
        current = current.parentElement;
      }
      cache.set(element, root);
      return root;
    }

    function segmentAt(segments, offset) {
      let low = 0;
      let high = segments.length - 1;
      while (low <= high) {
        const middle = (low + high) >> 1;
        const segment = segments[middle];
        if (offset < segment.start) high = middle - 1;
        else if (offset >= segment.end) low = middle + 1;
        else return segment;
      }
      return undefined;
    }

    function findRanges(root, query, matchCase) {
      if (!root || !query || !query.trim()) return { ranges: [], truncated: false };
      const scope = root.querySelector('[data-chat-flow]') ?? root;
      const segments = [];
      const blockCache = new WeakMap();
      let text = '';
      let lastBlock;

      const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT, {
        acceptNode(node) {
          const value = node.nodeValue;
          if (!value) return NodeFilter.FILTER_REJECT;
          const parent = node.parentElement;
          if (!parent) return NodeFilter.FILTER_REJECT;
          if (textNodeExcluded(parent)) {
            return NodeFilter.FILTER_REJECT;
          }
          if (typeof parent.checkVisibility === 'function') {
            if (
              !parent.checkVisibility({ checkVisibilityCSS: true, contentVisibilityAuto: false })
            ) {
              return NodeFilter.FILTER_REJECT;
            }
          } else {
            const style = getComputedStyle(parent);
            if (style.display === 'none' || style.visibility === 'hidden') {
              return NodeFilter.FILTER_REJECT;
            }
          }
          return NodeFilter.FILTER_ACCEPT;
        },
      });

      let node;
      while ((node = walker.nextNode())) {
        const block = nearestBlock(node.parentElement, scope, blockCache);
        if (text.length > 0 && block !== lastBlock) text += '\n';
        const start = text.length;
        text += node.nodeValue;
        segments.push({ node, start, end: text.length, block });
        lastBlock = block;
      }

      if (!text || segments.length === 0) return { ranges: [], truncated: false };

      let pattern;
      try {
        pattern = new RegExp(escapeRegExp(query), matchCase ? 'gu' : 'giu');
      } catch {
        pattern = new RegExp(escapeRegExp(query), matchCase ? 'g' : 'gi');
      }

      const ranges = [];
      let truncated = false;
      let match;
      while ((match = pattern.exec(text)) !== null) {
        const value = match[0];
        if (value.length === 0) {
          pattern.lastIndex += 1;
          continue;
        }
        const start = match.index;
        const end = start + value.length;
        const startSegment = segmentAt(segments, start);
        const endSegment = segmentAt(segments, end - 1);
        if (!startSegment || !endSegment || startSegment.block !== endSegment.block) continue;
        const range = document.createRange();
        range.setStart(startSegment.node, start - startSegment.start);
        range.setEnd(endSegment.node, end - endSegment.start);
        ranges.push(range);
        if (ranges.length >= MAX_MATCHES) {
          truncated = true;
          break;
        }
      }
      return { ranges, truncated };
    }

    // CSS Custom Highlight API: paint matches without touching conversation DOM.
    function highlightApiReady() {
      return typeof CSS !== 'undefined' && !!CSS.highlights && typeof Highlight !== 'undefined';
    }

    function clearHighlights() {
      if (typeof CSS === 'undefined' || !CSS.highlights) return;
      CSS.highlights.delete(ALL_HIGHLIGHT);
      CSS.highlights.delete(ACTIVE_HIGHLIGHT);
      CSS.highlights.delete(PULSE_HIGHLIGHT);
    }

    function applyAllHighlight(ranges, highlightAll) {
      if (!highlightApiReady()) return;
      CSS.highlights.delete(ALL_HIGHLIGHT);
      if (!highlightAll || ranges.length === 0) return;
      const all = new Highlight();
      for (const range of ranges) all.add(range);
      try {
        all.priority = 0;
      } catch {}
      CSS.highlights.set(ALL_HIGHLIGHT, all);
    }

    function applyActiveHighlight(ranges, activeIndex, pulseActive) {
      if (!highlightApiReady()) return;
      CSS.highlights.delete(ACTIVE_HIGHLIGHT);
      CSS.highlights.delete(PULSE_HIGHLIGHT);
      const active = ranges[activeIndex];
      if (!active) return;
      const only = new Highlight(active);
      try {
        only.priority = 1;
      } catch {}
      CSS.highlights.set(pulseActive ? PULSE_HIGHLIGHT : ACTIVE_HIGHLIGHT, only);
    }

    function conversationScroller(root) {
      const scroller = root.querySelector('[data-conversation-scroll]');
      return scroller instanceof HTMLElement ? scroller : root;
    }

    function conversationViewport(root) {
      const scroller = conversationScroller(root);
      const box = scroller.getBoundingClientRect();
      let bottom = box.bottom;
      const composer = root.querySelector('[data-conversation-region="composer"]');
      if (composer instanceof HTMLElement) {
        const composerBox = composer.getBoundingClientRect();
        if (composerBox.height > 0 && composerBox.top > box.top && composerBox.top < bottom) {
          bottom = composerBox.top;
        }
      }
      return { top: box.top, bottom };
    }

    function rangeRect(range) {
      if (!range) return undefined;
      try {
        return range.getBoundingClientRect();
      } catch {
        return undefined;
      }
    }

    function rectsOverlap(left, right) {
      return (
        !!left &&
        !!right &&
        left.left < right.right &&
        left.right > right.left &&
        left.top < right.bottom &&
        left.bottom > right.top
      );
    }

    function findBarRect() {
      if (typeof document === 'undefined') return undefined;
      for (const bar of document.querySelectorAll('.dsh-fic-bar')) {
        if (!(bar instanceof HTMLElement)) continue;
        const rect = bar.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) return rect;
      }
      return undefined;
    }

    function rangeLineRects(range) {
      if (!range) return [];
      let rects;
      try {
        rects = range.getClientRects();
      } catch {
        return [];
      }
      const lines = new Map();
      for (const rect of rects) {
        if (!rect || rect.width <= 0 || rect.height <= 0) continue;
        const key = Math.round(rect.top);
        const line = lines.get(key);
        if (line === undefined) {
          lines.set(key, {
            left: rect.left,
            top: rect.top,
            right: rect.left + rect.width,
            bottom: rect.top + rect.height,
          });
        } else {
          line.left = Math.min(line.left, rect.left);
          line.top = Math.min(line.top, rect.top);
          line.right = Math.max(line.right, rect.left + rect.width);
          line.bottom = Math.max(line.bottom, rect.top + rect.height);
        }
      }
      if (lines.size > 0) {
        return [...lines.values()].map((line) => ({
          left: Math.round(line.left),
          top: Math.round(line.top),
          width: Math.max(1, Math.round(line.right - line.left)),
          height: Math.max(1, Math.round(line.bottom - line.top)),
        }));
      }
      const fallback = rangeRect(range);
      if (!fallback || (fallback.width === 0 && fallback.height === 0)) return [];
      return [
        {
          left: Math.round(fallback.left),
          top: Math.round(fallback.top),
          width: Math.max(1, Math.round(fallback.width)),
          height: Math.max(1, Math.round(fallback.height)),
        },
      ];
    }

    function sameRects(left, right) {
      if (left === right) return true;
      if (left.length !== right.length) return false;
      for (let index = 0; index < left.length; index += 1) {
        const a = left[index];
        const b = right[index];
        if (a.left !== b.left || a.top !== b.top || a.width !== b.width || a.height !== b.height)
          return false;
      }
      return true;
    }

    function rectFitsBounds(rect, bounds) {
      return (
        !!rect &&
        !!bounds &&
        rect.top >= bounds.top &&
        rect.bottom <= bounds.bottom &&
        rect.left >= bounds.left &&
        rect.right <= bounds.right
      );
    }

    function rangeVisibleBounds(
      range,
      root,
      viewport = conversationViewport(root),
      bar = findBarRect(),
    ) {
      const start = range && range.startContainer;
      const element = start && (start.nodeType === Node.ELEMENT_NODE ? start : start.parentElement);
      if (!element) return undefined;
      let left = 0;
      let right = window.innerWidth;
      let top = viewport.top;
      let bottom = viewport.bottom;
      let node = element;
      while (node && node !== root.parentElement) {
        if (node.hasAttribute('hidden') || node.getAttribute('aria-hidden') === 'true')
          return undefined;
        const style = getComputedStyle(node);
        if (
          style.display === 'none' ||
          style.visibility === 'hidden' ||
          style.contentVisibility === 'hidden'
        )
          return undefined;
        if (
          style.display !== 'contents' &&
          (style.overflowX !== 'visible' || style.overflowY !== 'visible')
        ) {
          const rect = node.getBoundingClientRect();
          if (style.overflowX !== 'visible') {
            left = Math.max(left, rect.left);
            right = Math.min(right, rect.right);
          }
          if (style.overflowY !== 'visible') {
            top = Math.max(top, rect.top);
            bottom = Math.min(bottom, rect.bottom);
          }
        }
        node = node.parentElement;
      }
      // The find bar can cover a match inside the scrollport.
      if (rectsOverlap(rangeRect(range), bar)) top = Math.max(top, bar.bottom);
      if (right <= left || bottom <= top) return undefined;
      return { left, right, top, bottom };
    }

    function visibleRangeLineRects(range, root) {
      if (!range) return [];
      const bounds = rangeVisibleBounds(range, root);
      if (!bounds) return [];
      return rangeLineRects(range).filter(
        (rect) =>
          rect.top >= bounds.top &&
          rect.top + rect.height <= bounds.bottom &&
          rect.left >= bounds.left &&
          rect.left + rect.width <= bounds.right,
      );
    }

    function measureRange(range, root, viewport, bar, knownRect) {
      const rect = knownRect ?? rangeRect(range);
      if (!rect || (rect.width === 0 && rect.height === 0)) {
        return {
          rect,
          bounds: undefined,
          fits: false,
          intersects: false,
          occluded: true,
          visible: false,
        };
      }
      const bounds = rangeVisibleBounds(range, root, viewport, bar);
      const fits = rectFitsBounds(rect, bounds);
      const intersects =
        !!bounds &&
        rect.bottom > bounds.top &&
        rect.top < bounds.bottom &&
        rect.right > bounds.left &&
        rect.left < bounds.right;
      const occluded = fits ? rangeOccluded(range, root) : false;
      return { rect, bounds, fits, intersects, occluded, visible: fits && !occluded };
    }

    function findAnchorIndex(ranges, root, direction = 1) {
      if (ranges.length === 0) return 0;
      const viewport = conversationViewport(root);
      const bar = findBarRect();
      let firstStarting;
      let firstIntersecting;
      let lastAbove;
      for (let index = 0; index < ranges.length; index += 1) {
        const rect = rangeRect(ranges[index]);
        if (!rect || (rect.width === 0 && rect.height === 0)) continue;
        if (
          rect.top >= viewport.top &&
          rect.bottom <= viewport.bottom &&
          measureRange(ranges[index], root, viewport, bar, rect).visible
        ) {
          return index;
        }
        if (firstStarting === undefined && rect.top >= viewport.top) firstStarting = index;
        if (
          firstIntersecting === undefined &&
          rect.bottom > viewport.top &&
          rect.top < viewport.bottom
        ) {
          firstIntersecting = index;
        }
        if (rect.bottom <= viewport.top) lastAbove = index;
      }
      if (direction < 0) {
        if (lastAbove !== undefined) return lastAbove;
        if (firstIntersecting !== undefined) return firstIntersecting;
        if (firstStarting !== undefined) return firstStarting;
        return 0;
      }
      if (firstStarting !== undefined) return firstStarting;
      if (firstIntersecting !== undefined) return firstIntersecting;
      return lastAbove ?? 0;
    }

    function isRangeVisible(range, root) {
      return measureRange(range, root, conversationViewport(root)).visible;
    }

    function sameRangeIdentity(left, right) {
      return (
        !!left &&
        !!right &&
        left.startContainer === right.startContainer &&
        left.startOffset === right.startOffset &&
        left.endContainer === right.endContainer &&
        left.endOffset === right.endOffset
      );
    }

    function indexOfRange(ranges, target) {
      if (!target) return -1;
      for (let index = 0; index < ranges.length; index += 1) {
        if (sameRangeIdentity(ranges[index], target)) return index;
      }
      return -1;
    }

    function rangeElement(range) {
      const start = range && range.startContainer;
      return start && (start.nodeType === Node.ELEMENT_NODE ? start : start.parentElement);
    }

    // A positioned box above the match's own ancestry is an overlay.
    function pointOccludedByOverlay(hit, element, root) {
      let node = hit;
      while (node) {
        if (node.contains(element)) return false;
        const style = getComputedStyle(node);
        if (
          style.position === 'fixed' ||
          style.position === 'sticky' ||
          style.position === 'absolute'
        ) {
          return true;
        }
        if (node === root.parentElement) break;
        node = node.parentElement;
      }
      return false;
    }

    // Hit-test the center and edge midpoints of each line against overlays.
    function rangeOccluded(range, root) {
      if (typeof document === 'undefined' || typeof document.elementFromPoint !== 'function') {
        return false;
      }
      const element = rangeElement(range);
      if (!element || !element.isConnected) return true;
      const rects = rangeLineRects(range);
      for (const rect of rects) {
        if (rect.width <= 0 || rect.height <= 0) continue;
        const right = rect.left + rect.width;
        const bottom = rect.top + rect.height;
        const midX = rect.left + rect.width / 2;
        const midY = rect.top + rect.height / 2;
        const insetX = Math.min(2, rect.width / 4);
        const insetY = Math.min(2, rect.height / 4);
        const samples = [
          [midX, midY],
          [midX, rect.top + insetY],
          [midX, bottom - insetY],
          [rect.left + insetX, midY],
          [right - insetX, midY],
        ];
        for (const [x, y] of samples) {
          if (x < 0 || y < 0 || x >= window.innerWidth || y >= window.innerHeight) return true;
          const hit = document.elementFromPoint(x, y);
          if (!hit || pointOccludedByOverlay(hit, element, root)) return true;
        }
      }
      return false;
    }

    function overflowScrolls(value) {
      return value === 'auto' || value === 'scroll' || value === 'overlay';
    }

    // Scrollable ancestors from the match to the session root, innermost first.
    function scrollableAncestors(element, root) {
      const ancestors = [];
      let node = element;
      while (node && node !== root.parentElement) {
        if (node instanceof HTMLElement) {
          const style = getComputedStyle(node);
          if (
            style.display !== 'contents' &&
            (overflowScrolls(style.overflowX) || overflowScrolls(style.overflowY))
          ) {
            ancestors.push(node);
          }
        }
        node = node.parentElement;
      }
      return ancestors;
    }

    // Scroll the range itself through each scrollable ancestor.
    function scrollRangeIntoView(range, root, mode, force = false) {
      const container = range && range.startContainer;
      const element =
        container &&
        (container.nodeType === Node.ELEMENT_NODE ? container : container.parentElement);
      if (!element || !element.isConnected) return;
      const fallback = () =>
        element.scrollIntoView({
          block: mode === 'center' ? 'center' : 'nearest',
          inline: 'nearest',
          behavior: 'auto',
        });
      if (!root) {
        fallback();
        return;
      }
      const scrollers = scrollableAncestors(element, root);
      if (scrollers.length === 0) {
        fallback();
        return;
      }

      const viewport = conversationViewport(root);
      const bar = findBarRect();
      const margin = VIEWPORT_MARGIN;
      for (const scroller of scrollers) {
        const rect = rangeRect(range);
        if (!rect || (rect.width === 0 && rect.height === 0)) {
          fallback();
          return;
        }
        const style = getComputedStyle(scroller);
        const box = scroller.getBoundingClientRect();
        const scrollableY = overflowScrolls(style.overflowY);
        const scrollableX = overflowScrolls(style.overflowX);
        let top = Math.max(box.top + scroller.clientTop, viewport.top);
        let bottom = Math.min(
          box.top + scroller.clientTop + scroller.clientHeight,
          viewport.bottom,
        );
        const left = box.left + scroller.clientLeft;
        const right = left + scroller.clientWidth;
        if (right <= left) continue;
        if (bottom <= top) {
          // A nested scroller wholly outside the viewport still needs its own scroll.
          top = box.top + scroller.clientTop;
          bottom = top + scroller.clientHeight;
          if (bottom <= top) continue;
        }
        const topEdge = rectsOverlap(rect, bar) ? Math.max(top, bar.bottom) : top;
        let dy = 0;
        const fitsY = rect.top >= topEdge + margin && rect.bottom <= bottom - margin;
        if (!fitsY || force) {
          if (mode === 'center') dy = rect.top + rect.height / 2 - (topEdge + bottom) / 2;
          else if (rect.top < topEdge + margin) dy = rect.top - (topEdge + margin);
          else dy = rect.bottom - (bottom - margin);
        }
        let dx = 0;
        if (!(rect.left >= left && rect.right <= right)) {
          if (rect.left < left) dx = rect.left - left;
          else dx = rect.right - right;
        }
        if (dy !== 0 && scrollableY) scroller.scrollTop += dy;
        if (dx !== 0 && scrollableX) scroller.scrollLeft += dx;
      }
    }

    function scrollToRange(range, root) {
      if (!range) return;
      const element = rangeElement(range);
      if (!element || !element.isConnected) return;
      if (!root) {
        element.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'auto' });
        return;
      }
      const before = rangeRect(range);
      const viewport = conversationViewport(root);
      const state = measureRange(range, root, viewport, findBarRect(), before);
      if (!state.rect || (state.rect.width === 0 && state.rect.height === 0)) {
        element.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'auto' });
        return;
      }
      if (state.visible) return;
      // Off-screen matches center; same-screen matches reveal the clipped edge.
      if (state.fits) {
        scrollRangeIntoView(range, root, 'center', true);
        return;
      }
      scrollRangeIntoView(range, root, state.intersects ? 'nearest' : 'center');
      // Center if a minimal reveal ended under a sticky overlay.
      if (state.intersects && !isRangeVisible(range, root)) {
        scrollRangeIntoView(range, root, 'center', true);
      }
    }

    // React hooks for viewport-aware positioning and locale refresh.
    function useBarPosition(open, sessionId) {
      const [position, setPosition] = React.useState({ top: 72, right: 24, width: 650 });
      React.useLayoutEffect(() => {
        if (!open) return undefined;
        let frame = 0;
        const update = () => {
          cancelAnimationFrame(frame);
          frame = requestAnimationFrame(() => {
            const root = sessionRoot(sessionId);
            if (!root) return;
            const rect = root.getBoundingClientRect();
            if (rect.width <= 0 || rect.height <= 0) return;
            setPosition({
              top: Math.max(8, Math.round(rect.top + 10)),
              right: Math.max(8, Math.round(window.innerWidth - rect.right + 12)),
              width: Math.max(240, Math.min(650, Math.round(rect.width - 24))),
            });
          });
        };
        update();
        window.addEventListener('resize', update);
        let observer;
        const root = sessionRoot(sessionId);
        if (root && typeof ResizeObserver !== 'undefined') {
          observer = new ResizeObserver(update);
          observer.observe(root);
        }
        return () => {
          cancelAnimationFrame(frame);
          window.removeEventListener('resize', update);
          if (observer) observer.disconnect();
        };
      }, [open, sessionId]);
      return position;
    }

    function useLocale(ctx) {
      const [, setRevision] = React.useState(0);
      React.useEffect(
        () => ctx.locale.subscribe(() => setRevision((revision) => revision + 1)),
        [ctx],
      );
      return ctx.locale.bind(NS);
    }

    // Inline SVG icons.
    function searchIcon() {
      return h(
        'svg',
        { width: 16, height: 16, viewBox: '0 0 20 20', fill: 'none', 'aria-hidden': true },
        h('circle', { cx: 8.5, cy: 8.5, r: 5.25, stroke: 'currentColor', strokeWidth: 1.7 }),
        h('path', {
          d: 'M12.5 12.5 16 16',
          stroke: 'currentColor',
          strokeWidth: 1.7,
          strokeLinecap: 'round',
        }),
      );
    }

    function chevronIcon(direction) {
      return h(
        'svg',
        { width: 14, height: 14, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true },
        h('path', {
          d: direction === 'up' ? 'M4 10 8 6l4 4' : 'M4 6l4 4 4-4',
          stroke: 'currentColor',
          strokeWidth: 1.8,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        }),
      );
    }

    function closeIcon() {
      return h(
        'svg',
        { width: 13, height: 13, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true },
        h('path', {
          d: 'm4 4 8 8M12 4l-8 8',
          stroke: 'currentColor',
          strokeWidth: 1.8,
          strokeLinecap: 'round',
        }),
      );
    }

    // The find bar itself. The component owns all transient UI state.
    function createFindAction(ctx) {
      return function FindAction({ sessionId }) {
        const t = useLocale(ctx);
        const [open, setOpen] = React.useState(false);
        const [query, setQuery] = React.useState('');
        const [composing, setComposing] = React.useState(false);
        const [matchCase, setMatchCase] = React.useState(false);
        const [highlightAll, setHighlightAll] = React.useState(true);
        const [ranges, setRanges] = React.useState([]);
        const [activeIndex, setActiveIndex] = React.useState(0);
        const [truncated, setTruncated] = React.useState(false);
        const [wrapNotice, setWrapNotice] = React.useState(null);
        const [wrapRevision, setWrapRevision] = React.useState(0);
        const [toastPosition, setToastPosition] = React.useState(null);
        const [pulse, setPulse] = React.useState(null);
        const [pulseTick, setPulseTick] = React.useState(0);
        const [pulseHighlight, setPulseHighlight] = React.useState(false);

        const inputRef = React.useRef(null);
        const previousFocusRef = React.useRef(null);
        const composingRef = React.useRef(false);
        const viewportDirtyRef = React.useRef(false);
        const userScrollUntilRef = React.useRef(0);
        const suppressScrollUntilRef = React.useRef(0);
        const wrapTimerRef = React.useRef(0);
        const rangesRef = React.useRef(ranges);
        const activeRef = React.useRef(activeIndex);
        const truncatedRef = React.useRef(truncated);
        const openRef = React.useRef(open);
        const queryRef = React.useRef(query);
        const matchCaseRef = React.useRef(matchCase);
        rangesRef.current = ranges;
        activeRef.current = activeIndex;
        truncatedRef.current = truncated;
        openRef.current = open;
        composingRef.current = composing;
        queryRef.current = query;
        matchCaseRef.current = matchCase;

        const position = useBarPosition(open, sessionId);

        const clearPulse = React.useCallback(() => {
          setPulse(null);
          setPulseHighlight(false);
        }, []);

        // Rescan and map the active match to its new index.
        const refreshRanges = React.useCallback((root) => {
          const previousActive = rangesRef.current[activeRef.current];
          const result = findRanges(root, queryRef.current, matchCaseRef.current);
          const mapped = indexOfRange(result.ranges, previousActive);
          rangesRef.current = result.ranges;
          truncatedRef.current = result.truncated;
          setRanges(result.ranges);
          setTruncated(result.truncated);
          return { ranges: result.ranges, truncated: result.truncated, mapped };
        }, []);

        React.useLayoutEffect(() => {
          if (!wrapNotice) {
            setToastPosition(null);
            return undefined;
          }
          const update = () => {
            const root = sessionRoot(sessionId);
            if (!root) return;
            const box = root.getBoundingClientRect();
            const viewport = conversationViewport(root);
            if (box.width <= 0 || viewport.bottom <= viewport.top) return;
            const centerY = (viewport.top + viewport.bottom) / 2;
            const halfWidth = Math.min(WRAP_TOAST_SIZE, window.innerWidth - 32) / 2;
            const centerX = box.left + box.width / 2;
            setToastPosition({
              left: Math.round(
                Math.min(Math.max(centerX, halfWidth + 16), window.innerWidth - halfWidth - 16),
              ),
              // Keep the transient toast clear of a page-turn match centered below it.
              top: Math.max(
                Math.round(viewport.top + TOAST_TOP_INSET),
                Math.round(centerY - TOAST_OFFSET_Y),
              ),
            });
          };
          update();
          window.addEventListener('resize', update);
          let observer;
          const root = sessionRoot(sessionId);
          if (root && typeof ResizeObserver !== 'undefined') {
            observer = new ResizeObserver(update);
            observer.observe(root);
          }
          return () => {
            window.removeEventListener('resize', update);
            if (observer) observer.disconnect();
          };
        }, [wrapNotice, wrapRevision, sessionId]);

        React.useEffect(() => {
          if (!open) {
            setRanges([]);
            setActiveIndex(0);
            setTruncated(false);
            return undefined;
          }
          if (composing || composingRef.current) {
            clearHighlights();
            clearPulse();
            setRanges([]);
            setActiveIndex(0);
            setTruncated(false);
            return undefined;
          }
          if (!query || !query.trim()) {
            setRanges([]);
            setActiveIndex(0);
            setTruncated(false);
            return undefined;
          }

          let disposed = false;
          let timer;
          let pendingSince = 0;
          let observer;
          let retryTimer;
          let attempts = 0;

          const scan = (reset) => {
            if (disposed) return;
            const root = sessionRoot(sessionId);
            if (!root) return;
            const { ranges: nextRanges, truncated: nextTruncated, mapped } = refreshRanges(root);
            if (reset) {
              const anchor = findAnchorIndex(nextRanges, root);
              activeRef.current = anchor;
              setActiveIndex(anchor);
              viewportDirtyRef.current = false;
              if (nextRanges.length > 0) {
                setPulseHighlight(true);
                setPulseTick((tick) => tick + 1);
              } else {
                clearPulse();
              }
              const anchorRange = nextRanges[anchor];
              if (anchorRange && !nextTruncated && !isRangeVisible(anchorRange, root)) {
                suppressScrollUntilRef.current = performance.now() + SCROLL_SUPPRESS_MS;
                userScrollUntilRef.current = 0;
                scrollToRange(anchorRange, root);
              }
              return;
            }
            let nextActive;
            if (nextRanges.length === 0) nextActive = 0;
            else if (mapped >= 0) nextActive = mapped;
            else nextActive = Math.min(activeRef.current, nextRanges.length - 1);
            nextActive = Math.max(0, nextActive);
            activeRef.current = nextActive;
            setActiveIndex(nextActive);
          };

          // Debounce rescans, with a maximum wait during streaming.
          const schedule = () => {
            const now = performance.now();
            if (pendingSince === 0) pendingSince = now;
            clearTimeout(timer);
            const remaining = Math.max(0, SCAN_MAX_WAIT_MS - (now - pendingSince));
            timer = setTimeout(
              () => {
                timer = undefined;
                pendingSince = 0;
                scan(false);
              },
              Math.min(SCAN_DEBOUNCE_MS, remaining),
            );
          };

          const observe = (root) => {
            observer = new MutationObserver(() => schedule());
            observer.observe(root, {
              subtree: true,
              childList: true,
              characterData: true,
              attributes: true,
              attributeFilter: ['class', 'style', 'open', 'hidden', 'aria-hidden'],
            });
          };

          const attach = () => {
            if (disposed) return;
            const root = sessionRoot(sessionId);
            if (root) {
              scan(true);
              observe(root);
              return;
            }
            attempts += 1;
            if (attempts < SEARCH_RETRY_LIMIT) retryTimer = setTimeout(attach, SEARCH_RETRY_MS);
          };

          attach();
          return () => {
            disposed = true;
            clearTimeout(timer);
            clearTimeout(retryTimer);
            if (observer) observer.disconnect();
          };
        }, [open, composing, query, matchCase, sessionId, clearPulse, refreshRanges]);

        // Re-anchor only on reader scrolling; ignore app/programmatic scrolls.
        React.useEffect(() => {
          if (!open) {
            viewportDirtyRef.current = false;
            userScrollUntilRef.current = 0;
            return undefined;
          }
          let pointerDown = false;
          const onGesture = (event) => {
            const target = event.target;
            if (!(target instanceof Node)) return;
            const root = sessionRoot(sessionId);
            if (!root || !root.contains(target)) return;
            const element = target instanceof Element ? target : target.parentElement;
            if (element && element.closest('nav button, nav a, nav [role="button"]') !== null) {
              // Turn-rail activation is a reader jump, not an automatic scroll.
              if (event.type === 'pointerdown' || event.type === 'keydown') {
                userScrollUntilRef.current = performance.now() + USER_SCROLL_WINDOW_MS;
              }
              return;
            }
            if (element && element.closest(CHROME_SELECTOR) !== null) return;
            if (event.type === 'keydown') {
              if (!SCROLL_KEYS.has(event.key)) return;
              if (event.altKey || event.metaKey || event.ctrlKey) return;
              if (element && element.closest(EDITABLE_SELECTOR) !== null) return;
            } else if (
              event.type === 'pointerdown' &&
              target instanceof Element &&
              target.closest('[data-conversation-region="composer"], [data-composer-seat]') !== null
            ) {
              return;
            }
            if (event.type === 'pointerdown') pointerDown = true;
            userScrollUntilRef.current = performance.now() + USER_SCROLL_WINDOW_MS;
          };
          const endPointer = () => {
            pointerDown = false;
          };
          const onScroll = (event) => {
            if (performance.now() < suppressScrollUntilRef.current) return;
            const target = event.target;
            if (!(target instanceof HTMLElement)) return;
            const root = sessionRoot(sessionId);
            if (!root || !root.contains(target)) return;
            if (
              target.closest(
                '[data-conversation-region="composer"], [data-composer-seat], ' + CHROME_SELECTOR,
              ) !== null
            ) {
              return;
            }
            if (!pointerDown && performance.now() > userScrollUntilRef.current) return;
            viewportDirtyRef.current = true;
          };
          const gestureTypes = ['wheel', 'touchstart', 'touchmove', 'pointerdown', 'keydown'];
          document.addEventListener('scroll', onScroll, true);
          document.addEventListener('pointerup', endPointer, true);
          document.addEventListener('pointercancel', endPointer, true);
          for (const type of gestureTypes) {
            document.addEventListener(
              type,
              onGesture,
              type === 'keydown' ? true : { capture: true, passive: true },
            );
          }
          return () => {
            document.removeEventListener('scroll', onScroll, true);
            document.removeEventListener('pointerup', endPointer, true);
            document.removeEventListener('pointercancel', endPointer, true);
            for (const type of gestureTypes) {
              document.removeEventListener(type, onGesture, true);
            }
          };
        }, [open, sessionId]);

        React.useLayoutEffect(() => {
          if (!open) {
            clearHighlights();
            return undefined;
          }
          applyAllHighlight(ranges, highlightAll);
          return undefined;
        }, [open, ranges, highlightAll]);

        React.useLayoutEffect(() => {
          if (!open) return undefined;
          applyActiveHighlight(ranges, activeIndex, pulseHighlight);
          return undefined;
        }, [open, ranges, activeIndex, pulseHighlight]);

        React.useEffect(() => () => clearHighlights(), []);

        React.useEffect(() => {
          if (!open || pulseTick === 0) return undefined;
          let frame = 0;
          let disposed = false;
          const started = performance.now();
          setPulseHighlight(true);
          const tick = () => {
            if (disposed) return;
            const range = rangesRef.current[activeRef.current];
            const root = sessionRoot(sessionId);
            const rects = range && root ? visibleRangeLineRects(range, root) : [];
            setPulse((current) => {
              if (rects.length === 0) return null;
              if (current && current.key === pulseTick && sameRects(current.rects, rects))
                return current;
              return { key: pulseTick, rects };
            });
            if (performance.now() - started < PULSE_MS) {
              frame = requestAnimationFrame(tick);
              return;
            }
            setPulseHighlight(false);
            setPulse(null);
          };
          tick();
          return () => {
            disposed = true;
            cancelAnimationFrame(frame);
          };
        }, [pulseTick, open, sessionId]);

        const focusInput = React.useCallback((attempt = 0) => {
          const input = inputRef.current;
          if (input) {
            input.focus();
            input.select();
            return;
          }
          if (attempt < 5) requestAnimationFrame(() => focusInput(attempt + 1));
        }, []);

        const openBar = React.useCallback(() => {
          if (!openRef.current) previousFocusRef.current = document.activeElement;
          viewportDirtyRef.current = false;
          userScrollUntilRef.current = 0;
          suppressScrollUntilRef.current = 0;
          setOpen(true);
          requestAnimationFrame(() => focusInput());
        }, [focusInput]);

        const clearWrapNotice = React.useCallback(() => {
          if (wrapTimerRef.current !== 0) {
            clearTimeout(wrapTimerRef.current);
            wrapTimerRef.current = 0;
          }
          setWrapNotice(null);
        }, []);

        const showWrapNotice = React.useCallback((kind) => {
          if (wrapTimerRef.current !== 0) clearTimeout(wrapTimerRef.current);
          setWrapNotice(kind);
          setWrapRevision((revision) => revision + 1);
          wrapTimerRef.current = window.setTimeout(() => {
            wrapTimerRef.current = 0;
            setWrapNotice(null);
          }, WRAP_TOAST_MS);
        }, []);

        React.useEffect(
          () => () => {
            if (wrapTimerRef.current !== 0) {
              clearTimeout(wrapTimerRef.current);
              wrapTimerRef.current = 0;
            }
          },
          [],
        );

        React.useEffect(
          () => () => {
            clearPulse();
          },
          [clearPulse],
        );

        React.useEffect(() => {
          clearWrapNotice();
        }, [query, matchCase, clearWrapNotice]);

        const close = React.useCallback(() => {
          clearWrapNotice();
          clearPulse();
          setOpen(false);
          viewportDirtyRef.current = false;
          userScrollUntilRef.current = 0;
          suppressScrollUntilRef.current = 0;
          setRanges([]);
          setActiveIndex(0);
          setTruncated(false);
          const previous = previousFocusRef.current;
          previousFocusRef.current = null;
          requestAnimationFrame(() => {
            if (previous && previous.isConnected && typeof previous.focus === 'function')
              previous.focus();
          });
        }, [clearWrapNotice, clearPulse]);

        const navigate = React.useCallback(
          (delta) => {
            const root = sessionRoot(sessionId);
            let list = rangesRef.current;
            let current = activeRef.current;

            // Always rescan first: streaming can replace text nodes between presses.
            if (root && queryRef.current && queryRef.current.trim()) {
              const refreshed = refreshRanges(root);
              list = refreshed.ranges;
              current =
                refreshed.mapped >= 0
                  ? refreshed.mapped
                  : Math.min(current, Math.max(0, list.length - 1));
            }
            if (list.length === 0) {
              activeRef.current = 0;
              setActiveIndex(0);
              clearPulse();
              return;
            }

            // If the active match scrolled away, start from the visible anchor.
            let jumped = false;
            if (viewportDirtyRef.current) {
              viewportDirtyRef.current = false;
              if (root) {
                const activeRange = list[current];
                const activeVisible = activeRange ? isRangeVisible(activeRange, root) : false;
                if (!activeVisible) {
                  const anchor = findAnchorIndex(list, root, delta);
                  const anchorRange = list[anchor];
                  const anchorVisible = anchorRange ? isRangeVisible(anchorRange, root) : false;
                  current = anchor;
                  jumped = !anchorVisible;
                }
              }
            }

            const last = list.length - 1;
            const capped = truncatedRef.current;
            const wrapped =
              !jumped &&
              !capped &&
              list.length > 1 &&
              ((delta > 0 && current === last) || (delta < 0 && current === 0));
            const next = jumped
              ? current
              : capped
                ? Math.min(last, Math.max(0, current + delta))
                : (current + delta + list.length) % list.length;
            if (capped && !jumped && next === current) return;
            if (wrapped) showWrapNotice(delta > 0 ? 'first' : 'last');
            activeRef.current = next;
            rangesRef.current = list;
            setActiveIndex(next);
            setPulseHighlight(true);
            setPulseTick((tick) => tick + 1);

            const target = list[next];
            if (root && target) {
              if (!isRangeVisible(target, root)) {
                suppressScrollUntilRef.current = performance.now() + SCROLL_SUPPRESS_MS;
                userScrollUntilRef.current = 0;
              }
              scrollToRange(target, root);
            }
          },
          [clearPulse, refreshRanges, showWrapNotice, sessionId],
        );

        React.useEffect(() => {
          const onKeyDown = (event) => {
            if (event.isComposing || composingRef.current) return;
            const primary =
              !event.altKey &&
              (IS_APPLE ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey);
            const key = (event.key || '').toLowerCase();
            if (!primary) {
              if (
                open &&
                event.key === 'Escape' &&
                !event.metaKey &&
                !event.ctrlKey &&
                !event.altKey &&
                !event.shiftKey &&
                shouldCloseFindOnEscape(sessionId, event.target)
              ) {
                event.preventDefault();
                event.stopImmediatePropagation();
                close();
              }
              return;
            }
            if (!event.shiftKey && (key === 'f' || event.code === 'KeyF')) {
              if (!shouldHandleFindShortcut(sessionId, open)) return;
              event.preventDefault();
              event.stopImmediatePropagation();
              openBar();
              return;
            }
            if (open && (key === 'g' || event.code === 'KeyG')) {
              if (!inSessionScope(sessionId, event.target)) return;
              event.preventDefault();
              event.stopImmediatePropagation();
              navigate(event.shiftKey ? -1 : 1);
            }
          };
          window.addEventListener('keydown', onKeyDown, true);
          return () => window.removeEventListener('keydown', onKeyDown, true);
        }, [open, openBar, close, navigate]);

        const matches = ranges.length;
        const current = matches === 0 ? 0 : activeIndex + 1;
        const total = truncated ? `${matches}+` : matches;
        const countText = composing || !query.trim() ? '—' : t('search.count', { current, total });

        const trigger = h(
          'button',
          {
            type: 'button',
            className: 'dsh-fic-trigger',
            title: `${t('search.open')} (${OPEN_CHORD})`,
            'aria-label': t('search.open'),
            'aria-expanded': open,
            'data-window-drag-exclude': '',
            onClick: () => (open ? close() : openBar()),
          },
          searchIcon(),
        );

        if (!open) return trigger;

        const bar = h(
          'div',
          {
            className: 'dsh-fic-bar',
            role: 'search',
            'aria-label': t('search.label'),
            'data-window-drag-exclude': '',
            style: {
              top: position.top,
              right: position.right,
              width: position.width,
              maxWidth: 'calc(100vw - 24px)',
            },
          },
          h('span', { className: 'dsh-fic-leading', 'aria-hidden': true }, searchIcon()),
          h('input', {
            ref: inputRef,
            className: 'dsh-fic-input',
            type: 'text',
            value: query,
            placeholder: t('search.placeholder'),
            'aria-label': t('search.label'),
            autoComplete: 'off',
            spellCheck: false,
            onChange: (event) => setQuery(event.target.value),
            onCompositionStart: () => {
              composingRef.current = true;
              clearHighlights();
              clearPulse();
              setComposing(true);
            },
            onCompositionEnd: (event) => {
              composingRef.current = false;
              setComposing(false);
              setQuery(event.currentTarget.value);
            },
            onKeyDown: (event) => {
              if (event.isComposing || composingRef.current) return;
              if (event.key === 'Enter') {
                event.preventDefault();
                navigate(event.shiftKey ? -1 : 1);
              }
            },
          }),
          h(
            'span',
            {
              className: 'dsh-fic-count',
              role: 'status',
              'aria-live': 'polite',
              'aria-atomic': 'true',
              'data-empty': matches === 0 ? 'true' : 'false',
            },
            countText,
          ),
          h(
            'span',
            { className: 'dsh-fic-nav' },
            h(
              'button',
              {
                type: 'button',
                className: 'dsh-fic-icon-button',
                title: `${t('search.previous')} (${PREV_CHORD})`,
                'aria-label': t('search.previous'),
                disabled: matches === 0,
                onMouseDown: keepInputFocus,
                onClick: () => navigate(-1),
              },
              chevronIcon('up'),
            ),
            h(
              'button',
              {
                type: 'button',
                className: 'dsh-fic-icon-button',
                title: `${t('search.next')} (${NEXT_CHORD})`,
                'aria-label': t('search.next'),
                disabled: matches === 0,
                onMouseDown: keepInputFocus,
                onClick: () => navigate(1),
              },
              chevronIcon('down'),
            ),
          ),
          h('span', { className: 'dsh-fic-divider', 'aria-hidden': true }),
          h(
            'span',
            { className: 'dsh-fic-options' },
            h(
              'button',
              {
                type: 'button',
                className: 'dsh-fic-toggle',
                'aria-pressed': highlightAll,
                'aria-label': t('search.highlightAll'),
                title: t('search.highlightAll'),
                onMouseDown: keepInputFocus,
                onClick: () => setHighlightAll((value) => !value),
              },
              h('span', { className: 'dsh-fic-check', 'aria-hidden': true }, '✓'),
              t('search.highlightAll'),
            ),
            h(
              'button',
              {
                type: 'button',
                className: 'dsh-fic-toggle',
                'aria-pressed': matchCase,
                'aria-label': t('search.matchCase'),
                title: t('search.matchCase'),
                onMouseDown: keepInputFocus,
                onClick: () => setMatchCase((value) => !value),
              },
              h('span', { className: 'dsh-fic-check', 'aria-hidden': true }, '✓'),
              t('search.matchCase'),
            ),
          ),
          h(
            'button',
            {
              type: 'button',
              className: 'dsh-fic-icon-button',
              title: t('search.close'),
              'aria-label': t('search.close'),
              onClick: close,
            },
            closeIcon(),
          ),
        );

        const toast =
          wrapNotice && toastPosition
            ? h(
                'div',
                {
                  key: `${wrapNotice}-${wrapRevision}`,
                  className: 'dsh-fic-wrap-toast',
                  role: 'status',
                  'aria-live': 'polite',
                  'aria-atomic': 'true',
                  style: { left: toastPosition.left, top: toastPosition.top },
                },
                h(
                  'span',
                  { className: 'dsh-fic-wrap-icon', 'aria-hidden': true },
                  wrapNotice === 'first' ? '↻' : '↺',
                ),
                h(
                  'span',
                  { className: 'dsh-fic-wrap-text' },
                  t(wrapNotice === 'first' ? 'search.wrappedToFirst' : 'search.wrappedToLast'),
                ),
              )
            : null;

        const pulseRings = pulse
          ? pulse.rects.map((rect, index) =>
              h('div', {
                key: `${pulse.key}-${index}`,
                className: 'dsh-fic-pulse-ring',
                'aria-hidden': 'true',
                style: {
                  left: rect.left,
                  top: rect.top,
                  width: rect.width,
                  height: rect.height,
                },
              }),
            )
          : null;

        return h(
          React.Fragment,
          null,
          trigger,
          createPortal(h(React.Fragment, null, bar, toast, pulseRings), document.body),
        );
      };
    }

    // Plugin lifecycle: locale registration, slot registration, style cleanup.
    function apply(ctx) {
      ctx.effect(() => {
        const style = document.createElement('style');
        style.dataset.plugin = 'dsh-find-in-conversation';
        style.textContent = STYLE;
        document.head.append(style);
        return () => style.remove();
      }, 'conversation find styles');

      ctx.effect(function* () {
        yield ctx.locale.register(NS, DICTS);
        yield ctx.slots.inject(SLOT, () =>
          ctx.slots.register(
            {
              name: SLOT,
              id: 'dsh-find-in-conversation',
              order: 30,
            },
            createFindAction(ctx),
          ),
        );
      }, 'conversation find');
    }

    return {
      inject: ['slots', 'locale'],
      apply,
    };
  },
});
