'use strict';

// Issue A: `model` input validation.
// - Legitimately omitted model (or empty string) -> default free model.
// - Explicitly supplied invalid TYPES (number/object/array/null/boolean) -> 400.
// - Explicitly supplied unknown model names -> 400. Allowlist still enforced.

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

function sendModel(model, includeModel) {
  const body = { messages: [{ role: 'user', content: 'hi' }] };
  if (includeModel) body.model = model;
  return fetch(`${baseURL}/v1/chat/completions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

test('omitted model uses the default free model (HTTP 200)', async () => {
  const response = await sendModel(undefined, false);
  assert.equal(response.status, 200);
  assert.equal((await response.json()).model, 'opencode/seaglass-alpha-free');
});

test('empty/whitespace-only string model uses the default free model (HTTP 200)', async () => {
  assert.equal((await sendModel('', true)).status, 200);
  assert.equal((await sendModel('   ', true)).status, 200);
});

test('explicitly supplied invalid model types are rejected with 400', async () => {
  const invalid = [null, 123, 1.5, -1, 0, true, false, [], ['seaglass-alpha-free'], {}, { id: 'seaglass-alpha-free' }, { model: 'x' }];
  for (const model of invalid) {
    const response = await sendModel(model, true);
    assert.equal(response.status, 400, `model=${JSON.stringify(model)} must be 400`);
    const body = await response.json();
    assert.equal(body.error.type, 'opencode_bridge_error');
    assert.ok(!JSON.stringify(body).includes(API_KEY), 'no secret leakage');
    assert.ok(!/at \w+ \(/.test(JSON.stringify(body)), 'no stack trace');
  }
});

test('unknown model names are rejected with 400 (allowlist preserved)', async () => {
  for (const model of ['unsupported-model', 'opencode/unsupported-model', 'gpt-4o', 'opencode/', 'seaglass-alpha-free-x', 'SEAGLASS-ALPHA-FREE']) {
    const response = await sendModel(model, true);
    assert.equal(response.status, 400, `model=${model} must be 400`);
  }
});

test('valid allowlisted model names are accepted (with/without opencode/ prefix)', async () => {
  assert.equal((await sendModel('seaglass-alpha-free', true)).status, 200);
  assert.equal((await sendModel('opencode/seaglass-alpha-free', true)).status, 200);
});
