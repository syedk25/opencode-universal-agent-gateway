# Setup and Run

This guide installs and runs the OpenCode Universal Agent Gateway on a Linux workstation with user-level systemd.

## What you need

- Linux with `systemctl --user` support
- Node.js 20 or newer
- OpenCode CLI available as `opencode`
- `curl`, `openssl`, `python3`, and `ss`
- A writable project directory for OpenCode

Check the required commands:

```bash
node --version
node -p 'Number(process.versions.node.split(".")[0])'
opencode --help >/dev/null && echo "OpenCode CLI: OK"
openssl version
curl --version >/dev/null && echo "curl: OK"
python3 --version
```

- `node --version` prints the installed Node.js version.
- The `node -p` command prints only the major version; 20 or newer is required.
- `opencode --help` confirms that the OpenCode executable is on `PATH`.
- `openssl`, `curl`, and `python3` are used to create a key, call endpoints, and format output.

## 1. Open the project directory

```bash
cd /path/to/opencode-universal-agent-gateway
```

Run every command below from the project root unless a command says otherwise.

## 2. Create the private configuration

```bash
cp config/bridge.env.example config/bridge.env
chmod 600 config/bridge.env
```

- `cp` copies the safe example file to `config/bridge.env`.
- `chmod 600` allows only the current user to read or write the private file.

Generate private passwords and update `config/bridge.env`:	

```bash
export OPENCODE_PASSWORD="$(openssl rand -hex 32)"
export BRIDGE_API_KEY="$(openssl rand -hex 32)"

sed -i   -e "s|^OPENCODE_PASSWORD=.*|OPENCODE_PASSWORD=$OPENCODE_PASSWORD|"   -e "s|^BRIDGE_API_KEY=.*|BRIDGE_API_KEY=$BRIDGE_API_KEY|"   -e "s|^OPENCODE_DIRECTORY=.*|OPENCODE_DIRECTORY=$HOME/Projects/Completed/opencode_bridge-v4|"   config/bridge.env
```

The command performs these operations:

- `export OPENCODE_PASSWORD="$(openssl rand -hex 32)"` creates 32 random bytes as 64 hexadecimal characters and stores them in the `OPENCODE_PASSWORD` shell variable.
- `export BRIDGE_API_KEY="$(openssl rand -hex 32)"` creates another 64-character secret and stores it in `BRIDGE_API_KEY`.
- `sed -i` edits `config/bridge.env` directly without opening an editor.
- The first `-e` expression replaces the `OPENCODE_PASSWORD` line.
- The second `-e` expression replaces the `BRIDGE_API_KEY` line.
- The third `-e` expression replaces `OPENCODE_DIRECTORY` with `$HOME/Projects/Completed/opencode_bridge-v4`.
- `config/bridge.env` is the file receiving all replacements.

If `OPENCODE_PASSWORD` or `BRIDGE_API_KEY` is already exported in your shell, you may skip the first two `export` lines. To choose a different OpenCode project directory, replace `OPENCODE_DIRECTORY` in the third `-e` expression with your absolute project path.

Set any remaining values in `config/bridge.env`:

| Variable               | Purpose                                                  | Example                         |
| ---------------------- | -------------------------------------------------------- | ------------------------------- |
| `OPENCODE_USERNAME`  | Username sent to the OpenCode server                     | `opencode`                    |
| `OPENCODE_PASSWORD`  | Password sent to the OpenCode server                     | Generated 64-character secret   |
| `BRIDGE_API_KEY`     | Password clients use with the gateway; at least 32 bytes | Generated 64-character secret   |
| `OPENCODE_API_URL`   | Local OpenCode server address                            | `http://127.0.0.1:4097`       |
| `OPENCODE_DIRECTORY` | Existing directory that OpenCode will use                | `/absolute/path/to/a/project` |
| `BRIDGE_HOST`        | Gateway listen address                                   | `127.0.0.1`                   |
| `BRIDGE_PORT`        | Gateway listen port                                      | `4016`                        |
| `DEFAULT_FREE_MODEL` | Model used when a client sends no model                  | `seaglass-alpha-free`         |
| `BRIDGE_TIMEOUT_MS`  | Upstream request timeout in milliseconds                 | `900000`                      |

Do not commit or print `config/bridge.env`. Keep `OPENCODE_DIRECTORY` as an absolute path to a directory that already exists.

## 3. Install the systemd services

```bash
bin/install-units.sh
```

The installer writes two user services into `~/.config/systemd/user` and reloads systemd:

- `opencode-server.service` starts `opencode serve`.
- `opencode-bridge.service` starts the gateway.

If Node.js is installed through a version manager, run the installer inside that shell so `node` resolves to the intended executable.

## 4. Add `ocbridge` to `PATH`

```bash
mkdir -p ~/.local/bin
ln -sf "$PWD/bin/ocbridge" ~/.local/bin/ocbridge
```

Make sure `~/.local/bin` is in `PATH`:

```bash
echo "$PATH" | tr ':' '\n' | grep -Fx "$HOME/.local/bin"
```

If that command prints no result, add this line to `~/.profile` or `~/.bashrc`, then open a new terminal:

```bash
export PATH="$HOME/.local/bin:$PATH"
```

You can always run `bin/ocbridge` without creating the symbolic link.

## 5. Start the gateway

```bash
ocbridge start
```

This command starts both services and follows their logs. Press `Ctrl+C` in that terminal to stop both services.

To start both services and keep the terminal free, enable them for login:

```bash
ocbridge enable
```

## 6. Verify the installation

Check service and gateway status:

```bash
ocbridge status
```

Check the public health endpoint:

```bash
curl -fsS http://127.0.0.1:4016/health | python3 -m json.tool
```

The response should contain `"status":"ok"`. The exact model and count fields may change.

Check the private configuration permission:

```bash
stat -c '%a %n' config/bridge.env
```

The result must begin with `600`.

Check that the authenticated models endpoint works:

```bash
curl -fsS http://127.0.0.1:4016/v1/models \
  -H "Authorization: Bearer $(grep '^BRIDGE_API_KEY=' config/bridge.env | cut -d= -f2-)"
```

- `grep` reads the key from the local file.
- The `Authorization` header sends that key as a Bearer token.
- The command prints the model list if the key is valid.

## 7. Configure a client

The default local endpoints are:

| Use              | Address                                       |
| ---------------- | --------------------------------------------- |
| Health           | `http://127.0.0.1:4016/health`              |
| Models           | `http://127.0.0.1:4016/v1/models`           |
| Chat Completions | `http://127.0.0.1:4016/v1/chat/completions` |

Configure an OpenAI-compatible client with:

- Base URL: `http://127.0.0.1:4016/v1`
- API key: the exact `BRIDGE_API_KEY` value
- Model: `opencode/seaglass-alpha-free` or a model returned by `/v1/models`

Client-specific setup is not guaranteed to work fully. Text replies can work while tool calls, file edits, approvals, vision, streaming, and multi-turn sessions still require separate testing.

## Daily commands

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

- `start` starts both services and follows logs.
- `stop` stops both services.
- `restart` restarts both services and follows logs.
- `status` prints systemd status and the health response.
- `logs` follows recent service logs.
- `test` runs `node --test test/`.
- `enable` starts both services after login.
- `disable` stops and disables both services.

## Troubleshooting

| Problem                                           | Check                                                                                                                     |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `401 Unauthorized`                              | Compare the client key with `BRIDGE_API_KEY`; do not print the key.                                                     |
| `BRIDGE_API_KEY must contain at least 32 bytes` | Generate the key and rerun the `sed -i` command in this guide.                                                          |
| `OPENCODE_DIRECTORY is missing`                 | Set an absolute existing directory in `config/bridge.env`.                                                              |
| `Node.js 20 or newer is required`               | Activate Node.js 20+ before running the installer.                                                                        |
| Health check never responds                       | Run `ocbridge status` and `journalctl --user -u opencode-server.service -u opencode-bridge.service -n 80 --no-pager`. |
| Port already in use                               | Run `ss -ltnp                                                                                                             |
| `ocbridge: command not found`                   | Run `export PATH="$HOME/.local/bin:$PATH"` or use `bin/ocbridge`.                                                     |

See [Installation](docs/INSTALLATION.md) for the shorter reference and [Troubleshooting](docs/TROUBLESHOOTING.md) for more diagnostics.
