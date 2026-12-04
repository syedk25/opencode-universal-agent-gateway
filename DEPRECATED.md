# Deprecated

This folder has been merged into:

    /home/syed/Projects/In_Working/opencode-universal-agent-gateway

Everything that is still needed lives there now:

- Gateway source: `src/bridge.js`
- Live configuration: `config/bridge.env`
- Conversation state: `state/session-cache/sessions.json`
- Service manager: `bin/ocbridge`
- OpenCode server launcher: `bin/start-opencode-server.sh`
- systemd units: `systemd/` (installed via `bin/install-units.sh`)
- Legacy V1/V2/V2.1 scripts: `archive/legacy-bridge/`

The systemd units that used to point here referenced
`/home/syed/Projects/OpenCode-Bridge`, which does not exist on this machine.

See `opencode-universal-agent-gateway/docs/OPERATIONS.md` for setup and
migration details. You may delete this folder once the merged project
reports `status: ok`.
