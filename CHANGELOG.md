# Changelog

All notable project changes will be documented here.

## [Unreleased]

### Added
- Initial project documentation baseline.
- Architecture, compatibility, installation, configuration, security, testing, roadmap and troubleshooting guides.
- Explicit distinction between verified V2.1 behavior and planned integrations.
- MIT license.
- Automated test suite using the Node.js built-in test runner; no added dependencies; isolated temporary environments and local mock OpenCode server (46 tests: original 17 + completion/streaming/reliability/security/model-validation + launcher key-length).
- `normalizeFreeModel`: reject explicitly supplied invalid `model` types (number/object/array/boolean/null) with HTTP 400; preserve default when `model` is omitted or an empty/whitespace string; keep zero-cost allowlist.
- Launcher `bin/start-bridge.sh`: reject `BRIDGE_API_KEY` shorter than 32 UTF-8 bytes before startup, matching `src/bridge.js`; key value never printed.
- `docs/API-COMPATIBILITY.md`: explicit evidence levels; real OpenCode v2.4.2 integration notes; real VS Code Copilot Chat (1.148.0 + copilot-chat 0.76.0) Custom Endpoint Chat-mode verification (first-message; mock; not real-client streaming/multi-turn); honest non-claims.

### Not yet included
- Anthropic Messages API adapter.
- Client-specific integration tests for Claude Code, Cline and Roo Code.
- Verified real `opencode serve` and VS Code client end-to-end compatibility.
