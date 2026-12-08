import type {
  LegacyProfileData,
  ProfileDocument,
} from '../domain/profile/types';

export interface ProfileStoreLoad {
  profileDocument?: ProfileDocument;
  legacy?: LegacyProfileData;
}

/**
 * Versioned profile document storage plus read-only legacy values used for a
 * one-time migration. Implementations parse JSON and never expose browser APIs
 * to the shared layers.
 */
export interface ProfileStore {
  load(): ProfileStoreLoad;
  save(profileDocument: ProfileDocument): boolean;
  clearLegacy(): void;
}
