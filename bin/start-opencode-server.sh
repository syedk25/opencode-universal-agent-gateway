#!/usr/bin/env bash
set -Eeuo pipefail

PROJECT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="${BRIDGE_ENV_FILE:-$PROJECT_DIR/config/bridge.env}"

NODE_BIN="$(command -v node || true)"
OPENCODE_BIN="$(command -v opencode || true)"
if [[ -z "$NODE_BIN" ]]; then
    echo "ERROR: Node.js is not installed or not available in PATH."
    exit 1
fi
if [[ -z "$OPENCODE_BIN" ]]; then
    echo "ERROR: OpenCode CLI is not installed or not available in PATH."
    exit 1
fi

OPENCODE_DIRECTORY=""
OPENCODE_API_URL="http://127.0.0.1:4097"

# Load only the keys this service needs, without executing the file as shell code.
if [[ -f "$ENV_FILE" ]]; then
    while IFS= read -r line || [[ -n "$line" ]]; do
        [[ -z "${line//[[:space:]]/}" || "$line" =~ ^[[:space:]]*# ]] && continue
        if [[ ! "$line" =~ ^[[:space:]]*([A-Za-z_][A-Za-z0-9_]*)=(.*)$ ]]; then
            continue
        fi

        key="${BASH_REMATCH[1]}"
        value="${BASH_REMATCH[2]}"

        case "$key" in
            OPENCODE_DIRECTORY|OPENCODE_API_URL)
                if [[ "$value" =~ ^\"(.*)\"$ ]]; then
                    value="${BASH_REMATCH[1]}"
                elif [[ "$value" =~ ^\'(.*)\'$ ]]; then
                    value="${BASH_REMATCH[1]}"
                fi
                printf -v "$key" '%s' "$value"
                ;;
            *) ;;
        esac
    done < "$ENV_FILE"
fi

if [[ -z "$OPENCODE_DIRECTORY" ]]; then
    echo "ERROR: OPENCODE_DIRECTORY is missing from $ENV_FILE."
    exit 1
fi

if [[ ! -d "$OPENCODE_DIRECTORY" ]]; then
    echo "ERROR: OPENCODE_DIRECTORY does not exist: $OPENCODE_DIRECTORY"
    exit 1
fi

# Derive host and port from OPENCODE_API_URL, e.g. http://127.0.0.1:4097
API_NO_SCHEME="${OPENCODE_API_URL#*://}"
API_HOST="${API_NO_SCHEME%%[:/]*}"
API_PORT="${API_NO_SCHEME##*:}"
[[ "$API_PORT" =~ ^[0-9]+$ ]] || API_PORT=4097
[[ -n "$API_HOST" ]] || API_HOST="127.0.0.1"

cd "$OPENCODE_DIRECTORY"
exec "$OPENCODE_BIN" serve \
    --hostname "$API_HOST" \
    --port "$API_PORT" \
    --print-logs
