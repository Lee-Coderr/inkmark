# InkMark

Underline comments for Obsidian. Comments live in the plugin data folder and never rewrite the note. An optional local HTTP API lets an AI read comments and mark them done.

The interface is English by default. Switch to Simplified Chinese in **Settings → InkMark → Language**.

## Install

Copy `main.js`, `manifest.json`, and `styles.css` into `.obsidian/plugins/inkmark/`, then reload Obsidian and enable InkMark.

Desktop only. The local service listens on `127.0.0.1`.

## Use

1. Select text in Live Preview and release the pointer. A toolbar appears.
2. Click a color to highlight immediately. Click the comment icon, type, and press Enter to save a comment with that color.
3. Open the comment panel from the ribbon or the command **Open comment panel**. Filter, reply, change status, or jump back to the note.
4. Enable the local service in settings. The token is shown there. See [the skill](skill/inkmark-local-service/SKILL.md) for the API workflow.

`line` and `column` in the API are zero-based.

## Develop

```bash
npm install
npm run dev      # watch build
npm run verify   # typecheck, tests, and production build
```

## Release files

An Obsidian release needs `manifest.json`, `main.js`, and `styles.css`. `versions.json` maps each plugin version to `minAppVersion`.

## License

[MIT](LICENSE)

---

# 墨评 InkMark

Obsidian 划线评论插件。评论存在插件自己的数据目录里，不改写笔记原文。可选的本机 HTTP 接口供 AI 读取评论并回写状态。

界面默认英文。在 **设置 → InkMark → 语言** 中可切换为简体中文。

## 安装

把 `main.js`、`manifest.json`、`styles.css` 复制到 `.obsidian/plugins/inkmark/`，重启 Obsidian 后启用墨评。

仅桌面端。本机服务只监听 `127.0.0.1`。

## 使用

1. 在 Live Preview 中选中文字后松手，出现悬浮框。
2. 直接点颜色会立刻划线。点评论图标后输入文字，回车保存，并使用当时选中的颜色。
3. 从功能区或命令「打开评论面板」打开侧栏，可筛选、追评、改状态、跳回原文。
4. 在设置中开启本机服务。Token 显示在设置页。接口用法见 [Skill](skill/inkmark-local-service/SKILL.md)。

接口里的 `line` 和 `column` 是 0 基。

## 开发

```bash
npm install
npm run dev      # 监听构建
npm run verify   # 类型检查、测试、生产构建
```

## 发布文件

Obsidian 发布需要 `manifest.json`、`main.js` 和 `styles.css`。`versions.json` 记录每个插件版本对应的 `minAppVersion`。

## 许可证

[MIT](LICENSE)
