# Install the InkMark skill

The skill source is `inkmark-local-service/` in this directory. From the plugin root, run:

```bash
bash skill/install.sh
```

This copies the skill to:

- `~/.cursor/skills/inkmark-local-service` (Cursor)
- `~/.agents/skills/inkmark-local-service`
- `~/.workbuddy/skills/inkmark-local-service` (WorkBuddy)

Start a new chat afterward. The skill applies when you mention InkMark, underline comments, or editing a note from those comments. Do not copy the token from `data/settings.json` into the skill or into git.

---

# 安装墨评 Skill

Skill 源文件在本目录的 `inkmark-local-service/`。在插件根目录执行：

```bash
bash skill/install.sh
```

命令会复制到：

- `~/.cursor/skills/inkmark-local-service`（Cursor）
- `~/.agents/skills/inkmark-local-service`
- `~/.workbuddy/skills/inkmark-local-service`（WorkBuddy）

安装后新开一轮对话。提到「墨评」「划线评论」或按评论修改笔记时会用到它。不要把 `data/settings.json` 里的 Token 写进 skill 或提交到仓库。
