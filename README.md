# InkMark

[简体中文](README.zh.md)

Underline comments for Obsidian. Comments live in the plugin data folder and never rewrite the note. An optional local HTTP API lets an AI read comments and mark them done.

The interface is English by default. Switch to Simplified Chinese in **Settings → InkMark → Language**.

Desktop only. The local service listens on `127.0.0.1`.

## One-click install

### Plugin

From the repository root, install into an Obsidian vault:

```bash
bash scripts/install-plugin.sh /path/to/your/vault
```

This copies `main.js`, `manifest.json`, and `styles.css` to:

```text
/path/to/your/vault/.obsidian/plugins/inkmark/
```

Then reload Obsidian and enable **InkMark**.

If this folder already is `.obsidian/plugins/inkmark`, you can rebuild and reinstall in place:

```bash
npm run build
bash scripts/install-plugin.sh
```

### Skill (for AI agents)

Install the InkMark skill into common agent skill directories:

```bash
bash skill/install.sh
```

This copies `skill/inkmark-local-service/` to:

| Agent | Skill directory |
| --- | --- |
| Cursor | `~/.cursor/skills/inkmark-local-service` |
| Agents | `~/.agents/skills/inkmark-local-service` |
| WorkBuddy | `~/.workbuddy/skills/inkmark-local-service` |

Start a new chat afterward. The skill applies when you mention InkMark, underline comments, or editing a note from those comments. Details: [skill/INSTALL.md](skill/INSTALL.md).

Do not put the token from `data/settings.json` into the skill or into git.

## Manual plugin install

Copy `main.js`, `manifest.json`, and `styles.css` into `.obsidian/plugins/inkmark/`, then reload Obsidian and enable InkMark.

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
