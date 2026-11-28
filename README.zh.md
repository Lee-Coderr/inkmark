# 墨评 InkMark

[English](README.md)

Obsidian 划线评论插件。评论存在插件自己的数据目录里，不改写笔记原文。可选的本机 HTTP 接口供 AI 读取评论并回写状态。

界面默认英文。在 **设置 → InkMark → 语言** 中可切换为简体中文。

仅桌面端。本机服务只监听 `127.0.0.1`。

## 一键安装

### 插件

在仓库根目录执行，安装到某个 Obsidian 库：

```bash
bash scripts/install-plugin.sh /path/to/your/vault
```

会把 `main.js`、`manifest.json`、`styles.css` 复制到：

```text
/path/to/your/vault/.obsidian/plugins/inkmark/
```

然后重新加载 Obsidian，并启用 **InkMark**。

如果当前目录已经是某个库的 `.obsidian/plugins/inkmark`，构建后可直接就地安装：

```bash
npm run build
bash scripts/install-plugin.sh
```

### Skill（供智能体使用）

把墨评 Skill 一键安装到常见智能体的 skill 目录：

```bash
bash skill/install.sh
```

会把 `skill/inkmark-local-service/` 复制到：

| 智能体 | Skill 目录 |
| --- | --- |
| Cursor | `~/.cursor/skills/inkmark-local-service` |
| Agents | `~/.agents/skills/inkmark-local-service` |
| WorkBuddy | `~/.workbuddy/skills/inkmark-local-service` |

安装后请新开一轮对话。提到「墨评」「划线评论」或按评论修改笔记时会用到它。说明见 [skill/INSTALL.md](skill/INSTALL.md)。

不要把 `data/settings.json` 里的 Token 写进 skill 或提交到仓库。

## 手动安装插件

把 `main.js`、`manifest.json`、`styles.css` 复制到 `.obsidian/plugins/inkmark/`，重启 Obsidian 后启用墨评。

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
