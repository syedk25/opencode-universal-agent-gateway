# Configuration

## Overview

The OpenCode Universal Agent Gateway uses a KEY=VALUE environment file.

The example configuration is:

`config/bridge.env.example`

Create your private configuration:

```bash
cp config/bridge.env.example config/bridge.env
chmod 600 config/bridge.env

## API key generation

Generate a secure random key:

`openssl rand -hex 32`

This generates a 64-character hexadecimal key.

Add it to your private `config/bridge.env` file as:

`BRIDGE_API_KEY=your-generated-key`

Never share this key or commit it to Git.

The gateway rejects API keys shorter than 32 bytes. The `bin/start-bridge.sh` launcher also rejects a `BRIDGE_API_KEY` shorter than 32 bytes (UTF-8 byte length) before starting, and `src/bridge.js` re-checks the same minimum; the key value is never printed in error messages.

## Authentication

The gateway uses two separate credentials:

- OPENCODE_USERNAME and OPENCODE_PASSWORD authenticate with OpenCode. (HTTP Basic `OPENCODE_USERNAME:OPENCODE_PASSWORD`.) Note: a real `opencode serve` (OpenCode v2.4.2) reads its own server password from `OPENCODE_SERVER_PASSWORD`; set both your gateway's `OPENCODE_PASSWORD` and OpenCode's `OPENCODE_SERVER_PASSWORD` to the same dummy/secret value. The gateway requires `OPENCODE_PASSWORD` to be set but does not itself verify it against OpenCode; upstream returns 401 if they do not match.
- BRIDGE_API_KEY authenticates clients connecting to the gateway.

Clients must send the gateway key using a Bearer authorization header.

The following endpoints require gateway authentication:

- GET /v1/models
- POST /v1/chat/completions

The health endpoint is public:

- GET /health

## Network security

The gateway binds to 127.0.0.1 by default.

This restricts access to the local machine. Do not expose the gateway publicly without reviewing network security.

The current OPTIONS handler does not provide unrestricted browser CORS support. Browser integrations may require additional configuration.

## Request limits

The gateway enforces a 12 MB request body limit.

Requests exceeding this limit are rejected with HTTP 413.

## Model configuration

The gateway currently exposes an allowlist of 11 models identified as zero-input-cost and zero-output-cost in the OpenCode API metadata used during implementation.

The default model is:

`opencode/seaglass-alpha-free`

Model availability, quotas, provider policies, and free-tier limits can change. An allowlisted model is not a guarantee of unlimited or permanent free access.

Only models returned by GET /v1/models should be selected by compatible clients.

`model` validation: if the `model` field is omitted (or an empty/whitespace-only string) the default free model is used; an explicitly supplied unknown model name returns HTTP 400; an explicitly supplied invalid `model` type (number, object, array, boolean, or `null`) returns HTTP 400. The zero-cost allowlist is always enforced and no arbitrary paid model can be selected. The model is forwarded to OpenCode as `{ providerID: "opencode", id: <model> }`.

## Health response

The health endpoint returns basic gateway information without exposing the OpenCode server URL or project directory.

Example response:

`{"status":"ok","bridge":"opencode-bridge-v2.1","defaultModel":"opencode/seaglass-alpha-free","freeModelCount":11}`

## Compatibility note

The current implementation exposes an OpenAI-compatible Chat Completions API.

It does not currently implement the Anthropic Messages API. Compatibility with individual coding clients must be tested rather than assumed.
