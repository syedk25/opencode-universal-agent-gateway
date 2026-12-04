# Installation

## Current status

The repository now contains the gateway source, startup launcher, and example configuration. It is an early implementation release, not a complete automated installer. Cloning the repository alone does not install OpenCode or start the gateway.

The existing verified installation is on a Linux workstation and uses:

- Node.js installed through NVM.
- OpenCode CLI.
- User-level systemd services.
- A local bridge process.
- VS Code with Copilot Chat configured to use the bridge endpoint.

The bridge source and launcher have undergone an initial review. A reproducible installer, automated service management, and cross-machine installation testing remain future work.

## Existing local endpoints

| Service          | Address                                     |
| ---------------- | ------------------------------------------- |
| OpenCode server  | `http://127.0.0.1:4097`                     |
| Bridge           | `http://127.0.0.1:4016`                     |
| Bridge health    | `http://127.0.0.1:4016/health`              |
| Service | Address |
| --- | --- |
| OpenCode server | `http://127.0.0.1:4097` |
| Bridge | `http://127.0.0.1:4016` |
| Bridge health | `http://127.0.0.1:4016/health` |
| Chat Completions | `http://127.0.0.1:4016/v1/chat/completions` |

## Verify the original development installation

Run the commands below on the machine where the bridge is installed:

```bash
ocbridge status

ss -ltnp | grep ':4097'
ss -ltnp | grep ':4016'

curl -fsS http://127.0.0.1:4016/health | python3 -m json.tool

stat -c '%a %n' config/bridge.env
```

Run these from the project root (`opencode_bridge`).

stat -c '%a %n' ~/Projects/OpenCode-Bridge/config/bridge.env
```

Expected for the currently documented baseline:

- Both systemd user services are active.
- Both services listen on `127.0.0.1`.
- The health response includes `"status": "ok"`.
- The local environment file has permission `600`.

Do not display or paste the contents of the environment file. It can contain authentication secrets.

## Reproducing the setup

The repository now includes the pieces needed for a reproducible setup: `bin/start-bridge.sh` for the gateway, `bin/start-opencode-server.sh` for the OpenCode server, relocatable user systemd templates under `systemd/`, `bin/install-units.sh` to render them, and `bin/ocbridge` for start/stop/restart/status/logs. The following improvements remain:

1. Tested setup instructions for supported clients.
2. Cross-machine installation and upgrade testing.
3. An uninstall procedure that preserves user data unless explicitly requested.

See [Operations](OPERATIONS.md) for the current procedure.
The repository includes a manual gateway startup launcher. The following improvements remain before a fully reproducible installation experience is available:

1. Portable user-level systemd service templates.
2. Tested setup instructions for supported clients.
3. Automated startup, stop, restart, and uninstall procedures.
4. Cross-machine installation and upgrade testing.

Do not copy service files, credentials, or workspace paths from the original development workstation. They are specific to that machine.

## Future installation improvements

The intended installation will provide:

- Prerequisite checks.
- A dedicated installation directory.
- A generated local environment file with restrictive permissions.
- A safe example configuration.
- Optional user-level systemd units.
- A health check after startup.
- An uninstall procedure that preserves user data unless explicitly requested.
