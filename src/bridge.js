#!/usr/bin/env node
'use strict';

/**
 * OpenCode v2.1 persistent-session bridge for VS Code Copilot Chat.
 * Node.js 20+ (tested syntax target: Node 26).
 * No npm dependencies required.
 *
 * Required environment:
 *   OPENCODE_PASSWORD=<the password printed/entered when starting `opencode serve`>
 *
 * Optional environment:
 *   OPENCODE_API_URL=http://127.0.0.1:4097
 *   OPENCODE_DIRECTORY=/absolute/path/to/project
 *   BRIDGE_PORT=4016
 *   BRIDGE_HOST=127.0.0.1
 *   DEFAULT_FREE_MODEL=seaglass-alpha-free
 *   BRIDGE_TIMEOUT_MS=900000
 */

const http = require('node:http');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

const BRIDGE_HOST = process.env.BRIDGE_HOST || '127.0.0.1';
const BRIDGE_PORT = Number(process.env.BRIDGE_PORT || 4016);
const OPENCODE_API_URL = (process.env.OPENCODE_API_URL || 'http://127.0.0.1:4097').replace(/\/$/, '');
const OPENCODE_USERNAME = process.env.OPENCODE_USERNAME || 'opencode';
const OPENCODE_PASSWORD = process.env.OPENCODE_PASSWORD || '';
const BRIDGE_API_KEY = process.env.BRIDGE_API_KEY || '';
const DEFAULT_FREE_MODEL = (process.env.DEFAULT_FREE_MODEL || 'seaglass-alpha-free').replace(/^opencode\//, '');
const BRIDGE_TIMEOUT_MS = Number(process.env.BRIDGE_TIMEOUT_MS || 900000);
const EVENT_CONNECT_TIMEOUT_MS = 10000;
const BODY_LIMIT_BYTES = 12 * 1024 * 1024;
const HEARTBEAT_MS = 10000;

// Only models whose OpenCode API metadata showed zero input/output prices are exposed.
// Free availability and quotas are controlled by the provider and can change.
const FREE_MODELS = [
  { id: 'seaglass-alpha-free', name: 'Seaglass Alpha Free' },
  { id: 'tidepool-alpha-free', name: 'Tidepool Alpha Free' },
  { id: 'hy4-flash-free', name: 'Hy4 Flash Free' },
  { id: 'iceman-free', name: 'Iceman Free' },
  { id: 'flint-40b-free', name: 'Flint 40B Free' },
  { id: 'deepseek-v4.1-flash-free', name: 'DeepSeek V4.1 Flash Free' },
  { id: 'nemotron-3.5-super-vl-free', name: 'Nemotron 3.5 Super VL Free' },
  { id: 'nemotron-3.5-lightning-free', name: 'Nemotron 3.5 Lightning Free' },
  { id: 'beam-free', name: 'Beam Free' },
  { id: 'mimo-v2.6-flash-free', name: 'MiMo V2.6 Flash Free' },
  { id: 'big-pickle', name: 'Big Pickle' },
];
const FREE_MODEL_MAP = new Map(FREE_MODELS.map((m) => [m.id, m]));

const CACHE_DIR = path.join(os.homedir(), '.cache', 'opencode-copilot-bridge-v2');
const SESSION_MAP_FILE = path.join(CACHE_DIR, 'sessions.json');
const sessionMap = new Map();
const sessionInit = new Map();
const activeSessions = new Set();
const modelCache = new Map();
const validatedSessions = new Set();
let projectDirectory = process.env.OPENCODE_DIRECTORY || '';
let serverInfo = null;
let eventHubController = null;
let eventHubTask = null;
let eventHubConnected = false;
let eventHubStopping = false;
const eventHubReadyWaiters = new Set();
const sessionEventListeners = new Map();

function nowIso() {
  return new Date().toISOString();
}

function log(message) {
  process.stdout.write(`[${nowIso()}] ${message}\n`);
}

function basicAuthHeader() {
  return `Basic ${Buffer.from(`${OPENCODE_USERNAME}:${OPENCODE_PASSWORD}`).toString('base64')}`;
}

function isAuthorized(req) {
  const authorization = req.headers.authorization || '';
  const match = /^Bearer (.+)$/i.exec(authorization);

  if (!match || !BRIDGE_API_KEY) return false;

  const supplied = Buffer.from(match[1], 'utf8');
  const expected = Buffer.from(BRIDGE_API_KEY, 'utf8');

  return supplied.length === expected.length
    && crypto.timingSafeEqual(supplied, expected);
}

function apiHeaders(extra = {}) {
  return {
    Authorization: basicAuthHeader(),
    Accept: 'application/json',
    ...extra,
  };
}

async function readResponseBody(response) {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

async function waitWithTimeout(promise, timeoutMs, message) {
  let timer;
  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(message)), timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function openCodeRequest(apiPath, options = {}, timeoutMs = 30000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error('OpenCode API request timed out')), timeoutMs);
  try {
    const response = await fetch(`${OPENCODE_API_URL}${apiPath}`, {
      ...options,
      headers: apiHeaders({ ...(options.headers || {}) }),
      signal: options.signal || controller.signal,
    });
    const body = await readResponseBody(response);
    if (!response.ok) {
      const error = new Error(`OpenCode API returned HTTP ${response.status}`);
      error.status = response.status;
      throw error;
    }
    return body;
  } finally {
    clearTimeout(timer);
  }
}

function unwrapData(value) {
  if (value && typeof value === 'object' && Object.prototype.hasOwnProperty.call(value, 'data')) {
    return value.data;
  }
  return value;
}

function loadSessionMap() {
  try {
    fs.mkdirSync(CACHE_DIR, { recursive: true, mode: 0o700 });
    if (!fs.existsSync(SESSION_MAP_FILE)) return;
    const parsed = JSON.parse(fs.readFileSync(SESSION_MAP_FILE, 'utf8'));
    for (const [key, value] of Object.entries(parsed)) {
      if (value && typeof value.sessionID === 'string') sessionMap.set(key, value);
    }
    log(`Loaded ${sessionMap.size} saved conversation-to-session mappings`);
  } catch (error) {
    log(`WARNING: Could not load saved session mappings.`);
  }
}

function saveSessionMap() {
  try {
    fs.mkdirSync(CACHE_DIR, { recursive: true, mode: 0o700 });
    const temp = `${SESSION_MAP_FILE}.${process.pid}.tmp`;
    const value = Object.fromEntries(sessionMap.entries());
    fs.writeFileSync(temp, JSON.stringify(value, null, 2), { mode: 0o600 });
    fs.renameSync(temp, SESSION_MAP_FILE);
  } catch (error) {
    log(`WARNING: Could not save session mappings.`);
  }
}

function contentToText(content) {
  if (typeof content === 'string') return content.trim();
  if (!Array.isArray(content)) return '';
  const parts = [];
  for (const part of content) {
    if (!part || typeof part !== 'object') continue;
    if (typeof part.text === 'string') parts.push(part.text);
    else if (typeof part.content === 'string') parts.push(part.content);
    else if (part.type === 'image_url' || part.type === 'image') {
      parts.push('[Image attachment was present in the IDE request; this bridge currently forwards text only.]');
    }
  }
  return parts.join('\n').trim();
}

function getLatestUserMessage(messages) {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const item = messages[i];
    if (item && item.role === 'user') {
      const text = contentToText(item.content);
      if (text) return text;
    }
  }
  return '';
}

function stableConversationKey(parsed, req, messages, latestUserText) {
  const metadata = parsed.metadata && typeof parsed.metadata === 'object' ? parsed.metadata : {};
  const explicit =
    parsed.conversation_id || parsed.conversationId || parsed.chat_id || parsed.chatId ||
    metadata.conversation_id || metadata.conversationId || metadata.chat_id || metadata.chatId ||
    req.headers['x-conversation-id'] || req.headers['x-chat-id'];
  if (explicit) return `external:${String(explicit)}`;

  // OpenAI-compatible requests do not guarantee a conversation identifier.
  // Use the first user turn as a stable fallback across requests that include history.
  const firstUser = messages.find((m) => m && m.role === 'user');
  const firstText = firstUser ? contentToText(firstUser.content) : latestUserText;
  // Do not include system/editor context in the fallback key: IDE context can change
  // between turns, while the first user turn normally remains stable.
  const signature = `${projectDirectory}\0${firstText}`;
  return `fallback:${crypto.createHash('sha256').update(signature).digest('hex').slice(0, 40)}`;
}

function titleFromPrompt(text) {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length > 72 ? `${clean.slice(0, 69)}...` : (clean || 'Copilot Chat Session');
}

async function validateSavedSession(sessionID) {
  try {
    await openCodeRequest(`/api/session/${encodeURIComponent(sessionID)}`);
    return true;
  } catch (error) {
    if (error.status === 404) return false;
    throw error;
  }
}

async function createOpenCodeSession(title) {
  const payload = {
    title: `Copilot: ${title}`,
    location: { directory: projectDirectory },
  };
  const created = unwrapData(await openCodeRequest('/api/session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  }));
  if (!created || !created.id) throw new Error('OpenCode created a session but did not return a session ID');
  return created.id;
}

async function getOrCreateSession(key, title) {
  if (sessionInit.has(key)) return sessionInit.get(key);
  const promise = (async () => {
    const saved = sessionMap.get(key);
    if (saved && saved.sessionID) {
      let valid = validatedSessions.has(saved.sessionID);
      if (!valid) {
        valid = await validateSavedSession(saved.sessionID);
        if (valid) validatedSessions.add(saved.sessionID);
      }
      if (valid) return saved.sessionID;
      sessionMap.delete(key);
      modelCache.delete(saved.sessionID);
      log(`Saved session ${saved.sessionID} no longer exists; creating a new one`);
    }

    const sessionID = await createOpenCodeSession(title);
    sessionMap.set(key, { sessionID, title, createdAt: Date.now(), directory: projectDirectory });
    validatedSessions.add(sessionID);
    saveSessionMap();
    log(`Created session ${sessionID} for ${title}`);
    return sessionID;
  })();
  sessionInit.set(key, promise);
  try {
    return await promise;
  } finally {
    sessionInit.delete(key);
  }
}

function normalizeFreeModel(requestedModel) {
  // Legitimately omitted model (`undefined`, i.e. no `model` field) -> default free model.
  // An explicitly supplied invalid type (number/object/array/null/boolean) is rejected.
  if (requestedModel !== undefined
    && (requestedModel === null || typeof requestedModel !== 'string')) {
    throw Object.assign(
      new Error('Model must be a string when provided. Choose one of the models returned by GET /v1/models.'),
      { status: 400 }
    );
  }

  let id = requestedModel === undefined ? DEFAULT_FREE_MODEL : requestedModel.trim();
  if (!id) id = DEFAULT_FREE_MODEL; // empty / whitespace-only string -> default
  id = id.replace(/^opencode\//, '');
  if (!FREE_MODEL_MAP.has(id)) {
    throw Object.assign(
      new Error(`Model "${requestedModel}" is not in the zero-cost allowlist. Choose one of the models returned by GET /v1/models.`),
      { status: 400 }
    );
  }
  return id;
}

async function setSessionModel(sessionID, modelID) {
  if (modelCache.get(sessionID) === modelID) return;
  await openCodeRequest(`/api/session/${encodeURIComponent(sessionID)}/model`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: { providerID: 'opencode', id: modelID } }),
  });
  modelCache.set(sessionID, modelID);
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function notifyEventHubReady() {
  eventHubConnected = true;
  for (const resolve of eventHubReadyWaiters) resolve();
  eventHubReadyWaiters.clear();
}

function dispatchOpenCodeEvent(event) {
  if (!event || typeof event !== 'object') return;
  if (event.type === 'server.connected') notifyEventHubReady();

  const sessionID = event.data && event.data.sessionID;
  if (!sessionID) return;
  const listeners = sessionEventListeners.get(sessionID);
  if (!listeners) return;
  for (const listener of [...listeners]) {
    try { listener(event); } catch (error) {
      log(`WARNING: Session event listener failed.`);
    }
  }
}

async function runEventHub() {
  let backoffMs = 500;
  while (!eventHubStopping) {
    const controller = new AbortController();
    eventHubController = controller;
    let hadConnection = false;
    try {
      const response = await fetch(`${OPENCODE_API_URL}/api/event`, {
        method: 'GET',
        headers: apiHeaders({ Accept: 'text/event-stream', 'Cache-Control': 'no-cache' }),
        signal: controller.signal,
      });
      if (!response.ok || !response.body) {
        throw new Error(`OpenCode event stream returned HTTP ${response.status}`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      while (!eventHubStopping) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        let boundary;
        while ((boundary = buffer.search(/\r?\n\r?\n/)) !== -1) {
          const frame = buffer.slice(0, boundary);
          const separator = buffer.slice(boundary).match(/^\r?\n\r?\n/)[0];
          buffer = buffer.slice(boundary + separator.length);
          const dataLines = frame.split(/\r?\n/)
            .filter((line) => line.startsWith('data:'));
          if (!dataLines.length) continue;
          const raw = dataLines.map((line) => line.slice(5).replace(/^ /, '')).join('\n');
          let event;
          try { event = JSON.parse(raw); } catch { continue; }
          if (event.type === 'server.connected') {
            hadConnection = true;
            backoffMs = 500;
            if (!eventHubConnected) log('OpenCode event stream connected');
          }
          dispatchOpenCodeEvent(event);
        }
      }
      if (!eventHubStopping) throw new Error('OpenCode event stream closed');
    } catch (error) {
      eventHubConnected = false;
      if (!eventHubStopping) {
        log(`WARNING: Event stream ${hadConnection ? 'disconnected' : 'connection failed'}; reconnecting in ${backoffMs} ms`);
      }
    } finally {
      if (eventHubController === controller) eventHubController = null;
      eventHubConnected = false;
    }
    if (!eventHubStopping) {
      await delay(backoffMs);
      backoffMs = Math.min(backoffMs * 2, 15000);
    }
  }
}

function startEventHub() {
  if (!eventHubTask) eventHubTask = runEventHub();
}

async function waitForEventHubReady(timeoutMs = EVENT_CONNECT_TIMEOUT_MS) {
  if (eventHubConnected) return;
  let resolveReady;
  const ready = new Promise((resolve) => {
    resolveReady = resolve;
    eventHubReadyWaiters.add(resolveReady);
  });
  try {
    await waitWithTimeout(ready, timeoutMs, 'Timed out connecting to OpenCode event stream');
  } finally {
    eventHubReadyWaiters.delete(resolveReady);
  }
}

function subscribeToSession(sessionID, onEvent) {
  let listeners = sessionEventListeners.get(sessionID);
  if (!listeners) {
    listeners = new Set();
    sessionEventListeners.set(sessionID, listeners);
  }
  listeners.add(onEvent);
  return () => {
    const current = sessionEventListeners.get(sessionID);
    if (!current) return;
    current.delete(onEvent);
    if (current.size === 0) sessionEventListeners.delete(sessionID);
  };
}

function createSessionExecutionTracker(sessionID, onDelta) {
  let resolveFinished;
  let settled = false;
  let textDeltaCount = 0;
  const finished = new Promise((resolve) => { resolveFinished = resolve; });
  const finish = (result) => {
    if (settled) return;
    settled = true;
    resolveFinished(result);
  };
  const unsubscribe = subscribeToSession(sessionID, (event) => {
    const data = event.data || {};
    if (event.type === 'session.text.delta' && typeof data.delta === 'string') {
      textDeltaCount += 1;
      onDelta(data.delta);
    } else if (event.type === 'session.execution.succeeded') {
      finish({ ok: true, source: 'event-stream' });
    } else if (event.type === 'session.execution.failed') {
      finish({ ok: false, error: data.error || event.error || 'OpenCode execution failed', source: 'event-stream' });
    } else if (event.type === 'session.execution.interrupted') {
      finish({ ok: false, error: data.error || 'OpenCode execution was interrupted', source: 'event-stream' });
    }
  });
  return { finished, unsubscribe, get textDeltaCount() { return textDeltaCount; } };
}

async function waitForOpenCodeSession(sessionID) {
  await openCodeRequest(
    `/api/experimental/session/${encodeURIComponent(sessionID)}/wait`,
    { method: 'POST' },
    BRIDGE_TIMEOUT_MS + 5000,
  );
  return { ok: true, source: 'wait-api' };
}

async function getLatestAssistantMessage(sessionID, requestStart = 0) {
  try {
    const result = unwrapData(await openCodeRequest(
      `/api/session/${encodeURIComponent(sessionID)}/message?limit=30&order=desc`,
    ));
    if (!Array.isArray(result)) return null;
    for (const message of result) {
      if (!message || message.type !== 'assistant') continue;
      const createdAt = Number(message.time && message.time.created || 0);
      if (requestStart && createdAt && createdAt < requestStart - 3000) continue;
      const textParts = Array.isArray(message.content)
        ? message.content.filter((part) => part && part.type === 'text').map((part) => part.text || '')
        : [];
      const text = textParts.join('');
      const error = message.error ? JSON.stringify(message.error) : '';
      return { text, error, model: message.model && message.model.id, cost: message.cost, createdAt };
    }
  } catch (error) {
    log(`WARNING: Could not retrieve final assistant message.`);
  }
  return null;
}

function makeCompletionText(text, error) {
  if (text) return text;
  if (error) {
    return 'The upstream OpenCode task failed. Check the gateway and OpenCode server logs for details.';
  }
  return 'OpenCode finished without returning text. Check the OpenCode server logs for details.';
}

function completionChunk(id, model, delta, finishReason = null) {
  return {
    id,
    object: 'chat.completion.chunk',
    created: Math.floor(Date.now() / 1000),
    model,
    choices: [{ index: 0, delta, finish_reason: finishReason }],
  };
}

function writeSse(res, value) {
  if (!res.destroyed && !res.writableEnded) res.write(`data: ${JSON.stringify(value)}\n\n`);
}

function finishStream(res, id, model, content, finishReason = 'stop') {
  if (res.destroyed || res.writableEnded) return;
  if (content) writeSse(res, completionChunk(id, model, { content }));
  writeSse(res, completionChunk(id, model, {}, finishReason));
  res.write('data: [DONE]\n\n');
  res.end();
}

function sendJsonError(res, status, message) {
  if (res.headersSent) {
    finishStream(
      res,
      'chatcmpl-error',
      'unknown',
      '\n\nThe gateway could not complete the request. Check the gateway and OpenCode server logs.',
      'stop'
    );
    return;
  }
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify({ error: { message, type: 'opencode_bridge_error' } }));
}

async function readJsonRequest(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > BODY_LIMIT_BYTES) throw Object.assign(new Error('Request body exceeds 12 MB'), { status: 413 });
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  try {
    return JSON.parse(raw);
  } catch {
    throw Object.assign(new Error('Request body is not valid JSON'), { status: 400 });
  }
}

async function handleCompletion(req, res) {
  const parsed = await readJsonRequest(req);
  const messages = Array.isArray(parsed.messages) ? parsed.messages : [];
  const latestUserText = getLatestUserMessage(messages);
  if (!latestUserText) throw Object.assign(new Error('No non-empty user message was found in the Copilot request'), { status: 400 });

  const requestedModel = normalizeFreeModel(parsed.model);
  const modelLabel = `opencode/${requestedModel}`;
  const isStream = Boolean(parsed.stream);
  const key = stableConversationKey(parsed, req, messages, latestUserText);
  const title = titleFromPrompt(messages.find((m) => m && m.role === 'user')
    ? contentToText(messages.find((m) => m && m.role === 'user').content)
    : latestUserText);
  const sessionID = await getOrCreateSession(key, title);

  if (activeSessions.has(sessionID)) {
    throw Object.assign(new Error('This Copilot conversation already has a task running. Wait for it to finish before sending another prompt.'), { status: 409 });
  }

  // Reserve synchronously before awaiting the server check to close the local race
  // where two requests could otherwise pass the same active-session check.
  activeSessions.add(sessionID);
  try {
    const active = unwrapData(await openCodeRequest('/api/session/active')) || {};
    if (Object.prototype.hasOwnProperty.call(active, sessionID)) {
      throw Object.assign(new Error('OpenCode is still working in this session. Wait for it to finish before sending another prompt.'), { status: 409 });
    }
  } catch (error) {
    activeSessions.delete(sessionID);
    throw error;
  }

  const requestStart = Date.now();
  const completionID = `chatcmpl-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
  let streamedText = '';
  let firstTokenAt = 0;
  let heartbeat = null;
  let executionTracker = null;

  try {
    await setSessionModel(sessionID, requestedModel);
    await waitForEventHubReady(EVENT_CONNECT_TIMEOUT_MS);
    executionTracker = createSessionExecutionTracker(sessionID, (delta) => {
      streamedText += delta;
      if (!firstTokenAt) {
        firstTokenAt = Date.now();
        log(`First text delta after ${firstTokenAt - requestStart} ms | ${modelLabel}`);
      }
      if (isStream) writeSse(res, completionChunk(completionID, modelLabel, { content: delta }));
    });

    if (isStream) {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      });
      writeSse(res, completionChunk(completionID, modelLabel, { role: 'assistant' }));
      heartbeat = setInterval(() => {
        if (!res.destroyed && !res.writableEnded) res.write(': keep-alive\n\n');
      }, HEARTBEAT_MS);
    }

    await openCodeRequest(`/api/session/${encodeURIComponent(sessionID)}/prompt`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: latestUserText }),
    }, 30000);

    log(`Queued request | session ${sessionID} | ${modelLabel} | ${latestUserText.length} chars`);

    let outcome;
    try {
      // The wait endpoint is a completion backstop if the live SSE connection drops.
      // The event hub remains responsible for sending text deltas as they arrive.
      const waitApi = waitForOpenCodeSession(sessionID).catch((error) => {
        log(`WARNING: OpenCode wait endpoint unavailable.`);
        return executionTracker.finished;
      });
      outcome = await waitWithTimeout(
        Promise.race([executionTracker.finished, waitApi]),
        BRIDGE_TIMEOUT_MS,
        `Timed out after ${Math.round(BRIDGE_TIMEOUT_MS / 60000)} minutes. OpenCode may still be running.`,
      );
    } catch (error) {
      outcome = { ok: false, timeout: true, error: error.message };
    }

    if (heartbeat) clearInterval(heartbeat);

    // Always recover the final assistant message. If SSE disconnected mid-answer,
    // append only the missing suffix instead of losing the rest of the response.
    const finalMessage = await getLatestAssistantMessage(sessionID, requestStart);
    const finalText = finalMessage && finalMessage.text ? finalMessage.text : '';
    let recoveredSuffix = '';
    if (finalText && streamedText && finalText.startsWith(streamedText)) {
      recoveredSuffix = finalText.slice(streamedText.length);
    } else if (finalText && !streamedText) {
      recoveredSuffix = finalText;
    } else if (finalText && streamedText && finalText !== streamedText) {
      recoveredSuffix = `\n\n[Recovered final response]\n${finalText}`;
    }
    let responseText = streamedText + recoveredSuffix;

    if (outcome.timeout) {
      responseText = finalText
        ? `${finalText}\n\n[Bridge notice: the wait limit was reached; OpenCode may still be running.]`
        : makeCompletionText('', outcome.error);
    } else if (!outcome.ok) {
      const detail = 'OpenCode execution failed. Check the gateway and OpenCode server logs.';
      responseText = finalText
        ? `${finalText}\n\n[OpenCode execution issue: ${typeof detail === 'string' ? detail : JSON.stringify(detail)}]`
        : makeCompletionText(finalMessage && finalMessage.text, detail);
    } else if (finalMessage && finalMessage.error) {
      responseText = responseText
        ? `${responseText}\n\n[OpenCode reported an execution issue. Check the gateway and OpenCode server logs.]`
        : makeCompletionText('', 'Execution failed');
    } else if (!responseText) {
      responseText = makeCompletionText('', 'No assistant text was returned');
    }

    if (isStream) {
      // Only send text that has not already arrived through live deltas.
      // This also recovers the missing suffix when the event connection dropped.
      const extra = responseText.startsWith(streamedText)
        ? responseText.slice(streamedText.length)
        : responseText;
      finishStream(res, completionID, modelLabel, extra);
    } else {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({
        id: completionID,
        object: 'chat.completion',
        created: Math.floor(Date.now() / 1000),
        model: modelLabel,
        choices: [{ index: 0, message: { role: 'assistant', content: responseText }, finish_reason: 'stop' }],
      }));
    }

    log(`Completed | session ${sessionID} | ${modelLabel} | ${Date.now() - requestStart} ms | first token ${firstTokenAt ? `${firstTokenAt - requestStart} ms` : 'none'} | ${responseText.length} chars | ${outcome.ok ? 'success' : outcome.timeout ? 'timeout' : 'execution issue'}`);
  } finally {
    if (heartbeat) clearInterval(heartbeat);
    if (executionTracker) executionTracker.unsubscribe();
    activeSessions.delete(sessionID);
  }
}

function sendModels(res) {
  res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify({
    object: 'list',
    data: FREE_MODELS.map((model) => ({
      id: `opencode/${model.id}`,
      object: 'model',
      created: 0,
      owned_by: 'opencode',
      name: model.name,
    })),
  }));
}

const bridge = http.createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method === 'GET' && req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({
      status: 'ok',
      bridge: 'opencode-bridge-v2.1',
      defaultModel: `opencode/${DEFAULT_FREE_MODEL}`,
      freeModelCount: FREE_MODELS.length,
    }));
    return;
  }

  if (
    (req.method === 'GET' && req.url === '/v1/models')
    || (req.method === 'POST' && req.url === '/v1/chat/completions')
  ) {
    if (!isAuthorized(req)) {
      res.writeHead(401, {
        'Content-Type': 'application/json; charset=utf-8',
        'WWW-Authenticate': 'Bearer realm="OpenCode Universal Agent Gateway"',
      });
      res.end(JSON.stringify({
        error: {
          message: 'Missing or invalid gateway API key.',
          type: 'authentication_error',
        },
      }));
      return;
    }
  }

  if (req.method === 'GET' && req.url === '/v1/models') {
    sendModels(res);
    return;
  }

  if (req.method === 'POST' && req.url === '/v1/chat/completions') {
    try {
      await handleCompletion(req, res);
    } catch (error) {
      const status = Number.isInteger(error.status)
        && [400, 409, 413].includes(error.status)
        ? error.status
        : 502;

      const safeClientError = status !== 502;

      log(`Request failed | HTTP ${status} | ${safeClientError ? error.message : 'Upstream or internal failure'}`);

      sendJsonError(
        res,
        status,
        safeClientError
          ? error.message
          : 'The gateway could not complete the request. Check the gateway and OpenCode server logs.'
      );
    }
    return;
  }

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Allow': 'GET, POST, OPTIONS',
    });
    res.end();
    return;
  }

  res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify({ error: { message: 'Not found' } }));
});

async function initialize() {
  if (!OPENCODE_PASSWORD) {
    throw new Error('OPENCODE_PASSWORD is not set. Start the bridge with the same password used by `opencode serve`.');
  }
  if (Buffer.byteLength(BRIDGE_API_KEY, 'utf8') < 32) {
    throw new Error('BRIDGE_API_KEY must contain at least 32 bytes. Generate a secure key before starting the gateway.');
  }
  if (!FREE_MODEL_MAP.has(DEFAULT_FREE_MODEL)) {
    throw new Error(`DEFAULT_FREE_MODEL "${DEFAULT_FREE_MODEL}" is not in the zero-cost allowlist`);
  }

  serverInfo = unwrapData(await openCodeRequest('/api/info'));
  const location = unwrapData(await openCodeRequest('/api/location'));
  if (!projectDirectory) projectDirectory = location && location.directory;
  if (!projectDirectory) throw new Error('Could not determine the OpenCode project directory. Set OPENCODE_DIRECTORY explicitly.');

  loadSessionMap();
  startEventHub();
  await waitForEventHubReady(EVENT_CONNECT_TIMEOUT_MS);
  bridge.listen(BRIDGE_PORT, BRIDGE_HOST, () => {
    log(`OpenCode Bridge v2.1 listening at http://${BRIDGE_HOST}:${BRIDGE_PORT}`);
    log(`OpenCode server: ${OPENCODE_API_URL} | version ${serverInfo && serverInfo.version || 'unknown'}`);
    log(`Workspace: ${projectDirectory}`);
    log(`Default model: opencode/${DEFAULT_FREE_MODEL} | ${FREE_MODELS.length} zero-cost models allowlisted`);
    log('Existing bridge can remain on port 4015. V2 uses port 4016.');
  });
}

initialize().catch((error) => {
  process.stderr.write(`FATAL: ${error.message}\n`);
  process.exit(1);
});

function shutdown(signal) {
  log(`Received ${signal}; shutting down bridge`);
  eventHubStopping = true;
  if (eventHubController) eventHubController.abort();
  bridge.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 5000).unref();
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
