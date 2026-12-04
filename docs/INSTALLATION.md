# Installation Reference

This page describes the standard Linux installation for this repository. For explanations of every command and a first-time walkthrough, use [Setup and Run](../SETUP.md).

## Prerequisites

- Linux with user-level systemd
- Node.js 20 or newer
- OpenCode CLI available as `opencode`
- `curl`, `openssl`, `python3`, and `ss`
- An absolute path to an existing project directory for `OPENCODE_DIRECTORY`

Verify the runtime:

```bash
node --version
opencode --help >/dev/null && echo "OpenCode CLI: OK"
```

`node` must be available in the shell used to install and run the services. Version managers can require that the shell environment still be active.

## 1. Create private configuration

Run from the project root:

```bash
cp config/bridge.env.example config/bridge.env
chmod 600 config/bridge.env
```

Set `OPENCODE_USERNAME`, `OPENCODE_PASSWORD`, `OPENCODE_API_URL`, `OPENCODE_DIRECTORY`, `BRIDGE_HOST`, `BRIDGE_PORT`, `DEFAULT_FREE_MODEL`, and `BRIDGE_TIMEOUT_MS`.

Generate and set `BRIDGE_API_KEY`:

```bash
openssl rand -hex 32
```

The key must contain at least 32 bytes. The example key field should be replaced with the full generated value. Never commit or print the private environment file.

## 2. Install systemd units

```bash
bin/install-units.sh
```

This command renders the templates in `systemd/` into `~/.config/systemd/user/` and reloads the user systemd manager.

The installed units are:

- `opencode-server.service`: runs `opencode serve` in `OPENCODE_DIRECTORY`
- `opencode-bridge.service`: runs `src/bridge.js`

## 3. Make the service manager available

```bash
mkdir -p ~/.local/bin
ln -sf "$PWD/bin/ocbridge" ~/.local/bin/ocbridge
export PATH="$HOME/.local/bin:$PATH"
```

The `ln -s` command creates a symbolic link named `ocbridge` that points to this checkout. The `export` command adds `~/.local/bin` to the current shell's `PATH`.

## 4. Start and enable the services

```bash
ocbridge start
```

`start` starts the OpenCode server, starts the gateway, waits for health, and follows logs. To start automatically after login:

```bash
ocbridge enable
```

Use `ocbridge stop` to stop the stack or `ocbridge disable` to stop it and remove login startup.

## 5. Verify

```bash
ocbridge status
curl -fsS http://127.0.0.1:4016/health | python3 -m json.tool
stat -c '%a %n' config/bridge.env
```

Expected results:

- `opencode-server.service` is active.
- `opencode-bridge.service` is active.
- The health response contains `"status":"ok"`.
- `config/bridge.env` has mode `600`.

Verify the authenticated endpoint:

```bash
curl -fsS http://127.0.0.1:4016/v1/models \
  -H "Authorization: Bearer $(grep '^BRIDGE_API_KEY=' config/bridge.env | cut -d= -f2-)"
```

## Default endpoints

| Component        | Address                                     |
| ---------------- | ------------------------------------------- |
| OpenCode server  | `http://127.0.0.1:4097`                     |
| Gateway          | `http://127.0.0.1:4016`                     |
| Health           | `http://127.0.0.1:4016/health`              |
| Models           | `http://127.0.0.1:4016/v1/models`           |
| Chat Completions | `http://127.0.0.1:4016/v1/chat/completions` |

`OPENCODE_API_URL` controls the OpenCode address. `BRIDGE_HOST` and `BRIDGE_PORT` control the gateway address. The default configuration is loopback-only.

## Daily management

```bash
ocbridge start
ocbridge stop
ocbridge restart
ocbridge status
ocbridge logs
ocbridge test
ocbridge enable
ocbridge disable
```

## Uninstall

Stop and disable the services:

```bash
ocbridge disable
```

Remove the installed user units and `ocbridge` link:

```bash
rm -f ~/.config/systemd/user/opencode-server.service
rm -f ~/.config/systemd/user/opencode-bridge.service
rm -f ~/.local/bin/ocbridge
systemctl --user daemon-reload
```

The uninstall commands leave `config/bridge.env`, project files, logs, and user cache data in place. Remove those separately only after you decide they are no longer needed.

## Troubleshooting

| Problem                      | Command or action                                                                          |
| ---------------------------- | ------------------------------------------------------------------------------------------ | -------------- | ------- |
| Health check fails           | `ocbridge status`                                                                          |
| Port is already used         | `ss -ltnp                                                                                  | grep -E ':4097 | :4016'` |
| View recent logs             | `journalctl --user -u opencode-server.service -u opencode-bridge.service -n 80 --no-pager` |
| Test authentication          | Recheck `Authorization: Bearer <BRIDGE_API_KEY>`                                           |
| API key is too short         | Replace it with `openssl rand -hex 32`                                                     |
| Project directory is invalid | Set `OPENCODE_DIRECTORY` to an existing absolute path                                      |

Never print or share `config/bridge.env`. See [Troubleshooting](TROUBLESHOOTING.md) and [Operations](OPERATIONS.md).
