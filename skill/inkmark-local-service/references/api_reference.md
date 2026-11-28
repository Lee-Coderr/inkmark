# 墨评本机 API 参考

地址：`http://127.0.0.1:<port><basePath>`；默认 `<port>=8765`、`<basePath>=/inkmark/v1`。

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

### GET /annotations 参数

- `status`：`open` / `done` / `invalid`，逗号分隔；缺省 `open`。
- `role`：`user` / `ai`，逗号分隔；缺省全部。
- `includeEmpty`：`true` 包含仅划线无文字的评论；缺省 `false`。
- `file`：Vault 相对路径或文件 UUID。
- `q`：评论、引文、路径关键字。
- `color`：颜色键（yellow/red/green/blue/purple）。
- `limit`：默认 200，上限 1000。

### 响应示例

```json
{
  "items": [
    {
      "id": "t_xxx",
      "fileId": "uuid",
      "path": "AI 原理篇/文章.md",
      "from": 128,
      "to": 139,
      "line": 4,
      "column": 2,
      "endLine": 4,
      "endColumn": 13,
      "context": "前文«选中文字»后文",
      "quote": "选中文字",
      "status": "open",
      "color": "yellow",
      "role": "user",
      "entries": [{ "id": "e_1", "text": "请补充例子", "role": "user", "createdAt": "..." }],
      "orphaned": false,
      "selection": { "kind": "table-cell", "sourceMode": "reading", "fragments": ["说明"] }
    }
  ],
  "total": 1
}
```

`line/column/endLine/endColumn` 均为 0 基。`selection.kind` 可能是 `text`、`table-cell`、`table-cross-cell`、`code-block`。

### curl 示例

```bash
# 探活
curl http://127.0.0.1:8765/inkmark/v1/health

# 读取待处理评论
curl -H "Authorization: Bearer $INKMARK_TOKEN" \
  'http://127.0.0.1:8765/inkmark/v1/annotations?status=open&includeEmpty=false'

# 回写完成
curl -X PATCH -H "Authorization: Bearer $INKMARK_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"status":"done"}' \
  'http://127.0.0.1:8765/inkmark/v1/annotations/t_xxx/status'
```

## 错误

统一为 `{"error":{"code":"...","message":"..."}}`；常见码：`UNAUTHORIZED(401)`、`NOT_FOUND(404)`、`BAD_REQUEST(400)`、`INTERNAL(500)`。

## 不提供的能力

插件不提供原文修改接口。AI 必须使用自己的文件写工具修改 Markdown，再通过状态接口回写。
