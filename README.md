<p align="center">
  <img src="assets/icon.svg" width="96" height="96" alt="会话内查找图标">
</p>

<h1 align="center">会话内查找</h1>

<p align="center">给 DeepSeek Harness 的当前会话加一个像浏览器一样的查找条。</p>

<p align="center">
  <a href="https://github.com/donggongailv/dsh-find-in-conversation/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/donggongailv/dsh-find-in-conversation/actions/workflows/ci.yml/badge.svg"></a>
  <a href="https://www.npmjs.com/package/dsh-find-in-conversation"><img alt="npm" src="https://img.shields.io/npm/v/dsh-find-in-conversation"></a>
  <a href="https://github.com/donggongailv/dsh-find-in-conversation/blob/main/LICENSE"><img alt="MIT" src="https://img.shields.io/badge/license-MIT-blue.svg"></a>
</p>

中文 | [English](README.en.md)

![查找条示例：搜索“你”，显示 1/3，并提示“已循环到第一项”](assets/readme-demo.webp)

示例：搜索“你”，共 3 项，当前第 1 项；从末项继续时会回到第一项并提示。

## 这是什么

一个纯客户端的小插件：在会话标题栏加一个搜索按钮，按 `⌘F` / `Ctrl+F` 就能查找当前会话里的文字，用黄色标出所有匹配、蓝色标出当前项，并快速跳转。

它不会修改会话内容，也不联网、不写会话记录。

## 主要特点

- **结果一眼可见**：所有匹配黄色高亮，当前项蓝色；目标在屏幕外时会自动滚到可见位置。
- **不会停在遮挡后面**：被查找条、吸顶标题或浮动面板挡住的匹配会继续滚动，直到真正露出来。
- **内容变化也能接着找**：流式输出或内容折叠后，再按 `⌘G` / `⇧⌘G` 会先刷新结果。
- **紧凑的控件**：计数显示为 `3/9`；高亮全部、区分大小写用图标开关，鼠标悬停或键盘聚焦会立即显示提示。
- **不抢其他区域的按键**：焦点在设置、侧栏、终端或弹窗时，快捷键仍归原界面；输入框或弹层里的 `Esc` 也不会被抢走。
- **中文输入法友好**：拼音/日文候选还没确认时暂停搜索，确认后再查。

## 安装

在 DeepSeek Harness 的 **插件** 页安装并启用 `dsh-find-in-conversation`；或使用命令行（`<profile>` 换成你的 profile）：

```bash
dsh plugin --profile <profile> add dsh-find-in-conversation
```

也可以从 GitHub 安装：

```bash
dsh plugin --profile <profile> add git+https://github.com/donggongailv/dsh-find-in-conversation.git
```

要求：DeepSeek Harness `^0.3.0-rc.2`；macOS、Windows 或 Linux。

## 使用

在会话中按 `⌘F`（Windows/Linux 为 `Ctrl+F`），或点击会话标题栏的搜索图标。

| 操作                          | macOS                  | Windows / Linux                 |
| ----------------------------- | ---------------------- | ------------------------------- |
| 打开查找条 / 重新选中输入内容 | `⌘F`                   | `Ctrl+F`                        |
| 下一项                        | `⌘G` 或 `Enter`        | `Ctrl+G` 或 `Enter`             |
| 上一项                        | `⇧⌘G` 或 `Shift+Enter` | `Ctrl+Shift+G` 或 `Shift+Enter` |
| 关闭查找条                    | `Esc`                  | `Esc`                           |

- 没有结果时计数显示 `0/0`；还没输入时显示 `—`。
- 未达到上限时，从最后一项继续下一项、或从第一项继续上一项，会回到另一端并短暂提示。
- 鼠标停在图标上、或用键盘聚焦图标时，会立即显示对应的提示。

## 配置

唯一的配置项是 `maxMatches`：最多索引多少个匹配，默认 `5000`，可设 `1`–`50000`。在 profile 的 `cordis.patch.yml` 里修改：

```yaml
- id: dsh-find-in-conversation
  name: dsh-find-in-conversation
  config:
    maxMatches: 10000
```

达到上限时计数显示为 `当前/上限+`（默认 `5000/5000+`），`⌘G` 会在两端停住，不再循环。

## 注意事项

- 只搜索**当前已经显示**的内容；尚未加载的历史、虚拟化行和折叠起来的内容搜不到。
- 目前只给主会话的标题栏加查找条；子智能体等嵌入式聊天面板没有独立查找条。
- 搜索是普通文字匹配，不支持正则、模糊搜索或整词匹配。
- Trajectory / Stats 视图里也能搜已显示的文字，但界面元素的排除没有聊天视图那么精确。
- 需要支持 CSS Custom Highlight API 的 Chromium 内核客户端；不支持时仍能计数和跳转，但看不到高亮。

## 开发

```bash
git clone https://github.com/donggongailv/dsh-find-in-conversation.git
cd dsh-find-in-conversation
npm install
npm test
npm run check
npm run test:e2e
npm run format:check
```

- 没有构建步骤：`client.js` 直接由 DSH 加载，React 由 DSH 提供。
- `npm test` 检查清单、配置、详情文档和资源；`npm run check` 还会检查入口语法并运行 Node 测试。
- `npm run test:e2e` 用本机 Chrome/Chromium 跑无头浏览器测试（可用 `CHROME_PATH` 指定），测试页使用 React 19。
- 贡献方式见 [CONTRIBUTING.md](CONTRIBUTING.md)，更新记录见 [CHANGELOG.md](CHANGELOG.md)。

## 链接

- [npm 包](https://www.npmjs.com/package/dsh-find-in-conversation)
- [GitHub 仓库](https://github.com/donggongailv/dsh-find-in-conversation)
- [问题反馈](https://github.com/donggongailv/dsh-find-in-conversation/issues)
- [English README](README.en.md)

## 许可证

[MIT](LICENSE) © imhansai。图标为本项目原创 SVG，以 MIT 协议分发。
