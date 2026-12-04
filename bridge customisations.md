# Bridge customisations

The bridge has a few settings at the top of `~/opencode-bridge.js` that you can tune. This guide covers the two most common changes: **conversation history** and **generation timeout**.

> Always back up the script and validate it after editing:
>
> ```bash
> cp ~/opencode-bridge.js ~/opencode-bridge.js.bak
> # make your change, then:
> node --check ~/opencode-bridge.js
> ```
>
> Restart the bridge after any change — the running process does not pick up edits automatically.

## Current defaults

| Constant            | Default  | Value in the script | Meaning                                                       |
| ------------------- | -------- | ------------------- | ------------------------------------------------------------- |
| `MAX_HISTORY_TURNS` | `4`      | `4`                 | Number of recent messages sent to OpenCode (≈ two exchanges)  |
| `TIMEOUT_MS`        | `900000` | 15 minutes          | Maximum time allowed for a single generation before it is cut |
| `HEARTBEAT_MS`      | `10000`  | 10 seconds          | SSE keep-alive comment sent while a generation is streaming   |
| (trim length)       | `3500`   | characters          | Older messages are shortened to this many characters each     |

> Despite the name, `MAX_HISTORY_TURNS` counts **messages**, not user/assistant pairs — `4` means roughly the last two back-and-forth exchanges.
>
> The timeout messages in the logs, the startup banner and the timeout error are all derived from `TIMEOUT_MS`, so they stay correct when you change it.
>
> The older notes suggested reducing `MAX_HISTORY_TURNS` from `8` to `4`; the script already ships with `4`. The commands below show how to change it to whatever you want.

## Change conversation history

The number of recent messages sent to OpenCode is controlled by `MAX_HISTORY_TURNS`.

**Current value:**

```js
const MAX_HISTORY_TURNS = 4;
```

For example, to increase it to **8** messages:

```bash
sed -i 's/const MAX_HISTORY_TURNS = 4;/const MAX_HISTORY_TURNS = 8;/' ~/opencode-bridge.js
```

**Why change it?**

- **More messages** → the model gets more context from earlier in the conversation, at the cost of a larger prompt.
- **Fewer messages** → smaller, faster prompts, but the model forgets earlier messages sooner.

> Older messages are always trimmed to **3,500 characters each** before being sent (`m.text.slice(0, 3500)` in the script), so increasing the message count does not send unlimited text.

## Change the generation timeout

The timeout is set in milliseconds. The default is `900000` (15 minutes).

**Current value:**

```js
const TIMEOUT_MS = 900000; // 15 minutes
```

To go back to a 4-minute cap, or push it to 30 minutes:

```bash
# 4 minutes
sed -i 's/const TIMEOUT_MS = 900000;/const TIMEOUT_MS = 240000;/' ~/opencode-bridge.js

# 30 minutes
sed -i 's/const TIMEOUT_MS = 900000;/const TIMEOUT_MS = 1800000;/' ~/opencode-bridge.js
```

Run only one of those. The trailing `// 15 minutes` comment is only for humans — update it in place so the line stays readable, or leave it; the code uses the number, not the comment.

## Change the SSE heartbeat (fix VS Code dropping long generations)

While a generation is streaming, the bridge sends an SSE comment (`: keep-alive`) every **10 seconds** so VS Code keeps the connection open. If your editor still drops long responses, lower the interval to **5 seconds** or **3 seconds**.

**Current value:**

```js
const HEARTBEAT_MS = 10000; // SSE keep-alive interval; lower it if VS Code drops long generations
```

To go to a 5-second or 3-second heartbeat:

```bash
# 5 seconds
sed -i 's/const HEARTBEAT_MS = 10000;/const HEARTBEAT_MS = 5000;/' ~/opencode-bridge.js

# 3 seconds
sed -i 's/const HEARTBEAT_MS = 10000;/const HEARTBEAT_MS = 3000;/' ~/opencode-bridge.js
```

Run only one of those. Like `TIMEOUT_MS`, the number is what matters — the trailing comment is cosmetic.

**Why change it?**

- **Shorter interval (3–5s)** → more traffic, but the connection is refreshed often enough that idle periods during a long tool call or agent task no longer look dead to VS Code.
- **Longer interval (10s+)** → less overhead, but a slow start or long silence between tokens is more likely to be dropped.

> This only keeps the HTTP connection alive; it does not speed up generation. The 15-minute `TIMEOUT_MS` cap still applies.

After restarting, the startup banner echoes the value in effect — e.g. `+ 10s heartbeat`, or `+ 3s heartbeat` after the change — so you can confirm it without grepping.

## Verify your changes

Check that the constants now hold the values you expect:

```bash
grep -n 'MAX_HISTORY_TURNS\|TIMEOUT_MS\|HEARTBEAT_MS' ~/opencode-bridge.js
```

Expected output (the values as shipped):

```text
5:const MAX_HISTORY_TURNS = 4; // last 4 messages are sent as context; raise for longer memory
6:const TIMEOUT_MS = 900000; // 15 minutes per generation; raise for very long agent tasks
9:const HEARTBEAT_MS = 10000; // SSE keep-alive interval; lower it if VS Code drops long generations
```

> Like the timeout, the trailing comment is cosmetic. `sed` only rewrites the part it matches, so the comment can go stale — edit it by hand if that bothers you.

Validate the syntax before restarting:

```bash
node --check ~/opencode-bridge.js
```

## Apply the changes

Stop the running bridge with <kbd>Ctrl</kbd>+<kbd>C</kbd>, then start it again so the new values take effect. Use whichever start method you normally use — they are the same launcher:

```bash
bridge portfolio                              # alias from bridge commands.md
~/start-opencode-bridge.sh /path/to/project   # or call the script directly
```

## Quick reference

| Goal                      | Command                                                                                      |
| ------------------------- | -------------------------------------------------------------------------------------------- |
| Set history to 8 messages | `sed -i 's/const MAX_HISTORY_TURNS = 4;/const MAX_HISTORY_TURNS = 8;/' ~/opencode-bridge.js` |
| Set timeout to 30 min     | `sed -i 's/const TIMEOUT_MS = 900000;/const TIMEOUT_MS = 1800000;/' ~/opencode-bridge.js`    |
| Set heartbeat to 5s       | `sed -i 's/const HEARTBEAT_MS = 10000;/const HEARTBEAT_MS = 5000;/' ~/opencode-bridge.js`    |
| Set heartbeat to 3s       | `sed -i 's/const HEARTBEAT_MS = 10000;/const HEARTBEAT_MS = 3000;/' ~/opencode-bridge.js`    |
| Inspect the values        | `grep -n 'MAX_HISTORY_TURNS\|TIMEOUT_MS\|HEARTBEAT_MS' ~/opencode-bridge.js`                 |
| Validate the script       | `node --check ~/opencode-bridge.js`                                                          |

## Related

- [README — customising the bridge](README.md#customising-the-bridge)
- [Bridge terminal command](bridge%20commands.md)
