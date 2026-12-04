'use strict';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

const API_KEY = 'test-only-key-0123456789-abcdef0123456789';

let mockServer;
let gateway;
let baseURL;
let mockURL;
let testHome;

async function freePort() {
  const server = http.createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  await new Promise((resolve) => server.close(resolve));
  return port;
}

before(async () => {
  testHome = fs.mkdtempSync(path.join(os.tmpdir(), 'opencode-gateway-test-'));
  mockServer = http.createServer((req, res) => {
    if (req.url === '/api/info') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ version: 'test' }));
      return;
    }

    if (req.url === '/api/location') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ directory: process.cwd() }));
      return;
    }

    if (req.url === '/api/event') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
      });
      res.write(`data: ${JSON.stringify({ type: 'server.connected' })}\n\n`);
      return;
    }

    res.writeHead(404);
    res.end();
  });

  await new Promise((resolve) => mockServer.listen(0, '127.0.0.1', resolve));
  mockURL = `http://127.0.0.1:${mockServer.address().port}`;

  const port = await freePort();
  baseURL = `http://127.0.0.1:${port}`;

  gateway = spawn(process.execPath, [path.join(__dirname, '../src/bridge.js')], {
    cwd: path.join(__dirname, '..'),
    env: {
      ...process.env,
      HOME: testHome,
      OPENCODE_USERNAME: 'test-only-upstream-username',
      OPENCODE_PASSWORD: 'test-only-upstream-password',
      BRIDGE_API_KEY: API_KEY,
      OPENCODE_API_URL: mockURL,
      OPENCODE_DIRECTORY: process.cwd(),
      BRIDGE_HOST: '127.0.0.1',
      BRIDGE_PORT: String(port),
      DEFAULT_FREE_MODEL: 'seaglass-alpha-free',
      BRIDGE_TIMEOUT_MS: '900000',
    },
    stdio: ['ignore', 'ignore', 'pipe'],
  });

  let startupError = '';
  gateway.stderr.on('data', (chunk) => {
    startupError += chunk.toString();
  });

  let ready = false;

  for (let i = 0; i < 100; i += 1) {
    if (gateway.exitCode !== null) {
      throw new Error(`Gateway exited during startup: ${startupError}`);
    }

    try {
      const response = await fetch(`${baseURL}/health`);
      if (response.ok) {
        ready = true;
        break;
      }
    } catch {
      // Gateway is not listening yet.
    }

    await new Promise((resolve) => setTimeout(resolve, 100));
  }

  assert.equal(ready, true, `Gateway did not start: ${startupError}`);
});

after(async () => {
  if (gateway && gateway.exitCode === null && gateway.signalCode === null) {
    gateway.kill('SIGTERM');
    await new Promise((resolve) => gateway.once('exit', resolve));
  }

  if (mockServer) {
    await new Promise((resolve) => mockServer.close(resolve));
  }

  if (testHome) {
    fs.rmSync(testHome, { recursive: true, force: true });
  }
});

test('health endpoint is public and returns sanitized status', async () => {
  const response = await fetch(`${baseURL}/health`);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.status, 'ok');
  assert.equal(body.bridge, 'opencode-bridge-v2.1');
  assert.equal(body.freeModelCount, 11);
  assert.equal(body.defaultModel, 'opencode/seaglass-alpha-free');
  assert.equal(Object.hasOwn(body, 'workspace'), false);
});

test('model listing rejects missing authentication', async () => {
  const response = await fetch(`${baseURL}/v1/models`);
  assert.equal(response.status, 401);
});

test('model listing rejects an incorrect API key', async () => {
  const response = await fetch(`${baseURL}/v1/models`, {
    headers: { Authorization: 'Bearer incorrect-test-key' },
  });

  assert.equal(response.status, 401);
});

test('model listing accepts the correct API key', async () => {
  const response = await fetch(`${baseURL}/v1/models`, {
    headers: { Authorization: `Bearer ${API_KEY}` },
  });
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.object, 'list');
  assert.equal(body.data.length, 11);
  assert.ok(body.data.some((model) => model.id === 'opencode/seaglass-alpha-free'));
});

test('chat completions rejects missing authentication', async () => {
  const response = await fetch(`${baseURL}/v1/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: 'opencode/seaglass-alpha-free', messages: [] }),
  });

  assert.equal(response.status, 401);
});

test('unknown routes return 404', async () => {
  const response = await fetch(`${baseURL}/unknown`);
  assert.equal(response.status, 404);
});

test('OPTIONS returns the supported methods', async () => {
  const response = await fetch(`${baseURL}/v1/models`, { method: 'OPTIONS' });

  assert.equal(response.status, 204);
  assert.equal(response.headers.get('allow'), 'GET, POST, OPTIONS');
});

test('invalid JSON returns 400', async () => {
  const response = await fetch(`${baseURL}/v1/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: '{invalid json',
  });

  assert.equal(response.status, 400);
});

test('missing user message returns 400', async () => {
  const response = await fetch(`${baseURL}/v1/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ messages: [] }),
  });

  assert.equal(response.status, 400);
});

test('unsupported model returns 400', async () => {
  const response = await fetch(`${baseURL}/v1/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: 'unsupported-model',
      messages: [{ role: 'user', content: 'Test prompt' }],
    }),
  });

  assert.equal(response.status, 400);
});

test('oversized request body returns 413', async () => {
  const response = await fetch(`${baseURL}/v1/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messages: [{ role: 'user', content: 'A'.repeat(12 * 1024 * 1024 + 1) }],
    }),
  });

  assert.equal(response.status, 413);
});
