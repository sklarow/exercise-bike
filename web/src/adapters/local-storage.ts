import type {
  LegacyProfileData,
  ProfileDocument,
} from '../../../src/domain/profile/types';
import type { ProfileStore, ProfileStoreLoad } from '../../../src/ports/profile-store';
import type {
  AppStorage,
  ThemePreference,
} from '../../../src/ports/storage';
import { STORAGE_KEYS } from '../config/app.config';

interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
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

function remove(storage: StorageLike, key: string): void {
  try {
    storage.removeItem(key);
  } catch {
    // Preferences are best-effort in privacy-restricted browsers.
  }
}

/** localStorage-backed implementation of the typed preferences port. */
export class LocalStorageAppStorage implements AppStorage {
  constructor(private readonly storage: StorageLike) {}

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

function trimmedOrUndefined(value: string | null): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

/**
 * Multi-profile document store. The profile service owns validation/migration;
 * this adapter only reads/writes JSON and exposes legacy single-profile values.
 */
export class LocalStorageProfileStore implements ProfileStore {
  constructor(private readonly storage: StorageLike) {}

  load(): ProfileStoreLoad {
    const raw = read(this.storage, STORAGE_KEYS.profileDocument);
    let profileDocument: ProfileDocument | undefined;
    if (raw !== null) {
      try {
        const parsed: unknown = JSON.parse(raw);
        if (
          typeof parsed === 'object' &&
          parsed !== null &&
          !Array.isArray(parsed)
        ) {
          profileDocument = parsed as ProfileDocument;
        } else {
          write(this.storage, STORAGE_KEYS.profileBackup, raw);
        }
      } catch {
        write(this.storage, STORAGE_KEYS.profileBackup, raw);
      }
    }

    const ageRaw = read(this.storage, STORAGE_KEYS.age);
    const age = ageRaw !== null ? Number(ageRaw) : undefined;
    const bikeDeviceId = trimmedOrUndefined(
      read(this.storage, STORAGE_KEYS.deviceId),
    );
    const heartRateDeviceId = trimmedOrUndefined(
      read(this.storage, STORAGE_KEYS.heartRateDeviceId),
    );
    const legacy: LegacyProfileData = {
      ...(age !== undefined && Number.isFinite(age) ? { age } : {}),
      ...(bikeDeviceId ? { bikeDeviceId } : {}),
      ...(heartRateDeviceId ? { heartRateDeviceId } : {}),
    };
    const hasLegacy =
      legacy.age !== undefined ||
      legacy.bikeDeviceId !== undefined ||
      legacy.heartRateDeviceId !== undefined;
    return {
      ...(profileDocument ? { profileDocument } : {}),
      ...(hasLegacy ? { legacy } : {}),
    };
  }

  save(profileDocument: ProfileDocument): boolean {
    try {
      this.storage.setItem(
        STORAGE_KEYS.profileDocument,
        JSON.stringify(profileDocument),
      );
      return true;
    } catch {
      return false;
    }
  }

  clearLegacy(): void {
    remove(this.storage, STORAGE_KEYS.age);
    remove(this.storage, STORAGE_KEYS.deviceId);
    remove(this.storage, STORAGE_KEYS.heartRateDeviceId);
  }
}

export function createLocalStorageProfileStore(): ProfileStore {
  return new LocalStorageProfileStore(window.localStorage);
}
