# opencode_bridge

A merged local gateway project for connecting AI-powered developer tools to an OpenCode runtime through compatible API protocols.

This project combines the current OpenCode Universal Agent Gateway implementation with the unique historical bridge snapshots from OpenCode-Bridge, while keeping both source projects unchanged.
# OpenCode Universal Agent Gateway

A local gateway project for connecting AI-powered developer tools to an OpenCode runtime through compatible API protocols.

The long-term goal is to support multiple coding clients and agents through one locally controlled gateway, while keeping model-provider choices configurable and avoiding mandatory paid API spending.

> **Project status: early development.** The gateway source, startup launcher, and example configuration are now included in this repository. The implementation has undergone an initial review. It remains an early development release; additional client and protocol integrations are planned and not yet verified.

## Why this project?

AI coding tools do not all speak the same API protocol. Some clients use OpenAI-compatible Chat Completions, while others expect Anthropic's Messages API or a client-specific integration.

This project aims to provide an integration layer between:

- Coding clients such as VS Code Copilot Chat, Cline, Roo Code and Claude Code.
- A local gateway exposing the API protocol each client expects.
- OpenCode as the agent/runtime layer.
- Model providers configured through OpenCode.

**Protocol compatibility is not the same as full agent compatibility.** Tool calls, streaming, images, context handling, approvals, cancellation and file edits must be tested separately for every client.

## Current verified baseline

The existing local setup has been verified with these values:

| Component                                      | Current configuration                       |
| ---------------------------------------------- | ------------------------------------------- |
| OpenCode server                                | `http://127.0.0.1:4097`                     |
| Bridge V2.1                                    | `http://127.0.0.1:4016`                     |
| Chat Completions endpoint                      | `http://127.0.0.1:4016/v1/chat/completions` |
| Health endpoint                                | `http://127.0.0.1:4016/health`              |
| OpenCode service                               | `opencode-server.service`                   |
| Bridge service                                 | `opencode-bridge.service`                   |
| Service manager                                | User-level systemd                          |
| Tested client                                  | VS Code Copilot Chat                        |
| Reported default model ID                      | `opencode/seaglass-alpha-free`              |
| Model allowlist count reported by health check | 11                                          |
| Component | Current configuration |
| --- | --- |
| OpenCode server | `http://127.0.0.1:4097` |
| Bridge V2.1 | `http://127.0.0.1:4016` |
| Chat Completions endpoint | `http://127.0.0.1:4016/v1/chat/completions` |
| Health endpoint | `http://127.0.0.1:4016/health` |
| OpenCode service | `opencode-server.service` |
| Bridge service | `opencode-bridge.service` |
| Service manager | User-level systemd |
| Tested client | VS Code Copilot Chat |
| Reported default model ID | `opencode/seaglass-alpha-free` |
| Model allowlist count reported by health check | 11 |

The health endpoint returned `status: ok`; both services were listening on loopback addresses during verification. VS Code project inspection through the bridge also worked.

The original workspace path is machine-specific and is intentionally not published as a default.

## Architecture at a glance

```mermaid
flowchart TD
    A[AI coding client] --> B[Local API gateway]
    B --> C[Protocol adapter]
    C --> D[OpenCode server]
    D --> E[OpenCode agent and tools]
    E --> F[Configured model provider]
    E --> G[Workspace]
    F --> D
    D --> C
    C --> B
    B --> A
```

The current V2.1 baseline exposes an OpenAI-compatible Chat Completions route. An Anthropic Messages adapter is a planned addition, not a feature claimed by the current implementation.

See [Architecture](docs/ARCHITECTURE.md).

## Compatibility status

| Client / integration   | Status                            | Notes                                                                                                                                                                                                                  |
| ---------------------- | --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| VS Code Copilot Chat   | **Partial / historically tested** | OpenAI-compatible endpoint; basic text + project inspection was verified on the original installation before this merged copy; not re-verified for this project's latest code; not full agent/tool/approval guarantee. |
| OpenCode agents        | **Runtime capability**            | OpenCode provides agent functionality; each gateway/client path still needs end-to-end testing.                                                                                                                        |
| Cline                  | Planned / unverified              | Requires endpoint, tool-use and file-edit testing.                                                                                                                                                                     |
| Roo Code               | Planned / unverified              | Requires endpoint, tool-use and file-edit testing.                                                                                                                                                                     |
| Claude Code            | Planned / unverified              | Requires an Anthropic-compatible integration and a successful agent workflow test.                                                                                                                                     |
| Anthropic Messages API | Planned                           | Requires a dedicated protocol adapter and tests.                                                                                                                                                                       |

See [API compatibility](docs/API-COMPATIBILITY.md) and [Roadmap](docs/ROADMAP.md).

**Compatibility is not one claim.** Distinguish: _Implemented_; _Unit-tested_; _Mock-integration-tested_ (local mock, `node --test`, 46 tests); _Real-OpenCode-integration-tested_ (manual, isolated real `opencode serve` v2.4.2); _Real-client-tested_ (manual, real VS Code Copilot Chat **1.148.0** + `copilot-chat` **0.76.0** Custom Endpoint, Chat mode, `customendpoint`/`chat-completions`, `${input:opencodeGatewayTestKey}`, `opencode/seaglass-alpha-free`, dummy key, mock upstream; **first-message only; NOT real-VS-Code streaming/multi-turn; no tool/vision/Agent**); _Release-ready_; _Production-ready_. This project does **not** claim full OpenAI parity, complete VS Code compatibility, release-readiness, or production-readiness. See docs/API-COMPATIBILITY.md.

## Repository status

`opencode_bridge` is the new merged project. It contains the canonical gateway source, service manager, portable systemd templates, OpenCode server launcher, tests, documentation, and unique historical bridge snapshots under `archive/legacy-bridge/`.

The two source projects remain unchanged. Live credentials and runtime/session state were intentionally not copied; create a private `config/bridge.env` from the example before running the services. The historical `OpenCode-Bridge` scripts were not selected as the active implementation because `src/bridge.js` is the current authenticated gateway.

This is an early implementation release, not a complete automated installer. Cloning or copying the project does not install OpenCode or start the gateway; run `bin/install-units.sh` once and then use `ocbridge`.

## Running the local stack

```bash
# One-time: render and reload the user systemd units
bin/install-units.sh

# Daily management
ocbridge          # start OpenCode + gateway, follow logs
ocbridge status   # service state + /health JSON
ocbridge stop     # stop both
ocbridge test     # run the automated test suite
```

The gateway requires `BRIDGE_API_KEY` (at least 32 bytes) in `config/bridge.env`; `/health` stays public, while `/v1/models` and `/v1/chat/completions` require `Authorization: Bearer <key>`. Full setup, ports and troubleshooting are in [Operations](docs/OPERATIONS.md).
| Client / integration | Status | Notes |
| --- | --- | --- |
| VS Code Copilot Chat | **Partial / historically tested** | OpenAI-compatible endpoint; basic text + project inspection verified on the **separate original `~/Projects/OpenCode-Bridge`** installation, not re-verified for this repository's latest code; not full agent/tool/approval guarantee. |
| OpenCode agents | **Runtime capability** | OpenCode provides agent functionality; each gateway/client path still needs end-to-end testing. |
| Cline | Planned / unverified | Requires endpoint, tool-use and file-edit testing. |
| Roo Code | Planned / unverified | Requires endpoint, tool-use and file-edit testing. |
| Claude Code | Planned / unverified | Requires an Anthropic-compatible integration and a successful agent workflow test. |
| Anthropic Messages API | Planned | Requires a dedicated protocol adapter and tests. |

See [API compatibility](docs/API-COMPATIBILITY.md) and [Roadmap](docs/ROADMAP.md).

**Compatibility is not one claim.** Distinguish: *Implemented*; *Unit-tested*; *Mock-integration-tested* (local mock, `node --test`, 46 tests); *Real-OpenCode-integration-tested* (manual, isolated real `opencode serve` v2.4.2); *Real-client-tested* (manual, real VS Code Copilot Chat **1.148.0** + `copilot-chat` **0.76.0** Custom Endpoint, Chat mode, `customendpoint`/`chat-completions`, `${input:opencodeGatewayTestKey}`, `opencode/seaglass-alpha-free`, dummy key, mock upstream; **first-message only; NOT real-VS-Code streaming/multi-turn; no tool/vision/Agent**); *Release-ready*; *Production-ready*. This project does **not** claim full OpenAI parity, complete VS Code compatibility, release-readiness, or production-readiness. The original `~/Projects/OpenCode-Bridge` working installation is separate and unmodified. See docs/API-COMPATIBILITY.md.

## Repository status

This repository contains the gateway source, startup launcher, example configuration, and project documentation. It is an early implementation release, not a complete automated installer. Cloning alone does not install OpenCode or start the gateway.

## Design goals

1. **Local-first:** Bind gateway and runtime services to loopback by default.
2. **Protocol-aware:** Implement explicit adapters; OpenAI and Anthropic APIs are not interchangeable.
3. **Agent-aware:** Test tool execution, approvals and file editing, not only basic text replies.
4. **Provider-flexible:** Let OpenCode manage configured models and providers.
5. **Cost-conscious:** Do not require a paid API. Free providers may impose limits or change availability.
6. **Safe by default:** Never commit passwords, API keys, session data, personal workspace files or sensitive logs.
7. **Reproducible:** Document installation, configuration, health checks, tests and recovery.

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Operations](docs/OPERATIONS.md)
- [Installation](docs/INSTALLATION.md)
- [Configuration](docs/CONFIGURATION.md)
- [API and client compatibility](docs/API-COMPATIBILITY.md)
- [Security](docs/SECURITY.md)
- [Testing](docs/TESTING.md)
- [Roadmap](docs/ROADMAP.md)
- [Troubleshooting](docs/TROUBLESHOOTING.md)
- [Changelog](CHANGELOG.md)

## Local verification commands

These commands were used to verify the current local baseline:

```bash
ocbridge status

ss -ltnp | grep ':4097'
ss -ltnp | grep ':4016'

curl -fsS http://127.0.0.1:4016/health | python3 -m json.tool

stat -c '%a %n' config/bridge.env
stat -c '%a %n' ~/Projects/OpenCode-Bridge/config/bridge.env
```

Expected observations for the current setup:

- Both user services are active.
- Ports 4097 and 4016 listen on `127.0.0.1`.
- The health endpoint reports `status: ok`.
- The environment file permission is `600`.

Never print or share the contents of `bridge.env`.

## Contributing

Before adding a client integration:

1. Identify the API protocol and authentication behavior the client expects.
2. Document request fields, response shape, streaming and error behavior.
3. Add protocol-level tests.
4. Test tool calls and tool results independently.
5. Verify file edits and approval behavior in a disposable workspace.
6. Mark an integration as tested only after the full workflow succeeds.

See [Roadmap](docs/ROADMAP.md).

## License

MIT License. See [LICENSE](LICENSE). Copyright (c) 2026 K. Syed.
