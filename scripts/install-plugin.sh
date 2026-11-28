#!/bin/sh
# Install InkMark into an Obsidian vault plugin directory.
# Usage:
#   bash scripts/install-plugin.sh
#   bash scripts/install-plugin.sh /path/to/vault
#   bash scripts/install-plugin.sh /path/to/vault/.obsidian/plugins
set -eu
root=$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)
for file in main.js manifest.json styles.css; do
  if [ ! -f "$root/$file" ]; then
    echo "Missing $root/$file. Run npm run build first." >&2
    exit 1
  fi
done

target="${1-}"
if [ -z "$target" ]; then
  # Already living inside a vault plugin folder.
  case "$root" in
    */.obsidian/plugins/inkmark)
      target="$root"
      ;;
    *)
      echo "Usage: bash scripts/install-plugin.sh /path/to/vault" >&2
      echo "Or:    bash scripts/install-plugin.sh /path/to/vault/.obsidian/plugins" >&2
      exit 1
      ;;
  esac
fi

case "$target" in
  */.obsidian/plugins/inkmark)
    dest="$target"
    ;;
  */.obsidian/plugins)
    dest="$target/inkmark"
    ;;
  *)
    dest="$target/.obsidian/plugins/inkmark"
    ;;
esac

mkdir -p "$dest"
if [ "$dest" = "$root" ]; then
  echo "InkMark is already in $dest"
else
  cp "$root/main.js" "$root/manifest.json" "$root/styles.css" "$dest/"
  echo "Installed InkMark to $dest"
fi
echo "Reload Obsidian and enable the InkMark plugin."
