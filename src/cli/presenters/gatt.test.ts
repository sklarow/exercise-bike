import assert from 'node:assert/strict';
import test from 'node:test';

import type { GattTree } from '../../ports/gatt';
import { describeGattValue, presentGattTree } from './gatt';

function bytes(values: number[]): Uint8Array {
  return new Uint8Array(values);
}

function text(value: string): Uint8Array {
  return new TextEncoder().encode(value);
}

test('decodes battery and string values', () => {
  assert.equal(describeGattValue('2a19', bytes([79])), '79 %');
  assert.equal(
    describeGattValue('2a29', text('YESOUL\u0000 ')),
    '"YESOUL"',
  );
});

test('decodes FTMS feature bits', () => {
  assert.equal(
    describeGattValue('2acc', bytes([1, 0, 0, 0, 2, 0, 0, 0])),
    'machine=0x00000001 (Average Speed); target=0x00000002 (Target Inclination)',
  );
  assert.equal(describeGattValue('2acc', bytes([0, 0])), '00 00');
});

test('decodes supported ranges', () => {
  assert.equal(
    describeGattValue('2ad4', bytes([0x10, 0x27, 0x20, 0x4e, 0x0a, 0x00])),
    '100.00 - 200.00 km/h, increment 0.10',
  );
  assert.equal(
    describeGattValue('2ad5', bytes([0xce, 0xff, 0xec, 0xff, 0x05, 0x00])),
    '-5.0 - -2.0 %, increment 0.5',
  );
  assert.equal(
    describeGattValue('2ad6', bytes([0xce, 0xff, 0xec, 0xff, 0x05, 0x00])),
    '-5.0 - -2.0, increment 0.5',
  );
  assert.equal(
    describeGattValue('2ad7', bytes([80, 180, 1])),
    '80 - 180 bpm, increment 1',
  );
  assert.equal(
    describeGattValue('2ad8', bytes([0x9c, 0xff, 0x64, 0x00, 0x05, 0x00])),
    '-100 - 100 W, increment 5',
  );
});

test('decodes training status and falls back to hex', () => {
  assert.equal(describeGattValue('2ad3', bytes([0, 0x02])), 'Warming Up (0x02)');
  assert.equal(
    describeGattValue('2ad3', bytes([1, 0x01])),
    'Idle (0x01) (string follows)',
  );
  assert.equal(describeGattValue('2ad3', bytes([0])), '00');
  assert.equal(describeGattValue('ffff', bytes([0xde, 0xad])), 'de ad');
});

test('decodes heart-rate measurements and body sensor location', () => {
  assert.equal(
    describeGattValue('2a37', bytes([0x16, 132, 0x00, 0x04])),
    '132 bpm (contact, RR 1000.0 ms)',
  );
  assert.equal(
    describeGattValue('2a37', bytes([0x02, 80])),
    '80 bpm (no contact)',
  );
  assert.equal(describeGattValue('2a37', bytes([0])), '00');
  assert.equal(describeGattValue('2a38', bytes([1])), 'Chest');
  assert.equal(describeGattValue('2a38', bytes([9])), 'Unknown (9)');
});

test('renders the tree and device summary', () => {
  const tree: GattTree = {
    deviceName: 'YESOUL2802298',
    descriptorDiscoveryUnavailable: false,
    services: [
      {
        uuid: '180a',
        characteristics: [
          {
            uuid: '2a29',
            properties: ['read'],
            descriptors: [{ uuid: '2902' }],
            value: text('YESOUL'),
          },
          {
            uuid: '2a24',
            properties: ['read'],
            descriptors: [],
            value: text('S3'),
          },
          {
            uuid: '2a25',
            properties: ['read'],
            descriptors: [],
            valueError: 'read 0x2a25 timed out after 5000 ms',
          },
        ],
      },
      {
        uuid: '1826',
        characteristics: [
          {
            uuid: '2acc',
            properties: ['read'],
            descriptors: [],
            value: bytes([1, 0, 0, 0, 2, 0, 0, 0]),
          },
          {
            uuid: '2ad4',
            properties: ['read'],
            descriptors: [],
            value: bytes([0x10, 0x27, 0x20, 0x4e, 0x0a, 0x00]),
          },
          {
            uuid: '2ad2',
            properties: ['notify'],
            descriptors: [],
          },
        ],
      },
      { uuid: 'fff0', characteristics: [] },
    ],
  };

  const lines = presentGattTree(tree);
  const textOutput = lines.join('\n');

  assert.equal(lines[0], '');
  assert.equal(
    lines[1],
    'Discovered 3 service(s) on YESOUL2802298',
  );
  assert.ok(textOutput.includes('Service 0x180a  Device Information'));
  assert.ok(
    textOutput.includes(
      '  Characteristic 0x2a29  Manufacturer Name String  [read]',
    ),
  );
  assert.ok(
    textOutput.includes(
      '    Descriptor 0x2902  Client Characteristic Configuration',
    ),
  );
  assert.ok(textOutput.includes('    value: "YESOUL"'));
  assert.ok(
    textOutput.includes(
      '    value: <read 0x2a25 timed out after 5000 ms>',
    ),
  );
  assert.ok(textOutput.includes('Service 0x1826  Fitness Machine (FTMS)'));
  assert.ok(
    textOutput.includes('  Characteristic 0x2ad2  Indoor Bike Data  [notify]'),
  );
  assert.ok(textOutput.includes('Service 0xfff0  Yesoul legacy service'));
  assert.ok(textOutput.includes('Summary'));
  assert.ok(textOutput.includes('  FTMS service (0x1826):      yes'));
  assert.ok(textOutput.includes('  Yesoul legacy (0xFFF0):     yes'));
  assert.ok(textOutput.includes('  Manufacturer:               YESOUL'));
  assert.ok(textOutput.includes('  Model:                      S3'));
  assert.ok(
    textOutput.includes(
      '  FTMS features:              machine=0x00000001 (Average Speed); target=0x00000002 (Target Inclination)',
    ),
  );
  assert.ok(
    textOutput.includes(
      `  ${'Supported speed range'.padEnd(28)}100.00 - 200.00 km/h, increment 0.10`,
    ),
  );
  assert.ok(
    !textOutput.includes(
      '(FTMS Feature characteristic is present but was not readable)',
    ),
  );
});

test('notes descriptor discovery and unreadable FTMS features', () => {
  const tree: GattTree = {
    deviceName: 'YESOUL',
    descriptorDiscoveryUnavailable: true,
    services: [{ uuid: '1826', characteristics: [] }],
  };
  const textOutput = presentGattTree(tree).join('\n');
  assert.ok(
    textOutput.includes(
      '(descriptor discovery is not available on this platform)',
    ),
  );
  assert.ok(
    textOutput.includes(
      '(FTMS Feature characteristic is present but was not readable)',
    ),
  );
});
