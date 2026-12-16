<p align="center">
  <img src="assets/icon.svg" width="96" height="96" alt="dsh-find-in-conversation icon">
</p>

<h1 align="center">dsh-find-in-conversation</h1>

<p align="center">
  A macOS-style find bar for the current DeepSeek Harness conversation.
</p>

<p align="center">
  <a href="https://github.com/donggongailv/dsh-find-in-conversation/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/donggongailv/dsh-find-in-conversation/actions/workflows/ci.yml/badge.svg"></a>
  <a href="https://github.com/donggongailv/dsh-find-in-conversation/blob/main/LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-blue.svg"></a>
  <a href="https://www.npmjs.com/package/dsh-find-in-conversation"><img alt="npm" src="https://img.shields.io/npm/v/dsh-find-in-conversation"></a>
  <a href="https://github.com/donggongailv/dsh-find-in-conversation"><img alt="DeepSeek Harness plugin" src="https://img.shields.io/badge/DeepSeek%20Harness-plugin-4c6ef5"></a>
</p>

English | [中文](README.zh.md)

## Why

DeepSeek Harness keeps long conversations in one scrollable transcript. This
plugin adds a small, keyboard-first find bar so you can jump through matches
without losing your place.

## Screenshot

![Find bar showing a 3/4 match count, highlighter and Aa icon toggles, a hover tooltip, and highlighted matches](assets/screenshot.webp)

The screenshot shows the find bar over a conversation. Other matches stay yellow;
the active match settles into blue after the 500 ms pulse.

It is intentionally client-only: no host tools, no session events, no network
requests, and no changes to the conversation text.

## Features

- **Search from where you are.** The first match is chosen from the current
  viewport. A match must fit the visible clip; a sliver at the edge is skipped
  in favor of the next fully visible match.
- **Accurate text indexing.** Whitespace between inline elements and code lines
  is preserved, so phrases do not get glued together. Visible KaTeX math is
  searchable; its hidden MathML copy is not.
- **Page-turn aware.** Matches already on screen reveal with minimal movement.
  A match on another screen is centered so it is easy to spot.
- **Navigation follows the viewport.** When manual scrolling moves the active
  match off screen, the next `⌘G` / `⇧⌘G` starts from the first fully visible
  match and advances or retreats one; while the active match is still on screen,
  presses continue from it. Automatic scrolling does not re-anchor.
- **Reveals what it selects.** Matches hidden behind the find bar, sticky
  headers, or floating panels are not treated as visible and are scrolled into a
  readable position, including inside nested scroll containers. In the Chat
  view, search covers the transcript only, excluding the composer, code
  banners, history controls, toolbars, session panel, turn rail, tooltips, and
  the plugin's own UI.
- **Works while streaming.** `⌘G` / `⇧⌘G` rescans synchronously before moving,
  and the total refreshes about every 400 ms while updates keep arriving.
- **Readable highlights.** Every match uses `#FFFB00` with black text. The
  active match starts yellow with a short scaled halo, then settles into
  `#B4D8FD` with black text.
- **Per-line halos.** Wrapped matches get one halo per rendered line instead of
  one large box around the whole range.
- **Compact controls.** The counter reads `current/total` (for example `3/9`,
  or `5000/5000+` at the cap), with a localized full label for screen readers.
  Highlight-all and match-case are icon toggles with immediate hover/focus
  tooltips and pressed states; every icon button shows its tooltip through the
  document portal.
- **Wrap feedback.** Moving past the last match or before the first shows a
  brief centered toast so the loop is obvious.
- **IME aware.** While a Chinese/Japanese input-method candidate window is open,
  search is paused and highlights are cleared; the final text is searched after
  the candidate is committed.
- **Scoped shortcuts.** Find shortcuts are captured only while focus is in the
  conversation (including its header), the find bar/trigger, or the page body.
  Settings, sidebars, terminals, dialogs, and menus keep their normal
  shortcuts; `Esc` in an editor/composer or overlay belongs to that layer.
- **Localized.** English and Chinese UI copy and plugin metadata.

## Keyboard shortcuts

| macOS              | Windows / Linux         | Action                                                                    |
| ------------------ | ----------------------- | ------------------------------------------------------------------------- |
| `⌘F`               | `Ctrl+F`                | Open the find bar and focus the input. Press again to reselect the query. |
| `⌘G`               | `Ctrl+G`                | Next match.                                                               |
| `⇧⌘G`              | `Ctrl+Shift+G`          | Previous match.                                                           |
| `Esc`              | `Esc`                   | Close the bar and restore the previous focus.                             |
| `Enter` / `⇧Enter` | `Enter` / `Shift+Enter` | Next / previous match while the input is focused.                         |

On macOS, `Ctrl+F` is deliberately **not** intercepted. On Windows and Linux,
the `Meta` key is not intercepted.

## Install

Install the bundle from npm as **`dsh-find-in-conversation`**.

### From DSH

Open the **Plugins** page in DeepSeek Harness, install
`dsh-find-in-conversation`, and enable it.

If you use the DSH CLI, install through the plugin command (check
`dsh plugin --help` for the exact profile flag on your build):

```bash
dsh plugin --profile <profile> add dsh-find-in-conversation
```

Remove it with:

```bash
dsh plugin --profile <profile> remove dsh-find-in-conversation
```

Open a conversation and press `⌘F` on macOS or `Ctrl+F` on Windows/Linux.

### From GitHub

Installing directly from the repository is also supported:

```text
git+https://github.com/donggongailv/dsh-find-in-conversation.git
```

Use the **Plugins** page's external-bundle install or:

```bash
dsh plugin --profile <profile> add git+https://github.com/donggongailv/dsh-find-in-conversation.git
```

### From source

For development, clone the repository and install the directory through the
DSH Plugin Manager or your profile's bundle list:

```bash
git clone https://github.com/donggongailv/dsh-find-in-conversation.git
cd dsh-find-in-conversation
npm install
npm test
```

Requirements:

- DeepSeek Harness `^0.3.0-rc.2`
- A Chromium-based DSH client with the CSS Custom Highlight API
- macOS, Windows, or Linux

The plugin is client-only. Its one optional setting is `maxMatches`, declared
in the Host Config and synced to the browser. Override it in your profile's
`cordis.patch.yml`:

```yaml
- id: dsh-find-in-conversation
  name: dsh-find-in-conversation
  config:
    maxMatches: 10000
```

It defaults to 5000 and accepts 1–50000; a new value applies on the next scan.

## How it works

- The trigger renders through `conversation.session.header.actions`; the find
  bar, toast, and pulse rings render through the slot's `useDocumentPortal`.
- Search walks selectable text inside `[data-chat-flow]` when present (falling
  back to the active `[data-conversation-session]` root), excluding the composer,
  code banners, history controls, toolbars, session panel, turn rail, tooltips,
  hidden text, and plugin UI.
- Matches are painted with `CSS.highlights`; conversation DOM is never wrapped
  or rewritten. All-match ranges are built once per scan; the active/pulse match
  is a separate priority-1 overlay.
- A debounced `MutationObserver` with a maximum wait refreshes results while a
  response streams or content folds; navigation always rescans before moving.
- Measurement is shared between visibility, anchoring, and reveal; navigation
  scrolls the matched range itself through nested scroll containers (process
  groups, code blocks) instead of centering a tall parent element.
- Search state lives in a plain `FindSession` controller (scanning, navigation,
  highlights, pulse, wrap notice, shortcuts, scroll intent); React renders its
  snapshot through `useSyncExternalStore`.
- Timers, observers, listeners, styles, and locale registrations are owned by
  the controller or React/Cordis effects so closing the bar, HMR, or uninstalling
  the plugin removes them.

## Scope and limitations

- Search covers the currently rendered transcript. History that has not been
  loaded, virtualized rows, and folded rows hidden by DSH (`hidden="until-found"`)
  are not searchable.
- At most 5000 matches are indexed; the counter shows `5000/5000+`. Past the
  cap, navigation stops at the indexed ends instead of looping.
- On-screen matches use minimal scrolling: when the next match is already fully
  visible, `⌘G` / `⇧⌘G` moves the highlight and counter without scrolling. While
  DSH auto-follows a streaming tail, new output can still pull the view back to
  the bottom.
- Trajectory and Stats views are searched as rendered; chrome exclusions there
  are best-effort, and virtualized rows outside the DOM are not searchable.
- The find bar is mounted from the main conversation header, so embedded chat
  panes (for example subagent sidebars) do not get their own find bar.
- Search is literal text, not a regular expression or fuzzy search.
- The plugin relies on the browser's CSS Custom Highlight API; a browser without
  it still gets counting and navigation, but not painted highlights.
- The active-match halo is a separate overlay because highlight pseudo-elements
  cannot scale glyphs. The yellow fill is exact; the scaling is the halo around
  it.
- The icon is an original SVG drawn for this project in the same visual language as the built-in DSH plugin icons, and licensed under MIT.

## Development

```bash
git clone https://github.com/donggongailv/dsh-find-in-conversation.git
cd dsh-find-in-conversation
npm install
npm test
npm run check
npm run test:e2e
npm run format:check
```

There is no build step. `client.js` is the browser module loaded directly by the
Harness module loader; React and React DOM are supplied by the platform, not
bundled.

`npm test` validates the manifest, patch, locales, detail document, Config
schema, icon, and license files. `npm run check` also runs `node --check` on
both entries and the node tests. `npm run test:e2e` runs the headless-Chrome
scenarios and needs a local Chrome/Chromium (`CHROME_PATH` overrides
autodetection). The e2e harness bundles React 19 from devDependencies with
esbuild to match the DSH client runtime; the published plugin still has no
build step.

## Project layout

| Path                       | Purpose                                                              |
| -------------------------- | -------------------------------------------------------------------- |
| `client.js`                | The complete client-side plugin: UI, search, highlights, shortcuts.  |
| `index.js`                 | Host half; validates Config and syncs volatile fields to the client. |
| `package.json`             | Package metadata and DSH client/bundle declarations.                 |
| `cordis.patch.yml`         | Inserts the `dsh-find-in-conversation` plugin row.                   |
| `locale/`                  | Plugin Manager title, description, and detail document metadata.     |
| `docs/`                    | Localized detail documents and the feature preview illustration.     |
| `assets/icon.svg`          | Original vector icon in the DSH house style.                         |
| `test/`                    | Manifest, Config, detail, asset, and packaging checks.               |
| `e2e/`                     | Headless-Chrome behavior scenarios (not published in the package).   |
| `.github/workflows/ci.yml` | Formatting and test CI.                                              |

## Links

- [npm package](https://www.npmjs.com/package/dsh-find-in-conversation)
- [Repository](https://github.com/donggongailv/dsh-find-in-conversation)
- [Issues](https://github.com/donggongailv/dsh-find-in-conversation/issues)
- [Contributing](CONTRIBUTING.md)
- [Security policy](SECURITY.md)
- [Changelog](CHANGELOG.md)

## License

[MIT](LICENSE) © imhansai.

The icon is an original SVG drawing, licensed under MIT.
