#!/usr/bin/env bash
set -Eeuo pipefail

BRIDGE_JS="${BRIDGE_JS:-$HOME/opencode-bridge.js}"
PORT=4015
MODELS_URL="http://127.0.0.1:${PORT}/v1/models"

usage() {
  cat <<'EOF'
Usage: start-opencode-bridge.sh [PROJECT_DIR]

Starts the OpenCode Copilot bridge on http://127.0.0.1:4015
with PROJECT_DIR as the folder OpenCode reads and edits.

PROJECT_DIR may be:
  a path       /home/syed/Projects/portfolio
  a name       portfolio  (looked up under ~/Projects)
  omitted      uses the current folder

Press Ctrl+C to stop.
EOF
}

if [[ "${1:-}" == "-h" || "${1:-}" == "--help" ]]; then
  usage
  exit 0
fi

if [[ $# -gt 1 ]]; then
  echo "Error: expected at most one argument." >&2
  usage >&2
  exit 1
fi

resolve_project() {
  local input="$1" candidate

  if [[ -d "$input" ]]; then
    printf '%s' "$input"
    return 0
  fi

  # Shortcut: a bare name is looked up under ~/Projects.
  if [[ "$input" != */* ]]; then
    for candidate in "$HOME/Projects/$input" "$HOME/Projects/github repos/$input"; do
      if [[ -d "$candidate" ]]; then
        printf '%s' "$candidate"
        return 0
      fi
    done
  fi

  return 1
}

input="${1:-$PWD}"

if ! project_dir="$(resolve_project "$input")"; then
  echo "Error: project directory not found: $input" >&2
  echo "Tried the path directly and under ~/Projects." >&2
  exit 1
fi

project_dir="$(cd "$project_dir" && pwd -P)"

if [[ ! -f "$BRIDGE_JS" ]]; then
  echo "Error: bridge script not found: $BRIDGE_JS" >&2
  echo "Copy it there with: cp opencode-bridge.js \"$BRIDGE_JS\"" >&2
  exit 1
fi

BRIDGE_JS="$(cd "$(dirname "$BRIDGE_JS")" && pwd -P)/$(basename "$BRIDGE_JS")"

# Fail clearly instead of crashing with EADDRINUSE later.
if curl -fsS --max-time 2 "$MODELS_URL" >/dev/null 2>&1; then
  echo "Error: a bridge is already responding on port $PORT." >&2
  echo "Stop it first (Ctrl+C in its terminal), then run this again." >&2
  exit 1
fi

if [[ "$project_dir" == "$HOME" ]]; then
  echo "Warning: using your home folder as the project. Pass a project path if that's not intended." >&2
fi

echo "Starting OpenCode bridge"
echo "  Project:  $project_dir"
echo "  Endpoint: http://127.0.0.1:${PORT}/v1/chat/completions"
echo "  Stop with Ctrl+C"
echo

export OPENCODE_PROJECT_DIR="$project_dir"
exec node "$BRIDGE_JS"
