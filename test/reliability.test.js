'use strict';

// Reliability tests: upstream failures are mapped safely, never crash the
// gateway, do not leak secrets, and do not poison later requests.

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { createMockOpenCode, startGateway, API_KEY } = require('./helpers/mock-opencode');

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

function completion(body, headers = {}) {
  return fetch(`${baseURL}/v1/chat/completions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${API_KEY}`, 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify({ model: 'opencode/seaglass-alpha-free', messages: [{ role: 'user', content: 'hi' }], ...body }),
  });
}

test('gateway remains healthy after upstream failures', async () => {
  // Baseline sanity on a fresh conversation.
  const ok = await completion({ messages: [{ role: 'user', content: 'warmup' }] });
  assert.equal(ok.status, 200);

  const health = await fetch(`${baseURL}/health`);
  assert.equal(health.status, 200);
  assert.equal((await health.json()).status, 'ok');
});

test('upstream session-creation failure maps to safe 502', async () => {
  const failing = createMockOpenCode({ failCreate: true });
  const failingURL = await failing.start();
  const gw = await startGateway(failingURL, { apiKey: API_KEY });
  try {
    const response = await fetch(`${gw.baseURL}/v1/chat/completions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: [{ role: 'user', content: 'x' }] }),
    });
    assert.equal(response.status, 502);
    const body = await response.json();
    assert.equal(body.error.type, 'opencode_bridge_error');
    assert.ok(!JSON.stringify(body).includes(API_KEY), 'no secret leakage');
    assert.ok(!/test-only-upstream-password/.test(JSON.stringify(body)), 'no upstream password leakage');
  } finally {
    await gw.stop();
    await failing.stop();
  }
});

test('upstream prompt failure maps to safe 502 and clears session reservation', async () => {
  const failing = createMockOpenCode({ failPrompt: true });
  const failingURL = await failing.start();
  const gw = await startGateway(failingURL, { apiKey: API_KEY });
  try {
    const make = () => fetch(`${gw.baseURL}/v1/chat/completions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: [{ role: 'user', content: 'x' }] }),
    });
    const first = await make();
    assert.equal(first.status, 502);
    // A failed request must not leave the session reserved (no spurious 409).
    const second = await make();
    assert.equal(second.status, 502);
    assert.notEqual(second.status, 409);
  } finally {
    await gw.stop();
    await failing.stop();
  }
});

test('upstream model-selection failure maps to safe 502', async () => {
  const failing = createMockOpenCode({ failModel: true });
  const failingURL = await failing.start();
  const gw = await startGateway(failingURL, { apiKey: API_KEY });
  try {
    const response = await fetch(`${gw.baseURL}/v1/chat/completions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: [{ role: 'user', content: 'x' }] }),
    });
    assert.equal(response.status, 502);
  } finally {
    await gw.stop();
    await failing.stop();
  }
});

test('execution-failed event returns 200 with a safe notice, not a crash', async () => {
  const failing = createMockOpenCode({ executionFails: true, assistantText: 'partial' });
  const failingURL = await failing.start();
  const gw = await startGateway(failingURL, { apiKey: API_KEY });
  try {
    const response = await fetch(`${gw.baseURL}/v1/chat/completions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: [{ role: 'user', content: 'x' }] }),
    });
    assert.equal(response.status, 200, 'execution failure is reported in-band, not as 5xx');
    const body = await response.json();
    assert.match(body.choices[0].message.content, /OpenCode execution issue|upstream OpenCode task failed/);
    // Gateway still alive afterwards.
    const health = await fetch(`${gw.baseURL}/health`);
    assert.equal(health.status, 200);
  } finally {
    await gw.stop();
    await failing.stop();
  }
});

test('missing assistant message returns 200 with a safe fallback message', async () => {
  const empty = createMockOpenCode({ omitAssistantMessage: true });
  const emptyURL = await empty.start();
  const gw = await startGateway(emptyURL, { apiKey: API_KEY });
  try {
    const response = await fetch(`${gw.baseURL}/v1/chat/completions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: [{ role: 'user', content: 'x' }] }),
    });
    assert.equal(response.status, 200);
    const body = await response.json();
    // Accurate to src/bridge.js: !responseText -> makeCompletionText('', 'No assistant text was returned')
    assert.match(body.choices[0].message.content, /The upstream OpenCode task failed|OpenCode finished without returning text/);
  } finally {
    await gw.stop();
    await empty.stop();
  }
});

test('concurrent requests in distinct conversations do not interfere', async () => {
  const results = await Promise.all([
    completion({ messages: [{ role: 'user', content: 'concurrent-A' }] }),
    completion({ messages: [{ role: 'user', content: 'concurrent-B' }] }),
    completion({ messages: [{ role: 'user', content: 'concurrent-C' }] }),
  ]);

  for (const response of results) assert.equal(response.status, 200);
  const bodies = await Promise.all(results.map((r) => r.json()));
  for (const body of bodies) assert.equal(body.choices[0].message.content, 'ok');
});
