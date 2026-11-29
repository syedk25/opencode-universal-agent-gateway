# OpenCode Universal Agent Gateway

A local gateway project for connecting AI-powered developer tools to an OpenCode runtime through compatible API protocols.

The long-term goal is to support multiple coding clients and agents through one locally controlled gateway, while keeping model-provider choices configurable and avoiding mandatory paid API spending.

> **Project status: early development.** The existing OpenCode Bridge V2.1 is working locally with VS Code Copilot Chat. The V2.1 source has not yet been audited and published in this repository. Additional client and protocol integrations are planned, not yet verified.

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

The workspace used during that verification was:

```text
/home/syed/Projects/github repos/omnivoice/portfolio
```

This is a machine-specific example, not a portable default. Configure your own workspace path when reproducing the setup.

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

| Client / integration | Status | Notes |
| --- | --- | --- |
| VS Code Copilot Chat | **Tested locally** | Configured with the OpenAI-compatible endpoint. Text interaction and project inspection were verified. |
| OpenCode agents | **Runtime capability** | OpenCode provides agent functionality; each gateway/client path still needs end-to-end testing. |
| Cline | Planned / unverified | Requires endpoint, tool-use and file-edit testing. |
| Roo Code | Planned / unverified | Requires endpoint, tool-use and file-edit testing. |
| Claude Code | Planned / unverified | Requires an Anthropic-compatible integration and a successful agent workflow test. |
| Anthropic Messages API | Planned | Requires a dedicated protocol adapter and tests. |

See [API compatibility](docs/API-COMPATIBILITY.md) and [Roadmap](docs/ROADMAP.md).

## Repository status

This repository currently contains the documentation baseline and project safety rules. The local V2.1 source code, service files and launcher scripts must be reviewed and sanitized before being added.

Cloning this repository alone does not install or run the gateway yet.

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

stat -c '%a %n' ~/.config/opencode-bridge/bridge.env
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

No license has been selected yet. Until a license is added, do not assume that this repository grants permission to reuse, modify or redistribute its contents.
