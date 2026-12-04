# Security

## Security goals

The gateway can invoke tools and interact with a developer workspace. Treat it as a privileged local service, not as a harmless text proxy.

## Current baseline

- The verified OpenCode server listener was bound to `127.0.0.1:4097`.
- The verified bridge listener was bound to `127.0.0.1:4016`.
- The local bridge environment file was verified with permission `600`.

These are observations from one local installation, not a security guarantee for every future configuration.

## Required safeguards

### Network exposure

- Bind to loopback by default.
- Do not expose the bridge directly to the internet.
- Do not bind to `0.0.0.0` unless a separate, reviewed deployment design provides authentication, authorization and transport security.
- Restrict access to the OpenCode server and bridge ports.

### Credentials
- The gateway requires a bearer API key of at least 32 bytes.
- Protect `/v1/models` and `/v1/chat/completions` with bearer authentication.
- `/health` is intentionally public and returns limited status information.
- Generate unique keys with `openssl rand -hex 32`; never reuse or publish them.

- Keep passwords and API keys outside source control.
- Use restrictive permissions for environment files.
- Never put real secrets in issue reports, example configs, tests, screenshots or logs.
- Rotate credentials if they are accidentally exposed.

### Workspace safety

- Test file operations in a disposable repository.
- Validate paths and prevent directory traversal.
- Make tool approval behavior explicit.
- Do not silently broaden workspace access.
- Avoid executing untrusted commands or project scripts without understanding their effect.

### Logs

- Redact authorization headers, passwords, tokens, cookies and sensitive request data.
- Avoid logging complete prompts or source files by default.
- Give logs a retention policy and predictable location.

### Dependencies and releases

- Pin or lock dependencies where practical.
- Review dependency changes.
- Run vulnerability and secret scans before releases.
- Publish checksums or signed artifacts when a release process is established.

## Repository hygiene

Never commit:

- `bridge.env` or any real `.env` file.
- API keys, passwords or tokens.
- OpenCode session databases or conversation caches.
- Personal project files or unrelated workspace contents.
- Private logs, machine-specific absolute paths containing sensitive details, or backup archives.

The root `.gitignore` provides initial protection, but always inspect `git status` and staged changes before committing.

## Responsible disclosure

Do not publish working credentials or exploit details. Report security issues privately to the repository maintainer until a disclosure process is established.
