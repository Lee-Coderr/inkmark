#!/bin/sh
# 把墨评本机服务 skill 安装到当前用户的 AI skill 目录。
set -eu
root=$(CDPATH= cd -- "$(dirname "$0")" && pwd)
src="$root/inkmark-local-service"
if [ ! -f "$src/SKILL.md" ]; then
  echo "找不到 $src/SKILL.md" >&2
  exit 1
fi
for dest in "$HOME/.cursor/skills" "$HOME/.agents/skills" "$HOME/.workbuddy/skills"; do
  mkdir -p "$dest"
  rm -rf "$dest/inkmark-local-service"
  cp -R "$src" "$dest/inkmark-local-service"
  echo "已安装 $dest/inkmark-local-service"
done
