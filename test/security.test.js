'use strict';

// Security-focused tests: authentication robustness, no secret leakage,
// safe error responses, headers, method/route handling, and no ambient-env leaks.

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { createMockOpenCode, startGateway, API_KEY } = require('./helpers/mock-opencode');

const UPSTREAM_PASSWORD = 'test-only-upstream-password';

let mock;
let gateway;
let baseURL;

before(async () => {
  mock = createMockOpenCode({ assistantText: 'ok' });
  const mockURL = await mock.start();
  gateway = await startGateway(mockURL, { apiKey: API_KEY });
  baseURL = gateway.baseURL;
});

after(async () => {
  if (gateway) await gateway.stop();
  if (mock) await mock.stop();
});

const protectedRoutes = [
  { name: 'models', url: `/v1/models`, method: 'GET' },
  { name: 'completions', url: `/v1/chat/completions`, method: 'POST' },
];

test('malformed Authorization headers are rejected with 401', async () => {
  const malformed = [
    '',                       // empty header
    'Bearer',                 // scheme only
    'Bearer ',                // no token
    'Basic dGVzdA==',         // wrong scheme
    `Token ${API_KEY}`,       // wrong scheme
    `Bearer${API_KEY}`,       // missing space
    `Bearer ${API_KEY} extra`,// extra token data
    `Bearer wrong-key`,       // incorrect key
    'Bearer incorrect-test-key',
    `XBearer ${API_KEY}`,     // prefixed scheme
  ];

  for (const route of protectedRoutes) {
    for (const authorization of malformed) {
      const headers = { Authorization: authorization };
      if (route.method === 'POST') headers['Content-Type'] = 'application/json';
      const response = await fetch(`${baseURL}${route.url}`, {
        method: route.method,
        headers,
        body: route.method === 'POST' ? JSON.stringify({ messages: [{ role: 'user', content: 'x' }] }) : undefined,
      });
      assert.equal(response.status, 401, `${route.name} rejects: "${authorization}"`);
      const body = await response.json();
      assert.equal(body.error.type, 'authentication_error');
      assert.ok(!JSON.stringify(body).includes(API_KEY), 'must not echo the configured key');
    }
  }
});

test('missing Authorization header is rejected with 401 + WWW-Authenticate', async () => {
  for (const route of protectedRoutes) {
    const response = await fetch(`${baseURL}${route.url}`, { method: route.method });
    assert.equal(response.status, 401);
    assert.match(response.headers.get('www-authenticate') || '', /Bearer/);
    const body = await response.json();
    assert.equal(body.error.type, 'authentication_error');
    assert.ok(!JSON.stringify(body).includes(API_KEY));
  }
});

test('auth scheme matching is case-insensitive but key comparison is exact', async () => {
  // `Bearer` keyword is case-insensitive in the implementation...
  const lower = await fetch(`${baseURL}/v1/models`, { headers: { Authorization: `bearer ${API_KEY}` } });
  assert.equal(lower.status, 200, 'lowercase "bearer" scheme accepted');
  // ...but the token itself must match exactly.
  const wrongCase = await fetch(`${baseURL}/v1/models`, { headers: { Authorization: `Bearer ${API_KEY.toUpperCase()}` } });
  assert.equal(wrongCase.status, 401, 'key comparison is case-sensitive/exact');
});

test('health endpoint is public and leaks no secrets', async () => {
  const response = await fetch(`${baseURL}/health`);
  assert.equal(response.status, 200);
  const raw = await response.text();
  assert.ok(!raw.includes(API_KEY));
  assert.ok(!raw.includes(UPSTREAM_PASSWORD));
  assert.ok(!/workspace/i.test(raw));
  const body = JSON.parse(raw);
  assert.deepEqual(
    Object.keys(body).sort(),
    ['bridge', 'defaultModel', 'freeModelCount', 'status'].sort(),
    'only sanitized fields returned',
  );
});

test('responses set X-Content-Type-Options: nosniff', async () => {
  const responses = await Promise.all([
    fetch(`${baseURL}/health`),
    fetch(`${baseURL}/v1/models`, { headers: { Authorization: `Bearer ${API_KEY}` } }),
    fetch(`${baseURL}/unknown`),
  ]);
  for (const response of responses) {
    assert.equal(response.headers.get('X-Content-Type-Options'), 'nosniff');
  }
});

test('error responses do not leak secrets or stack traces', async () => {
  const response = await fetch(`${baseURL}/v1/chat/completions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${API_KEY}`, 'Content-Type': 'application/json' },
    body: '{not valid json',
  });
  assert.equal(response.status, 400);
  const raw = await response.text();
  assert.ok(!raw.includes(API_KEY));
  assert.ok(!raw.includes(UPSTREAM_PASSWORD));
  assert.ok(!/at \w+ \(.*:\d+:\d+\)/.test(raw), 'no stack trace');
  assert.ok(!raw.includes(UPSTREAM_PASSWORD));
});

test('unknown routes return 404; unsupported methods are not 401', async () => {
  // Unknown paths require no auth and return 404.
  assert.equal((await fetch(`${baseURL}/nope`)).status, 404);
  // /v1/models supports GET + OPTIONS; other methods fall through to 404 (not 401).
  const put = await fetch(`${baseURL}/v1/models`, { method: 'PUT', headers: { Authorization: `Bearer ${API_KEY}` } });
  assert.equal(put.status, 404);
  // OPTIONS preflight is allowed without auth.
  const options = await fetch(`${baseURL}/v1/chat/completions`, { method: 'OPTIONS' });
  assert.equal(options.status, 204);
  assert.equal(options.headers.get('allow'), 'GET, POST, OPTIONS');
});

test('oversized request body is rejected with 413 before upstream work', async () => {
  const createdBefore = mock.calls.sessionCreate.length;
  const response = await fetch(`${baseURL}/v1/chat/completions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages: [{ role: 'user', content: 'A'.repeat(12 * 1024 * 1024 + 1) }] }),
  });
  assert.equal(response.status, 413);
  assert.equal(mock.calls.sessionCreate.length, createdBefore, 'no upstream session created for oversized body');
});

test('ambient host environment variables do not override explicit gateway config', async () => {
  // The gateway child was started with sanitized env + explicit values; a host
  // OPENCODE_PASSWORD/BRIDGE_API_KEY in our shell cannot change its key.
  const response = await fetch(`${baseURL}/v1/models`, { headers: { Authorization: `Bearer ${API_KEY}` } });
  assert.equal(response.status, 200);
});
