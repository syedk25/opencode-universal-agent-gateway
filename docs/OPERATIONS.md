# Operations

This document covers the operational side of the merged project: the local
OpenCode server, the gateway service, the `ocbridge` manager, and the
systemd units. It replaces the old `OpenCode-Bridge/CONTROLS.md`.

## Combined layout

```text
opencode_bridge/
opencode-universal-agent-gateway/
├── bin/
│   ├── ocbridge                  # start/stop/status/logs/test/enable/disable
│   ├── start-bridge.sh           # launcher + config validation for the gateway
│   ├── start-opencode-server.sh  # starts `opencode serve` from OPENCODE_DIRECTORY
│   └── install-units.sh          # renders systemd/ templates into ~/.config/systemd/user
├── config/
│   └── bridge.env.example        # documented template; private bridge.env is local-only
├── src/
│   └── bridge.js                 # canonical authenticated gateway source
│   ├── bridge.env.example        # documented template, safe to commit
│   └── bridge.env                # real credentials, chmod 600, gitignored
├── src/
│   └── bridge.js                 # canonical gateway source (was bin/opencode-bridge-v2.1.js)
├── state/
│   └── session-cache/sessions.json  # conversation-to-session map, gitignored
├── systemd/
│   ├── opencode-server.service   # templates with __PROJECT_DIR__/__NODE_BIN__
│   └── opencode-bridge.service
├── archive/
│   └── legacy-bridge/            # historical V1, V2 and V2.1 snapshots
│   └── legacy-bridge/            # V1, V2 and V2.1 scripts, history only
├── test/                         # node --test suite (46 tests)
└── docs/                         # architecture, security, testing, this file
```

The merged project intentionally does not include `config/bridge.env`, `state/`,
`backups/`, or live session data. The active bridge stores its runtime session
mapping under `$HOME/.cache/opencode-copilot-bridge-v2/`.

## One-time setup

```bash
cd opencode_bridge

# 1. Create private configuration locally
## One-time setup

```bash
cd opencode-universal-agent-gateway

# 1. Configuration (already migrated if you came from OpenCode-Bridge)
cp config/bridge.env.example config/bridge.env   # only if it does not exist
chmod 600 config/bridge.env
$EDITOR config/bridge.env

# 2. Generate the gateway API key (at least 32 bytes)
printf 'BRIDGE_API_KEY=%s\n' "$(openssl rand -hex 32)" >> config/bridge.env

# 3. Install and reload the user systemd units
bin/install-units.sh
```

`BRIDGE_API_KEY` is required. `GET /v1/models` and
`POST /v1/chat/completions` return `401` without it. `GET /health` stays
public for monitoring. Clients such as VS Code Copilot Chat must be
configured with the same key (`Bearer <key>`). Read it from
`config/bridge.env`; never paste it into documentation or chat.

`OPENCODE_DIRECTORY` must be a directory that exists on this machine.
The gateway uses it as the OpenCode workspace for new sessions.

## Daily commands

```bash
ocbridge            # start both services in the foreground and follow logs
ocbridge start      # same as above
ocbridge stop       # stop both services
ocbridge restart    # restart both and follow logs
ocbridge status     # systemd status + /health JSON
ocbridge logs       # follow logs without restarting
ocbridge test       # run the node --test suite
ocbridge enable     # start both services at login
ocbridge disable    # stop both and disable login startup
```

Make `ocbridge` available on `PATH` if it is not already:

```bash
mkdir -p ~/.local/bin
ln -sf "$PWD/bin/ocbridge" ~/.local/bin/ocbridge
```

## Ports and endpoints

| Component        | Default                                     |
| ---------------- | ------------------------------------------- |
| OpenCode server  | `http://127.0.0.1:4097`                     |
| Gateway          | `http://127.0.0.1:4016`                     |
| Chat Completions | `http://127.0.0.1:4016/v1/chat/completions` |
| Models           | `http://127.0.0.1:4016/v1/models` (Bearer)  |
| Health           | `http://127.0.0.1:4016/health` (public)     |
| Component | Default |
| --- | --- |
| OpenCode server | `http://127.0.0.1:4097` |
| Gateway | `http://127.0.0.1:4016` |
| Chat Completions | `http://127.0.0.1:4016/v1/chat/completions` |
| Models | `http://127.0.0.1:4016/v1/models` (Bearer) |
| Health | `http://127.0.0.1:4016/health` (public) |

Change the gateway host/port with `BRIDGE_HOST` / `BRIDGE_PORT`; change the
OpenCode address with `OPENCODE_API_URL`. `ocbridge` reads `BRIDGE_PORT`
from the config so the health check follows it.

## Manual health checks

```bash
ocbridge status
ss -ltnp | grep ':4097'
ss -ltnp | grep ':4016'
curl -fsS http://127.0.0.1:4016/health | python3 -m json.tool

# Authenticated model list
curl -fsS http://127.0.0.1:4016/v1/models \
  -H "Authorization: Bearer $(grep '^BRIDGE_API_KEY=' config/bridge.env | cut -d= -f2-)"
```

## Merge notes

`opencode_bridge` was created as a separate project so both source projects
remain unchanged. The current authenticated implementation and portable
service tooling came from `opencode-universal-agent-gateway`. Unique legacy
text snapshots from `OpenCode-Bridge/archive/` were preserved under
`archive/legacy-bridge/`.

Credentials, backups, and session/runtime state were not copied. Keep the two
source projects available until you have independently verified this merged
project; no deletion is required for the merge.

## Troubleshooting

| Symptom                                         | Check                                                            |
| ----------------------------------------------- | ---------------------------------------------------------------- | ------------------------- |
| `401` from the gateway                          | `Authorization: Bearer <BRIDGE_API_KEY>` is missing or wrong.    |
| `BRIDGE_API_KEY must contain at least 32 bytes` | Regenerate with `openssl rand -hex 32`.                          |
| `OPENCODE_DIRECTORY does not exist`             | Fix the path in `config/bridge.env`.                             |
| Health check never succeeds                     | `journalctl --user -u opencode-server -u opencode-bridge -n 80`. |
| `Unsupported configuration key`                 | The launcher only accepts the documented keys; remove extras.    |
| Port already in use                             | `ss -ltnp                                                        | grep ':4016'`or`':4097'`. |
## Migration notes

The legacy `~/Projects/In_Working/OpenCode-Bridge` folder is superseded by
this project. It contained the live config, state and V1/V2/V2.1 scripts;
those have been migrated here (scripts are archived under
`archive/legacy-bridge/`). Its old systemd units pointed at
`/home/syed/Projects/OpenCode-Bridge`, a path that does not exist, so they
were already inactive.

After verifying the merged project, the old folder can be removed:

```bash
rm -rf ~/Projects/In_Working/OpenCode-Bridge
```

Do not remove it before confirming `ocbridge status` reports `status: ok`
with the new units.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| `401` from the gateway | `Authorization: Bearer <BRIDGE_API_KEY>` is missing or wrong. |
| `BRIDGE_API_KEY must contain at least 32 bytes` | Regenerate with `openssl rand -hex 32`. |
| `OPENCODE_DIRECTORY does not exist` | Fix the path in `config/bridge.env`. |
| Health check never succeeds | `journalctl --user -u opencode-server -u opencode-bridge -n 80`. |
| `Unsupported configuration key` | The launcher only accepts the documented keys; remove extras. |
| Port already in use | `ss -ltnp | grep ':4016'` or `':4097'`. |
