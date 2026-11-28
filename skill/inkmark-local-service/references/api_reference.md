# InkMark local API

Base URL: `http://127.0.0.1:<port><basePath>`. Defaults: port `8765`, base path `/inkmark/v1`.

## Auth

Every route except health needs:

```text
Authorization: Bearer <token>
```

or `X-InkMark-Token: <token>`. Read the token from the plugin settings page or `data/settings.json`.

## Routes

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/health` | Liveness |
| GET | `/annotations` | Comment list |
| GET | `/annotations/:id` | One comment |
| PATCH | `/annotations/:id/status` | Update status |
| GET | `/files` | File list |

### GET /annotations

- `status`: `open`, `done`, `invalid`, comma-separated. Default `open`.
- `role`: `user`, `ai`, comma-separated. Default: no role filter.
- `includeEmpty`: `true` includes highlights with no comment text. Default `false`.
- `file`: vault-relative path or file UUID.
- `q`: case-insensitive match on comment text, quote, and path.
- `color`: `yellow`, `red`, `green`, `blue`, or `purple`.
- `limit`: default 200, maximum 1000.

`line`, `column`, `endLine`, and `endColumn` are zero-based. `selection.kind` may be `text`, `table-cell`, `table-cross-cell`, or `code-block`. Use the comment `from`/`to` and `quote` to locate a highlight. `selection.table` spans the whole table.

### curl

```bash
curl http://127.0.0.1:8765/inkmark/v1/health

curl -H "Authorization: Bearer $INKMARK_TOKEN" \
  'http://127.0.0.1:8765/inkmark/v1/annotations?status=open&includeEmpty=false'

curl -X PATCH -H "Authorization: Bearer $INKMARK_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"status":"done"}' \
  'http://127.0.0.1:8765/inkmark/v1/annotations/t_xxx/status'
```

## Errors

`{"error":{"code":"...","message":"..."}}`. Common codes: `UNAUTHORIZED` (401), `NOT_FOUND` (404), `BAD_REQUEST` (400), `INTERNAL` (500).

The plugin does not edit Markdown. Change the file with your own tools, then update the status.

---

# 墨评本机 API

地址：`http://127.0.0.1:<port><basePath>`。默认端口 `8765`，基础路径 `/inkmark/v1`。

## 鉴权

除 health 外需要：

```text
Authorization: Bearer <token>
```

或 `X-InkMark-Token: <token>`。Token 来自插件设置页或 `data/settings.json`。

## 接口

| 方法 | 路径 | 作用 |
| --- | --- | --- |
| GET | `/health` | 探活 |
| GET | `/annotations` | 评论列表 |
| GET | `/annotations/:id` | 单条评论 |
| PATCH | `/annotations/:id/status` | 回写状态 |
| GET | `/files` | 文件列表 |

### GET /annotations

- `status`：`open` / `done` / `invalid`，逗号分隔。默认 `open`。
- `role`：`user` / `ai`，逗号分隔。默认不过滤。
- `includeEmpty`：`true` 包含没有评论文字的划线。默认 `false`。
- `file`：库内相对路径或文件 UUID。
- `q`：在评论文字、引文、路径中搜索，不区分大小写。
- `color`：`yellow`、`red`、`green`、`blue`、`purple`。
- `limit`：默认 200，最大 1000。

`line`、`column`、`endLine`、`endColumn` 都是 0 基。`selection.kind` 可以是 `text`、`table-cell`、`table-cross-cell`、`code-block`。定位高亮用评论自己的 `from`/`to` 和 `quote`。`selection.table` 覆盖整张表。

### curl

```bash
curl http://127.0.0.1:8765/inkmark/v1/health

curl -H "Authorization: Bearer $INKMARK_TOKEN" \
  'http://127.0.0.1:8765/inkmark/v1/annotations?status=open&includeEmpty=false'

curl -X PATCH -H "Authorization: Bearer $INKMARK_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"status":"done"}' \
  'http://127.0.0.1:8765/inkmark/v1/annotations/t_xxx/status'
```

## 错误

`{"error":{"code":"...","message":"..."}}`。常见码：`UNAUTHORIZED`（401）、`NOT_FOUND`（404）、`BAD_REQUEST`（400）、`INTERNAL`（500）。

插件不修改 Markdown。用自己的工具改文件，再回写状态。
