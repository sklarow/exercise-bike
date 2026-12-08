import { MOVE_POINTS_CONFIG } from '../config/move-points.config';
import { PROFILE_CONFIG } from '../config/profile.config';
import {
  resolveAge as resolveProfileAge,
  resolveMaxHeartRate as resolveProfileMaxHeartRate,
} from '../domain/profile/age';
import { effectiveModerateWatts } from '../domain/profile/calibration';
import { isWeightReminderDue, nextWeightSnoozeUntil } from '../domain/profile/reminder';
import {
  createProfile,
  createProfileDocumentFromLegacy,
  patchProfile,
  sanitizeProfileDocument,
  withWorkout,
} from '../domain/profile/schema';
import type {
  HeartRatePreference,
  Profile,
  ProfileDocument,
  ProfileInput,
  ProfilePatch,
  WorkoutRecord,
} from '../domain/profile/types';
import type { ProfileStore } from '../ports/profile-store';
import type { WallClock } from '../ports/wall-clock';

export interface ProfilesSnapshot {
  profiles: readonly Profile[];
  activeProfileId: string | null;
  activeProfile?: Profile;
}

/**
 * Cached profile document. All mutations persist atomically through the store
 * and notify subscribers so the composition root can refresh the view state.
 */
export class ProfilesService {
  private profileDocument: ProfileDocument;
  private readonly listeners = new Set<() => void>();
  private saveError = false;

  constructor(
    private readonly store: ProfileStore,
    private readonly wallClock: WallClock,
    private readonly idFactory: () => string,
  ) {
    const loaded = store.load();
    const now = wallClock.nowEpochMs();
    const todayKey = wallClock.localDateKey(now);
    const sanitized = loaded.profileDocument
      ? sanitizeProfileDocument(loaded.profileDocument, now)
      : undefined;
    if (sanitized) {
      this.profileDocument = sanitized;
      return;
    }
    this.profileDocument = createProfileDocumentFromLegacy(
      loaded.legacy,
      now,
      idFactory(),
      todayKey,
    );
    const saved = store.save(this.profileDocument);
    this.saveError = !saved;
    if (saved && loaded.legacy) store.clearLegacy();
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  list(): readonly Profile[] {
    return this.profileDocument.profiles;
  }

  activeProfileId(): string | null {
    return this.profileDocument.activeProfileId;
  }

  active(): Profile | undefined {
    const id = this.profileDocument.activeProfileId;
    return id === null
      ? undefined
      : this.profileDocument.profiles.find((profile) => profile.id === id);
  }

  snapshot(): ProfilesSnapshot {
    const activeProfile = this.active();
    return {
      profiles: this.profileDocument.profiles,
      activeProfileId: this.profileDocument.activeProfileId,
      ...(activeProfile ? { activeProfile } : {}),
    };
  }

  hasSaveError(): boolean {
    return this.saveError;
  }

  setActive(id: string): boolean {
    if (!this.profileDocument.profiles.some((profile) => profile.id === id)) {
      return false;
    }
    if (this.profileDocument.activeProfileId === id) return true;
    this.profileDocument = { ...this.profileDocument, activeProfileId: id };
    this.persist();
    return true;
  }

  create(input: ProfileInput): Profile {
    const profile = createProfile(
      input,
      this.idFactory(),
      this.wallClock.nowEpochMs(),
    );
    this.profileDocument = {
      ...this.profileDocument,
      activeProfileId: profile.id,
      profiles: [...this.profileDocument.profiles, profile],
    };
    this.persist();
    return profile;
  }

  update(id: string, patch: ProfilePatch): Profile | undefined {
    const index = this.profileDocument.profiles.findIndex((profile) => profile.id === id);
    if (index < 0) return undefined;
    const updated = patchProfile(
      this.profileDocument.profiles[index],
      patch,
      this.wallClock.nowEpochMs(),
    );
    const profiles = [...this.profileDocument.profiles];
    profiles[index] = updated;
    this.profileDocument = { ...this.profileDocument, profiles };
    this.persist();
    return updated;
  }

  remove(id: string): boolean {
    const profiles = this.profileDocument.profiles.filter((profile) => profile.id !== id);
    if (profiles.length === this.profileDocument.profiles.length) return false;
    const activeProfileId =
      this.profileDocument.activeProfileId === id
        ? profiles[0]?.id ?? null
        : this.profileDocument.activeProfileId;
    this.profileDocument = { ...this.profileDocument, profiles, activeProfileId };
    this.persist();
    return true;
  }

  recordWorkout(record: WorkoutRecord): boolean {
    const index = this.profileDocument.profiles.findIndex(
      (profile) => profile.id === record.profileId,
    );
    if (index < 0) return false;
    const profiles = [...this.profileDocument.profiles];
    profiles[index] = withWorkout(profiles[index], record);
    this.profileDocument = { ...this.profileDocument, profiles };
    this.persist();
    return true;
  }

  markWeightUpdated(id: string, weightKg: number): Profile | undefined {
    return this.update(id, { weightKg });
  }

  snoozeWeightReminder(id: string): boolean {
    const index = this.profileDocument.profiles.findIndex((profile) => profile.id === id);
    if (index < 0) return false;
    const profiles = [...this.profileDocument.profiles];
    profiles[index] = {
      ...profiles[index],
      weightReminderSnoozedUntilEpochMs: nextWeightSnoozeUntil(
        this.wallClock.nowEpochMs(),
      ),
      updatedAtEpochMs: this.wallClock.nowEpochMs(),
    };
    this.profileDocument = { ...this.profileDocument, profiles };
    this.persist();
    return true;
  }

  weightReminderDue(id = this.profileDocument.activeProfileId): boolean {
    const profile = id
      ? this.profileDocument.profiles.find((candidate) => candidate.id === id)
      : undefined;
    return profile
      ? isWeightReminderDue(profile, this.wallClock.nowEpochMs())
      : false;
  }

  resolveAge(id = this.profileDocument.activeProfileId): number {
    const profile = this.byId(id);
    return profile
      ? resolveProfileAge(profile, this.wallClock.localDateKey(this.wallClock.nowEpochMs()))
      : PROFILE_CONFIG.defaultAge;
  }

  resolveMaxHeartRate(id = this.profileDocument.activeProfileId): number {
    const profile = this.byId(id);
    return profile
      ? resolveProfileMaxHeartRate(
          profile,
          this.wallClock.localDateKey(this.wallClock.nowEpochMs()),
        )
      : 220 - PROFILE_CONFIG.defaultAge;
  }

  moderateWatts(id = this.profileDocument.activeProfileId): number {
    const profile = this.byId(id);
    return profile
      ? effectiveModerateWatts(profile)
      : MOVE_POINTS_CONFIG.fallbackModerateWatts;
  }

  setBikeDevice(id: string, deviceId: string, name?: string): void {
    const index = this.profileDocument.profiles.findIndex((profile) => profile.id === id);
    if (index < 0) return;
    const current = this.profileDocument.profiles[index];
    const profiles = [...this.profileDocument.profiles];
    profiles[index] = {
      ...current,
      devices: {
        ...current.devices,
        bikeId: deviceId,
        ...(name ? { bikeName: name } : {}),
        lastConnectedAtEpochMs: this.wallClock.nowEpochMs(),
      },
      updatedAtEpochMs: this.wallClock.nowEpochMs(),
    };
    this.profileDocument = { ...this.profileDocument, profiles };
    this.persist();
  }

  setHeartRateDevice(id: string, deviceId: string, name?: string): void {
    const index = this.profileDocument.profiles.findIndex((profile) => profile.id === id);
    if (index < 0) return;
    const current = this.profileDocument.profiles[index];
    const profiles = [...this.profileDocument.profiles];
    profiles[index] = {
      ...current,
      devices: {
        ...current.devices,
        heartRateId: deviceId,
        ...(name ? { heartRateName: name } : {}),
        lastConnectedAtEpochMs: this.wallClock.nowEpochMs(),
      },
      updatedAtEpochMs: this.wallClock.nowEpochMs(),
    };
    this.profileDocument = { ...this.profileDocument, profiles };
    this.persist();
  }

  clearBikeDevice(id: string): void {
    this.updateDevices(id, (devices) => {
      const next = { ...devices };
      delete next.bikeId;
      delete next.bikeName;
      return next;
    });
  }

  clearHeartRateDevice(id: string): void {
    this.updateDevices(id, (devices) => {
      const next = { ...devices };
      delete next.heartRateId;
      delete next.heartRateName;
      return next;
    });
  }

  setHeartRatePreference(id: string, preference: HeartRatePreference): void {
    this.update(id, { heartRatePreference: preference });
  }

  private byId(id: string | null): Profile | undefined {
    return id === null
      ? undefined
      : this.profileDocument.profiles.find((profile) => profile.id === id);
  }

  private updateDevices(
    id: string,
    update: (devices: Profile['devices']) => Profile['devices'],
  ): void {
    const index = this.profileDocument.profiles.findIndex((profile) => profile.id === id);
    if (index < 0) return;
    const current = this.profileDocument.profiles[index];
    const profiles = [...this.profileDocument.profiles];
    profiles[index] = {
      ...current,
      devices: update(current.devices),
      updatedAtEpochMs: this.wallClock.nowEpochMs(),
    };
    this.profileDocument = { ...this.profileDocument, profiles };
    this.persist();
  }

  private persist(): void {
    this.saveError = !this.store.save(this.profileDocument);
    for (const listener of this.listeners) listener();
  }
}
