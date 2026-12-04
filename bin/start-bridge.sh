#!/usr/bin/env bash
set -Eeuo pipefail

PROJECT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="${BRIDGE_ENV_FILE:-$PROJECT_DIR/config/bridge.env}"
SOURCE_FILE="$PROJECT_DIR/src/bridge.js"

NODE_BIN="$(command -v node || true)"

if [[ -z "$NODE_BIN" ]]; then
    echo "ERROR: Node.js is not installed or not available in PATH."
    exit 1
fi

NODE_MAJOR="$("$NODE_BIN" -p 'Number(process.versions.node.split(".")[0])')"

if (( NODE_MAJOR < 20 )); then
    echo "ERROR: Node.js 20 or newer is required."
    exit 1
fi

if [[ ! -f "$ENV_FILE" ]]; then
    echo "ERROR: Configuration file not found: $ENV_FILE"
    echo "Copy config/bridge.env.example to config/bridge.env and configure it."
    exit 1
fi

if [[ ! -f "$SOURCE_FILE" ]]; then
    echo "ERROR: Bridge source not found: $SOURCE_FILE"
    exit 1
fi

chmod 600 "$ENV_FILE"

# Load simple KEY=VALUE settings without executing the file as shell code.
while IFS= read -r line || [[ -n "$line" ]]; do
    [[ "$line" =~ ^[[:space:]]*$ ]] && continue
    [[ "$line" =~ ^[[:space:]]*# ]] && continue

    if [[ ! "$line" =~ ^[[:space:]]*([A-Za-z_][A-Za-z0-9_]*)=(.*)$ ]]; then
        echo "ERROR: Invalid configuration line. Expected KEY=VALUE."
        exit 1
    fi

    key="${BASH_REMATCH[1]}"
    value="${BASH_REMATCH[2]}"

    case "$key" in
        OPENCODE_USERNAME|OPENCODE_PASSWORD|BRIDGE_API_KEY|OPENCODE_API_URL|OPENCODE_DIRECTORY|BRIDGE_HOST|BRIDGE_PORT|DEFAULT_FREE_MODEL|BRIDGE_TIMEOUT_MS|PATH)
        OPENCODE_USERNAME|OPENCODE_PASSWORD|BRIDGE_API_KEY|OPENCODE_API_URL|OPENCODE_DIRECTORY|BRIDGE_HOST|BRIDGE_PORT|DEFAULT_FREE_MODEL|BRIDGE_TIMEOUT_MS)
            ;;
        *)
            echo "ERROR: Unsupported configuration key: $key"
            exit 1
            ;;
    esac

    if [[ "$value" =~ ^\"(.*)\"$ ]]; then
        value="${BASH_REMATCH[1]}"
    elif [[ "$value" =~ ^\'(.*)\'$ ]]; then
        value="${BASH_REMATCH[1]}"
    fi

    export "$key=$value"
done < "$ENV_FILE"

if [[ -z "${OPENCODE_PASSWORD:-}" ]]; then
    echo "ERROR: OPENCODE_PASSWORD is missing from the configuration."
    exit 1
fi

if [[ -z "${BRIDGE_API_KEY:-}" ]]; then
    echo "ERROR: BRIDGE_API_KEY is missing from the configuration."
    exit 1
fi

# Minimum 32-byte key, matching src/bridge.js (Buffer.byteLength(..., 'utf8') < 32).
# The key value itself is never printed.
key_bytes="$(printf '%s' "$BRIDGE_API_KEY" | wc -c)"
key_bytes="${key_bytes//[[:space:]]/}"
if (( key_bytes < 32 )); then
    echo "ERROR: BRIDGE_API_KEY must contain at least 32 bytes."
    exit 1
fi

echo "Starting OpenCode Universal Agent Gateway..."
echo "Node.js: $("$NODE_BIN" --version)"
echo "Bridge source: $SOURCE_FILE"
echo "Configuration: $ENV_FILE"
echo "Press Ctrl+C to stop."

exec "$NODE_BIN" "$SOURCE_FILE"
