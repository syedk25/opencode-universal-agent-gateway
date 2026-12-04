#!/usr/bin/env bash
set -Eeuo pipefail

PROJECT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
UNIT_SRC="$PROJECT_DIR/systemd"
UNIT_DST="${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user"

NODE_BIN="$(command -v node || true)"
if [[ -z "$NODE_BIN" ]]; then
    echo "ERROR: Node.js is not installed or not available in PATH."
    exit 1
fi
NODE_DIR="$(dirname "$(dirname "$NODE_BIN")")"

if [[ ! -f "$PROJECT_DIR/config/bridge.env" ]]; then
    echo "ERROR: $PROJECT_DIR/config/bridge.env is missing."
    echo "Copy config/bridge.env.example to config/bridge.env and configure it first."
    exit 1
fi

mkdir -p "$UNIT_DST"

for unit in opencode-server opencode-bridge; do
    source_file="$UNIT_SRC/$unit.service"
    target_file="$UNIT_DST/$unit.service"

    if [[ ! -f "$source_file" ]]; then
        echo "ERROR: Missing unit template: $source_file"
        exit 1
    fi

    sed \
        -e "s|__PROJECT_DIR__|$PROJECT_DIR|g" \
        -e "s|__HOME_DIR__|$HOME|g" \
        -e "s|__NODE_BIN__|$NODE_BIN|g" \
        -e "s|__NODE_DIR__|$NODE_DIR|g" \
        "$source_file" > "$target_file"

    echo "Installed $target_file"
done

systemctl --user daemon-reload

echo
echo "Units installed for: $PROJECT_DIR"
echo "Start them with:      ocbridge start"
echo "Enable at login with: ocbridge enable"
