---
name: inkmark-local-service
description: Read InkMark underline comments from the local HTTP service, edit the Markdown with your own file tools, then mark comments done. 使用墨评 InkMark 本机服务读取划线评论，用自有文件工具修改 Markdown，再回写评论状态。Use when the user mentions InkMark, 墨评, underline comments, 划线评论, or editing an Obsidian note from those comments.
---

# InkMark local service

## Purpose

Read underline comments (source offsets, status, role, replies) from the InkMark plugin on `127.0.0.1`. Edit the Markdown with your own file tools, then set the comment status to done.

## When to use

- The user asks to list InkMark comments, change a note from those comments, or handle Obsidian underline comments.
- The task depends on comment status, role, empty highlights, or the local service URL.

## Workflow

1. **Connection.** Read `serverEnabled`, `port`, `basePath`, and `token` from the plugin settings page or `plugin-dir/data/settings.json`. Defaults are port `8765` and base path `/inkmark/v1`. If the service is off, ask the user to enable it. Do not print the token in a public channel.
2. **Health.** `GET {basePath}/health` should return `ok: true`.
3. **List.** `GET {basePath}/annotations`. The default is non-empty comments with status `open`. For everything, pass `status=open,done,invalid&includeEmpty=true`.
4. **Edit.** Locate text with `path` plus `from`/`to` (zero-based character offsets) or `context`/`quote`. Edit the Markdown with your own file tools. The plugin has no API that writes the note.
5. **Complete.** `PATCH {basePath}/annotations/{id}/status` with `{"status":"done"}`.
6. **Invalid anchors.** `status=invalid` means a large rewrite broke the anchor. Review those by hand. Do not reuse the old offsets blindly.
7. **Roles and empty highlights.** Filter with `role=user` or `role=ai`. An empty thread is a highlight with no text. It is omitted unless `includeEmpty=true`. For a table highlight, use the comment `from`/`to` and `quote`. `selection.table` is the whole table, and `selection.cells[].text` may be the full cell.

Details, response shape, and curl examples: [references/api_reference.md](references/api_reference.md).

`scripts/list_comments.py` prints the list when `INKMARK_TOKEN`, `INKMARK_PORT`, and `INKMARK_BASE_PATH` are set.

## Notes

- Bind address is `127.0.0.1`. Auth is `Authorization: Bearer <token>` or `X-InkMark-Token: <token>`.
- `line` and `column` are zero-based. Add 1 when showing them to a person.
- Small edits are relocated with diff-match-patch. Large rewrites mark the comment invalid and keep the data.
- If the connection fails, check that the plugin is enabled, the service is on, and the port and base path match.

---

# 墨评本机服务

## 用途

从本机回环地址读取墨评评论（源文本位置、状态、角色、追评）。用 AI 自己的文件工具修改 Markdown，再把评论状态写成完成。

## 触发场景

- 用户要求查看墨评评论、按评论修改笔记，或处理 Obsidian 划线评论。
- 任务依赖评论状态、角色、空划线或本机服务地址。

## 工作流

1. **连接信息。** 从插件设置页或 `插件目录/data/settings.json` 读取 `serverEnabled`、`port`、`basePath`、`token`。默认端口 `8765`，基础路径 `/inkmark/v1`。服务未开启时请用户打开。不要把 Token 发到公开渠道。
2. **探活。** `GET {basePath}/health` 应返回 `ok: true`。
3. **列表。** `GET {basePath}/annotations`。默认只返回非空且状态为 `open` 的评论。要全部结果时传 `status=open,done,invalid&includeEmpty=true`。
4. **修改。** 用 `path` 加 `from`/`to`（0 基字符偏移）或 `context`/`quote` 定位。用自己的文件工具改 Markdown。插件没有改原文的接口。
5. **完成。** `PATCH {basePath}/annotations/{id}/status`，正文 `{"status":"done"}`。
6. **失效锚点。** `status=invalid` 表示大段改写导致定位失败。人工核对，不要直接沿用旧偏移。
7. **角色与空划线。** 可用 `role=user` 或 `role=ai` 筛选。空线程是只有划线、没有文字，除非 `includeEmpty=true` 否则不返回。表格高亮以评论自己的 `from`/`to` 和 `quote` 为准。`selection.table` 是整张表，`selection.cells[].text` 可能是整格文字。

参数、响应和 curl 示例见 [references/api_reference.md](references/api_reference.md)。

设置 `INKMARK_TOKEN`、`INKMARK_PORT`、`INKMARK_BASE_PATH` 后，可用 `scripts/list_comments.py` 打印列表。

## 注意

- 只监听 `127.0.0.1`。鉴权头为 `Authorization: Bearer <token>` 或 `X-InkMark-Token: <token>`。
- `line` 和 `column` 是 0 基，展示给人时加 1。
- 小改动会用 diff-match-patch 重定位。大改会把评论标为失效并保留数据。
- 连接失败时检查插件已启用、服务已开启、端口和基础路径一致。
