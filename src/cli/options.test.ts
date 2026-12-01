import assert from 'node:assert/strict';
import test from 'node:test';

import { CLI_CONFIG } from '../config/cli.config';
import { parseOptions } from './options';

test('defaults to the configured scan duration', () => {
  assert.deepEqual(parseOptions([]), {
    timeoutMs: CLI_CONFIG.defaultScanMs,
    json: false,
    raw: false,
  });
});

test('parses name, timeout, json, and raw flags', () => {
  assert.deepEqual(
    parseOptions([
      '--name',
      'YESOUL 2802298',
      '--timeout',
      '2.5',
      '--json',
      '--raw',
    ]),
    {
      name: 'YESOUL 2802298',
      timeoutMs: 2500,
      json: true,
      raw: true,
    },
  );
});

test('accepts a caller-supplied default timeout', () => {
  assert.equal(parseOptions([], 1234).timeoutMs, 1234);
});

test('rejects a missing --name value', () => {
  assert.throws(() => parseOptions(['--name']), /--name needs a value/);
});

test('rejects a non-positive or non-numeric --timeout', () => {
  for (const value of ['0', '-1', 'abc']) {
    assert.throws(
      () => parseOptions(['--timeout', value]),
      /--timeout needs a positive number of seconds/,
    );
  }
  assert.throws(
    () => parseOptions(['--timeout']),
    /--timeout needs a positive number of seconds/,
  );
});

test('rejects unknown options', () => {
  assert.throws(() => parseOptions(['--bogus']), /Unknown option: --bogus/);
});
