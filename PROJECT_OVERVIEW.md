# opencode_bridge

> A merged local Node.js gateway project that exposes OpenCode through an OpenAI-compatible Chat Completions API.

**Project author:** K. Syed  
**Project directory:** `opencode_bridge`  
**Source provenance:** OpenCode Universal Agent Gateway plus preserved OpenCode-Bridge legacy snapshots  
**Current license:** MIT  
**Project status:** Canonical gateway implementation copied into a new project root; credentials and runtime state intentionally excluded.
# OpenCode Universal Agent Gateway

> A lightweight Node.js gateway that exposes OpenCode through an OpenAI-compatible Chat Completions API.

**Project author:** K. Syed  
**Repository:** [github.com/syedk25/opencode-universal-agent-gateway](https://github.com/syedk25/opencode-universal-agent-gateway)  
**Current license:** MIT  
**Project status:** Core implementation and documented verification milestones completed; public attribution-license preparation and production-readiness work remain open.

---

## 1. Project at a glance

OpenCode Universal Agent Gateway is a local HTTP service that acts as an adapter between applications that speak the OpenAI Chat Completions API and an OpenCode server.

Instead of requiring every compatible client to understand OpenCode's own API, the gateway accepts a familiar Chat Completions request, validates it, communicates with OpenCode, and returns a compatible response.

The gateway supports both completed JSON responses and Server-Sent Events (SSE) streaming. It also handles authentication, model allowlisting, request validation, conversation sessions, and upstream errors.

### Why this project exists

Different AI applications and providers often expose different API formats. An adapter can make integration easier by providing one consistent interface for compatible clients while keeping OpenCode as the upstream session and model service.

The gateway is an integration layer. **It does not provide AI models itself, remove provider quotas, or make a restricted model unlimited.** Model availability and usage limits still depend on the upstream provider and account.

---

## 2. Architecture

The high-level request path is:

```mermaid
flowchart TD
    A[Compatible AI client\nfor example, VS Code Chat] -->|OpenAI-compatible HTTP request| B[OpenCode Universal Agent Gateway]
    B --> C[Authentication and request validation]
    C --> D[Model allowlist and session handling]
    D -->|OpenCode API requests| E[OpenCode server]
    E --> F[Configured model provider]
    F --> E
    E -->|JSON response or events / SSE| B
    B -->|Chat Completion JSON or SSE stream| A
```

### Request lifecycle

1. A compatible client sends a request to the gateway.
2. The gateway checks the Bearer API key and validates the request body.
3. It validates the requested model against its configured allowlist.
4. It creates or reuses an OpenCode session for the conversation.
5. It selects the model and forwards the user's message to OpenCode.
6. It receives the result using OpenCode's API and event mechanisms.
7. It converts the result into an OpenAI-compatible completion response or streamed chunks.
8. The client displays the response.

### Main components

| Component                     | Responsibility                                                                       |
| ----------------------------- | ------------------------------------------------------------------------------------ |
| Compatible client             | Sends Chat Completions requests and displays responses.                              |
| Gateway HTTP server           | Exposes the public API routes and coordinates requests.                              |
| Authentication and validation | Checks the Bearer key, request structure, body size, and model selection.            |
| Session handling              | Creates or reuses OpenCode sessions for conversations.                               |
| OpenCode server               | Handles sessions, model selection, prompts, and upstream events.                     |
| Model provider                | Generates the actual AI response, subject to its own availability and limits.        |
| Event/SSE handling            | Relays incremental response data and completion signals when streaming is requested. |
| Component | Responsibility |
|---|---|
| Compatible client | Sends Chat Completions requests and displays responses. |
| Gateway HTTP server | Exposes the public API routes and coordinates requests. |
| Authentication and validation | Checks the Bearer key, request structure, body size, and model selection. |
| Session handling | Creates or reuses OpenCode sessions for conversations. |
| OpenCode server | Handles sessions, model selection, prompts, and upstream events. |
| Model provider | Generates the actual AI response, subject to its own availability and limits. |
| Event/SSE handling | Relays incremental response data and completion signals when streaming is requested. |

---

## 3. API surface

The gateway implements an OpenAI-compatible subset of the API.

| Method    | Endpoint               | Purpose                                                    | Authentication            |
| --------- | ---------------------- | ---------------------------------------------------------- | ------------------------- |
| `GET`     | `/health`              | Returns a health/status response.                          | Public status endpoint    |
| `GET`     | `/v1/models`           | Lists the gateway's available allowlisted models.          | Bearer token              |
| `POST`    | `/v1/chat/completions` | Creates a chat completion, with streaming where supported. | Bearer token              |
| `OPTIONS` | Supported routes       | Reports supported HTTP methods for preflight handling.     | Depends on route handling |
| Method | Endpoint | Purpose | Authentication |
|---|---|---|---|
| `GET` | `/health` | Returns a health/status response. | Public status endpoint |
| `GET` | `/v1/models` | Lists the gateway's available allowlisted models. | Bearer token |
| `POST` | `/v1/chat/completions` | Creates a chat completion, with streaming where supported. | Bearer token |
| `OPTIONS` | Supported routes | Reports supported HTTP methods for preflight handling. | Depends on route handling |

Unknown routes return `404`. The implementation is **not a complete implementation of every OpenAI API endpoint or feature**.

### Example request

Replace the URL, model, and placeholder key with values from your own local configuration. Do not put real credentials in documentation or commit them to Git.

```bash
curl http://127.0.0.1:4016/v1/chat/completions \
  -H 'Authorization: Bearer YOUR_LOCAL_GATEWAY_KEY' \
  -H 'Content-Type: application/json' \
  -d '{
    "model": "opencode/seaglass-alpha-free",
    "messages": [
      {"role": "user", "content": "Hello"}
    ],
    "stream": false
  }'
```

The example model is an example of an allowlisted ID used during project verification. Model availability can change and is ultimately controlled by the configured OpenCode provider.

---

## 4. Main capabilities

### OpenAI-compatible chat interface

Provides a familiar Chat Completions request and response format for clients that support a compatible custom endpoint.

### Streaming and non-streaming responses

- **Non-streaming:** returns a completed JSON chat-completion response.
- **Streaming:** relays incremental response chunks using Server-Sent Events (SSE), including the completion signal where supported.

### Model allowlist

Only models included in the gateway's allowlist can be requested. This helps restrict the gateway to the models its configuration explicitly supports; it does not guarantee that every listed upstream model is currently available.

### Conversation sessions

The gateway creates or reuses OpenCode sessions so requests can be associated with conversations.

### Authentication and request validation

The implementation includes Bearer-token authentication, minimum API-key validation, model input validation, JSON validation, and a request-body size limit.

### Upstream error handling

The gateway maps upstream failures to client-facing errors and aims to avoid exposing passwords, API keys, stack traces, or sensitive upstream details.

### Lightweight runtime

The project uses Node.js built-in modules for its gateway implementation and automated test runner. It does not require an npm dependency installation for the current implementation.

---

## 5. Technology stack

| Technology               | How it is used                                              |
| ------------------------ | ----------------------------------------------------------- |
| JavaScript               | Gateway implementation and tests                            |
| Node.js                  | Runtime and HTTP server                                     |
| Node.js built-in modules | HTTP, cryptography, filesystem, process, and test utilities |
| HTTP / JSON              | Client-to-gateway and gateway-to-OpenCode communication     |
| Server-Sent Events (SSE) | Streaming events and response chunks                        |
| Bash                     | Startup launcher and configuration checks                   |
| Linux                    | Development and verification environment                    |
| Git                      | Source history and change tracking                          |
| GitHub                   | Repository hosting and collaboration                        |
| Technology | How it is used |
|---|---|
| JavaScript | Gateway implementation and tests |
| Node.js | Runtime and HTTP server |
| Node.js built-in modules | HTTP, cryptography, filesystem, process, and test utilities |
| HTTP / JSON | Client-to-gateway and gateway-to-OpenCode communication |
| Server-Sent Events (SSE) | Streaming events and response chunks |
| Bash | Startup launcher and configuration checks |
| Linux | Development and verification environment |
| Git | Source history and change tracking |
| GitHub | Repository hosting and collaboration |

No additional npm dependencies were reported in the completed implementation milestone.

---

## 6. Security design

The gateway includes several practical safeguards:

- **Bearer authentication:** protects model listing and chat completion routes.
- **API-key length validation:** the gateway requires a key with at least 32 bytes; the launcher also validates this requirement.
- **Timing-safe comparison:** used when comparing API-key bytes.
- **Model allowlisting:** rejects unsupported model IDs instead of accepting arbitrary models.
- **Request-size limit:** limits request bodies to 12 MB.
- **Input validation:** rejects malformed JSON and invalid explicitly supplied model types.
- **Safe error responses:** avoids returning sensitive upstream details or stack traces to clients.
- **Loopback-first configuration:** the default bind address is local-only unless explicitly configured otherwise.
- **Configuration protections:** the launcher validates supported configuration keys and file handling is designed to restrict access to secret configuration.

These controls are an implementation-level security baseline, **not a formal security certification or a guarantee that the gateway is safe for public internet exposure**. Before exposing it beyond localhost, conduct a deployment-specific security review, configure network access deliberately, protect the API key, and monitor the service.

---

## 7. Testing and verification

The completed development report recorded **46 automated tests passing, with 0 failures**. Tests use local mock services and dummy credentials so the standard automated suite does not require a paid AI API or a real OpenCode server.

The test coverage includes:

| Test area          | What it checks                                                                     |
| ------------------ | ---------------------------------------------------------------------------------- |
| Gateway and health | Health response, routing, and basic gateway behavior                               |
| Authentication     | Missing, incorrect, and valid Bearer keys                                          |
| Model validation   | Allowed models, default behavior, and invalid model values                         |
| Completion         | Successful non-streaming completion and session behavior against a mock            |
| Streaming          | SSE headers, chunks, finish reason, termination, and recovery paths against a mock |
| Reliability        | Upstream failures, safe error mapping, session cleanup, and concurrency scenarios  |
| Security           | Request validation, unauthorized access, response headers, and secret-leak checks  |
| Launcher           | Missing configuration, invalid settings, credentials, and key-length validation    |

### Verification levels

| Verification level                                  | Result                          | Important qualification                                                                                                                                         |
| --------------------------------------------------- | ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Automated tests                                     | **Verified: 46 passed**         | Runs against isolated local test infrastructure.                                                                                                                |
| Mock integration                                    | **Verified**                    | A local mock OpenCode server is used; this does not establish every real upstream behavior.                                                                     |
| Real OpenCode integration                           | **Manually verified**           | A prior isolated test used OpenCode CLI v2.4.2 for session, completion, and streaming paths. This is not part of the standard automated suite.                  |
| Real VS Code Copilot Chat client                    | **First Chat message verified** | VS Code 1.148.0 / Copilot Chat 0.76.0 sent a Custom Endpoint Chat-mode request to the gateway and received a deterministic response from a local mock upstream. |
| VS Code streaming / multi-turn                      | **Not verified**                | The real VS Code client was not confirmed to exercise streaming or multi-turn behavior in that manual test.                                                     |
| Real model response through the tested VS Code path | **Not verified**                | The successful VS Code response was fixed mock text, not generated by a live AI model.                                                                          |
| Production readiness                                | **Not certified**               | A full deployment, operational, and security assessment remains necessary.                                                                                      |
| Test area | What it checks |
|---|---|
| Gateway and health | Health response, routing, and basic gateway behavior |
| Authentication | Missing, incorrect, and valid Bearer keys |
| Model validation | Allowed models, default behavior, and invalid model values |
| Completion | Successful non-streaming completion and session behavior against a mock |
| Streaming | SSE headers, chunks, finish reason, termination, and recovery paths against a mock |
| Reliability | Upstream failures, safe error mapping, session cleanup, and concurrency scenarios |
| Security | Request validation, unauthorized access, response headers, and secret-leak checks |
| Launcher | Missing configuration, invalid settings, credentials, and key-length validation |

### Verification levels

| Verification level | Result | Important qualification |
|---|---|---|
| Automated tests | **Verified: 46 passed** | Runs against isolated local test infrastructure. |
| Mock integration | **Verified** | A local mock OpenCode server is used; this does not establish every real upstream behavior. |
| Real OpenCode integration | **Manually verified** | A prior isolated test used OpenCode CLI v2.4.2 for session, completion, and streaming paths. This is not part of the standard automated suite. |
| Real VS Code Copilot Chat client | **First Chat message verified** | VS Code 1.148.0 / Copilot Chat 0.76.0 sent a Custom Endpoint Chat-mode request to the gateway and received a deterministic response from a local mock upstream. |
| VS Code streaming / multi-turn | **Not verified** | The real VS Code client was not confirmed to exercise streaming or multi-turn behavior in that manual test. |
| Real model response through the tested VS Code path | **Not verified** | The successful VS Code response was fixed mock text, not generated by a live AI model. |
| Production readiness | **Not certified** | A full deployment, operational, and security assessment remains necessary. |

The first real VS Code Chat test proved the client-to-gateway path using a mock upstream. It did **not** prove the complete VS Code-to-gateway-to-real-OpenCode-to-live-model path.

---

## 8. Benefits and practical use cases

### For developers

- Provides a compatibility layer for applications that can call an OpenAI-style Chat Completions endpoint.
- Centralizes authentication, model validation, and upstream request handling.
- Demonstrates how to integrate different APIs without embedding provider-specific logic into every client.
- Provides a base for experimentation with local development tools and compatible AI clients.

### For software engineering practice

This project demonstrates hands-on work with:

- HTTP API design and implementation.
- Authentication and input validation.
- Asynchronous request handling.
- Session and conversation management.
- SSE event processing and streaming.
- Error handling and service integration.
- Local mocks and automated integration testing.
- Linux process management and Bash scripting.
- Git history, documentation, and repository maintenance.

### Portfolio and career value

The project can be used as a portfolio example for backend, full-stack, and platform-oriented roles. It gives you a concrete system to explain in technical discussions: the request lifecycle, security checks, session handling, streaming flow, mock testing strategy, and integration limitations.

The project alone does not guarantee employment or academic credit. Its value is strongest when you can explain the design decisions, demonstrate the code, discuss the test evidence, and clearly describe what remains unsupported.

---

## 9. Limitations and trade-offs

| Limitation                       | What it means                                                                                                                      |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| OpenCode dependency              | The gateway depends on OpenCode API routes, response structures, and event behavior. Upstream changes may require adapter updates. |
| Provider quotas and availability | A gateway cannot bypass provider rate limits, free-tier restrictions, model availability, or account permissions.                  |
| Partial API compatibility        | The project implements a Chat Completions subset, not the complete OpenAI API.                                                     |
| Tool calling                     | Tool calling is not claimed as supported or verified.                                                                              |
| Vision and images                | Vision/image input is not fully supported or verified.                                                                             |
| Anthropic Messages API           | A separate Anthropic Messages adapter is not implemented.                                                                          |
| VS Code Agent Mode               | Agent Mode and tool execution compatibility are not claimed.                                                                       |
| Real-client streaming            | Streaming was verified at gateway/mock and real OpenCode levels, but not confirmed in the manual VS Code client test.              |
| Production deployment            | Load testing, deployment hardening, monitoring, operational recovery, and a formal security review remain further work.            |
| Model catalog changes            | Model IDs, free availability, and provider policies may change over time.                                                          |
| Limitation | What it means |
|---|---|
| OpenCode dependency | The gateway depends on OpenCode API routes, response structures, and event behavior. Upstream changes may require adapter updates. |
| Provider quotas and availability | A gateway cannot bypass provider rate limits, free-tier restrictions, model availability, or account permissions. |
| Partial API compatibility | The project implements a Chat Completions subset, not the complete OpenAI API. |
| Tool calling | Tool calling is not claimed as supported or verified. |
| Vision and images | Vision/image input is not fully supported or verified. |
| Anthropic Messages API | A separate Anthropic Messages adapter is not implemented. |
| VS Code Agent Mode | Agent Mode and tool execution compatibility are not claimed. |
| Real-client streaming | Streaming was verified at gateway/mock and real OpenCode levels, but not confirmed in the manual VS Code client test. |
| Production deployment | Load testing, deployment hardening, monitoring, operational recovery, and a formal security review remain further work. |
| Model catalog changes | Model IDs, free availability, and provider policies may change over time. |

---

## 10. Project status and repository details

| Item                                       | Recorded status                                                   |
| ------------------------------------------ | ----------------------------------------------------------------- |
| Project                                    | `opencode_bridge`                                                 |
| Author attribution                         | K. Syed                                                           |
| Source projects                            | OpenCode Universal Agent Gateway; OpenCode-Bridge                 |
| Git metadata                               | Not copied; initialize deliberately if a new repository is needed |
| Canonical implementation                   | `src/bridge.js`                                                   |
| Latest commit message                      | `feat: complete gateway integration and testing`                  |
| License in the repository                  | MIT                                                               |
| Repository visibility at last verification | Private                                                           |
| Automated test result                      | 46 passed, 0 failed                                               |
| Working tree at last verification          | Clean and synchronized with `origin/main`                         |
| Public attribution-license work            | Proposed, not implemented                                         |
| Production certification                   | Not completed                                                     |
| Item | Recorded status |
|---|---|
| Project | OpenCode Universal Agent Gateway |
| Author attribution | K. Syed |
| GitHub repository | `syedk25/opencode-universal-agent-gateway` |
| Default branch | `main` |
| Latest recorded commit | `a5711411ac60a48daaa45dbf384c19ebcbcb4903` |
| Latest commit message | `feat: complete gateway integration and testing` |
| License in the repository | MIT |
| Repository visibility at last verification | Private |
| Automated test result | 46 passed, 0 failed |
| Working tree at last verification | Clean and synchronized with `origin/main` |
| Public attribution-license work | Proposed, not implemented |
| Production certification | Not completed |

**Important licensing note:** The current repository is MIT-licensed. MIT requires preservation of the copyright and license notices when redistributing copies or substantial portions, but it does not require prominent visible credit in a README or user interface. A stronger attribution requirement would require a separate licensing decision and legal review. No attribution-license change or public visibility change has been made.

---

## 11. Suggested resume entry

**OpenCode Universal Agent Gateway — Backend Integration Project**  
_Node.js, JavaScript, HTTP, REST APIs, SSE, Bash, Linux, Git, GitHub_
*Node.js, JavaScript, HTTP, REST APIs, SSE, Bash, Linux, Git, GitHub*

Developed a lightweight Node.js gateway exposing OpenCode through an OpenAI-compatible Chat Completions interface. Implemented Bearer authentication, model allowlisting, conversation session handling, streaming and non-streaming responses, request validation, and upstream error handling. Built an isolated mock-based automated test suite with 46 passing tests and manually verified integration with an isolated OpenCode server and a VS Code Copilot Chat Custom Endpoint using a local mock upstream.

**Be precise when describing the VS Code test:** the real client sent a successful first Chat-mode message, but the response came from a deterministic local mock rather than a live model. Do not describe this as a full live-model or Agent Mode integration test.

---

## 12. Topics to prepare for an interview

Be ready to explain these questions in your own words:

1. What problem does an API gateway solve in this project?
2. Why did you choose an OpenAI-compatible Chat Completions interface?
3. How does Bearer authentication work in the gateway?
4. Why is a model allowlist useful?
5. How are OpenCode sessions created and reused?
6. What is Server-Sent Events, and how does streaming work?
7. How does the gateway handle an upstream error?
8. Why use a local mock server for automated integration tests?
9. What did the 46 tests verify, and what did they not verify?
10. What would you improve before deploying this service for multiple users?

A strong interview explanation should cover both what works and what is intentionally unsupported.

---

## 13. Sensible future improvements

These are possible future tasks, not claims about current functionality:

- Verify streaming and multi-turn behavior in the actual VS Code client.
- Add further real-client compatibility tests for selected supported clients.
- Expand timeout, cancellation, event-disconnect, and recovery testing.
- Add structured operational logging with careful secret redaction.
- Add deployment guidance for a secured, non-local environment.
- Review rate limiting and per-user authentication before multi-user exposure.
- Reassess upstream API compatibility when OpenCode changes.
- Complete the licensing and public-repository decision before making the source public.

Prioritize correctness, security, and evidence over adding features merely to increase the feature count.

---

## 14. Closing summary

OpenCode Universal Agent Gateway is a practical backend integration project. It demonstrates how to build an HTTP adapter around an existing AI service, validate and authenticate client requests, manage upstream sessions, relay streaming responses, handle failures, and test integrations using isolated mocks.

The implementation milestone was committed and pushed to the private GitHub repository. The project has a documented 46-test passing result, a manual real OpenCode integration result, and a successful first real VS Code Copilot Chat request against a mock upstream.

The next steps are not to claim more than has been verified: finish any desired real-client streaming checks, complete the attribution-license decision, and conduct a production-focused review before public or internet-facing deployment.

**Merged project:** `opencode_bridge`  
**Source projects remain unchanged:** `OpenCode-Bridge` and `opencode-universal-agent-gateway`  
**Original project:** [OpenCode Universal Agent Gateway](https://github.com/syedk25/opencode-universal-agent-gateway)  
**Copyright:** Copyright (c) 2026 K. Syed  
**Current license:** MIT
