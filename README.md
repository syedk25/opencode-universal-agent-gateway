# OpenCode Bridge for VS Code Copilot Chat

Bring OpenCode's models into the VS Code Copilot Chat panel. This small local bridge exposes an OpenAI-compatible `/v1/chat/completions` endpoint, so Copilot Chat can stream responses while `opencode run` does the work in the background. The same endpoint also works with other OpenAI-compatible VS Code extensions, including **Cline** and **Kilo Code** ([see below](#other-vs-code-extensions-optional)).

> **Local by default** — the server binds to `127.0.0.1:4015`. Nothing is exposed to your network. The only outbound traffic is the OpenCode CLI talking to its model providers.

## At a glance

| Setting                  | Value                                                         |
| ------------------------ | ------------------------------------------------------------- |
| **Endpoint**       | `http://127.0.0.1:4015/v1/chat/completions`                 |
| **Models list**    | `http://127.0.0.1:4015/v1/models`                           |
| **Default model**  | `opencode/big-pickle`                                       |
| **Project folder** | Set with `OPENCODE_PROJECT_DIR` (or by the launcher script) |
| **Timeout**        | 15 minutes per generation                                     |

```mermaid
flowchart LR
    A[VS Code Copilot Chat] -->|OpenAI-compatible request| B[Bridge<br/>127.0.0.1:4015]
    B -->|opencode run| C[OpenCode CLI]
    C --> D[Model providers]
    D -->|streamed tokens| C --> B --> A
```

## Contents

- [Requirements](#requirements)
- [Quick start](#quick-start)
- [VS Code model configuration](#vs-code-model-configuration)
- [Other VS Code extensions (optional)](#other-vs-code-extensions-optional)
  - [Cline](#cline)
  - [Kilo Code](#kilo-code)
- [Available models](#available-models)
- [Choosing the project directory](#choosing-the-project-directory)
- [Launcher script](#launcher-script)
- [Customising the bridge](#customising-the-bridge)
- [Troubleshooting](#troubleshooting)

## Requirements

- [Node.js](https://nodejs.org/) — runs the bridge
- The [OpenCode CLI](https://opencode.ai/) — installed, authenticated, and available as `opencode` on your `PATH`
- VS Code with **GitHub Copilot Chat**, **Cline**, or **Kilo Code** installed (the bridge works with all three)

## Quick start

### 1. Install the files

From this folder, copy the bridge and launcher to your home directory:

```bash
cp opencode-bridge.js ~/opencode-bridge.js
cp start-opencode-bridge.sh ~/start-opencode-bridge.sh
chmod +x ~/start-opencode-bridge.sh
node --check ~/opencode-bridge.js
```

> The bridge is always run from `~/opencode-bridge.js`. If you keep a second copy inside a repo, it stays stale until you copy it again — or make `~/opencode-bridge.js` a symlink to the repo file:
>
> ```bash
> ln -sf "/path/to/repo/opencode-bridge.js" ~/opencode-bridge.js
> ```
>
> Re-running the `cp` above **overwrites** any tuning you made in the home copy. If you edited `~/opencode-bridge.js` first, copy the other way instead (`cp ~/opencode-bridge.js ./opencode-bridge.js`) and commit that.

### 2. Start the bridge

```bash
~/start-opencode-bridge.sh portfolio
```

> A bare name is looked up under `~/Projects`. You can also pass a full path, or no argument to use the current folder. See [Launcher script](#launcher-script).

Expected output:

```text
Starting OpenCode bridge
  Project:  /home/syed/Projects/portfolio
  Endpoint: http://127.0.0.1:4015/v1/chat/completions
  Stop with Ctrl+C

OpenCode CLI bridge running on http://127.0.0.1:4015 (live streaming + 15m timeout + 10s heartbeat)
Project directory: /home/syed/Projects/portfolio
```

Both lines must name the **same folder** — that is proof the bridge is using the project you intended.

### 3. Check the health endpoint

In another terminal you should get a JSON list of models back:

```bash
curl http://127.0.0.1:4015/v1/models
```

### 4. Add the custom endpoint in VS Code

1. Press <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>P</kbd>.
2. Search for **Chat: Add Model** and choose **Custom model / custom endpoint**.
3. When asked for an API key, enter anything — the bridge ignores it; only the URL matters.
4. Set the endpoint URL to `http://localhost:4015/v1/chat/completions`.
5. Paste the configuration from the next section and select **Big Pickle (Unlimited)** in the chat model picker.

## VS Code model configuration

```json
[
  {
    "name": "OpenCode Local",
    "vendor": "customendpoint",
    "apiKey": "${input:chat.lm.secret.YOUR_GENERATED_SECRET_ID}",
    "models": [
      {
        "id": "opencode/big-pickle",
        "name": "Big Pickle (Unlimited)",
        "url": "http://localhost:4015/v1/chat/completions",
        "toolCalling": true,
        "vision": true,
        "thinking": true,
        "maxInputTokens": 128000,
        "maxOutputTokens": 32000
      }
    ]
  }
]
```

> **Tip:** to expose another model, duplicate the object inside `models` and change its `id` and `name` to one of the IDs below.

## Other VS Code extensions (optional)

Both Cline and Kilo Code can talk to any OpenAI-compatible endpoint, so they can use the same running bridge — no changes to the script are needed. Start the bridge first and confirm the [health check](#3-check-the-health-endpoint) works.

### Cline

1. Install **Cline** from the VS Code Marketplace and open its panel in the Activity Bar.
2. Click the **⚙️ Settings** icon in the Cline panel.
3. Set **API Provider** to **OpenAI Compatible**.
4. Fill in these fields:

| Field    | Value                                                          |
| -------- | -------------------------------------------------------------- |
| Base URL | `http://127.0.0.1:4015/v1`                                   |
| API Key  | `opencode` (any non-empty value — the bridge ignores it)    |
| Model ID | `opencode/big-pickle` (or any other ID from the table below) |

5. Click **Verify** to confirm Cline can reach the bridge, then select the model in Cline's model dropdown.

> The Base URL ends in `/v1` — Cline appends `/chat/completions` itself. Do not include that suffix here.
>
> **Type the URL by hand.** Pasting from formatted text or chat can silently add an invisible character (for example a zero-width space). Cline then rejects it with `Invalid URL`. If that happens, clear the field completely and retype `http://127.0.0.1:4015/v1`, then click **Verify** again.

### Kilo Code

1. Install **Kilo Code** from the VS Code Marketplace and open its panel.
2. Click the **gear icon** to open Settings, then go to the **Providers** tab.
3. Scroll to the bottom and click **Custom provider**.
4. Fill in the dialog:

| Field        | Value                                                         |
| ------------ | ------------------------------------------------------------- |
| Provider ID  | `opencode-bridge`                                           |
| Display name | `OpenCode Local`                                            |
| Provider API | **OpenAI Compatible**                                   |
| Base URL     | `http://127.0.0.1:4015/v1`                                  |
| API key      | `opencode` (any value — the bridge ignores it)             |
| Models       | Click **Fetch models** and pick `opencode/big-pickle` |

5. Click **Submit**, then choose **OpenCode Local** and its model in Kilo's model picker.

> Kilo auto-detects models from the bridge's `/v1/models` endpoint. If the list is empty, check the bridge is running, then click **Fetch models** again. You can also add a model ID manually.

> **Tool calling is not available through this bridge.** Cline and Kilo Code normally use tools (read/write files, run commands); this bridge only flattens the conversation into a text prompt for `opencode run` and streams plain text back. Use it for chat and explanations in these extensions, leave any tool-use / computer-use toggles off, and let the OpenCode CLI do the editing via `--dir` as described in [Choosing the project directory](#choosing-the-project-directory). For Cline/Kilo's own agentic file editing, use their native providers instead.

## Available models

| Model ID                                 | Notes                        |
| ---------------------------------------- | ---------------------------- |
| `opencode/big-pickle`                  | Default in the sample config |
| `opencode/deepseek-v4.1-flash-free`    | Free                         |
| `opencode/glm-5.3-flash-free`          | Free                         |
| `opencode/mimo-v2.6-flash-free`        | Free                         |
| `opencode/beam-free`                   | Free                         |
| `opencode/flint-40b-free`              | Free                         |
| `opencode/nemotron-3.5-lightning-free` | Free                         |
| `opencode/nemotron-3.5-super-vl-free`  | Free, vision-capable         |
| `opencode/tidepool-alpha-free`         | Free                         |
| `opencode/seaglass-alpha-free`         | Free                         |

The bridge keeps the last **4** messages (about two exchanges), trims earlier messages to 3,500 characters each, streams tokens live with a 10-second keep-alive (lower it to 5s or 3s if VS Code drops long generations), and cuts a generation off after 15 minutes.

## Choosing the project directory

The bridge reads the folder from the `OPENCODE_PROJECT_DIR` environment variable and falls back to the folder it was launched from. That folder becomes OpenCode's working directory, so project files, `.opencode/skills/`, and `AGENTS.md` rules are picked up correctly.

**Recommended — use the launcher:**

```bash
~/start-opencode-bridge.sh portfolio          # short name under ~/Projects
~/start-opencode-bridge.sh /path/to/project   # or a full path
```

**Or set the variable directly:**

```bash
OPENCODE_PROJECT_DIR="/home/syed/Projects/portfolio" node ~/opencode-bridge.js
```

**Or launch from inside the project folder:**

```bash
cd /home/syed/Projects/portfolio
node ~/opencode-bridge.js
```

Startup always prints the active folder:

```text
Project directory: /home/syed/Projects/portfolio
```

> Point the bridge at **one project**, not at `~/Projects` itself. If you choose the parent folder, OpenCode treats every sub-project as one workspace and may read or edit files in all of them.
>
> Only one bridge can use port 4015 at a time. To switch projects, stop the current bridge with <kbd>Ctrl</kbd>+<kbd>C</kbd> and start it again for the new folder.

## Launcher script

`start-opencode-bridge.sh` sets `OPENCODE_PROJECT_DIR` for you, then runs the bridge.

### What it does

- Accepts a full path, a short project name, or defaults to the current folder.
- Looks up short names under `~/Projects` and `~/Projects/github repos`.
- Checks the folder exists and converts it to an absolute path.
- Refuses to start if a bridge is already on port 4015 (a clear error instead of a crash).
- Warns if you accidentally point it at your home folder.
- Prints the active project and endpoint on startup.

## Customising the bridge

See [bridge customisations.md](<bridge%20customisations.md>) for history size, generation timeout and keep-alive heartbeat changes, and [bridge commands.md](<bridge%20commands.md>) for the `bridge` terminal alias. After editing `~/opencode-bridge.js`, restart the bridge for changes to take effect.

```bash
node --check ~/opencode-bridge.js   # always validate before restarting
```

## Troubleshooting

| Symptom                                            | What to check                                                                                                                                          |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Copilot Chat can't reach the model                 | Is the bridge running? Try `curl http://127.0.0.1:4015/v1/models`.                                                                                   |
| Cline replies `Invalid URL` immediately          | Hidden character in the saved URL. Retype `http://127.0.0.1:4015/v1`, then **Verify** — see [how to inspect it](#checking-the-cline-base-url). |
| Cline/Kilo can't fetch the model list              | Check the bridge is running and the Base URL is `http://127.0.0.1:4015/v1` (no `/chat/completions` suffix).                                        |
| Cline/Kilo loops on tool requests or never edits   | Expected — the bridge does not support tool calls. Use chat mode and let OpenCode edit files via `OPENCODE_PROJECT_DIR` instead.                    |
| Port 4015 already in use                           | Run `ss -ltnp \| grep 4015` and stop the conflicting process.                                                                                         |
| Empty or delayed response                          | Watch the bridge terminal logs; long generations stream live and can take up to 15 minutes.                                                            |
| `Error: OpenCode CLI timed out after 15 minutes` | Split the task into smaller requests or pick a faster model.                                                                                           |
| OpenCode edits files in the wrong folder           | Restart with `~/start-opencode-bridge.sh /path/to/project` and confirm the `Project directory:` startup line.                                      |
| Changes to the script don't take effect            | Restart the bridge process.                                                                                                                            |

### Checking the Cline base URL

This prints the stored URL with quotes and escapes visible — a stray `\u200b` or trailing space is the `Invalid URL` cause:

```bash
python3 -c 'import json;print(repr(json.load(open("/home/syed/.cline/data/globalState.json"))["openAiBaseUrl"]))'
```

A clean value looks like `'http://127.0.0.1:4015/v1'`.

## Related notes

- [Bridge terminal command](<bridge%20commands.md>) — the `bridge` alias for starting the server quickly.
- [Bridge customisations](<bridge%20customisations.md>) — tune history size and generation timeout.
