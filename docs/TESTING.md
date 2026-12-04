# Testing and Verification

## Current automated test suite

The repository includes automated tests using Node.js built-in test runner. No additional npm dependencies or paid API services are required.

Run all automated tests from the repository root:

    node --test test/*.test.js

### Current coverage

| Test file                     | Coverage                                                                                                                                                                          |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| test/bridge.test.js           | Health, authentication, models, routes, JSON validation, unsupported models, and request-size limits (11)                                                                         |
| test/launcher.test.js         | Missing configuration, missing credentials, unsupported keys, invalid syntax, valid startup configuration, `BRIDGE_API_KEY` <32-byte rejection, key not printed (8)               |
| test/completion.test.js       | Successful non-streaming chat completion, OpenAI-compatible response shape, model selection, prompt submission, conversation continuity (3)                                       |
| test/streaming.test.js        | Streaming SSE, `chat.completion.chunk`, delta forwarding, `finish_reason`, `[DONE]`, malformed upstream event tolerance, recovery when no live deltas (3)                         |
| test/reliability.test.js      | Upstream failure mapping to safe 502, in-band execution-failure notice, missing-assistant fallback, session reservation cleanup, concurrency isolation, gateway stays healthy (7) |
| test/security.test.js         | Malformed/missing `Authorization`, exact key comparison, `WWW-Authenticate`, no secret/stack leakage, `nosniff`, 404 vs 401, 413 before upstream, no ambient-env override (9)     |
| test/model-validation.test.js | `model` omitted/empty -> default; invalid `model` types -> 400; unknown names -> 400; allowlisted names with/without `opencode/` prefix; no secret/stack leakage (5)              |
| Test file | Coverage |
| --- | --- |
| test/bridge.test.js | Health, authentication, models, routes, JSON validation, unsupported models, and request-size limits (11) |
| test/launcher.test.js | Missing configuration, missing credentials, unsupported keys, invalid syntax, valid startup configuration, `BRIDGE_API_KEY` <32-byte rejection, key not printed (8) |
| test/completion.test.js | Successful non-streaming chat completion, OpenAI-compatible response shape, model selection, prompt submission, conversation continuity (3) |
| test/streaming.test.js | Streaming SSE, `chat.completion.chunk`, delta forwarding, `finish_reason`, `[DONE]`, malformed upstream event tolerance, recovery when no live deltas (3) |
| test/reliability.test.js | Upstream failure mapping to safe 502, in-band execution-failure notice, missing-assistant fallback, session reservation cleanup, concurrency isolation, gateway stays healthy (7) |
| test/security.test.js | Malformed/missing `Authorization`, exact key comparison, `WWW-Authenticate`, no secret/stack leakage, `nosniff`, 404 vs 401, 413 before upstream, no ambient-env override (9) |
| test/model-validation.test.js | `model` omitted/empty -> default; invalid `model` types -> 400; unknown names -> 400; allowlisted names with/without `opencode/` prefix; no secret/stack leakage (5) |

A shared local mock OpenCode server (`test/helpers/mock-opencode.js`) implements only the endpoints `src/bridge.js` actually calls (`GET /api/info`, `GET /api/location`, `GET /api/event`, `GET /api/session/active`, `POST /api/session`, `GET /api/session/:id`, `POST /api/session/:id/model`, `POST /api/session/:id/prompt`, `GET /api/session/:id/message`, and the `POST /api/experimental/session/:id/wait` backstop); it is built from reading the source, not a verified real `opencode serve` contract.

Gateway tests use a local mock OpenCode server, dummy credentials, a temporary home directory, sanitized environment, and dynamic loopback ports. Launcher tests use temporary configuration files and dummy credentials. Ambient gateway environment variables from the host are not inherited, and temporary directories and files created by the tests are removed afterwards; processes are shut down; no test temporary directories remain. Tests are also verified to pass in a sanitized `env -i` environment.

The original 17 tests are retained unchanged. These tests do **not** establish real OpenCode server or VS Code client compatibility, do not test real upstream credentials, and do not verify protocol surface beyond what is listed.

Latest local verification: **46 tests passed, 0 failed** (17 original + 29 added), run in both a normal and a sanitized environment.

## Real OpenCode integration verification (manual, not in the automated suite)

Separately, against an **isolated real `opencode serve` (OpenCode v2.4.2)** — temporary `HOME`/`XDG_CONFIG_HOME`/`XDG_DATA_HOME`/`XDG_CACHE_HOME`/`XDG_STATE_HOME`/`OPENCODE_CONFIG_DIR`, temporary `opencode.json`, temporary workspace, separate dynamically-allocated loopback ports, dummy `OPENCODE_SERVER_PASSWORD`, `OPENCODE_DISABLE_MODELS_FETCH=1`, `OPENCODE_DISABLE_AUTOUPDATE=1`, no paid services, source projects and their ports untouched, all started processes stopped and temporary directories removed — the gateway (own `BRIDGE_PORT`, dummy `BRIDGE_API_KEY`, `OPENCODE_PASSWORD` matching server, `OPENCODE_API_URL`→isolated server, temp `HOME`) was verified end-to-end. The standard `node --test test/*.test.js` suite does **not** require an installed OpenCode binary and remains fully local/mocked. Details and actual event names: docs/API-COMPATIBILITY.md. Real-client (VS Code Copilot Chat **1.148.0** + `copilot-chat` **0.76.0** Custom Endpoint, Chat mode, mock upstream) first-message verified manually in a separate temporary profile + temp env; **not real-VS-Code streaming/multi-turn**, no tool/vision/Agent; no zero-cost/billing verification, no production-readiness claim.
Separately, against an **isolated real `opencode serve` (OpenCode v2.4.2)** — temporary `HOME`/`XDG_CONFIG_HOME`/`XDG_DATA_HOME`/`XDG_CACHE_HOME`/`XDG_STATE_HOME`/`OPENCODE_CONFIG_DIR`, temporary `opencode.json`, temporary workspace, separate dynamically-allocated loopback ports, dummy `OPENCODE_SERVER_PASSWORD`, `OPENCODE_DISABLE_MODELS_FETCH=1`, `OPENCODE_DISABLE_AUTOUPDATE=1`, no paid services, original `~/Projects/OpenCode-Bridge` and ports 4097/4016 untouched, all started processes stopped and temporary directories removed — the gateway (own `BRIDGE_PORT`, dummy `BRIDGE_API_KEY`, `OPENCODE_PASSWORD` matching server, `OPENCODE_API_URL`→isolated server, temp `HOME`) was verified end-to-end. The standard `node --test test/*.test.js` suite does **not** require an installed OpenCode binary and remains fully local/mocked. Details and actual event names: docs/API-COMPATIBILITY.md. Real-client (VS Code Copilot Chat **1.148.0** + `copilot-chat` **0.76.0** Custom Endpoint, Chat mode, mock upstream) first-message verified manually in a separate temporary profile + temp env; **not real-VS-Code streaming/multi-turn**, no tool/vision/Agent; no zero-cost/billing verification, no production-readiness claim.

## Existing manual verification

The current local Bridge V2.1 setup passed these checks:

| Check                   | Evidence                                     | Result |
| ----------------------- | -------------------------------------------- | ------ |
| OpenCode service        | `ocbridge status` showed active              | Pass   |
| Bridge service          | `ocbridge status` showed active              | Pass   |
| OpenCode listener       | `127.0.0.1:4097`                             | Pass   |
| Bridge listener         | `127.0.0.1:4016`                             | Pass   |
| Health route            | `GET /health` returned `status: ok`          | Pass   |
| Environment permissions | `stat` returned mode `600`                   | Pass   |
| VS Code chat            | Text request worked                          | Pass   |
| Project inspection      | Client analyzed project without file changes | Pass   |
| Check | Evidence | Result |
| --- | --- | --- |
| OpenCode service | `ocbridge status` showed active | Pass |
| Bridge service | `ocbridge status` showed active | Pass |
| OpenCode listener | `127.0.0.1:4097` | Pass |
| Bridge listener | `127.0.0.1:4016` | Pass |
| Health route | `GET /health` returned `status: ok` | Pass |
| Environment permissions | `stat` returned mode `600` | Pass |
| VS Code chat | Text request worked | Pass |
| Project inspection | Client analyzed project without file changes | Pass |

These are manual checks of the local deployment, not an automated test suite.

## Repeat the health checks

```bash
ocbridge status

ss -ltnp | grep ':4097'
ss -ltnp | grep ':4016'

curl -fsS http://127.0.0.1:4016/health | python3 -m json.tool

stat -c '%a %n' config/bridge.env
stat -c '%a %n' ~/Projects/OpenCode-Bridge/config/bridge.env
```

Do not publish output that reveals secrets or sensitive workspace details.

## Release-copy checks already performed

The current release copy has also passed these manual checks:

- `node --check src/bridge.js` completed successfully.
- `bash -n bin/start-bridge.sh` completed successfully.
- Launcher rejected missing configuration, missing password, missing API key, and unsupported configuration keys.
- Launcher rejected an API key shorter than 32 bytes.
- A valid-length test key allowed startup to proceed; the deliberately invalid upstream test password produced the expected authentication failure.

These checks do not replace end-to-end testing with the published release and supported clients.

## Required automated test layers

### Unit tests

- Environment parsing and validation.
- Request validation.
- Protocol field conversion.
- Error mapping.
- Model allowlist enforcement.
- Log redaction.
- Timeout and cancellation handling.

### Contract tests

- Valid and invalid OpenAI-compatible requests.
- Anthropic Messages requests once adapter exists.
- Non-streaming response shape.
- Streaming event sequence.
- Tool-call and tool-result round trip.
- Usage and error response mapping.

### Integration tests

- Gateway can reach the configured OpenCode server.
- Conversation/session continuity.
- Model selection and fallback behavior.
- Upstream unavailable and authentication failure.
- Client disconnect and server shutdown.

### End-to-end agent tests

Use a throwaway workspace with a small sample project. For each client, verify:

1. Explain project structure without changing files.
2. Read a known source file.
3. Propose a change and request approval if required.
4. Create or edit one test file.
5. Verify the resulting diff.
6. Run a harmless test command.
7. Cancel a long-running request.
8. Confirm no files outside the test workspace changed.

## Test evidence

For every client, record:

- Client and version.
- Gateway version/commit.
- OpenCode version.
- Operating system and runtime versions.
- Protocol adapter used.
- Test cases passed and failed.
- Known limitations.

Never include authentication secrets, private source files or full sensitive prompts in the evidence.
