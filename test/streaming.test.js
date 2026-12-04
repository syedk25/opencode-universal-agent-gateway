'use strict';

// Streaming (SSE) chat-completion tests against a local mock OpenCode server.
// Verifies the gateway's event pipeline: delta forwarding, chunk shape,
// termination, [DONE], and robustness to malformed upstream events.

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { createMockOpenCode, startGateway, API_KEY } = require('./helpers/mock-opencode');

function parseSse(raw) {
  const events = [];
  let sawDone = false;
  for (const frame of raw.split('\n\n')) {
    const dataLines = frame.split(/\r?\n/).filter((line) => line.startsWith('data:'));
    if (!dataLines.length) continue; // ignore comments like `: keep-alive`
    const data = dataLines.map((line) => line.slice(5).replace(/^ /, '')).join('\n');
    if (data === '[DONE]') { sawDone = true; continue; }
    try { events.push(JSON.parse(data)); } catch { /* ignore malformed client frames */ }
  }
  return { events, sawDone };
}

async function streamCompletion(baseURL, extra = {}) {
  const response = await fetch(`${baseURL}/v1/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: 'opencode/seaglass-alpha-free',
      stream: true,
      messages: [{ role: 'user', content: 'Stream please' }],
      ...extra,
    }),
  });
  const raw = await response.text();
  return { response, raw, ...parseSse(raw) };
}

// --- Normal streaming success ---
{
  let mock;
  let gateway;

  test('streaming returns SSE chunks, forwards deltas, and terminates with [DONE]', async (t) => {
    mock = createMockOpenCode({
      assistantText: 'Hello, world',
      deltas: ['Hello', ', ', 'world'],
    });
    const mockURL = await mock.start();
    gateway = await startGateway(mockURL, { apiKey: API_KEY });

    const { response, events, sawDone } = await streamCompletion(gateway.baseURL);

    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type') || '', /text\/event-stream/);
    assert.equal(response.headers.get('X-Content-Type-Options'), 'nosniff');

    assert.ok(events.length >= 2, 'multiple chunks');
    for (const event of events) {
      assert.equal(event.object, 'chat.completion.chunk');
      assert.equal(event.model, 'opencode/seaglass-alpha-free');
      assert.ok(Array.isArray(event.choices) && event.choices[0].index === 0);
    }

    // First chunk announces the assistant role.
    assert.deepEqual(events[0].choices[0].delta, { role: 'assistant' });

    // Content deltas are forwarded and reconstruct the full message exactly once.
    const content = events
      .map((event) => (typeof event.choices[0].delta.content === 'string' ? event.choices[0].delta.content : ''))
      .join('');
    assert.equal(content, 'Hello, world');

    // Final chunk carries finish_reason and empty delta; [DONE] sentinel present.
    const last = events[events.length - 1];
    assert.equal(last.choices[0].finish_reason, 'stop');
    assert.deepEqual(last.choices[0].delta, {});
    assert.equal(sawDone, true, 'data: [DONE] terminator');

    assert.equal(mock.calls.prompts.at(-1).payload.text, 'Stream please');

    t.after(async () => {
      if (gateway) await gateway.stop();
      if (mock) await mock.stop();
    });
  });
}

// --- Malformed upstream event is skipped, stream still completes ---
{
  let mock;
  let gateway;

  test('malformed upstream SSE event is ignored without breaking the stream', async (t) => {
    mock = createMockOpenCode({
      assistantText: 'Recovered',
      deltas: ['Recovered'],
      emitMalformed: true, // mock sends `data: not-json` before valid events
    });
    const mockURL = await mock.start();
    gateway = await startGateway(mockURL, { apiKey: API_KEY });

    const { response, events, sawDone } = await streamCompletion(gateway.baseURL);

    assert.equal(response.status, 200);
    assert.equal(sawDone, true);
    const content = events
      .map((event) => (typeof event.choices[0].delta.content === 'string' ? event.choices[0].delta.content : ''))
      .join('');
    assert.equal(content, 'Recovered');

    t.after(async () => {
      if (gateway) await gateway.stop();
      if (mock) await mock.stop();
    });
  });
}

// --- No live deltas: final assistant message recovered from /message ---
{
  let mock;
  let gateway;

  test('streaming recovers full content when no live deltas are emitted', async (t) => {
    mock = createMockOpenCode({ assistantText: 'Final only' }); // no `deltas`
    const mockURL = await mock.start();
    gateway = await startGateway(mockURL, { apiKey: API_KEY });

    const { response, events, sawDone } = await streamCompletion(gateway.baseURL);

    assert.equal(response.status, 200);
    assert.equal(sawDone, true);
    const content = events
      .map((event) => (typeof event.choices[0].delta.content === 'string' ? event.choices[0].delta.content : ''))
      .join('');
    assert.equal(content, 'Final only');

    t.after(async () => {
      if (gateway) await gateway.stop();
      if (mock) await mock.stop();
    });
  });
}
