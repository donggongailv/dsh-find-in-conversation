<p align="center">
  <img src="assets/icon.svg" width="96" height="96" alt="dsh-find-in-conversation 图标">
</p>

<h1 align="center">dsh-find-in-conversation</h1>

<p align="center">
  为 DeepSeek Harness 当前会话提供一个 macOS 风格的查找条。
</p>

<p align="center">
  <a href="https://github.com/donggongailv/dsh-find-in-conversation/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/donggongailv/dsh-find-in-conversation/actions/workflows/ci.yml/badge.svg"></a>
  <a href="https://github.com/donggongailv/dsh-find-in-conversation/blob/main/LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-blue.svg"></a>
  <a href="https://www.npmjs.com/package/dsh-find-in-conversation"><img alt="npm" src="https://img.shields.io/npm/v/dsh-find-in-conversation"></a>
  <a href="https://github.com/donggongailv/dsh-find-in-conversation"><img alt="DeepSeek Harness plugin" src="https://img.shields.io/badge/DeepSeek%20Harness-plugin-4c6ef5"></a>
</p>

[English](README.md) | 中文

## 为什么做这个

DeepSeek Harness 的会话通常是一条很长的滚动记录。这个插件增加一个键盘优先的查找条，让你在匹配项之间跳转时不会丢失当前阅读位置。

## 截图

![查找条显示 3/4 计数、荧光笔与 Aa 图标开关、悬停提示，以及高亮匹配](assets/screenshot.webp)

截图中可以看到查找条覆盖在会话上方。其他匹配保持黄色；当前项在 500ms 的跳动后变为蓝色。

它刻意保持为纯客户端插件：不注册 Host 工具、不写入 Session、不发起网络请求，也不改写会话正文。

## 功能

- **从当前位置开始**：优先选择当前视口内第一个**完整可见**的匹配项；只露出边缘的不算，会继续找下一个完整可见项。
- **精准文本索引**：保留行内元素之间和代码行之间的空白，短语不会被粘在一起；可见的 KaTeX 公式可搜索，隐藏的 MathML 副本不参与。
- **区分翻页与同屏**：同屏匹配只做最小滚动；另一屏的匹配会移到视口中央，方便立刻看到。
- **导航跟随视口**：当前项被手动滚出屏幕后，下一次 `⌘G` / `⇧⌘G` 从当前屏幕第一个完整可见项出发，再前进/后退一项；当前项仍在屏幕内则照常从它移动。自动滚动不会触发重锚。
- **导航必达**：被查找条、吸顶标题或会话侧边面板等浮层遮住的匹配不算可见，导航会把匹配滚到可读位置，包括嵌套滚动容器内部；Chat 视图里搜索只覆盖对话正文，排除输入框、代码块标题、历史加载控件、工具栏、会话侧边面板、轮次导航、悬浮提示和插件自身界面。
- **流式不失效**：内容变化后按 `⌘G` / `⇧⌘G` 会先同步刷新匹配再移动；持续更新时总数约每 400ms 刷新一次。
- **清晰的黄色高亮**：所有匹配使用 `#FFFB00` 背景 + 黑色文字。
- **当前项动效**：当前项先保持黄色，并显示一个约 500ms 的放大光环，然后切换为 `#B4D8FD` 背景 + 黑色文字。
- **按行绘制光环**：跨行匹配会按实际行分段，不会出现包住所有行的大矩形。
- **紧凑控件**：计数显示为 `当前/总数`（如 `3/9`，达到上限时为 `5000/5000+`），并为读屏保留完整的本地化标签；高亮全部和区分大小写改为带即显悬停/聚焦提示和按下状态的图标开关，所有图标按钮都通过文档 portal 显示提示。
- **循环提示**：从末项回到首项、或从首项回到末项时，视口中央偏上会短暂显示提示。
- **输入法友好**：中文/日文候选框打开时暂停搜索并清除高亮，候选确认后再搜索最终文本。
- **快捷键不越界**：只在焦点位于会话内（含会话 header）、查找条/触发按钮或页面本身无焦点时接管快捷键。设置、侧栏、终端、弹窗和菜单保持原行为；编辑器/输入框或弹层里的 `Esc` 归当前层处理。
- **中英文界面**：UI 文案和插件元数据均支持中英文。

## 快捷键

| macOS              | Windows / Linux         | 作用                                         |
| ------------------ | ----------------------- | -------------------------------------------- |
| `⌘F`               | `Ctrl+F`                | 打开查找条并聚焦输入框；已打开时重新选中文本 |
| `⌘G`               | `Ctrl+G`                | 下一项                                       |
| `⇧⌘G`              | `Ctrl+Shift+G`          | 上一项                                       |
| `Esc`              | `Esc`                   | 关闭查找条并恢复原焦点                       |
| `Enter` / `⇧Enter` | `Enter` / `Shift+Enter` | 输入框内下一项 / 上一项                      |

macOS 上不会拦截 `Ctrl+F`；Windows/Linux 上不会拦截 `Meta` 组合。

## 安装

从 npm 安装 **`dsh-find-in-conversation`**。

### 在 DSH 中安装

打开 DeepSeek Harness 的 **Plugins** 页面，安装
`dsh-find-in-conversation`，然后启用。

如果使用 DSH CLI，可以通过 plugin 命令安装（profile 参数请以当前版本的
`dsh plugin --help` 为准）：

```bash
dsh plugin --profile <profile> add dsh-find-in-conversation
```

卸载：

```bash
dsh plugin --profile <profile> remove dsh-find-in-conversation
```

打开会话，在 macOS 上按 `⌘F`，在 Windows/Linux 上按 `Ctrl+F`。

### 从 GitHub 安装

也支持直接从仓库安装：

```text
git+https://github.com/donggongailv/dsh-find-in-conversation.git
```

使用 **Plugins** 页面的外部 bundle 安装，或：

```bash
dsh plugin --profile <profile> add git+https://github.com/donggongailv/dsh-find-in-conversation.git
```

### 从源码安装

开发时先克隆仓库，再通过 DSH Plugin Manager 安装目录，或加入 profile 的
bundle 列表：

```bash
git clone https://github.com/donggongailv/dsh-find-in-conversation.git
cd dsh-find-in-conversation
npm install
npm test
```

要求：

- DeepSeek Harness `^0.3.0-rc.2`
- 支持 CSS Custom Highlight API 的 Chromium 内核 DSH 客户端
- macOS、Windows 或 Linux

插件为纯客户端。唯一的可选项是 `maxMatches`，由 Host Config 声明并同步到浏览器端；可在 profile 的 `cordis.patch.yml` 中覆盖：

```yaml
- id: dsh-find-in-conversation
  name: dsh-find-in-conversation
  config:
    maxMatches: 10000
```

默认 5000，允许 1–50000；新值在下一次扫描时生效。

## 实现说明

- 触发按钮注册在 `conversation.session.header.actions`；查找条、循环提示和脉冲光环通过该 slot 的 `useDocumentPortal` 渲染。
- 搜索优先遍历 `[data-chat-flow]` 内的可选文本（没有时回退到当前 `[data-conversation-session]` 根节点），排除输入框、代码块标题、历史加载控件、工具栏、会话侧边面板、轮次导航、悬浮提示、隐藏文本和插件自身界面。
- 匹配使用 `CSS.highlights` 绘制，不包裹、不改写会话 DOM；全量匹配每次重扫构建一次，当前项/脉冲是独立的 priority-1 叠层。
- 通过带最大等待时间的防抖 `MutationObserver` 刷新结果；导航前总是先重扫再移动。
- 可见性、锚定和滚动共用同一套测量；导航按匹配范围本身逐层滚动嵌套滚动容器（过程组、代码块等）。
- 搜索状态集中在纯 JS 的 `FindSession` 控制器中（扫描、导航、高亮、脉冲、循环提示、快捷键、滚动意图）；React 只通过 `useSyncExternalStore` 渲染快照。
- 定时器、观察器、监听器和样式由控制器或 React/Cordis effect 管理；关闭查找条、HMR 或卸载插件时会清理。

## 范围与限制

- 只搜索当前已渲染的会话内容；尚未加载的历史、虚拟化行和 DSH 折叠隐藏的行（`hidden="until-found"`）无法搜索。
- 最多索引 5000 个匹配，计数显示 `5000/5000+`；达到上限后导航在索引两端停住，不再循环。
- 同屏匹配只做最小滚动：下一项已完整可见时，`⌘G` / `⇧⌘G` 只移动高亮和计数，不滚页面。流式输出且 DSH 自动跟随末尾时，新内容仍可能把视口带回底部。
- Trajectory / Stats 视图会按已渲染内容搜索，但其中的界面元素排除是尽力而为；未渲染的虚拟化行无法搜索。
- 查找条挂在主会话 header 上，嵌入式聊天面板（如 subagent 侧栏）不会单独拥有查找条。
- 搜索是字面文本匹配，不支持正则或模糊搜索。
- 依赖浏览器的 CSS Custom Highlight API；不支持该 API 时仍可计数和导航，但不会绘制高亮。
- 由于 CSS Highlight API 不能直接缩放文字，当前项的“放大”由外圈光环完成；黄色背景本身是精确的。
- 图标是为本项目原创绘制的 SVG，视觉风格与 DSH 内置插件保持一致，随项目以 MIT 协议分发。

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

没有构建步骤：`client.js` 就是 Harness 模块加载器直接加载的浏览器模块，React 和 React DOM 由平台提供，不打包进插件。

`npm test` 校验清单、patch、locale、详情文档、Config schema、图标和许可证文件；`npm run check` 额外对两个入口执行 `node --check` 并运行 Node 测试；`npm run test:e2e` 运行无头 Chrome 行为测试（需要本机 Chrome/Chromium，可用 `CHROME_PATH` 指定）。e2e 会用 esbuild 把 devDependencies 中的 React 19 打成一个测试用浏览器包，以对齐 DSH 客户端运行时；发布插件本身仍无构建步骤。

## 项目结构

| 路径                       | 用途                                                      |
| -------------------------- | --------------------------------------------------------- |
| `client.js`                | 完整客户端插件：UI、搜索、高亮、快捷键                    |
| `index.js`                 | Host 半侧入口；校验 Config 并把 volatile 字段同步到客户端 |
| `package.json`             | 包元数据与 DSH client/bundle 声明                         |
| `cordis.patch.yml`         | 插入 `dsh-find-in-conversation` 插件行                    |
| `locale/`                  | Plugin Manager 使用的标题、描述与详情文档路径             |
| `docs/`                    | 本地化详情文档与功能预览图                                |
| `assets/icon.svg`          | 与 DSH 内置插件同风格的原创矢量图标                       |
| `test/`                    | 清单、Config、详情、资源和打包检查                        |
| `e2e/`                     | 无头 Chrome 行为测试（不随 npm 包发布）                   |
| `.github/workflows/ci.yml` | 格式化与测试 CI                                           |

## 链接

- [npm 包](https://www.npmjs.com/package/dsh-find-in-conversation)
- [仓库](https://github.com/donggongailv/dsh-find-in-conversation)
- [Issues](https://github.com/donggongailv/dsh-find-in-conversation/issues)
- [贡献指南](CONTRIBUTING.md)
- [安全策略](SECURITY.md)
- [更新日志](CHANGELOG.md)

## 许可证

[MIT](LICENSE) © imhansai。

图标是为本项目原创绘制的 SVG，随项目以 MIT 协议分发。
