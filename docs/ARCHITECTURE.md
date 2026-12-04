# Architecture

## Scope

The project is intended to sit between one or more developer clients and an OpenCode server. It should translate client-specific API protocols into a stable internal representation and then invoke OpenCode through its supported server interface.

The current V2.1 implementation is already running locally. This document describes the target architecture; implementation details must be confirmed against the source before being treated as exact.

## Target logical architecture

```mermaid
flowchart LR
    subgraph Clients
      A[VS Code Copilot Chat]
      B[Cline]
      C[Roo Code]
      D[Claude Code]
    end

    subgraph Gateway
      E[Local listener]
      F[OpenAI-compatible adapter]
      G[Anthropic Messages adapter]
      H[Validation and routing]
    end

    subgraph Runtime
      I[OpenCode server]
      J[OpenCode agents and tools]
      K[Configured model provider]
      L[Project workspace]
    end

    A --> E
    B --> E
    C --> E
    D --> E
    E --> F
    E --> G
    F --> H
    G --> H
    H --> I
    I --> J
    J <--> K
    J <--> L
```

The diagram is a target design, not a statement that every client and adapter is implemented today.

## Current local topology

The verified local deployment has two processes:

1. OpenCode server listening at `127.0.0.1:4097`.
2. Bridge V2.1 listening at `127.0.0.1:4016`.

The bridge health route is `GET /health`. The configured OpenAI-compatible chat route is `POST /v1/chat/completions`.

The OpenCode server and bridge are managed by user-level systemd units named:

- `opencode-server.service`
- `opencode-bridge.service`

The current local management helper is `ocbridge`.

## Request lifecycle — target behavior

1. A coding client sends a request to the local gateway.
2. The gateway identifies the protocol endpoint and validates the request.
3. A protocol adapter converts the request into the internal gateway representation.
4. The runtime connector forwards the request to OpenCode.
5. OpenCode selects the configured agent, model and tools according to its configuration.
6. The gateway translates the result or stream back into the client's expected protocol.
7. Errors, cancellation and usage information are mapped without exposing credentials.

Steps 3–7 require tests for every supported protocol and feature. A simple successful text response is not enough to prove complete agent support.

## Design boundaries

### Protocol adapters

Adapters own protocol-specific concerns such as message formats, tool schemas, streaming event formats, usage fields and error responses. OpenAI Chat Completions and Anthropic Messages must remain separate adapters.

### Runtime connector

The runtime connector owns communication with OpenCode. It should not contain client-specific formatting logic.

### Configuration

Configuration should separate:

- Listener address and port.
- OpenCode server URL and authentication.
- Default model and model allowlist.
- Client/protocol settings.
- Timeouts and concurrency.
- Logging and redaction.

Secrets must be loaded from local environment files or a supported secret store, never committed to Git.

## Local network security

The verified listeners bind to loopback addresses. Keep this default. Exposing the gateway to a LAN or public network requires deliberate authentication, authorization, transport security and threat-model work.

## Architecture decisions to record during implementation

- Exact OpenCode server API calls used by the bridge.
- Whether sessions are created per client, per conversation or per request.
- How conversation-to-session mappings are persisted.
- Tool execution and approval ownership.
- Streaming, disconnect and cancellation semantics.
- How client identity and model routing are determined.
- Workspace scoping and path validation.
