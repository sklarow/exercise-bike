import { WORKOUT_CONFIG } from '../config/workout.config';
import {
  DISTANCE_FREE_WINDOW_M,
  distanceResistanceOnTarget,
  isDistanceProgram,
  phaseAt,
  phaseAtDistance,
  programDistance,
  programLength,
  type PhasePosition,
  type WorkoutPhase,
  type WorkoutProgram,
} from '../domain/workout';
import {
  ProgramScorer,
  type ProgramScoreResult,
} from '../domain/workout/scoring';
import type { Cancelable, Clock } from '../ports/clock';

export type WorkoutStatus =
  | 'idle'
  | 'arming'
  | 'running'
  | 'auto-paused'
  | 'manual-paused'
  | 'finished';

export interface WorkoutSessionView {
  status: WorkoutStatus;
  program: WorkoutProgram;
  /** Native program progress: active seconds for time, credited metres for distance. */
  progress: number;
  /** Native program total in the same unit as progress. */
  total: number;
  /** Active program seconds; distance-program race and finish time. */
  elapsed: number;
  position: PhasePosition | null;
  next: WorkoutPhase | null;
  countdownRemaining: number;
  waitingForActivity: boolean;
  showTransition: boolean;
  /** Time programs only: accumulated target score. */
  score?: ProgramScoreResult;
  /** Distance programs only: the current segment's resistance target. */
  requiredResistance?: number;
  /** Distance programs only: progress is frozen until the target is matched. */
  resistanceBlocked?: boolean;
  /** Distance programs only: the final 200 m before a new segment is unlocked. */
  freeTransition?: boolean;
  /** Distance programs only: the following segment's resistance during free transition. */
  nextResistance?: number;
}

const INITIAL_ADJUSTMENT_SECONDS = WORKOUT_CONFIG.initialAdjustmentSeconds;
const GRACE_MS = WORKOUT_CONFIG.autoPauseGraceMs;
const TRANSITION_MS = WORKOUT_CONFIG.phaseTransitionMs;
const TICK_MS = WORKOUT_CONFIG.tickMs;
const MAX_DISTANCE_SAMPLE_M = WORKOUT_CONFIG.maxDistanceSampleM;

/**
 * Program runner. Time programs advance by active seconds; distance programs
 * advance by credited distance only while the resistance exactly matches the
 * current segment. It never writes to the bike and receives all time from the
 * injected Clock.
 */
export class WorkoutSession {
  private program?: WorkoutProgram;
  private status: WorkoutStatus = 'idle';
  private progress = 0;
  private elapsed = 0;
  private countdown = INITIAL_ADJUSTMENT_SECONDS;
  private active = false;
  private lastActiveAt = 0;
  private lastTick = 0;
  private phaseIndex = -1;
  private transitionUntil = 0;
  private ticker?: Cancelable;
  private rideDistance?: number;
  private lastRideDistance?: number;
  private latestResistance?: number;
  private latestCadence?: number;
  private distanceWindowPending = false;
  private scorer?: ProgramScorer;
  private nextScoreSecond = 0;
  private readonly speed: number;
  private readonly onChange: (view: WorkoutSessionView | null) => void;

  constructor(
    onChange: (view: WorkoutSessionView | null) => void,
    private readonly clock: Clock,
    speed = 1,
  ) {
    this.onChange = onChange;
    this.speed = Number.isFinite(speed) && speed > 0 ? speed : 1;
  }

  /** Called by the app on every telemetry/status update. */
  setActive(active: boolean): void {
    this.active = active;
    if (active) this.lastActiveAt = this.clock.now();
  }

  /**
   * Session-relative ride telemetry. Distance programs use distance and
   * resistance; time-program scoring uses cadence and resistance.
   */
  setRideTelemetry(
    distanceM?: number,
    resistanceLevel?: number,
    cadenceRpm?: number,
  ): void {
    this.latestResistance =
      resistanceLevel !== undefined && Number.isFinite(resistanceLevel)
        ? resistanceLevel
        : undefined;
    this.latestCadence =
      cadenceRpm !== undefined && Number.isFinite(cadenceRpm)
        ? cadenceRpm
        : undefined;

    const program = this.program;
    if (!program || !isDistanceProgram(program) || this.status === 'finished') {
      return;
    }

    const distance =
      distanceM !== undefined && Number.isFinite(distanceM)
        ? Math.max(0, distanceM)
        : undefined;

    if (distance === undefined) {
      this.rideDistance = undefined;
      this.lastRideDistance = undefined;
      return;
    }

    this.rideDistance = distance;

    if (this.status !== 'running' || !this.active) {
      // Keep the baseline current while paused/arming so later samples cannot
      // credit distance ridden outside the active program window.
      this.lastRideDistance = distance;
      this.distanceWindowPending = false;
      this.emit();
      return;
    }

    if (this.distanceWindowPending || this.lastRideDistance === undefined) {
      this.lastRideDistance = distance;
      this.distanceWindowPending = false;
      this.emit();
      return;
    }

    const delta = distance - this.lastRideDistance;
    this.lastRideDistance = distance;

    if (!(delta > 0)) {
      this.emit();
      return;
    }
    if (delta > MAX_DISTANCE_SAMPLE_M) {
      // A counter/session jump: rebase without crediting it.
      this.emit();
      return;
    }

    const position = phaseAtDistance(program, this.progress);
    if (!position) {
      this.finish(program);
      return;
    }
    const nextPhase = program.phases[position.index + 1];
    const freeTransition =
      nextPhase !== undefined &&
      position.phaseRemaining <= DISTANCE_FREE_WINDOW_M;
    if (
      !freeTransition &&
      !distanceResistanceOnTarget(position.phase, this.latestResistance)
    ) {
      this.emit();
      return;
    }

    const total = programDistance(program);
    const credit = Math.min(delta, position.phaseRemaining, total - this.progress);
    if (credit > 0) {
      this.progress = Math.min(total, this.progress + credit);
      const nextPosition = phaseAtDistance(program, this.progress);
      if (nextPosition && nextPosition.index !== this.phaseIndex) {
        this.phaseIndex = nextPosition.index;
        this.transitionUntil = this.clock.now() + TRANSITION_MS;
      }
    }

    if (this.progress >= total) {
      this.finish(program);
      return;
    }

    this.emit();
  }

  start(program: WorkoutProgram): void {
    this.program = program;
    this.status = 'arming';
    this.progress = 0;
    this.elapsed = 0;
    this.countdown = INITIAL_ADJUSTMENT_SECONDS;
    this.phaseIndex = -1;
    this.transitionUntil = 0;
    this.rideDistance = undefined;
    this.lastRideDistance = undefined;
    this.distanceWindowPending = false;
    this.scorer =
      program.metric === 'time' ? new ProgramScorer(program) : undefined;
    this.nextScoreSecond = 0;
    this.lastTick = this.clock.now();
    this.ensureTicker();
    this.emit();
  }

  pause(): void {
    if (this.status !== 'running' && this.status !== 'auto-paused') return;
    this.status = 'manual-paused';
    this.emit();
  }

  resume(): void {
    if (this.status !== 'manual-paused' && this.status !== 'auto-paused') return;
    this.status = this.isActiveNow() ? 'running' : 'auto-paused';
    this.lastTick = this.clock.now();
    if (this.status === 'running' && this.program && isDistanceProgram(this.program)) {
      this.beginDistanceWindow();
    }
    this.emit();
  }

  stop(): void {
    this.program = undefined;
    this.status = 'idle';
    this.progress = 0;
    this.elapsed = 0;
    this.countdown = INITIAL_ADJUSTMENT_SECONDS;
    this.phaseIndex = -1;
    this.rideDistance = undefined;
    this.lastRideDistance = undefined;
    this.distanceWindowPending = false;
    this.scorer = undefined;
    this.nextScoreSecond = 0;
    this.clearTicker();
    this.onChange(null);
  }

  /** Finish overlay dismissed. */
  done(): void {
    this.stop();
  }

  private ensureTicker(): void {
    if (this.ticker !== undefined) return;
    this.ticker = this.clock.every(TICK_MS, () => this.tick());
  }

  private clearTicker(): void {
    this.ticker?.cancel();
    this.ticker = undefined;
  }

  /** Activity, or within the grace window after the last active signal. */
  private isActiveNow(): boolean {
    return this.active || this.clock.now() - this.lastActiveAt < GRACE_MS;
  }

  private beginDistanceWindow(): void {
    this.lastRideDistance = this.rideDistance;
    this.distanceWindowPending = true;
  }

  private advanceScore(limit: number): void {
    if (!this.scorer) return;
    while (this.nextScoreSecond < limit) {
      this.scorer.sampleAt(
        this.nextScoreSecond,
        this.latestCadence,
        this.latestResistance,
      );
      this.nextScoreSecond += 1;
    }
  }

  private finish(program: WorkoutProgram): void {
    const total = programLength(program);
    this.progress = total;
    this.status = 'finished';
    this.advanceScore(total);
    this.clearTicker();
    this.emit();
  }

  private tick(): void {
    const program = this.program;
    if (!program) return;

    const now = this.clock.now();
    const wallDt = Math.min(
      WORKOUT_CONFIG.maxTickDeltaSeconds,
      Math.max(0, (now - this.lastTick) / 1000),
    );
    const dt = wallDt * this.speed;
    this.lastTick = now;

    if (this.status === 'arming') {
      if (this.isActiveNow()) {
        this.countdown -= dt;
        if (this.countdown <= 0) {
          this.status = 'running';
          this.progress = 0;
          this.elapsed = 0;
          this.phaseIndex = 0;
          this.transitionUntil = 0;
          this.lastTick = now;
          if (isDistanceProgram(program)) this.beginDistanceWindow();
        }
      }
      this.emit();
      return;
    }

    if (this.status === 'running') {
      if (!this.isActiveNow()) {
        this.status = 'auto-paused';
        this.emit();
        return;
      }

      if (isDistanceProgram(program)) {
        // Race time is real seconds and is not accelerated by ?programSpeed.
        if (this.active) this.elapsed += wallDt;
        this.emit();
        return;
      }

      const total = programLength(program);
      this.elapsed = Math.min(total, this.elapsed + dt);
      this.progress = this.elapsed;
      this.advanceScore(Math.min(total, Math.floor(this.elapsed)));
      if (this.elapsed >= total) {
        this.finish(program);
        return;
      }

      const position = phaseAt(program, this.elapsed);
      if (position && position.index !== this.phaseIndex) {
        this.phaseIndex = position.index;
        this.transitionUntil = now + TRANSITION_MS;
      }
      this.emit();
      return;
    }

    if (this.status === 'auto-paused' && this.isActiveNow()) {
      this.status = 'running';
      this.lastTick = now;
      if (isDistanceProgram(program)) this.beginDistanceWindow();
      this.emit();
    }
  }

  private emit(): void {
    const program = this.program;
    if (!program || this.status === 'idle') {
      this.onChange(null);
      return;
    }

    const distanceProgram = isDistanceProgram(program);
    const total = programLength(program);
    const progress = distanceProgram ? this.progress : this.elapsed;
    const distancePosition = distanceProgram
      ? phaseAtDistance(program, this.progress)
      : null;
    const position: PhasePosition | null = distanceProgram
      ? distancePosition
      : phaseAt(program, this.elapsed);
    const nextIndex = position ? position.index + 1 : -1;
    const next =
      nextIndex >= 0 && nextIndex < program.phases.length
        ? program.phases[nextIndex]
        : null;

    let requiredResistance: number | undefined;
    let resistanceBlocked: boolean | undefined;
    let freeTransition: boolean | undefined;
    let nextResistance: number | undefined;
    if (distancePosition) {
      requiredResistance = distancePosition.phase.resistance;
      freeTransition =
        next !== null &&
        distancePosition.phaseRemaining <= DISTANCE_FREE_WINDOW_M;
      if (freeTransition && next && 'resistance' in next) {
        nextResistance = next.resistance;
        resistanceBlocked = false;
      } else {
        resistanceBlocked = !distanceResistanceOnTarget(
          distancePosition.phase,
          this.latestResistance,
        );
      }
    }

    this.onChange({
      status: this.status,
      program,
      progress,
      total,
      elapsed: this.elapsed,
      position,
      next,
      countdownRemaining: Math.max(0, this.countdown),
      waitingForActivity: this.status === 'arming' && !this.isActiveNow(),
      showTransition:
        this.status === 'running' && this.clock.now() < this.transitionUntil,
      score: this.scorer?.result(),
      requiredResistance,
      resistanceBlocked,
      freeTransition,
      nextResistance,
    });
  }
}
