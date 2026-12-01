import assert from 'node:assert/strict';
import test from 'node:test';

import type {
  AppStorage,
  ThemePreference,
} from '../ports/storage';
import { ProfileService } from './profile';

class MemoryStorage implements AppStorage {
  deviceId?: string;
  heartRateDeviceId?: string;
  age = 35;
  theme?: ThemePreference;
  ageReads = 0;

  loadDeviceId(): string | undefined {
    return this.deviceId;
  }
  saveDeviceId(deviceId: string): void {
    this.deviceId = deviceId;
  }
  loadHeartRateDeviceId(): string | undefined {
    return this.heartRateDeviceId;
  }
  saveHeartRateDeviceId(deviceId: string): void {
    this.heartRateDeviceId = deviceId;
  }
  clearHeartRateDeviceId(): void {
    this.heartRateDeviceId = undefined;
  }
  loadAge(): number {
    this.ageReads += 1;
    return this.age;
  }
  saveAge(age: number): number {
    this.age = Math.min(100, Math.max(10, Math.round(age)));
    return this.age;
  }
  loadTheme(): ThemePreference | undefined {
    return this.theme;
  }
  saveTheme(theme: ThemePreference): void {
    this.theme = theme;
  }
}

test('reads age once and serves cached values', () => {
  const storage = new MemoryStorage();
  storage.age = 41;
  const profile = new ProfileService(storage);
  assert.equal(storage.ageReads, 1);
  profile.getAge();
  profile.getAge();
  assert.equal(storage.ageReads, 1);
});

test('saves clamped age and updates the cache', () => {
  const storage = new MemoryStorage();
  const profile = new ProfileService(storage);
  assert.equal(profile.setAge(140), 100);
  assert.equal(profile.getAge(), 100);
});
