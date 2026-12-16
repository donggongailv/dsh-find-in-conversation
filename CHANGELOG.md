# Changelog

All notable changes to this project are documented here.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.1.10] - 2026-12-16

### Added

- Added an approved, sanitized demo image to the READMEs showing a `1/3`
  search result, the highlighter/matched highlights, and the wrapped-to-first
  notice. It contains no workspace names, session titles, or local paths.

## [1.1.9] - 2026-12-16

### Changed

- Removed the real DSH UI screenshot from both READMEs and from the package.
  The plugin detail page keeps only the synthetic, text-free illustration in
  `docs/preview.svg`.

## [1.1.8] - 2026-12-16

### Changed

- README is now Chinese-first: `README.md` is the Chinese primary document and
  the English version moved to `README.en.md`.
- Rewrote both READMEs to be shorter and easier to scan: plain feature list,
  install, shortcuts, configuration, limits, and development; detailed
  implementation notes stay in the code and contributor docs.

## [1.1.7] - 2026-12-16

### Changed

- Replaced the highlight-all swatch icon with a highlighter-pen illustration.
- Replaced native `title` hints with custom immediate hover/focus tooltips for
  every icon button (trigger, previous, next, highlight all, match case, close),
  rendered through the document portal and clamped to the viewport.
- Previous/next now use `aria-disabled` while keeping their tooltip and focus
  behavior.
- Shortened the find bar from 650px to 560px and refreshed the screenshot and
  detail preview.

## [1.1.6] - 2026-12-16

### Changed

- The match counter now uses compact `current/total` text such as `3/9`
  (`5000/5000+` at the cap), while an `aria-label` keeps the full localized
  sentence for screen readers.
- Highlight all and match case are now icon-only toggles (highlighted lines and
  `Aa`) with hover tooltips, pressed styling, and localized labels.
- Refreshed the README screenshot and the detail-page preview illustration to
  match the icon controls.

## [1.1.5] - 2026-12-16

### Added

- Localized plugin detail documents (`docs/DETAIL.md`, `docs/DETAIL.zh.md`) with
  a shared feature preview, and richer `meta.description` copy that names the
  trigger and the match cap.
- Optional `maxMatches` config (1–50000, default 5000) declared in the Host
  Config as a volatile field and synced to the browser face.

### Changed

- The find bar, toast, and pulse rings now render through the slot's
  `useDocumentPortal` instead of appending directly to `document.body`.
- Narrowed `engines.dsh` to `^0.3.0-rc.2`, matching the verified DSH runtime.
- E2E now runs against React 19 (bundled for tests with esbuild) to match the
  DSH client, and covers `maxMatches` config plus the 13th scenario.

## [1.1.4] - 2026-12-16

### Fixed

- `⌘F` from the conversation header now opens the find bar in real DSH layouts,
  where the header and session root are separated by slot wrappers.
- Verified search scope, keyboard navigation, focus retention, and Escape
  ownership against a real DSH web session in addition to the synthetic e2e
  fixtures.

### Changed

- Search, navigation, scanning, highlights, pulse, wrap notice, shortcut
  ownership, and scroll intent now live in a plain `FindSession` controller.
  React only renders its snapshot through `useSyncExternalStore`, keeping the
  component free of imperative refs and DOM effects. No user-facing behavior is
  intended to change.
- Added a StrictMode e2e scenario covering controller attach/detach and reopening
  with a retained query (12 scenarios total).

## [1.1.3] - 2026-12-16

### Fixed

- Partial overlap with a sticky header now counts as occluded, so the match
  scrolls clear instead of sitting under the header.
- Shortcuts and Escape respect their owner: `⌘G` / `⇧⌘G` are ignored when focus
  is outside the conversation/find bar, `Esc` belongs to editors, dialogs and
  menus, and `⌘F` works from the conversation header.
- Clicking a turn-rail mark now re-anchors the next navigation from the new
  viewport instead of treating the jump as an automatic scroll.

### Changed

- Navigation always rescans before moving; the stale-range validation helpers
  were removed.
- Match measurement is unified, and highlights are layered: the all-match
  highlight is built once per scan while the active match is a separate overlay.
- Search is scoped to `[data-chat-flow]` when present.
- E2E coverage expanded to 11 scenarios, including partial sticky overlap,
  shortcut/Escape ownership, and turn-rail jumps.

## [1.1.2] - 2026-12-16

### Added

- Headless-Chrome regression suite (`npm run test:e2e`) covering navigation,
  streaming mutations, nested scrolling, search scope, focus, and the match cap.

### Fixed

- Whitespace-only text nodes are preserved, so phrases across inline elements
  match and words or code lines are no longer joined falsely.
- Targets inside nested scroll containers are also revealed when the container
  is off screen or covered by a sticky header inside it.
- Search keeps visible KaTeX math while excluding hidden MathML, code-block
  banners, history controls, toolbars, and visually hidden text.
- Clicking the next/previous or toggle buttons keeps focus in the search input.
- The 5000-match cap no longer scrolls the viewport to an off-screen anchor or
  wraps to the first match; the cap is documented.

## [1.1.1] - 2026-12-16

### Fixed

- The active-match pulse now follows the current range and ignores clipped
  content, so it no longer leaves an empty highlight box after layout changes.
- Search and navigation now respect clipping by nested scroll containers, and
  navigation scrolls the matched range through those containers instead of
  centering a tall parent element.
- `⌘G` / `⇧⌘G` now rescans synchronously when the transcript changed or is
  streaming, and continuous updates cannot starve the rescan, so navigation no
  longer advances the counter against stale ranges without scrolling.
- Matches covered by the find bar or sticky/floating conversation chrome are no
  longer treated as fully visible; search also excludes the session panel, turn
  rail, and tooltips.
- Automatic app scrolling (streaming follow, fold compensation) no longer
  triggers the viewport re-anchor. After manual scrolling, the next press
  re-anchors from the visible viewport and still advances one match.

## [1.1.0] - 2026-12-15

### Changed

- Added DeepSeek Harness 0.3.x compatibility; `engines.dsh` now accepts
  `>=0.2.2-rc.1 <0.4.0-0`.
- Declared `data-window-drag-exclude` on the find trigger and find bar for
  macOS Desktop.
- Redesigned the wrap toast as a larger square notice with a theme-aware
  surface, icon-over-text layout, and direction-specific wrap icons.

## [1.0.1] - 2026-11-15

### Changed

- Updated the install documentation to use `dsh plugin --profile <profile> add`
  and to make npm the primary installation path. No runtime behavior changed.

## [1.0.0] - 2026-11-10

### Added

- A macOS-style find bar for the current DeepSeek Harness conversation.
- `⌘F` / `Ctrl+F` to open and focus search, `⌘G` / `Ctrl+G` for the next match,
  and `⇧⌘G` / `Ctrl+Shift+G` for the previous match.
- Match case and highlight-all options with a live `current of total` counter.
- Search from the current viewport, requiring a fully visible match; page-turn
  navigation centers the selected match.
- Minimal scrolling for matches already on screen or only partially visible.
- Yellow `#FFFB00` match highlights and a `#B4D8FD` active-match highlight.
- A 500 ms yellow pulse with a scaled, per-line halo before the active match
  settles into blue.
- A transient wrap toast when navigation loops from the last match to the first
  or from the first match to the last.
- IME-aware search: no highlighting while an input-method candidate window is
  open.
- Shortcut scoping that preserves `⌘F` / `Ctrl+F` outside the conversation and
  avoids `Ctrl+F` on macOS.
- English and Chinese UI copy, plugin metadata, and an original SVG icon.

[Unreleased]: https://github.com/donggongailv/dsh-find-in-conversation/compare/v1.1.10...HEAD
[1.1.10]: https://github.com/donggongailv/dsh-find-in-conversation/releases/tag/v1.1.10
[1.1.9]: https://github.com/donggongailv/dsh-find-in-conversation/releases/tag/v1.1.9
[1.1.8]: https://github.com/donggongailv/dsh-find-in-conversation/releases/tag/v1.1.8
[1.1.7]: https://github.com/donggongailv/dsh-find-in-conversation/releases/tag/v1.1.7
[1.1.6]: https://github.com/donggongailv/dsh-find-in-conversation/releases/tag/v1.1.6
[1.1.5]: https://github.com/donggongailv/dsh-find-in-conversation/releases/tag/v1.1.5
[1.1.4]: https://github.com/donggongailv/dsh-find-in-conversation/releases/tag/v1.1.4
[1.1.3]: https://github.com/donggongailv/dsh-find-in-conversation/releases/tag/v1.1.3
[1.1.2]: https://github.com/donggongailv/dsh-find-in-conversation/releases/tag/v1.1.2
[1.1.1]: https://github.com/donggongailv/dsh-find-in-conversation/releases/tag/v1.1.1
[1.1.0]: https://github.com/donggongailv/dsh-find-in-conversation/releases/tag/v1.1.0
[1.0.1]: https://github.com/donggongailv/dsh-find-in-conversation/releases/tag/v1.0.1
[1.0.0]: https://github.com/donggongailv/dsh-find-in-conversation/releases/tag/v1.0.0
