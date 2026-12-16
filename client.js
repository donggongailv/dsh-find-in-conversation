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
    const TOOLTIP_ID = 'dsh-fic-tooltip';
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
        'search.count': '{current}/{total}',
        'search.countLabel': '{current} of {total}',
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
        'search.count': '{current}/{total}',
        'search.countLabel': '第 {current} 项，共 {total} 项',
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
  width: min(560px, calc(100vw - 24px));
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
  min-width: 44px;
  padding: 0 4px;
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
.dsh-fic-icon-button:hover:not(:disabled):not([aria-disabled="true"]) {
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
}
.dsh-fic-icon-button:disabled,
.dsh-fic-icon-button[aria-disabled="true"] {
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
  line-height: 1;
}
.dsh-fic-toggle:hover {
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
}
.dsh-fic-toggle[aria-pressed="true"] {
  border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 38%, var(--dsw-alias-border-l1));
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, var(--dsw-alias-bg-layer-2));
  color: var(--dsw-alias-label-primary);
}
.dsh-fic-glyph {
  font-size: 13px;
  font-weight: 600;
  letter-spacing: -0.3px;
}
.dsh-fic-tooltip {
  position: fixed;
  z-index: 1100;
  box-sizing: border-box;
  width: max-content;
  max-width: min(260px, calc(100vw - 24px));
  padding: 3px 7px;
  border-radius: var(--dsw-radius-sm, 6px);
  background: var(--dsw-alias-tooltip-bg, var(--dsw-alias-bg-overlay));
  color: var(--dsw-alias-tooltip-label, var(--dsw-alias-label-primary));
  font: inherit;
  font-size: 13px;
  line-height: 20px;
  white-space: nowrap;
  pointer-events: none;
  animation: dsh-fic-tooltip-in 100ms ease-out;
}
@keyframes dsh-fic-tooltip-in {
  from { opacity: 0; }
  to { opacity: 1; }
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
  .dsh-fic-pulse-ring,
  .dsh-fic-tooltip {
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

    function headerBelongsToSession(root, header) {
      let container = root.parentElement;
      for (
        let depth = 0;
        container &&
        depth < 5 &&
        container !== document.body &&
        container !== document.documentElement;
        depth += 1, container = container.parentElement
      ) {
        if (container.contains(header)) return true;
      }
      return false;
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
      return !!(header && headerBelongsToSession(root, header));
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

    function findRanges(root, query, matchCase, limit = MAX_MATCHES) {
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
        if (ranges.length >= limit) {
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
      const [position, setPosition] = React.useState({ top: 72, right: 24, width: 560 });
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
              width: Math.max(240, Math.min(560, Math.round(rect.width - 24))),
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

    function matchCaseIcon() {
      return h(
        'svg',
        {
          width: 18,
          height: 16,
          viewBox: '0 0 18 16',
          fill: 'none',
          'aria-hidden': true,
          focusable: false,
        },
        h('path', {
          d: 'M1.5 13.5 5.8 3.5l4.2 10M2.9 10.4h5.8',
          stroke: 'currentColor',
          strokeWidth: 1.6,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        }),
        h('path', {
          d: 'M14.8 7.8v5.7M14.8 9.2c0-1.2-.9-2-2.1-2s-2.1.8-2.1 2v2c0 1.2.9 2 2.1 2s2.1-.8 2.1-2',
          stroke: 'currentColor',
          strokeWidth: 1.6,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        }),
      );
    }

    function highlightAllIcon() {
      return h(
        'svg',
        {
          width: 18,
          height: 16,
          viewBox: '0 0 18 16',
          fill: 'none',
          'aria-hidden': true,
          focusable: false,
        },
        h('path', {
          d: 'M8.2 1.8 11.2 2.7 6.7 8.8 4.7 6.9 8.2 1.8Z',
          fill: 'currentColor',
          fillOpacity: 0.16,
          stroke: 'currentColor',
          strokeWidth: 1.3,
          strokeLinejoin: 'round',
        }),
        h('path', {
          d: 'M4.7 6.9 6.7 8.8 4.1 9.9 2.4 8.2 4.7 6.9Z',
          fill: '#FFFB00',
          stroke: '#FFFB00',
          strokeWidth: 0.6,
          strokeLinejoin: 'round',
        }),
        h('path', {
          d: 'M2.3 13.7h10.2',
          stroke: '#FFFB00',
          strokeWidth: 2.2,
          strokeLinecap: 'round',
        }),
        h('path', {
          d: 'M13.1 2.4 15.6 5',
          stroke: 'currentColor',
          strokeWidth: 1.4,
          strokeLinecap: 'round',
        }),
      );
    }

    // Imperative session state: scans, navigation, highlights, pulse, shortcuts.
    class FindSession {
      constructor(sessionId, config) {
        this.sessionId = sessionId;
        this.config = config;
        this.listeners = new Set();
        this.keydownAttached = false;
        this.open = false;
        this.query = '';
        this.composing = false;
        this.matchCase = false;
        this.highlightAll = true;
        this.ranges = [];
        this.activeIndex = 0;
        this.truncated = false;
        this.wrapNotice = null;
        this.wrapRevision = 0;
        this.pulse = null;
        this.pulseHighlight = false;
        this.pulseTick = 0;
        this.viewportDirty = false;
        this.userScrollUntil = 0;
        this.suppressScrollUntil = 0;
        this.previousFocus = null;
        this.input = null;
        this.destroyed = false;
        this.searchRuntime = null;
        this.searchKey = '';
        this.gestureCleanup = null;
        this.pulseCleanup = null;
        this.wrapTimer = 0;
        this.snapshot = this.buildSnapshot();
        this.onKeyDown = this.onKeyDown.bind(this);
        this.subscribe = this.subscribe.bind(this);
        this.getSnapshot = this.getSnapshot.bind(this);
      }

      buildSnapshot() {
        return {
          open: this.open,
          query: this.query,
          composing: this.composing,
          matchCase: this.matchCase,
          highlightAll: this.highlightAll,
          ranges: this.ranges,
          activeIndex: this.activeIndex,
          truncated: this.truncated,
          wrapNotice: this.wrapNotice,
          wrapRevision: this.wrapRevision,
          pulseHighlight: this.pulseHighlight,
          pulse: this.pulse,
        };
      }

      subscribe(listener) {
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
      }

      getSnapshot() {
        return this.snapshot;
      }

      setInput(input) {
        this.input = input;
      }

      attach() {
        this.destroyed = false;
        if (!this.keydownAttached && typeof window !== 'undefined') {
          window.addEventListener('keydown', this.onKeyDown, true);
          this.keydownAttached = true;
        }
        if (this.open) {
          this.attachGestures();
          this.syncSearch();
        } else {
          this.emit();
        }
      }

      destroy() {
        this.destroyed = true;
        if (this.keydownAttached) {
          window.removeEventListener('keydown', this.onKeyDown, true);
          this.keydownAttached = false;
        }
        this.detachGestures();
        this.disposeSearch();
        this.clearWrapNotice();
        this.clearPulse();
        this.input = null;
        this.previousFocus = null;
        clearHighlights();
      }

      emit() {
        if (this.destroyed) return;
        this.snapshot = this.buildSnapshot();
        this.updateHighlights();
        for (const listener of [...this.listeners]) listener();
      }

      updateHighlights() {
        if (!this.open || this.composing || !this.query.trim()) {
          clearHighlights();
          return;
        }
        applyAllHighlight(this.ranges, this.highlightAll);
        applyActiveHighlight(this.ranges, this.activeIndex, this.pulseHighlight);
      }

      resetScrollIntent() {
        this.viewportDirty = false;
        this.userScrollUntil = 0;
        this.suppressScrollUntil = 0;
      }

      openBar() {
        const wasOpen = this.open;
        if (!wasOpen) this.previousFocus = document.activeElement;
        this.resetScrollIntent();
        this.open = true;
        this.attachGestures();
        if (wasOpen) this.scheduleFocus();
        else requestAnimationFrame(() => this.scheduleFocus());
        this.syncSearch();
      }

      close() {
        if (!this.open) return;
        this.clearWrapNotice();
        this.clearPulse();
        this.open = false;
        this.composing = false;
        this.resetScrollIntent();
        this.detachGestures();
        this.disposeSearch();
        this.searchKey = '';
        this.ranges = [];
        this.activeIndex = 0;
        this.truncated = false;
        const previous = this.previousFocus;
        this.previousFocus = null;
        this.emit();
        if (previous && previous.isConnected && typeof previous.focus === 'function') {
          requestAnimationFrame(() => {
            if (previous.isConnected) previous.focus();
          });
        }
      }

      setQuery(value) {
        if (this.query === value) return;
        this.query = value;
        this.clearWrapNotice();
        this.syncSearch();
      }

      startComposition() {
        if (this.composing) return;
        this.composing = true;
        this.clearWrapNotice();
        this.syncSearch();
      }

      endComposition(value) {
        this.composing = false;
        this.query = value;
        this.clearWrapNotice();
        this.syncSearch();
      }

      setMatchCase(value) {
        if (this.matchCase === value) return;
        this.matchCase = value;
        this.clearWrapNotice();
        this.syncSearch();
      }

      setHighlightAll(value) {
        if (this.highlightAll === value) return;
        this.highlightAll = value;
        this.emit();
      }

      scheduleFocus(attempt = 0) {
        if (!this.open) return;
        const input = this.input;
        if (input && input.isConnected) {
          input.focus();
          input.select();
          return;
        }
        if (attempt < 6) requestAnimationFrame(() => this.scheduleFocus(attempt + 1));
      }

      searchKeyValue() {
        return `${this.open ? 1 : 0}|${this.composing ? 1 : 0}|${this.matchCase ? 1 : 0}|${this.query}`;
      }

      disposeSearch() {
        const runtime = this.searchRuntime;
        this.searchRuntime = null;
        if (runtime) runtime.dispose();
      }

      syncSearch() {
        const key = this.searchKeyValue();
        if (this.searchRuntime && this.searchKey === key) return;
        this.disposeSearch();
        this.searchKey = key;
        const searchable = this.open && !this.composing && !!this.query.trim();
        if (!searchable) {
          this.ranges = [];
          this.activeIndex = 0;
          this.truncated = false;
          this.clearPulse();
          this.emit();
          return;
        }
        this.startSearchRuntime();
      }

      refreshRanges(root) {
        const previousActive = this.ranges[this.activeIndex];
        const result = findRanges(root, this.query, this.matchCase, this.maxMatches());
        const mapped = indexOfRange(result.ranges, previousActive);
        this.ranges = result.ranges;
        this.truncated = result.truncated;
        return { ranges: result.ranges, truncated: result.truncated, mapped };
      }

      maxMatches() {
        const value = this.config?.maxMatches?.get?.();
        return Number.isFinite(value) && value > 0 ? Math.floor(value) : MAX_MATCHES;
      }

      startSearchRuntime() {
        const runtime = { disposed: false, attached: false, dispose: () => {} };
        this.searchRuntime = runtime;
        let timer;
        let pendingSince = 0;
        let observer;
        let retryTimer;
        let attempts = 0;

        const scan = (reset) => {
          if (runtime.disposed) return;
          const root = sessionRoot(this.sessionId);
          if (!root) return;
          const { ranges, truncated, mapped } = this.refreshRanges(root);
          if (reset) {
            const anchor = findAnchorIndex(ranges, root);
            this.activeIndex = anchor;
            this.viewportDirty = false;
            if (ranges.length > 0) {
              this.startPulse();
            } else {
              this.clearPulse();
            }
            const anchorRange = ranges[anchor];
            if (anchorRange && !truncated && !isRangeVisible(anchorRange, root)) {
              this.suppressScrollUntil = performance.now() + SCROLL_SUPPRESS_MS;
              this.userScrollUntil = 0;
              scrollToRange(anchorRange, root);
            }
          } else {
            let nextActive;
            if (ranges.length === 0) nextActive = 0;
            else if (mapped >= 0) nextActive = mapped;
            else nextActive = Math.min(this.activeIndex, ranges.length - 1);
            this.activeIndex = Math.max(0, nextActive);
          }
          this.emit();
        };

        // Debounce rescans, with a maximum wait during streaming.
        const schedule = () => {
          if (runtime.disposed) return;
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
          if (runtime.disposed) return;
          const root = sessionRoot(this.sessionId);
          if (root) {
            runtime.attached = true;
            scan(true);
            observe(root);
            return;
          }
          attempts += 1;
          if (attempts < SEARCH_RETRY_LIMIT) retryTimer = setTimeout(attach, SEARCH_RETRY_MS);
        };

        runtime.dispose = () => {
          if (runtime.disposed) return;
          runtime.disposed = true;
          clearTimeout(timer);
          clearTimeout(retryTimer);
          if (observer) observer.disconnect();
          if (this.searchRuntime === runtime) this.searchRuntime = null;
        };

        attach();
        if (!runtime.attached && this.searchRuntime === runtime) this.emit();
      }

      navigate(delta) {
        if (!this.open) return;
        const root = sessionRoot(this.sessionId);
        let list = this.ranges;
        let current = this.activeIndex;

        // Always rescan first: streaming can replace text nodes between presses.
        if (root && this.query.trim()) {
          const refreshed = this.refreshRanges(root);
          list = refreshed.ranges;
          current =
            refreshed.mapped >= 0
              ? refreshed.mapped
              : Math.min(current, Math.max(0, list.length - 1));
        }
        if (list.length === 0) {
          this.activeIndex = 0;
          this.clearPulse();
          this.emit();
          return;
        }

        // If the active match scrolled away, start from the visible anchor.
        let jumped = false;
        if (this.viewportDirty) {
          this.viewportDirty = false;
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
        const capped = this.truncated;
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
        if (capped && !jumped && next === current) {
          this.activeIndex = current;
          this.emit();
          return;
        }
        if (wrapped) this.showWrapNotice(delta > 0 ? 'first' : 'last');
        this.activeIndex = next;
        this.startPulse();
        this.emit();

        const target = list[next];
        if (root && target) {
          if (!isRangeVisible(target, root)) {
            this.suppressScrollUntil = performance.now() + SCROLL_SUPPRESS_MS;
            this.userScrollUntil = 0;
          }
          scrollToRange(target, root);
        }
      }

      showWrapNotice(kind) {
        if (this.wrapTimer !== 0) clearTimeout(this.wrapTimer);
        this.wrapNotice = kind;
        this.wrapRevision += 1;
        this.wrapTimer = window.setTimeout(() => {
          this.wrapTimer = 0;
          this.wrapNotice = null;
          this.emit();
        }, WRAP_TOAST_MS);
      }

      clearWrapNotice() {
        if (this.wrapTimer !== 0) {
          clearTimeout(this.wrapTimer);
          this.wrapTimer = 0;
        }
        this.wrapNotice = null;
      }

      startPulse() {
        this.pulseHighlight = true;
        this.pulseTick += 1;
        const tick = this.pulseTick;
        if (this.pulseCleanup) {
          this.pulseCleanup();
          this.pulseCleanup = null;
        }
        let frame = 0;
        let disposed = false;
        const started = performance.now();
        this.pulseCleanup = () => {
          disposed = true;
          cancelAnimationFrame(frame);
        };
        const step = () => {
          if (disposed || this.destroyed) return;
          const range = this.ranges[this.activeIndex];
          const root = sessionRoot(this.sessionId);
          const rects = range && root ? visibleRangeLineRects(range, root) : [];
          const current = this.pulse;
          if (rects.length === 0) {
            if (current !== null) {
              this.pulse = null;
              this.emit();
            }
          } else if (!current || current.key !== tick || !sameRects(current.rects, rects)) {
            this.pulse = { key: tick, rects };
            this.emit();
          }
          if (performance.now() - started < PULSE_MS) {
            frame = requestAnimationFrame(step);
            return;
          }
          if (this.pulseCleanup) {
            this.pulseCleanup = null;
            this.pulseHighlight = false;
            this.pulse = null;
            this.emit();
          }
        };
        step();
      }

      clearPulse() {
        if (this.pulseCleanup) {
          this.pulseCleanup();
          this.pulseCleanup = null;
        }
        this.pulseHighlight = false;
        this.pulse = null;
      }

      attachGestures() {
        if (this.gestureCleanup || typeof document === 'undefined') return;
        let pointerDown = false;
        const onGesture = (event) => {
          const target = event.target;
          if (!(target instanceof Node)) return;
          const root = sessionRoot(this.sessionId);
          if (!root || !root.contains(target)) return;
          const element = target instanceof Element ? target : target.parentElement;
          if (element && element.closest('nav button, nav a, nav [role="button"]') !== null) {
            // Turn-rail activation is a reader jump, not an automatic scroll.
            if (event.type === 'pointerdown' || event.type === 'keydown') {
              this.userScrollUntil = performance.now() + USER_SCROLL_WINDOW_MS;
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
          this.userScrollUntil = performance.now() + USER_SCROLL_WINDOW_MS;
        };
        const endPointer = () => {
          pointerDown = false;
        };
        const onScroll = (event) => {
          if (performance.now() < this.suppressScrollUntil) return;
          const target = event.target;
          if (!(target instanceof HTMLElement)) return;
          const root = sessionRoot(this.sessionId);
          if (!root || !root.contains(target)) return;
          if (
            target.closest(
              '[data-conversation-region="composer"], [data-composer-seat], ' + CHROME_SELECTOR,
            ) !== null
          ) {
            return;
          }
          if (!pointerDown && performance.now() > this.userScrollUntil) return;
          this.viewportDirty = true;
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
        this.gestureCleanup = () => {
          document.removeEventListener('scroll', onScroll, true);
          document.removeEventListener('pointerup', endPointer, true);
          document.removeEventListener('pointercancel', endPointer, true);
          for (const type of gestureTypes) {
            document.removeEventListener(type, onGesture, true);
          }
        };
      }

      detachGestures() {
        if (!this.gestureCleanup) return;
        this.gestureCleanup();
        this.gestureCleanup = null;
      }

      onKeyDown(event) {
        if (event.isComposing || this.composing) return;
        const primary =
          !event.altKey &&
          (IS_APPLE ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey);
        const key = (event.key || '').toLowerCase();
        if (!primary) {
          if (
            this.open &&
            event.key === 'Escape' &&
            !event.metaKey &&
            !event.ctrlKey &&
            !event.altKey &&
            !event.shiftKey &&
            shouldCloseFindOnEscape(this.sessionId, event.target)
          ) {
            event.preventDefault();
            event.stopImmediatePropagation();
            this.close();
          }
          return;
        }
        if (!event.shiftKey && (key === 'f' || event.code === 'KeyF')) {
          if (!shouldHandleFindShortcut(this.sessionId, this.open)) return;
          event.preventDefault();
          event.stopImmediatePropagation();
          this.openBar();
          return;
        }
        if (this.open && (key === 'g' || event.code === 'KeyG')) {
          if (!inSessionScope(this.sessionId, event.target)) return;
          event.preventDefault();
          event.stopImmediatePropagation();
          this.navigate(event.shiftKey ? -1 : 1);
        }
      }
    }

    // Fallback for harnesses that do not provide the slot's document portal prop.
    function BodyPortal({ children }) {
      return createPortal(children, document.body);
    }

    function createFindAction(ctx, config) {
      return function FindAction({ sessionId, useDocumentPortal }) {
        const t = useLocale(ctx);
        // Config refs are stable for one plugin activation; values are read at scan time.
        const session = React.useMemo(() => new FindSession(sessionId, config), [sessionId]);
        const snapshot = React.useSyncExternalStore(
          session.subscribe,
          session.getSnapshot,
          session.getSnapshot,
        );
        const position = useBarPosition(snapshot.open, sessionId);
        const [toastPosition, setToastPosition] = React.useState(null);
        const Portal = useDocumentPortal ? useDocumentPortal() : BodyPortal;

        React.useEffect(() => {
          session.attach();
          return () => session.destroy();
        }, [session]);

        React.useLayoutEffect(() => {
          if (!snapshot.wrapNotice) {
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
        }, [snapshot.wrapNotice, snapshot.wrapRevision, sessionId]);

        const [tooltip, setTooltip] = React.useState(null);
        const [tooltipPosition, setTooltipPosition] = React.useState(null);
        const tooltipRef = React.useRef(null);
        const hideTooltip = React.useCallback(() => {
          setTooltip(null);
          setTooltipPosition(null);
        }, []);
        const showTooltip = React.useCallback((event, label) => {
          const anchor = event.currentTarget;
          if (!(anchor instanceof HTMLElement)) return;
          setTooltip({ label, anchor });
        }, []);
        const iconEvents = React.useCallback(
          (label, options = {}) => ({
            onMouseEnter: (event) => showTooltip(event, label),
            onMouseLeave: hideTooltip,
            onFocus: (event) => showTooltip(event, label),
            onBlur: hideTooltip,
            onMouseDown: (event) => {
              if (options.keepFocus) keepInputFocus(event);
              hideTooltip();
            },
          }),
          [showTooltip, hideTooltip],
        );

        React.useEffect(() => {
          hideTooltip();
        }, [snapshot.open, hideTooltip]);

        React.useLayoutEffect(() => {
          if (!tooltip) return undefined;
          const bubble = tooltipRef.current;
          if (!bubble) return undefined;
          const anchor = tooltip.anchor;
          const update = () => {
            if (!anchor.isConnected) {
              hideTooltip();
              return;
            }
            const anchorRect = anchor.getBoundingClientRect();
            const bubbleRect = bubble.getBoundingClientRect();
            const margin = 8;
            const gap = 8;
            let left = anchorRect.left + anchorRect.width / 2 - bubbleRect.width / 2;
            left = Math.min(
              Math.max(left, margin),
              Math.max(margin, window.innerWidth - margin - bubbleRect.width),
            );
            let top = anchorRect.bottom + gap;
            if (top + bubbleRect.height > window.innerHeight - margin) {
              top = anchorRect.top - gap - bubbleRect.height;
            }
            top = Math.max(margin, top);
            setTooltipPosition({ left: Math.round(left), top: Math.round(top) });
          };
          update();
          anchor.setAttribute('aria-describedby', TOOLTIP_ID);
          window.addEventListener('resize', update);
          return () => {
            window.removeEventListener('resize', update);
            anchor.removeAttribute('aria-describedby');
          };
        }, [tooltip, hideTooltip]);

        const {
          open,
          query,
          composing,
          matchCase,
          highlightAll,
          ranges,
          activeIndex,
          truncated,
          wrapNotice,
          wrapRevision,
          pulse,
        } = snapshot;
        const matches = ranges.length;
        const current = matches === 0 ? 0 : activeIndex + 1;
        const total = truncated ? `${matches}+` : matches;
        const emptyCount = composing || !query.trim();
        const countText = emptyCount ? '—' : t('search.count', { current, total });
        const countLabel = emptyCount ? undefined : t('search.countLabel', { current, total });
        const openTip = `${t('search.open')} (${OPEN_CHORD})`;
        const previousTip = `${t('search.previous')} (${PREV_CHORD})`;
        const nextTip = `${t('search.next')} (${NEXT_CHORD})`;

        const trigger = h(
          'button',
          {
            type: 'button',
            className: 'dsh-fic-trigger',
            'aria-label': t('search.open'),
            'aria-expanded': open,
            'data-window-drag-exclude': '',
            ...iconEvents(openTip),
            onClick: () => {
              hideTooltip();
              if (open) session.close();
              else session.openBar();
            },
          },
          searchIcon(),
        );

        const bar = open
          ? h(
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
                ref: (node) => session.setInput(node),
                className: 'dsh-fic-input',
                type: 'text',
                value: query,
                placeholder: t('search.placeholder'),
                'aria-label': t('search.label'),
                autoComplete: 'off',
                spellCheck: false,
                onChange: (event) => session.setQuery(event.target.value),
                onCompositionStart: () => session.startComposition(),
                onCompositionEnd: (event) => session.endComposition(event.currentTarget.value),
                onKeyDown: (event) => {
                  if (event.isComposing || composing) return;
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    session.navigate(event.shiftKey ? -1 : 1);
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
                  'aria-label': countLabel,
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
                    'aria-label': t('search.previous'),
                    'aria-disabled': matches === 0 ? 'true' : undefined,
                    ...iconEvents(previousTip, { keepFocus: true }),
                    onClick: () => {
                      hideTooltip();
                      if (matches > 0) session.navigate(-1);
                    },
                  },
                  chevronIcon('up'),
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'dsh-fic-icon-button',
                    'aria-label': t('search.next'),
                    'aria-disabled': matches === 0 ? 'true' : undefined,
                    ...iconEvents(nextTip, { keepFocus: true }),
                    onClick: () => {
                      hideTooltip();
                      if (matches > 0) session.navigate(1);
                    },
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
                    ...iconEvents(t('search.highlightAll'), { keepFocus: true }),
                    onClick: () => {
                      hideTooltip();
                      session.setHighlightAll(!highlightAll);
                    },
                  },
                  highlightAllIcon(),
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'dsh-fic-toggle',
                    'aria-pressed': matchCase,
                    'aria-label': t('search.matchCase'),
                    ...iconEvents(t('search.matchCase'), { keepFocus: true }),
                    onClick: () => {
                      hideTooltip();
                      session.setMatchCase(!matchCase);
                    },
                  },
                  matchCaseIcon(),
                ),
              ),
              h(
                'button',
                {
                  type: 'button',
                  className: 'dsh-fic-icon-button',
                  'aria-label': t('search.close'),
                  ...iconEvents(t('search.close')),
                  onClick: () => {
                    hideTooltip();
                    session.close();
                  },
                },
                closeIcon(),
              ),
            )
          : null;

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

        const tooltipElement = tooltip
          ? h(
              'div',
              {
                ref: tooltipRef,
                id: TOOLTIP_ID,
                className: 'dsh-fic-tooltip',
                role: 'tooltip',
                style: tooltipPosition
                  ? { left: tooltipPosition.left, top: tooltipPosition.top }
                  : { visibility: 'hidden' },
              },
              tooltip.label,
            )
          : null;
        const overlay =
          open || tooltipElement ? h(Portal, null, tooltipElement, bar, toast, pulseRings) : null;
        return h(React.Fragment, null, trigger, overlay);
      };
    }

    // Plugin lifecycle: locale registration, slot registration, style cleanup.
    function apply(ctx, config) {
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
            createFindAction(ctx, config),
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
