'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const PROJECT_DIR = path.join(__dirname, '..');
const LAUNCHER = path.join(PROJECT_DIR, 'bin/start-bridge.sh');

// Configuration keys understood by bin/start-bridge.sh. They are stripped from
// the inherited environment so host settings cannot leak into the tests; only
// values from the temporary configuration file (or explicit overrides) apply.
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

function runLauncher(configContents) {
  const tempDir = fs.mkdtempSync(
    path.join(os.tmpdir(), 'opencode-launcher-test-')
  );

  try {
    const configPath = path.join(tempDir, 'bridge.env');

    if (configContents !== null) {
      fs.writeFileSync(configPath, configContents, { mode: 0o600 });
    }

    const env = { ...process.env };
    for (const key of GATEWAY_ENV_KEYS) delete env[key];

    return spawnSync('bash', [LAUNCHER], {
      encoding: 'utf8',
      timeout: 5000,
      env: {
        ...env,
        BRIDGE_ENV_FILE: configPath,
        HOME: tempDir,
      },
    });
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

test('missing configuration file is rejected', () => {
  const result = runLauncher(null);

  assert.notEqual(result.status, 0);
  assert.match(result.stderr + result.stdout, /Configuration file not found/);
});

test('missing OpenCode password is rejected', () => {
  const result = runLauncher('BRIDGE_API_KEY=test-only-key-0123456789-abcdef0123456789\n');

  assert.notEqual(result.status, 0);
  assert.match(result.stderr + result.stdout, /OPENCODE_PASSWORD is missing/);
});

test('missing gateway API key is rejected', () => {
  const result = runLauncher('OPENCODE_PASSWORD=test-only-password\n');

  assert.notEqual(result.status, 0);
  assert.match(result.stderr + result.stdout, /BRIDGE_API_KEY is missing/);
});

test('unsupported configuration key is rejected', () => {
  const result = runLauncher(
    'OPENCODE_PASSWORD=test-only-password\n' +
    'BRIDGE_API_KEY=test-only-key-0123456789-abcdef\n' +
    'UNSUPPORTED_SETTING=value\n'
  );

  assert.notEqual(result.status, 0);
  assert.match(result.stderr + result.stdout, /Unsupported configuration key/);
});

test('invalid configuration syntax is rejected', () => {
  const result = runLauncher(
    'OPENCODE_PASSWORD=test-only-password\n' +
    'BRIDGE_API_KEY=test-only-key-0123456789-abcdef\n' +
    'INVALID CONFIG LINE\n'
  );

  assert.notEqual(result.status, 0);
  assert.match(result.stderr + result.stdout, /Invalid configuration line/);
});

test('valid configuration passes launcher validation', () => {
  const result = runLauncher(
    'OPENCODE_PASSWORD=test-only-password\n' +
    'BRIDGE_API_KEY=test-only-key-0123456789-abcdef0123456789\n' +
    'OPENCODE_API_URL=http://127.0.0.1:1\n' +
    'BRIDGE_PORT=0\n'
  );

  const output = result.stdout + result.stderr;

  assert.match(output, /Starting OpenCode Universal Agent Gateway/);
  assert.doesNotMatch(
    output,
    /OPENCODE_PASSWORD is missing|BRIDGE_API_KEY is missing|Unsupported configuration key|Invalid configuration line|Configuration file not found/
  );
});

test('short BRIDGE_API_KEY is rejected by the launcher (minimum 32 bytes)', () => {
  const shortKey = 'test-only-key-0123456789-abcdef'; // 31 bytes
  const result = runLauncher(
    'OPENCODE_PASSWORD=test-only-password\n' +
    `BRIDGE_API_KEY=${shortKey}\n`
  );

  assert.notEqual(result.status, 0);
  const output = result.stderr + result.stdout;
  assert.match(output, /BRIDGE_API_KEY must contain at least 32 bytes/);
  assert.ok(!output.includes(shortKey), 'key value must not be printed');
});

test('32-byte BRIDGE_API_KEY passes launcher key-length validation', () => {
  // 'test-only-key-0123456789-abcdef0123456789' is 43 bytes; build an exactly-32-byte dummy.
  const key32 = 'k'.repeat(32);
  const result = runLauncher(
    'OPENCODE_PASSWORD=test-only-password\n' +
    `BRIDGE_API_KEY=${key32}\n` +
    'OPENCODE_API_URL=http://127.0.0.1:1\n' +
    'BRIDGE_PORT=0\n'
  );

  const output = result.stdout + result.stderr;
  assert.doesNotMatch(output, /BRIDGE_API_KEY must contain at least 32 bytes/);
  assert.match(output, /Starting OpenCode Universal Agent Gateway/);
  assert.ok(!output.includes(key32), 'key value must not be printed');
});
