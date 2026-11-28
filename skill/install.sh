#!/bin/sh
# Install the InkMark local-service skill into agent skill directories.
# 把墨评本机服务 skill 安装到常见智能体的 skill 目录。
set -eu
root=$(CDPATH= cd -- "$(dirname "$0")" && pwd)
src="$root/inkmark-local-service"
if [ ! -f "$src/SKILL.md" ]; then
  echo "Missing $src/SKILL.md" >&2
  exit 1
fi
for dest in "$HOME/.cursor/skills" "$HOME/.agents/skills" "$HOME/.workbuddy/skills"; do
  mkdir -p "$dest"
  rm -rf "$dest/inkmark-local-service"
  cp -R "$src" "$dest/inkmark-local-service"
  echo "Installed $dest/inkmark-local-service"
done
echo "Restart your agent chat to load the skill."
