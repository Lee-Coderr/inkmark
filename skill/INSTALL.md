# 安装墨评 Skill

Skill 源文件在本目录的 `inkmark-local-service/`。另一位 AI 需要使用墨评评论接口时，在插件根目录执行这一条命令即可安装：

```bash
bash skill/install.sh
```

命令会把 skill 复制到：

- `~/.cursor/skills/inkmark-local-service`（Cursor）
- `~/.agents/skills/inkmark-local-service`
- `~/.workbuddy/skills/inkmark-local-service`（WorkBuddy）

安装后新开一轮对话，提到「墨评」「划线评论」或「按评论修改笔记」时会加载该 skill。不要把 `data/settings.json` 里的 Token 写进 skill 或提交到仓库。
