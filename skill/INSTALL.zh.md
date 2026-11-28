# 安装墨评 Skill

[English](INSTALL.md)

Skill 源文件在本目录的 `inkmark-local-service/`。

## 一键安装

在插件 / 仓库根目录执行：

```bash
bash skill/install.sh
```

会复制到常见智能体支持的 skill 目录：

| 智能体 | Skill 目录 |
| --- | --- |
| Cursor | `~/.cursor/skills/inkmark-local-service` |
| Agents | `~/.agents/skills/inkmark-local-service` |
| WorkBuddy | `~/.workbuddy/skills/inkmark-local-service` |

安装后请新开一轮对话。提到「墨评」「划线评论」或按评论修改笔记时会用到它。

不要把 `data/settings.json` 里的 Token 写进 skill 或提交到仓库。
