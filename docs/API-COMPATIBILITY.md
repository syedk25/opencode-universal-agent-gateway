# API and Client Compatibility

## Important distinction

A coding client, an agent runtime, an API protocol and a model are different things:

- **Client:** The application the developer interacts with, such as VS Code or Claude Code.
- **Agent/runtime:** The component that plans work, invokes tools and manages execution.
- **Protocol:** The API contract used between components.
- **Model:** The language or multimodal model generating responses.

Connecting a client to an endpoint does not automatically prove that its complete agent features work.

## Existing endpoint

The current Bridge V2.1 exposes an OpenAI-compatible Chat Completions route:

```text
POST http://127.0.0.1:4016/v1/chat/completions
```

The current setup has been tested with VS Code Copilot Chat. The project inspection workflow was verified. The exact supported subset of OpenAI request fields, streaming behavior and tool-call semantics still needs to be documented from source and tests.

## Anthropic Messages API

The Anthropic Messages API is a different protocol from OpenAI Chat Completions. A compatible implementation needs its own request parsing, response formatting, streaming events, tool-use mapping, error handling and usage mapping.

An Anthropic-compatible adapter is planned. It is not part of the currently verified V2.1 baseline.

## Client status matrix

| Client                  | Protocol path being investigated                                    | Status                                                                                                                                                                                        |
| ----------------------- | ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| VS Code Copilot Chat    | OpenAI-compatible Chat Completions                                  | Historically tested locally on the original installation (chat + project inspection); not re-verified against this merged copy's latest code; no full agent/tool/approval/file-edit guarantee |
| Cline                   | Client-configured compatible API                                    | Planned; full agent tests required                                                                                                                                                            |
| Roo Code                | Client-configured compatible API                                    | Planned; full agent tests required                                                                                                                                                            |
| Claude Code             | Anthropic-compatible API or supported custom endpoint configuration | Planned; must validate against the current Claude Code documentation                                                                                                                          |
| OpenCode clients/agents | OpenCode runtime interfaces                                         | Runtime is present; individual workflows need explicit tests                                                                                                                                  |
| Client | Protocol path being investigated | Status |
| --- | --- | --- |
| VS Code Copilot Chat | OpenAI-compatible Chat Completions | Historically tested locally on the separate original `~/Projects/OpenCode-Bridge` installation (chat + project inspection); not re-verified against this repository's latest code; no full agent/tool/approval/file-edit guarantee |
| Cline | Client-configured compatible API | Planned; full agent tests required |
| Roo Code | Client-configured compatible API | Planned; full agent tests required |
| Claude Code | Anthropic-compatible API or supported custom endpoint configuration | Planned; must validate against the current Claude Code documentation |
| OpenCode clients/agents | OpenCode runtime interfaces | Runtime is present; individual workflows need explicit tests |

## What counts as a successful integration?

Every client integration should be tested for:

1. Authentication and model selection.
2. Basic text request and response.
3. Multi-turn context.
4. Streaming response.
5. Tool/function declarations.
6. Tool invocation and tool-result round trip.
7. File reading and file editing in a disposable workspace.
8. Terminal command execution and approval behavior.
9. Cancellation and client disconnect.
10. Timeout and upstream error handling.
11. Images or other multimodal inputs when claimed.
12. Context length and usage reporting.

A client must not be marked fully supported based on a single text prompt.

## Compatibility policy

Use the labels **Tested**, **Partial**, **Experimental**, **Planned** and **Unsupported** in README and release notes. Link each Tested claim to its test evidence and environment.

## Evidence levels

Do not conflate these levels:

- **Implemented:** the code path exists.
- **Unit-tested:** covered by automated tests using local mocks (`test/*.test.js`, 46 tests).
- **Mock-integration-tested:** tested against the local mock OpenCode server in `test/helpers/mock-opencode.js`, which is built from reading `src/bridge.js`, not a verified real-OpenCode contract.
- **Real-OpenCode-integration-tested:** manually verified against an isolated real `opencode serve` (OpenCode v2.4.2, temporary HOME/config/data/cache/state + temporary workspace, separate loopback port, dummy `OPENCODE_SERVER_PASSWORD`, no paid services, source projects untouched). Verified: `GET /api/info`, `/api/location`, `/api/event`, `POST /api/session`, `POST /api/session/:id/model`, `POST /api/session/:id/prompt`, `GET /api/session/active`, `GET /api/session/:id/message`, real SSE `server.connected`, `session.execution.started`, `session.execution.succeeded`, `session.execution.failed`, `session.text.delta`, `session.text.started`, `session.text.ended`, `session.step.*`, `session.inbox.*`, `provider.invalid-request`, non-streaming + streaming `POST /v1/chat/completions`, multi-turn, concurrent separate conversations. **This manual check is not part of the automated suite and does not by itself prove zero-cost, full protocol compatibility, or production readiness.**
- **Real-client-tested:** **Yes, for a real VS Code Copilot Chat Custom Endpoint Chat-mode request.** Manually verified in a separate temporary VS Code profile (VS Code **1.148.0** + built-in `copilot-chat` **0.76.0**, `customendpoint` + `chat-completions`, `${input:opencodeGatewayTestKey}`, dummy key, model `opencode/seaglass-alpha-free`, full `/v1/chat/completions`, `toolCalling:false`, `vision:false`) against the new gateway + **local mock OpenCode** on isolated loopback; the user received the deterministic mock reply; user-confirmed. **Real VS Code streaming and multi-turn/new-conversation continuity were NOT independently verified** (mock returns identical text; not inferred; gateway-level streaming + multi-turn verified separately); no tool calling / vision / Agent mode; mock upstream (not real OpenCode provider); the source projects remained separate and unmodified. Historical client testing on the original installation is separate.
- **Real-OpenCode-integration-tested:** manually verified against an isolated real `opencode serve` (OpenCode v2.4.2, temporary HOME/config/data/cache/state + temporary workspace, separate loopback port, dummy `OPENCODE_SERVER_PASSWORD`, no paid services, original `~/Projects/OpenCode-Bridge` untouched). Verified: `GET /api/info`, `/api/location`, `/api/event`, `POST /api/session`, `POST /api/session/:id/model`, `POST /api/session/:id/prompt`, `GET /api/session/active`, `GET /api/session/:id/message`, real SSE `server.connected`, `session.execution.started`, `session.execution.succeeded`, `session.execution.failed`, `session.text.delta`, `session.text.started`, `session.text.ended`, `session.step.*`, `session.inbox.*`, `provider.invalid-request`, non-streaming + streaming `POST /v1/chat/completions`, multi-turn, concurrent separate conversations. **This manual check is not part of the automated suite and does not by itself prove zero-cost, full protocol compatibility, or production readiness.**
- **Real-client-tested:** **Yes, for a real VS Code Copilot Chat Custom Endpoint Chat-mode request.** Manually verified in a separate temporary VS Code profile (VS Code **1.148.0** + built-in `copilot-chat` **0.76.0**, `customendpoint` + `chat-completions`, `${input:opencodeGatewayTestKey}`, dummy key, model `opencode/seaglass-alpha-free`, full `/v1/chat/completions`, `toolCalling:false`, `vision:false`) against the new gateway + **local mock OpenCode** on isolated loopback; the user received the deterministic mock reply; user-confirmed. **Real VS Code streaming and multi-turn/new-conversation continuity were NOT independently verified** (mock returns identical text; not inferred; gateway-level streaming + multi-turn verified separately); no tool calling / vision / Agent mode; mock upstream (not real OpenCode provider); original `~/Projects/OpenCode-Bridge` separate + unmodified. Historical VS Code testing on `~/Projects/OpenCode-Bridge` is separate.
- **Release-ready / production-ready:** not claimed.

### Real OpenCode notes (OpenCode v2.4.2, verified)

- `opencode serve` (`opencode v2.4.2`) requires authentication; `OPENCODE_SERVER_PASSWORD` sets a dummy server password; HTTP Basic `opencode:<password>` is accepted; no-auth returns 401. Gateway `OPENCODE_USERNAME` defaults to `opencode`.
- `GET /api/session/active` returns `{ "data": {} }`; `unwrapData` unwraps it.
- `POST /api/session` returns `{ "data": { ...session, id } }`; `POST /api/session/:id/model` returns HTTP 204; `POST /api/session/:id/prompt` returns `{ "data": { id, sessionID, type: "user", payload, delivery } }`; `GET /api/session/:id/message` returns a bare array (assistant `content`, `model`, `error`, `time`, `finish`).
- Real SSE events observed (see above); `session.execution.failed` carries `data.error` (e.g. `provider.invalid-request`, "Model is unavailable").
- **ProviderID:** the gateway forwards `providerID: "opencode"`. On a real `opencode serve`, provider `opencode` maps to OpenCode's built-in `@opencode/ai/providers/opencode`; a custom `@ai-sdk/openai-compatible` provider under a different id is not selectable by the current gateway. A local mock provider wired under `providerID "opencode"` was not established in this environment; in the verified run the built-in `opencode/seaglass-alpha-free` produced output. Zero-cost was not independently re-verified against billing; `opencode models` lists free models, but free availability/quotas can change.
- The gateway's `OPENCODE_PASSWORD` value must match the real server's password (`OPENCODE_SERVER_PASSWORD`); these are different environment names on different processes.


## External protocol references

- OpenAI API reference: https://platform.openai.com/docs/api-reference/chat
- Anthropic API reference: https://docs.anthropic.com/en/api/messages
- Claude Code documentation: https://docs.anthropic.com/en/docs/claude-code/overview
- Cline documentation: https://docs.cline.bot/
- Roo Code documentation: https://docs.roocode.com/
- OpenCode documentation: https://opencode.ai/docs/
