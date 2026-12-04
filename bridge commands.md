# Bridge commands

A short **alias** lets you start the bridge by typing `bridge` instead of the full launcher path. The alias points at [`start-opencode-bridge.sh`](README.md#launcher-script), so every start picks up the project directory, the port check and the startup summary.

> Don't point the alias straight at `~/opencode-bridge.js`. That skips `OPENCODE_PROJECT_DIR`, so the bridge falls back to whatever folder your terminal happens to be in.

## One-time setup

Make sure the launcher is in your home directory:

```bash
ls -l ~/start-opencode-bridge.sh
```

Add the alias to your shell configuration:

```bash
echo 'alias bridge="$HOME/start-opencode-bridge.sh"' >> ~/.bashrc
```

Reload your shell:

```bash
source ~/.bashrc
```

> **`bridge` is also a system command.** Ubuntu ships `/usr/sbin/bridge` (part of bridge-utils). The alias wins in an **interactive bash** shell, but aliases are not expanded in scripts or in non-bash shells such as `zsh` or `fish` — there, `bridge` would run the system tool instead.
>
> If you want it to work everywhere, install a small wrapper on your `PATH` instead of (or alongside) the alias. `~/.local/bin` is already ahead of `/usr/sbin` in your `PATH`:
>
> ```bash
> ln -sf ~/start-opencode-bridge.sh ~/.local/bin/bridge
> command -v bridge   # → /home/syed/.local/bin/bridge
> ```

## Replacing the old alias

If you previously added the older `node`-based alias, remove it first — otherwise `bridge` keeps launching the bridge without the launcher:

```bash
sed -i '/^alias bridge=/d' ~/.bashrc
echo 'alias bridge="$HOME/start-opencode-bridge.sh"' >> ~/.bashrc
source ~/.bashrc
```

Confirm only the new one is defined:

```bash
alias bridge
```

Expected result:

```text
alias bridge='/home/syed/start-opencode-bridge.sh'
```

## Start the bridge

`bridge` on its own uses the **current folder**:

```bash
bridge
```

Pass a short project name (looked up under `~/Projects`) or a full path to work somewhere else:

```bash
bridge portfolio
bridge /home/syed/Projects/<current-folder>
```

Expected output:

```text
Starting OpenCode bridge
  Project:  /home/syed/Projects/portfolio
  Endpoint: http://127.0.0.1:4015/v1/chat/completions
  Stop with Ctrl+C

OpenCode CLI bridge running on http://127.0.0.1:4015 (live streaming + 15m timeout + 10s heartbeat)
Project directory: /home/syed/Projects/portfolio
```

The `Project:` and `Project directory:` lines should show the same folder. If `Project directory:` shows something else, you are still running the old `node` command — see [Replacing the old alias](#replacing-the-old-alias).

## Verify it is working

In a **second terminal window**, request the model list:

```bash
curl http://127.0.0.1:4015/v1/models
```

You should get a JSON array of available models. If the connection is refused, the bridge is not running — go back to [Start the bridge](#start-the-bridge).

## Stop the bridge

Press <kbd>Ctrl</kbd>+<kbd>C</kbd> in the terminal running it.

> Only one bridge can use port 4015. The launcher refuses to start a second one and tells you to stop the first.

## Remove the alias

Delete every `bridge` alias line from `~/.bashrc`:

```bash
sed -i '/^alias bridge=/d' ~/.bashrc
source ~/.bashrc
```

## Confirm removal

```bash
type bridge
```

Expected result:

```text
bash: type: bridge: not found
```

## Quick reference

| Action                  | Command                                                               |
| ----------------------- | --------------------------------------------------------------------- |
| Add the alias           | `echo 'alias bridge="$HOME/start-opencode-bridge.sh"' >> ~/.bashrc` |
| Add a PATH wrapper      | `ln -sf ~/start-opencode-bridge.sh ~/.local/bin/bridge`             |
| Replace the old alias   | `sed -i '/^alias bridge=/d' ~/.bashrc` then add the new one         |
| Reload shell            | `source ~/.bashrc`                                                  |
| Start in current folder | `bridge`                                                            |
| Start in a project      | `bridge portfolio`                                                  |
| Test the endpoint       | `curl http://127.0.0.1:4015/v1/models`                              |
| Stop the bridge         | <kbd>Ctrl</kbd>+<kbd>C</kbd>                                          |
| Remove the alias        | `sed -i '/^alias bridge=/d' ~/.bashrc`                              |
| Verify it is gone       | `type bridge`                                                       |

## Related

- [README — quick start](README.md#quick-start)
- [README — launcher script](README.md#launcher-script)
- [Bridge customisations](<bridge%20customisations.md>)
