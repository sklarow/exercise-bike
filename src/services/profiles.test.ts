import assert from 'node:assert/strict';
import test from 'node:test';

import { MILLISECONDS_PER_DAY } from '../config/profile.config';
import {
  createProfile,
  createProfileDocumentFromLegacy,
} from '../domain/profile/schema';
import type {
  LegacyProfileData,
  Profile,
  ProfileDocument,
  WorkoutRecord,
} from '../domain/profile/types';
import type { ProfileStore, ProfileStoreLoad } from '../ports/profile-store';
import { FakeWallClock } from './fake-wall-clock';
import { ProfilesService } from './profiles';

const NOW = Date.UTC(2026, 5, 14, 12);

class MemoryProfileStore implements ProfileStore {
  profileDocument?: ProfileDocument;
  legacy?: LegacyProfileData;
  failSave = false;
  saves = 0;
  legacyClears = 0;

  load(): ProfileStoreLoad {
    return {
      ...(this.profileDocument ? { profileDocument: this.profileDocument } : {}),
      ...(this.legacy ? { legacy: this.legacy } : {}),
    };
  }

  save(profileDocument: ProfileDocument): boolean {
    this.profileDocument = profileDocument;
    this.saves += 1;
    return !this.failSave;
  }

  clearLegacy(): void {
    this.legacy = undefined;
    this.legacyClears += 1;
  }
}

function ids(): () => string {
  let next = 0;
  return () => {
    next += 1;
    return `p${next}`;
  };
}

function profile(patch: Partial<Profile> = {}): Profile {
  const created = createProfile(
    {
      name: 'Allan',
      dateOfBirth: '1988-06-14',
      weightKg: 82,
      heightCm: 180,
      sex: 'male',
    },
    'p1',
    NOW,
  );
  return { ...created, ...patch };
}

function profileDocument(profiles: Profile[], activeProfileId: string | null): ProfileDocument {
  return { version: 1, activeProfileId, profiles };
}

function workout(profileId: string): WorkoutRecord {
  return {
    id: 'w1',
    profileId,
    startedAtEpochMs: NOW,
    endedAtEpochMs: NOW + 1200_000,
    localDateKey: '2026-06-14',
    durationSeconds: 1200,
    pointsEarned: 40,
    moderateWattsUsed: 131,
    maxHrUsed: 182,
    restingHrUsed: 70,
    avgWatts: 160,
    status: 'completed',
    kind: 'free',
    endedReason: 'completed',
    pointsRulesVersion: 1,
  };
}

test('empty storage produces an empty picker document', () => {
  const store = new MemoryProfileStore();
  const service = new ProfilesService(store, new FakeWallClock(NOW), ids());
  assert.deepEqual(service.snapshot(), {
    profiles: [],
    activeProfileId: null,
  });
  assert.equal(store.saves, 1);
});

test('legacy age and device IDs migrate once', () => {
  const store = new MemoryProfileStore();
  store.legacy = { age: 35, bikeDeviceId: 'bike', heartRateDeviceId: 'hr' };
  const service = new ProfilesService(store, new FakeWallClock(NOW), ids());
  const active = service.active();
  assert.ok(active);
  assert.equal(active.name, 'Rider');
  assert.equal(active.dateOfBirth, '1991-06-14');
  assert.equal(active.dateOfBirthEstimated, true);
  assert.equal(active.devices.bikeId, 'bike');
  assert.equal(active.devices.heartRateId, 'hr');
  assert.equal(store.legacyClears, 1);
});

test('valid documents are used without a migration save', () => {
  const store = new MemoryProfileStore();
  store.profileDocument = profileDocument([profile()], 'p1');
  const service = new ProfilesService(store, new FakeWallClock(NOW), ids());
  assert.equal(service.activeProfileId(), 'p1');
  assert.equal(store.saves, 0);
  assert.equal(store.legacyClears, 0);
});

test('creates, updates, selects, and deletes profiles', () => {
  const store = new MemoryProfileStore();
  const service = new ProfilesService(store, new FakeWallClock(NOW), ids());
  const first = service.create({ name: 'Allan', weightKg: 82, sex: 'male' });
  const second = service.create({ name: 'Maya', weightKg: 60, sex: 'female' });
  assert.equal(service.activeProfileId(), second.id);
  assert.equal(service.setActive(first.id), true);
  assert.equal(service.active()?.name, 'Allan');
  assert.equal(service.setActive('missing'), false);

  const updated = service.update(first.id, { name: 'Allan S.' });
  assert.equal(updated?.name, 'Allan S.');
  assert.equal(service.remove(second.id), true);
  assert.equal(service.list().length, 1);
  assert.equal(service.remove(first.id), true);
  assert.equal(service.activeProfileId(), null);
  assert.equal(service.list().length, 0);
});

test('weight reminder, snooze, and weight updates use the wall clock', () => {
  const clock = new FakeWallClock(NOW);
  const store = new MemoryProfileStore();
  store.profileDocument = profileDocument([profile()], 'p1');
  const service = new ProfilesService(store, clock, ids());
  assert.equal(service.weightReminderDue(), false);

  clock.advance(14 * MILLISECONDS_PER_DAY);
  assert.equal(service.weightReminderDue(), true);

  service.snoozeWeightReminder('p1');
  assert.equal(service.weightReminderDue(), false);

  const updated = service.markWeightUpdated('p1', 84);
  assert.equal(updated?.weightKg, 84);
  assert.equal(service.weightReminderDue(), false);
});

test('records workouts and updates calibration', () => {
  const store = new MemoryProfileStore();
  store.profileDocument = profileDocument([profile()], 'p1');
  const service = new ProfilesService(store, new FakeWallClock(NOW), ids());
  assert.equal(service.recordWorkout(workout('p1')), true);
  const active = service.active();
  assert.ok(active);
  assert.equal(active.workoutHistory.length, 1);
  assert.equal(active.calibration.samples.length, 1);
  assert.equal(active.calibration.samples[0], 160);
});

test('device setters, clears, and heart-rate preference persist', () => {
  const store = new MemoryProfileStore();
  store.profileDocument = profileDocument([profile()], 'p1');
  const service = new ProfilesService(store, new FakeWallClock(NOW), ids());
  service.setBikeDevice('p1', 'bike-1', 'Yesoul S3');
  service.setHeartRateDevice('p1', 'hr-1', 'Polar H9');
  service.setHeartRatePreference('p1', 'skip');
  let active = service.active();
  assert.equal(active?.devices.bikeId, 'bike-1');
  assert.equal(active?.devices.bikeName, 'Yesoul S3');
  assert.equal(active?.devices.heartRateId, 'hr-1');
  assert.equal(active?.heartRatePreference, 'skip');

  service.clearBikeDevice('p1');
  service.clearHeartRateDevice('p1');
  active = service.active();
  assert.equal(active?.devices.bikeId, undefined);
  assert.equal(active?.devices.heartRateId, undefined);
});

test('resolves age, max HR, and moderate watts for the active profile', () => {
  const store = new MemoryProfileStore();
  store.profileDocument = profileDocument([profile()], 'p1');
  const service = new ProfilesService(store, new FakeWallClock(NOW), ids());
  assert.equal(service.resolveAge(), 38);
  assert.equal(service.resolveMaxHeartRate(), 182);
  assert.equal(service.moderateWatts(), 131);

  service.update('p1', { maxHeartRateOverride: 170 });
  assert.equal(service.resolveMaxHeartRate(), 170);
});

test('save failures are surfaced without dropping in-memory changes', () => {
  const store = new MemoryProfileStore();
  store.failSave = true;
  const service = new ProfilesService(store, new FakeWallClock(NOW), ids());
  assert.equal(service.hasSaveError(), true);
  const created = service.create({ name: 'Allan' });
  assert.equal(service.list().length, 1);
  assert.equal(service.hasSaveError(), true);
  assert.equal(created.name, 'Allan');
});

test('legacy document creation via helper is active', () => {
  const legacy = { age: 35, bikeDeviceId: 'bike' };
  const profileDocument = createProfileDocumentFromLegacy(legacy, NOW, 'p1', '2026-06-14');
  assert.equal(profileDocument.activeProfileId, 'p1');
  assert.equal(profileDocument.profiles[0].devices.bikeId, 'bike');
});
