import assert from 'node:assert/strict';
import test from 'node:test';

import { mixHex } from '../../../src/format/color';
import type { ThemeTokens } from './config';
import { heartRateColor, zoneColor } from './zone-colors';

const TOKENS = {
  mode: 'dark',
  hrZones: ['#5bc8ff', '#2fd66f', '#ffe14d', '#ff9a3d', '#ff4d4d'],
  hrZoneMuted: '#898781',
  confetti: [],
  render: {},
} as unknown as ThemeTokens;

test('zone colours follow the five-zone palette tokens', () => {
  assert.equal(zoneColor(1, TOKENS), '#5bc8ff');
  assert.equal(zoneColor(2, TOKENS), '#2fd66f');
  assert.equal(zoneColor(3, TOKENS), '#ffe14d');
  assert.equal(zoneColor(4, TOKENS), '#ff9a3d');
  assert.equal(zoneColor(5, TOKENS), '#ff4d4d');
  assert.equal(zoneColor(0, TOKENS), '#898781');
});

test('heart-rate colour runs continuously through the zone tokens', () => {
  assert.equal(heartRateColor(100, 200, TOKENS), '#5bc8ff'); // 50%
  assert.equal(heartRateColor(150, 200, TOKENS), '#ffe14d'); // 75%
  assert.equal(heartRateColor(200, 200, TOKENS), '#ff4d4d'); // 100%
  assert.equal(mixHex('#000000', '#ffffff', 0.5), '#808080');
});
