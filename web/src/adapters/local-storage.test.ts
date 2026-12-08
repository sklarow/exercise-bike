import assert from 'node:assert/strict';
import test from 'node:test';

import type { ProfileDocument } from '../../../src/domain/profile/types';
import { STORAGE_KEYS } from '../config/app.config';
import {
  LocalStorageAppStorage,
  LocalStorageProfileStore,
} from './local-storage';

class MemoryStorage {
  readonly values = new Map<string, string>();
  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }
  removeItem(key: string): void {
    this.values.delete(key);
  }
}

test('loads and persists the theme preference', () => {
  const memory = new MemoryStorage();
  const storage = new LocalStorageAppStorage(memory);
  assert.equal(storage.loadTheme(), undefined);
  storage.saveTheme('dark');
  assert.equal(storage.loadTheme(), 'dark');
  memory.setItem(STORAGE_KEYS.theme, 'blue');
  assert.equal(storage.loadTheme(), undefined);
});

test('profile store round-trips the document and exposes legacy values', () => {
  const memory = new MemoryStorage();
  const store = new LocalStorageProfileStore(memory);
  const profileDocument: ProfileDocument = {
    version: 1,
    activeProfileId: null,
    profiles: [],
  };

  assert.deepEqual(store.load(), {});
  assert.equal(store.save(profileDocument), true);
  assert.deepEqual(store.load(), { profileDocument });

  memory.setItem(STORAGE_KEYS.age, '35');
  memory.setItem(STORAGE_KEYS.deviceId, '  bike-1  ');
  memory.setItem(STORAGE_KEYS.heartRateDeviceId, 'hr-1');
  assert.deepEqual(store.load().legacy, {
    age: 35,
    bikeDeviceId: 'bike-1',
    heartRateDeviceId: 'hr-1',
  });

  store.clearLegacy();
  assert.deepEqual(store.load(), { profileDocument });
});

test('corrupt or non-object profile JSON is backed up and ignored', () => {
  const memory = new MemoryStorage();
  const store = new LocalStorageProfileStore(memory);

  memory.setItem(STORAGE_KEYS.profileDocument, '{not json');
  assert.equal(store.load().profileDocument, undefined);
  assert.equal(memory.getItem(STORAGE_KEYS.profileBackup), '{not json');

  memory.setItem(STORAGE_KEYS.profileDocument, '[]');
  assert.equal(store.load().profileDocument, undefined);
  assert.equal(memory.getItem(STORAGE_KEYS.profileBackup), '[]');
});

test('profile store reports failed writes', () => {
  const memory = new MemoryStorage();
  const store = new LocalStorageProfileStore({
    getItem: (key) => memory.getItem(key),
    removeItem: (key) => memory.removeItem(key),
    setItem: () => {
      throw new Error('quota');
    },
  });
  assert.equal(
    store.save({ version: 1, activeProfileId: null, profiles: [] }),
    false,
  );
});
