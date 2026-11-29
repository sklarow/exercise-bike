import assert from 'node:assert/strict';
import test from 'node:test';

import { HEART_RATE_CONFIG } from '../../../src/config/heart-rate.config';
import { STORAGE_KEYS } from '../config/app.config';
import { LocalStorageAppStorage } from './local-storage';

class MemoryStorage {
  readonly values = new Map<string, string>();
  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }
}

test('defaults age and persists clamped values', () => {
  const memory = new MemoryStorage();
  const storage = new LocalStorageAppStorage(memory);
  assert.equal(storage.loadAge(), HEART_RATE_CONFIG.defaultAge);
  assert.equal(storage.saveAge(200), HEART_RATE_CONFIG.maxAge);
  assert.equal(storage.loadAge(), HEART_RATE_CONFIG.maxAge);
  assert.equal(storage.saveAge(Number.NaN), HEART_RATE_CONFIG.defaultAge);
});

test('normalizes device and theme values', () => {
  const memory = new MemoryStorage();
  const storage = new LocalStorageAppStorage(memory);
  assert.equal(storage.loadDeviceId(), undefined);
  storage.saveDeviceId('  bike-1  ');
  assert.equal(storage.loadDeviceId(), 'bike-1');
  storage.saveDeviceId('   ');
  assert.equal(storage.loadDeviceId(), undefined);

  assert.equal(storage.loadTheme(), undefined);
  storage.saveTheme('dark');
  assert.equal(storage.loadTheme(), 'dark');
  memory.setItem(STORAGE_KEYS.theme, 'blue');
  assert.equal(storage.loadTheme(), undefined);
});
