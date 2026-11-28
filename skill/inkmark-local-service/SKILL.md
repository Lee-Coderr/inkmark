---
name: inkmark-local-service
description: 使用墨评 InkMark Obsidian 插件的本机 HTTP 服务读取划线评论、筛选待处理项，并在用自有文件工具修改 Markdown 后回写评论状态。当用户提到「墨评」「划线评论」「InkMark」「读取 Obsidian 评论」或需要根据评论修改笔记时使用本技能。
agent_created: true
---

# 墨评本机服务使用指南

## 用途

通过墨评插件的本机回环接口获取 Obsidian 笔记中的划线评论（含源文本位置、状态、角色、追评），用 AI 自己的文件写工具修改 Markdown，然后回写评论状态为完成。

## 触发场景

- 用户要求「看看墨评里有哪些评论」「按评论修改笔记」「处理 Obsidian 划线评论」。
- 任务涉及墨评插件的评论列表、状态、角色、空评论或本机服务地址。

## 工作流

1. **获取连接信息**：从插件设置页或 `插件目录/data/settings.json` 读取 `serverEnabled`、`port`、`basePath`、`token`。默认 `port=8765`、`basePath=/inkmark/v1`。若服务未开启，提示用户在插件设置中开启；不要把 Token 输出到公共渠道。
2. **探活**：请求 `GET {basePath}/health`，确认返回 `ok: true`。
3. **读取待处理评论**：请求 `GET {basePath}/annotations`。默认只返回非空、开放状态的评论。需要全部时显式传 `status=open,done,invalid&includeEmpty=true`。
4. **定位与修改**：对每条评论，用 `path` 与 `from/to`（0 基字符偏移）或 `context/quote` 找到原文；使用 AI 自己的文件写工具修改 Markdown。**不要尝试通过插件接口修改原文，插件不提供该能力。**
5. **回写状态**：修改完成后请求 `PATCH {basePath}/annotations/{id}/status`，body 为 `{"status":"done"}`。
6. **处理失效项**：状态为 `invalid` 的评论表示原文大幅改写导致锚点失效；读取后人工复核，不要盲目套用旧位置。
7. **尊重角色与空评论**：`role=user/ai` 可筛选；空评论表示用户只想划线，默认不返回，除非显式开启 `includeEmpty=true`。

## 接口速查与示例

详细参数、响应结构和 curl 示例见 [references/api_reference.md](references/api_reference.md)。

辅助脚本 `scripts/list_comments.py` 可在设置环境变量 `INKMARK_TOKEN`、`INKMARK_PORT`、`INKMARK_BASE_PATH` 后直接打印评论列表。

## 注意事项

- 服务只监听 `127.0.0.1`；鉴权头为 `Authorization: Bearer <token>` 或 `X-InkMark-Token: <token>`。
- `line/column` 为 0 基，展示给用户时加 1。
- 源码修改后插件会用 diff-match-patch 自动重定位少量改写；大幅改写会把评论标记为失效并保留数据。
- 遇到连接失败先确认插件已启用、服务已开启、端口与基础路径一致。
