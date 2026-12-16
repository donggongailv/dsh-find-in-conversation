<p align="center">
  <img src="assets/icon.svg" width="96" height="96" alt="Conversation find icon">
</p>

<h1 align="center">Conversation find</h1>

<p align="center">Adds a browser-style find bar to the current DeepSeek Harness conversation.</p>

<p align="center">
  <a href="https://github.com/donggongailv/dsh-find-in-conversation/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/donggongailv/dsh-find-in-conversation/actions/workflows/ci.yml/badge.svg"></a>
  <a href="https://www.npmjs.com/package/dsh-find-in-conversation"><img alt="npm" src="https://img.shields.io/npm/v/dsh-find-in-conversation"></a>
  <a href="https://github.com/donggongailv/dsh-find-in-conversation/blob/main/LICENSE"><img alt="MIT" src="https://img.shields.io/badge/license-MIT-blue.svg"></a>
</p>

English | [中文](README.md)

![Find bar example: searching for “你”, showing 1/3 and the wrapped-to-first notice](assets/readme-demo.webp)

Example: searching for “你” finds 3 matches, with the first one active; wrapping from the last match returns to the first with a brief notice.

## What it is

A small client-only plugin. It adds a search button to the conversation header; press `⌘F` / `Ctrl+F` to find text in the current conversation, highlight every match in yellow and the active match in blue, and jump between results.

It does not change the conversation, make network requests, or write session data.

## Highlights

- **Matches stay visible.** All matches are highlighted yellow and the active match blue; an off-screen result scrolls into view.
- **No hidden targets.** Matches behind the find bar, sticky headers, or floating panels keep scrolling until they are actually readable.
- **Works while content changes.** After streaming or folding, `⌘G` / `⇧⌘G` refreshes results before moving.
- **Compact controls.** The counter reads `3/9`; highlight-all and match-case are icon toggles with immediate hover and focus tooltips.
- **Respects other focus.** Settings, sidebars, terminals, dialogs, and editors keep their own shortcuts and `Esc` handling.
- **IME friendly.** Search pauses while a Chinese/Japanese candidate is open and resumes after commit.

## Install

Install and enable `dsh-find-in-conversation` from the **Plugins** page in DeepSeek Harness, or use the CLI (`<profile>` is your profile):

```bash
dsh plugin --profile <profile> add dsh-find-in-conversation
```

You can also install from GitHub:

```bash
dsh plugin --profile <profile> add git+https://github.com/donggongailv/dsh-find-in-conversation.git
```

Requirements: DeepSeek Harness `^0.3.0-rc.2`; macOS, Windows, or Linux.

## Usage

Press `⌘F` (`Ctrl+F` on Windows/Linux) in a conversation, or click the search icon in the conversation header.

| Action                               | macOS                  | Windows / Linux                 |
| ------------------------------------ | ---------------------- | ------------------------------- |
| Open the find bar / select the query | `⌘F`                   | `Ctrl+F`                        |
| Next match                           | `⌘G` or `Enter`        | `Ctrl+G` or `Enter`             |
| Previous match                       | `⇧⌘G` or `Shift+Enter` | `Ctrl+Shift+G` or `Shift+Enter` |
| Close the find bar                   | `Esc`                  | `Esc`                           |

- No results shows `0/0`; an empty query shows `—`.
- Below the cap, moving past the last match or before the first wraps to the other end with a brief notice.
- Hovering or keyboard-focusing an icon shows its tooltip immediately.

## Configuration

The only option is `maxMatches`: the maximum number of matches to index. Default `5000`, range `1`–`50000`. Override it in your profile's `cordis.patch.yml`:

```yaml
- id: dsh-find-in-conversation
  name: dsh-find-in-conversation
  config:
    maxMatches: 10000
```

At the cap the counter reads `current/cap+` (for example `5000/5000+`) and `⌘G` stops at the ends instead of wrapping.

## Notes and limits

- Only content that is **currently rendered** is searchable; unloaded history, virtualized rows, and folded content are skipped.
- The find bar is attached to the main conversation header; embedded chat panes such as the subagent sidebar do not get their own bar.
- Search is literal text: no regex, fuzzy matching, or whole-word mode.
- Trajectory and Stats views are searchable as rendered, but chrome exclusion there is best-effort.
- Requires a Chromium-based client with the CSS Custom Highlight API; without it, counting and navigation still work but highlights are not painted.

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

- There is no build step: `client.js` is loaded directly by DSH, and React is supplied by DSH.
- `npm test` checks the manifest, config, detail documents, and assets; `npm run check` also syntax-checks both entries and runs the Node tests.
- `npm run test:e2e` drives headless Chrome against the plugin using a local Chrome/Chromium (`CHROME_PATH` overrides autodetection); the test page bundles React 19 from devDependencies.
- See [CONTRIBUTING.md](CONTRIBUTING.md) for contribution details and [CHANGELOG.md](CHANGELOG.md) for release notes.

## Links

- [npm package](https://www.npmjs.com/package/dsh-find-in-conversation)
- [GitHub repository](https://github.com/donggongailv/dsh-find-in-conversation)
- [Issues](https://github.com/donggongailv/dsh-find-in-conversation/issues)
- [中文 README](README.md)

## License

[MIT](LICENSE) © imhansai. The icon is an original SVG drawn for this project and distributed under MIT.
