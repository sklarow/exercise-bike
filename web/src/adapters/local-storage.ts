import { HEART_RATE_CONFIG } from '../../../src/config/heart-rate.config';
import { clampAge } from '../../../src/domain/metrics/heart-rate';
import type {
  AppStorage,
  ThemePreference,
} from '../../../src/ports/storage';
import { STORAGE_KEYS } from '../config/app.config';

interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function read(storage: StorageLike, key: string): string | null {
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

function write(storage: StorageLike, key: string, value: string): void {
  try {
    storage.setItem(key, value);
  } catch {
    // Preferences are best-effort in privacy-restricted browsers.
  }
}

/** localStorage-backed implementation of the typed preferences port. */
export class LocalStorageAppStorage implements AppStorage {
  constructor(private readonly storage: StorageLike) {}

  loadDeviceId(): string | undefined {
    const value = read(this.storage, STORAGE_KEYS.deviceId)?.trim();
    return value ? value : undefined;
  }

  saveDeviceId(deviceId: string): void {
    write(this.storage, STORAGE_KEYS.deviceId, deviceId);
  }

  loadAge(): number {
    const raw = read(this.storage, STORAGE_KEYS.age);
    if (raw === null) return HEART_RATE_CONFIG.defaultAge;
    return clampAge(Number(raw));
  }

  saveAge(age: number): number {
    const value = clampAge(age);
    write(this.storage, STORAGE_KEYS.age, String(value));
    return value;
  }

  loadTheme(): ThemePreference | undefined {
    const raw = read(this.storage, STORAGE_KEYS.theme);
    return raw === 'light' || raw === 'dark' ? raw : undefined;
  }

  saveTheme(theme: ThemePreference): void {
    write(this.storage, STORAGE_KEYS.theme, theme);
  }
}

export function createLocalStorageAppStorage(): AppStorage {
  return new LocalStorageAppStorage(window.localStorage);
}
