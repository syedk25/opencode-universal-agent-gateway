'use strict';

// End-to-end successful chat-completion tests against a local mock OpenCode
// server. No real OpenCode server, real credentials, or paid APIs are used.

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { createMockOpenCode, startGateway, API_KEY } = require('./helpers/mock-opencode');

let mock;
let gateway;
let baseURL;

before(async () => {
  mock = createMockOpenCode({
    assistantText: 'Mock assistant reply.',
    implementWait: true, // exercise the wait-backstop branch
  });
  const mockURL = await mock.start();
  gateway = await startGateway(mockURL, { apiKey: API_KEY });
  baseURL = gateway.baseURL;
});

after(async () => {
  if (gateway) await gateway.stop();
  if (mock) await mock.stop();
});

function completion(body) {
  return fetch(`${baseURL}/v1/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
}

test('non-streaming chat completion succeeds with OpenAI-compatible response', async () => {
  const createdBefore = mock.calls.sessionCreate.length;
  const response = await completion({
    model: 'opencode/seaglass-alpha-free',
    messages: [{ role: 'user', content: 'Hi there' }],
  });

  assert.equal(response.status, 200);
  assert.equal(response.headers.get('X-Content-Type-Options'), 'nosniff');

  const body = await response.json();
  assert.equal(body.object, 'chat.completion');
  assert.equal(typeof body.id, 'string');
  assert.ok(body.id.startsWith('chatcmpl-'));
  assert.equal(typeof body.created, 'number');
  assert.equal(body.model, 'opencode/seaglass-alpha-free');
  assert.ok(Array.isArray(body.choices) && body.choices.length === 1);
  assert.equal(body.choices[0].index, 0);
  assert.equal(body.choices[0].message.role, 'assistant');
  assert.equal(body.choices[0].message.content, 'Mock assistant reply.');
  assert.equal(body.choices[0].finish_reason, 'stop');

  // Upstream contract actually exercised by the gateway:
  assert.equal(mock.calls.sessionCreate.length, createdBefore + 1, 'one session created');
  assert.equal(mock.calls.sessionCreate.at(-1).title, 'Copilot: Hi there');
  assert.equal(typeof mock.calls.sessionCreate.at(-1).location.directory, 'string');
  assert.ok(mock.calls.activeChecks >= 1, 'active-session checked');

  const modelSet = mock.calls.modelSet.at(-1);
  assert.equal(modelSet.model.providerID, 'opencode');
  assert.equal(modelSet.model.id, 'seaglass-alpha-free', 'model selection forwarded');

  const prompt = mock.calls.prompts.at(-1);
  assert.equal(prompt.payload.text, 'Hi there', 'user message submitted upstream');
  assert.ok(mock.calls.waits >= 1, 'wait backstop used');
});

test('default free model is used when model is omitted', async () => {
  const response = await completion({ messages: [{ role: 'user', content: 'Default model check' }] });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.model, 'opencode/seaglass-alpha-free');
  assert.equal(body.choices[0].message.content, 'Mock assistant reply.');
});

test('conversation continuity reuses the same upstream session', async () => {
  const createdBefore = mock.calls.sessionCreate.length;
  const promptsBefore = mock.calls.prompts.length;

  await completion({
    model: 'opencode/seaglass-alpha-free',
    messages: [{ role: 'user', content: 'continuity-probe' }],
  });
  // Second turn in the same conversation (same first user turn => stable key).
  await completion({
    model: 'opencode/seaglass-alpha-free',
    messages: [
      { role: 'user', content: 'continuity-probe' },
      { role: 'assistant', content: 'Mock assistant reply.' },
      { role: 'user', content: 'follow up' },
    ],
  });

  assert.equal(mock.calls.sessionCreate.length, createdBefore + 1, 'exactly one session for the conversation');
  assert.equal(mock.calls.prompts.length, promptsBefore + 2, 'both turns submitted');
  assert.equal(mock.calls.prompts.at(-1).payload.text, 'follow up');
});
