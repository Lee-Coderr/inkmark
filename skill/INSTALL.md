# Install the InkMark skill

[简体中文](INSTALL.zh.md)

The skill source is `inkmark-local-service/` in this directory.

## One-click install

From the plugin / repository root:

```bash
bash skill/install.sh
```

This copies the skill into directories used by common agents:

| Agent | Skill directory |
| --- | --- |
| Cursor | `~/.cursor/skills/inkmark-local-service` |
| Agents | `~/.agents/skills/inkmark-local-service` |
| WorkBuddy | `~/.workbuddy/skills/inkmark-local-service` |

Start a new chat afterward. The skill applies when you mention InkMark, underline comments, or editing a note from those comments.

Do not copy the token from `data/settings.json` into the skill or into git.
