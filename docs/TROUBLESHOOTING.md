# Troubleshooting

This guide applies to the currently documented Linux user-service deployment. Paths and service names may differ in another installation.

## Check service status

```bash
ocbridge status
```

Inspect recent logs:

```bash
journalctl --user -u opencode-server.service -n 80 --no-pager
journalctl --user -u opencode-bridge.service -n 80 --no-pager
```

Follow both services:

```bash
journalctl --user -u opencode-server.service -u opencode-bridge.service -f
```

## Health endpoint fails

Check both listeners:

`ss -ltnp | grep ':4097'`

`ss -ltnp | grep ':4016'`
```ss -ltnp | grep ':4097'```

```ss -ltnp | grep ':4016'```  

Then request health:

```bash
curl -v --max-time 5 http://127.0.0.1:4016/health
```

If the bridge is not responding, inspect its service logs before restarting. Avoid starting a second copy of the bridge manually while systemd is already managing it.

## Port already in use

Find the process using a port:

```bash
ss -ltnp | grep -E ':4097|:4016'
```

Do not kill a process until you identify what it is and whether it belongs to the current installation.

## Authentication or upstream connection errors

- Confirm the OpenCode server is active.
- Confirm the bridge is configured with the correct server URL and credentials.
- Check that the local environment file exists and is readable by the service user.
- Do not paste passwords or tokens into chat or issue reports.
- Check logs for redacted error details.

## VS Code cannot connect

- Confirm the bridge health route works.
- Confirm the configured model URL uses the correct local port and route.
- Confirm VS Code is using the intended provider/model entry.
- Reload the VS Code window after changing provider settings.
- Test a simple text prompt before testing agent tools.

## Client receives text but cannot edit files

Text generation alone does not prove tool support. Verify that the client sends tool definitions, the adapter preserves them, OpenCode handles them, and tool results are returned in the client's expected format. Check client approval settings and test in a disposable workspace.

## Environment file permissions

For this project:

```bash
chmod 600 config/bridge.env
stat -c '%a %n' config/bridge.env
For the current setup:

```bash
chmod 600 ~/.config/opencode-bridge/bridge.env
stat -c '%a %n' ~/.config/opencode-bridge/bridge.env
```

Expected mode: `600`.

Never print the contents of the environment file.

## Before restarting

Capture the recent logs and current health output first. Then use the documented service manager:

```bash
ocbridge restart
ocbridge status
```

Do not use broad process-kill commands or remove configuration files as a first troubleshooting step.
