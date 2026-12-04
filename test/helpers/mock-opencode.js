'use strict';

// Local, zero-cost mock of the OpenCode HTTP + SSE endpoints that src/bridge.js
// actually calls. Built purely from reading src/bridge.js; it is NOT a claim
// about a real `opencode serve` contract. No external network; loopback only.
// Used to exercise the gateway's successful and failure paths without touching
// any real OpenCode installation or requiring real credentials.

const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');

const REPO_ROOT = path.join(__dirname, '..', '..');
const SRC_BRIDGE = path.join(REPO_ROOT, 'src', 'bridge.js');

// Gateway environment variables that must not leak in from the host.
const GATEWAY_ENV_KEYS = [
  'OPENCODE_USERNAME',
  'OPENCODE_PASSWORD',
  'BRIDGE_API_KEY',
  'OPENCODE_API_URL',
  'OPENCODE_DIRECTORY',
  'BRIDGE_HOST',
  'BRIDGE_PORT',
  'DEFAULT_FREE_MODEL',
  'BRIDGE_TIMEOUT_MS',
  'BRIDGE_ENV_FILE',
];

function json(res, status, value) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(value));
}

function sse(res, event) {
  if (!res.destroyed && !res.writableEnded) res.write(`data: ${JSON.stringify(event)}\n\n`);
}

function createMockOpenCode(options = {}) {
  const sessions = new Map();
  const sseClients = new Set();
  let sessionCounter = 0;

  const calls = {
    sessionCreate: [],
    modelSet: [],
    prompts: [],
    activeChecks: 0,
    waits: 0,
  };

  const assistantText = options.assistantText !== undefined
    ? options.assistantText
    : 'Hello from mock OpenCode.';
  const directory = options.directory || REPO_ROOT;

  function emit(event) {
    for (const res of sseClients) sse(res, event);
  }

  function emitRaw(raw) {
    for (const res of sseClients) {
      if (!res.destroyed && !res.writableEnded) res.write(raw);
    }
  }

  function readBody(req) {
    return new Promise((resolve) => {
      let body = '';
      req.on('data', (chunk) => { body += chunk; });
      req.on('end', () => {
        let parsed = {};
        try { parsed = body ? JSON.parse(body) : {}; } catch { parsed = {}; }
        resolve({ raw: body, parsed });
      });
    });
  }

  function emitAssistant(sessionID) {
    if (options.emitMalformed) emitRaw('data: not-json\n\n');
    const pieces = Array.isArray(options.deltas) ? options.deltas : null;
    if (pieces) {
      for (const delta of pieces) {
        emit({ type: 'session.text.delta', data: { sessionID, delta } });
      }
    }
    if (options.executionFails) {
      emit({ type: 'session.execution.failed', data: { sessionID, error: 'mock execution failed' } });
      return;
    }
    emit({ type: 'session.execution.succeeded', data: { sessionID } });
  }

  const server = http.createServer((req, res) => {
    const url = req.url.split('?')[0];

    readBody(req).then(({ parsed }) => {
      // ---- Global endpoints used during initialize() ----
      if (req.method === 'GET' && url === '/api/info') return json(res, 200, { version: 'test' });
      if (req.method === 'GET' && url === '/api/location') return json(res, 200, { directory });

      if (req.method === 'GET' && url === '/api/event') {
        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' });
        sseClients.add(res);
        res.on('close', () => sseClients.delete(res));
        sse(res, { type: 'server.connected' });
        return; // intentionally kept open
      }

      // ---- Active session lookup ----
      if (req.method === 'GET' && url === '/api/session/active') {
        calls.activeChecks += 1;
        return json(res, 200, options.activeSessions || {});
      }

      // ---- Session creation ----
      if (req.method === 'POST' && url === '/api/session') {
        if (options.failCreate) return json(res, 500, { error: 'create failed' });
        const id = `sess-${++sessionCounter}`;
        sessions.set(id, { id, title: parsed.title, location: parsed.location, prompts: [] });
        calls.sessionCreate.push(parsed);
        return json(res, 200, { id });
      }

      // ---- Session-scoped endpoints ----
      const scoped = /^\/api\/session\/([^/]+)(?:\/(model|prompt|message))?$/.exec(url);
      if (scoped) {
        const sessionID = decodeURIComponent(scoped[1]);
        const sub = scoped[2];
        const session = sessions.get(sessionID);

        if (req.method === 'GET' && !sub) {
          return session ? json(res, 200, session) : json(res, 404, { error: 'not found' });
        }

        if (req.method === 'POST' && sub === 'model') {
          if (!session) return json(res, 404, { error: 'not found' });
          if (options.failModel) return json(res, 500, { error: 'model failed' });
          calls.modelSet.push({ sessionID, model: parsed.model });
          return json(res, 200, {});
        }

        if (req.method === 'POST' && sub === 'prompt') {
          if (options.failPrompt) return json(res, 500, { error: 'prompt failed' });
          if (session) session.prompts.push(parsed);
          calls.prompts.push({ sessionID, payload: parsed });
          json(res, 200, {});
          setImmediate(() => emitAssistant(sessionID)); // events after prompt ack
          return;
        }

        if (req.method === 'GET' && sub === 'message') {
          if (options.omitAssistantMessage) return json(res, 200, []);
          return json(res, 200, [{
            type: 'assistant',
            time: { created: Date.now() },
            content: [{ type: 'text', text: assistantText }],
            model: { id: 'mock' },
            cost: 0,
          }]);
        }
      }

      // ---- Wait backstop ----
      const wait = /^\/api\/experimental\/session\/([^/]+)\/wait$/.exec(url);
      if (wait && req.method === 'POST') {
        calls.waits += 1;
        if (options.implementWait) return json(res, 200, {});
        return json(res, 404, { error: 'not found' }); // exercise SSE fallback
      }

      return json(res, 404, { error: 'not found' });
    });
  });

  async function start() {
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    return `http://127.0.0.1:${server.address().port}`;
  }

  async function stop() {
    for (const res of sseClients) { try { res.end(); } catch { /* ignore */ } }
    sseClients.clear();
    await new Promise((resolve) => server.close(() => resolve()));
  }

  return { server, calls, emit, emitRaw, start, stop };
}

async function freePort() {
  const server = http.createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  await new Promise((resolve) => server.close(resolve));
  return port;
}

async function startGateway(mockURL, options = {}) {
  const testHome = fs.mkdtempSync(path.join(os.tmpdir(), 'opencode-gateway-test-'));
  const port = await freePort();
  const baseURL = `http://127.0.0.1:${port}`;

  const env = { ...process.env };
  for (const key of GATEWAY_ENV_KEYS) delete env[key];

  const gateway = spawn(process.execPath, [SRC_BRIDGE], {
    cwd: REPO_ROOT,
    env: {
      ...env,
      HOME: testHome,
      OPENCODE_USERNAME: 'test-only-upstream-username',
      OPENCODE_PASSWORD: 'test-only-upstream-password',
      BRIDGE_API_KEY: options.apiKey || 'test-only-key-0123456789-abcdef0123456789',
      OPENCODE_API_URL: mockURL,
      OPENCODE_DIRECTORY: options.directory || REPO_ROOT,
      BRIDGE_HOST: '127.0.0.1',
      BRIDGE_PORT: String(port),
      DEFAULT_FREE_MODEL: 'seaglass-alpha-free',
      BRIDGE_TIMEOUT_MS: String(options.timeoutMs || 900000),
    },
    stdio: ['ignore', 'ignore', 'pipe'],
  });

  let startupError = '';
  gateway.stderr.on('data', (chunk) => { startupError += chunk.toString(); });

  let ready = false;
  for (let i = 0; i < 100; i += 1) {
    if (gateway.exitCode !== null) throw new Error(`Gateway exited during startup: ${startupError}`);
    try {
      const response = await fetch(`${baseURL}/health`);
      if (response.ok) { ready = true; break; }
    } catch { /* not listening yet */ }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  if (!ready) throw new Error(`Gateway did not start: ${startupError}`);

  async function stop() {
    if (gateway.exitCode === null && gateway.signalCode === null) {
      const exited = new Promise((resolve) => gateway.once('exit', resolve));
      gateway.kill('SIGTERM');
      await exited;
    }
    fs.rmSync(testHome, { recursive: true, force: true });
  }

  return { gateway, baseURL, testHome, stop };
}

const API_KEY = 'test-only-key-0123456789-abcdef0123456789';

module.exports = { createMockOpenCode, startGateway, API_KEY };
