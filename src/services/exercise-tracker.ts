import { MOVE_POINTS_CONFIG } from '../config/move-points.config';
import { clamp } from '../format/numeric';
import { SessionAverages } from '../domain/metrics/session-averages';
import {
  hasActiveEffort,
  moveIntensity,
  movePointsForSeconds,
} from '../domain/move-points/scoring';
import type { BikeState } from '../domain/telemetry/types';
import type {
  EndedReason,
  WorkoutKind,
  WorkoutRecord,
} from '../domain/profile/types';
import type { Clock } from '../ports/clock';
import type { TelemetryActivity } from '../ports/telemetry-source';
import type { WallClock } from '../ports/wall-clock';
import type { SessionSnapshot } from './session-tracker';

export interface ScoringProfile {
  profileId: string;
  maxHr: number;
  restingHr: number;
  moderateWatts: number;
}

export interface ExerciseProgramContext {
  id: string;
  name: string;
}

export interface ExerciseContext {
  activity: TelemetryActivity | 'unknown';
  paused: boolean;
  program?: ExerciseProgramContext;
}

export interface ExerciseSessionView {
  profileId: string;
  status: 'active' | 'paused';
  kind: WorkoutKind;
  points: number;
  activeSeconds: number;
  distanceKm?: number;
  programId?: string;
  programName?: string;
}

export interface ExerciseTrackerHandlers {
  onChange?: (view: ExerciseSessionView | null) => void;
  onCompleted?: (record: WorkoutRecord) => void;
}

interface LiveSession {
  profile: ScoringProfile;
  kind: WorkoutKind;
  program?: ExerciseProgramContext;
  startedAtEpochMs: number;
  localDateKey: string;
  status: 'active' | 'paused';
  points: number;
  activeSeconds: number;
  stats: SessionAverages;
  maxWatts?: number;
  maxBpm?: number;
  distanceM?: number;
  lastActiveAt: number;
}

/**
 * Profile-aware workout session accumulator. It ticks in real seconds (never
 * the accelerated program clock), keeps live stats, and emits completed
 * records through the composition root for profile persistence.
 */
export class ExerciseTracker {
  private profile: ScoringProfile | null = null;
  private context: ExerciseContext = { activity: 'unknown', paused: false };
  private latestBike: BikeState | undefined;
  private latestAt = Number.NEGATIVE_INFINITY;
  private lastTick: number;
  private session?: LiveSession;

  constructor(
    private readonly clock: Clock,
    private readonly wallClock: WallClock,
    private readonly createId: () => string,
    private readonly handlers: ExerciseTrackerHandlers = {},
  ) {
    this.lastTick = clock.now();
    clock.every(1000, () => this.tick());
  }

  setProfile(profile: ScoringProfile | null): void {
    this.profile = profile;
  }

  setContext(context: ExerciseContext): void {
    this.context = context;
  }

  observe(snapshot: SessionSnapshot): void {
    this.latestBike = snapshot.bike;
    this.latestAt = this.clock.now();
    if (!this.session && this.profile && this.isActiveNow()) {
      this.startSession();
    }
  }

  view(): ExerciseSessionView | null {
    const session = this.session;
    if (!session) return null;
    return {
      profileId: session.profile.profileId,
      status: session.status,
      kind: session.kind,
      points: roundOne(session.points),
      activeSeconds: Math.round(session.activeSeconds),
      ...(session.distanceM !== undefined
        ? { distanceKm: roundTwo(session.distanceM / 1000) }
        : {}),
      ...(session.program
        ? { programId: session.program.id, programName: session.program.name }
        : {}),
    };
  }

  programStarted(program: ExerciseProgramContext): void {
    if (this.session) this.finishSession('completed');
    this.context = { ...this.context, program };
  }

  programFinished(): WorkoutRecord | undefined {
    const record =
      this.session?.kind === 'program'
        ? this.finishSession('completed', { force: true })
        : undefined;
    this.context = { ...this.context, program: undefined };
    return record;
  }

  stopProgram(save: boolean): WorkoutRecord | undefined {
    const record =
      this.session?.kind === 'program'
        ? save
          ? this.finishSession('stopped')
          : (this.discardSession(), undefined)
        : undefined;
    this.context = { ...this.context, program: undefined };
    return record;
  }

  finishFreeRide(): WorkoutRecord | undefined {
    return this.session?.kind === 'free'
      ? this.finishSession('completed')
      : undefined;
  }

  resetFreeRide(): WorkoutRecord | undefined {
    return this.session?.kind === 'free'
      ? this.finishSession('reset')
      : undefined;
  }

  end(reason: 'disconnect' | 'pagehide'): WorkoutRecord | undefined {
    return this.finishSession(reason);
  }

  /** Drops the live session without saving; used when its profile is removed. */
  discard(): void {
    this.context = { ...this.context, program: undefined };
    this.discardSession();
  }

  private startSession(): void {
    if (!this.profile) return;
    const nowEpochMs = this.wallClock.nowEpochMs();
    this.session = {
      profile: this.profile,
      kind: this.context.program ? 'program' : 'free',
      ...(this.context.program ? { program: this.context.program } : {}),
      startedAtEpochMs: nowEpochMs,
      localDateKey: this.wallClock.localDateKey(nowEpochMs),
      status: 'active',
      points: 0,
      activeSeconds: 0,
      stats: new SessionAverages(),
      lastActiveAt: this.clock.now(),
    };
    this.lastTick = this.clock.now();
    this.emitChange();
  }

  private isActiveNow(): boolean {
    if (!this.latestBike) return false;
    const now = this.clock.now();
    if (now - this.latestAt > MOVE_POINTS_CONFIG.freshSampleMs) return false;
    const input = this.intensityInput();
    return !this.context.paused && hasActiveEffort(input);
  }

  private intensityInput() {
    const bike = this.latestBike;
    return {
      ...(bike?.instantaneousPower !== undefined
        ? { watts: bike.instantaneousPower }
        : {}),
      ...(bike?.heartRate !== undefined ? { bpm: bike.heartRate } : {}),
      ...(bike?.instantaneousCadence !== undefined
        ? { cadenceRpm: bike.instantaneousCadence }
        : {}),
      restingHr:
        this.session?.profile.restingHr ??
        this.profile?.restingHr ??
        MOVE_POINTS_CONFIG.fallbackRestingHr,
      maxHr:
        this.session?.profile.maxHr ??
        this.profile?.maxHr ??
        MOVE_POINTS_CONFIG.fallbackMaxHr,
      moderateWatts:
        this.session?.profile.moderateWatts ??
        this.profile?.moderateWatts ??
        MOVE_POINTS_CONFIG.fallbackModerateWatts,
      activity: this.context.activity,
      paused: this.context.paused,
    };
  }

  /** Credits a tick's worth of active effort and samples its telemetry. */
  private accrue(dt: number, now: number): void {
    const session = this.session;
    if (!session) return;
    const intensity = moveIntensity(this.intensityInput());
    session.points += movePointsForSeconds(intensity.intensity, dt);
    if (intensity.intensity > 0) session.activeSeconds += dt;
    session.status = 'active';
    session.lastActiveAt = now;
    const bike = this.latestBike;
    if (!bike) return;
    session.stats.sample(
      {
        power: bike.instantaneousPower,
        heartRate: bike.heartRate,
        cadence: bike.instantaneousCadence,
      },
      now,
    );
    if (
      bike.instantaneousPower !== undefined &&
      Number.isFinite(bike.instantaneousPower)
    ) {
      session.maxWatts = Math.max(
        session.maxWatts ?? bike.instantaneousPower,
        bike.instantaneousPower,
      );
    }
    if (bike.heartRate !== undefined && Number.isFinite(bike.heartRate)) {
      session.maxBpm = Math.max(session.maxBpm ?? bike.heartRate, bike.heartRate);
    }
    session.distanceM = bike.totalDistance;
  }

  /**
   * Credits the sub-tick interval between the last tick and the finish action.
   * Without this, a rider who pedals for 30 seconds can press End Ride moments
   * before the next tick and be told the ride is too short.
   */
  private settleActiveTime(): void {
    const now = this.clock.now();
    const dt = clamp(
      (now - this.lastTick) / 1000,
      0,
      MOVE_POINTS_CONFIG.maxTickSeconds,
    );
    this.lastTick = now;
    if (this.isActiveNow()) this.accrue(dt, now);
  }

  private tick(): void {
    const now = this.clock.now();
    const dt = clamp(
      (now - this.lastTick) / 1000,
      0,
      MOVE_POINTS_CONFIG.maxTickSeconds,
    );
    this.lastTick = now;
    const session = this.session;
    if (!session) return;

    if (this.isActiveNow()) {
      this.accrue(dt, now);
      this.emitChange();
      return;
    }

    if (session.status !== 'paused') {
      session.status = 'paused';
      this.emitChange();
    }
    if (
      session.kind === 'free' &&
      now - session.lastActiveAt >= MOVE_POINTS_CONFIG.freeRideIdleMs
    ) {
      this.finishSession('idle');
    }
  }

  private finishSession(
    reason: EndedReason,
    options: { force?: boolean } = {},
  ): WorkoutRecord | undefined {
    const session = this.session;
    if (!session) return undefined;
    this.settleActiveTime();
    const force = options.force === true;
    if (
      Math.round(session.activeSeconds) < MOVE_POINTS_CONFIG.minWorkoutSeconds &&
      !force
    ) {
      this.discardSession();
      return undefined;
    }
    const averages = session.stats.value();
    const endedAtEpochMs = this.wallClock.nowEpochMs();
    const record: WorkoutRecord = {
      id: this.createId(),
      profileId: session.profile.profileId,
      startedAtEpochMs: session.startedAtEpochMs,
      endedAtEpochMs,
      localDateKey: session.localDateKey,
      durationSeconds: Math.round(session.activeSeconds),
      pointsEarned: roundOne(session.points),
      moderateWattsUsed: session.profile.moderateWatts,
      maxHrUsed: session.profile.maxHr,
      restingHrUsed: session.profile.restingHr,
      ...(averages.power !== undefined ? { avgWatts: averages.power } : {}),
      ...(session.maxWatts !== undefined ? { maxWatts: session.maxWatts } : {}),
      ...(averages.heartRate !== undefined
        ? { avgBpm: averages.heartRate }
        : {}),
      ...(session.maxBpm !== undefined ? { maxBpm: session.maxBpm } : {}),
      ...(averages.cadence !== undefined
        ? { avgCadenceRpm: averages.cadence }
        : {}),
      ...(session.distanceM !== undefined
        ? { distanceKm: roundTwo(session.distanceM / 1000) }
        : {}),
      status: 'completed',
      kind: session.kind,
      endedReason: reason,
      ...(session.program
        ? { programId: session.program.id, programName: session.program.name }
        : {}),
      pointsRulesVersion: MOVE_POINTS_CONFIG.pointsRulesVersion,
    };
    this.session = undefined;
    this.emitChange();
    this.handlers.onCompleted?.(record);
    return record;
  }

  private discardSession(): void {
    if (!this.session) return;
    this.session = undefined;
    this.emitChange();
  }

  private emitChange(): void {
    this.handlers.onChange?.(this.view());
  }
}

function roundOne(value: number): number {
  return Math.round(value * 10) / 10;
}

function roundTwo(value: number): number {
  return Math.round(value * 100) / 100;
}
