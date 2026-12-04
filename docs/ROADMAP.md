# Development Roadmap

This roadmap separates the working local baseline from planned work. A milestone is not considered complete until its implementation and tests are committed.

## Phase 0 — Preserve the working baseline

- [x] Verify OpenCode server and Bridge V2.1 are running locally.
- [x] Verify loopback listeners on ports 4097 and 4016.
- [x] Verify the bridge health endpoint.
- [x] Verify VS Code Copilot Chat can interact with the current bridge.
- [x] Establish repository documentation and secret-handling rules.
- [ ] Audit the exact V2.1 source and its dependencies.
- [ ] Add sanitized source and reproducible configuration examples.
- [ ] Add a repeatable backup and restore procedure.

## Phase 1 — Stabilize the OpenAI-compatible adapter

- [ ] Document exact request and response transformations from source.
- [ ] Add request validation and consistent error mapping.
- [ ] Test non-streaming and streaming behavior separately.
- [ ] Test context continuity across turns.
- [ ] Test tool-call behavior and tool-result handling.
- [ ] Test cancellation, timeout and upstream-disconnect behavior.
- [ ] Add automated unit and integration tests.

## Phase 2 — Anthropic Messages API adapter

- [ ] Specify supported Anthropic Messages API fields.
- [ ] Implement a separate adapter without changing the stable V2.1 route.
- [ ] Map messages, system instructions, tool definitions and tool results where supported.
- [ ] Implement protocol-correct streaming events.
- [ ] Map errors and token usage carefully.
- [ ] Add contract tests using sanitized fixtures.
- [ ] Document unsupported features explicitly.

## Phase 3 — Client integration testing

- [ ] Re-test VS Code Copilot Chat after adapter refactoring.
- [ ] Test Cline with a compatible endpoint.
- [ ] Test Roo Code with a compatible endpoint.
- [ ] Investigate Claude Code's supported custom endpoint configuration.
- [ ] Test each client with a disposable repository.
- [ ] Verify read, write, terminal, approval, streaming and cancellation workflows.
- [ ] Publish a client compatibility matrix based on actual results.

## Phase 4 — Gateway core and model routing

- [ ] Separate transport adapters from OpenCode runtime integration.
- [ ] Define a normalized internal request/response representation.
- [ ] Add explicit model and provider routing rules.
- [ ] Add per-client configuration without exposing credentials.
- [ ] Add request IDs and redacted structured logs.
- [ ] Add safe timeout and concurrency limits.

## Phase 5 — Security and release readiness

- [ ] Review authentication and local access boundaries.
- [ ] Verify services bind to loopback by default.
- [ ] Test workspace boundary and path validation.
- [ ] Add dependency and secret scanning.
- [ ] Document upgrade, rollback, backup and restore.
- [ ] Prepare a release checklist and versioned configuration format.

## Compatibility labels

Use these labels consistently:

- **Tested:** The full documented workflow passed on a recorded environment.
- **Partial:** Some capabilities passed; limitations are documented.
- **Experimental:** Implementation exists but has not passed the full test matrix.
- **Planned:** Not yet implemented.
- **Unsupported:** Known not to work or intentionally not provided.

Do not label a client as supported solely because it can receive a text response.
