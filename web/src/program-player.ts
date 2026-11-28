import {
  phaseAt,
  programDuration,
  type PhasePosition,
  type WorkoutPhase,
  type WorkoutProgram,
} from '../../src/program';

export type ProgramStatus = 'idle' | 'arming' | 'running' | 'auto-paused' | 'manual-paused' | 'finished';

export interface ProgramView {
  status: ProgramStatus;
  program: WorkoutProgram;
  /** Active program seconds; excludes the initial adjustment and paused time. */
  elapsed: number;
  total: number;
  position: PhasePosition | null;
  next: WorkoutPhase | null;
  countdownRemaining: number;
  waitingForActivity: boolean;
  showTransition: boolean;
}

const INITIAL_ADJUSTMENT_SECONDS = 30;
const GRACE_MS = 3000;
const TRANSITION_MS = 4000;
const TICK_MS = 100;

/**
 * Time-based program runner. It never writes to the bike — the rider follows
 * the suggested cadence/resistance. Activity feeds the clock so the program
 * pauses when the bike auto-pauses and resumes when pedaling resumes.
 */
export class ProgramPlayer {
  private program?: WorkoutProgram;
  private status: ProgramStatus = 'idle';
  private elapsed = 0;
  private countdown = INITIAL_ADJUSTMENT_SECONDS;
  private active = false;
  private lastActiveAt = 0;
  private lastTick = 0;
  private phaseIndex = -1;
  private transitionUntil = 0;
  private ticker?: number;
  private readonly speed: number;
  private readonly onChange: (view: ProgramView | null) => void;

  constructor(onChange: (view: ProgramView | null) => void, speed = 1) {
    this.onChange = onChange;
    this.speed = Number.isFinite(speed) && speed > 0 ? speed : 1;
  }

  /** Called by the app on every telemetry/status update. */
  setActive(active: boolean): void {
    this.active = active;
    if (active) this.lastActiveAt = performance.now();
  }

  start(program: WorkoutProgram): void {
    this.program = program;
    this.status = 'arming';
    this.elapsed = 0;
    this.countdown = INITIAL_ADJUSTMENT_SECONDS;
    this.phaseIndex = -1;
    this.transitionUntil = 0;
    this.lastTick = performance.now();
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
    this.lastTick = performance.now();
    this.emit();
  }

  stop(): void {
    this.program = undefined;
    this.status = 'idle';
    this.elapsed = 0;
    this.countdown = INITIAL_ADJUSTMENT_SECONDS;
    this.phaseIndex = -1;
    this.clearTicker();
    this.onChange(null);
  }

  /** Finish overlay dismissed. */
  done(): void {
    this.stop();
  }

  private ensureTicker(): void {
    if (this.ticker !== undefined) return;
    this.ticker = window.setInterval(() => this.tick(), TICK_MS);
  }

  private clearTicker(): void {
    if (this.ticker === undefined) return;
    window.clearInterval(this.ticker);
    this.ticker = undefined;
  }

  /** Activity, or within the grace window after the last active signal. */
  private isActiveNow(): boolean {
    return this.active || performance.now() - this.lastActiveAt < GRACE_MS;
  }

  private tick(): void {
    if (!this.program) return;

    const now = performance.now();
    // Cap a tab-background jump so a hidden page doesn't skip minutes at once.
    const dt = Math.min(0.5, Math.max(0, (now - this.lastTick) / 1000)) * this.speed;
    this.lastTick = now;
    const total = programDuration(this.program);

    if (this.status === 'arming') {
      if (this.isActiveNow()) {
        this.countdown -= dt;
        if (this.countdown <= 0) {
          this.status = 'running';
          this.elapsed = 0;
          this.phaseIndex = 0;
          this.transitionUntil = 0;
          this.lastTick = now;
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

      this.elapsed = Math.min(total, this.elapsed + dt);
      if (this.elapsed >= total) {
        this.status = 'finished';
        this.clearTicker();
        this.emit();
        return;
      }

      const position = phaseAt(this.program, this.elapsed);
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
      this.emit();
    }
  }

  private emit(): void {
    if (!this.program || this.status === 'idle') {
      this.onChange(null);
      return;
    }

    const total = programDuration(this.program);
    const position = phaseAt(this.program, this.elapsed);
    const nextIndex = position ? position.index + 1 : -1;
    const next =
      nextIndex >= 0 && nextIndex < this.program.phases.length ? this.program.phases[nextIndex] : null;

    this.onChange({
      status: this.status,
      program: this.program,
      elapsed: this.elapsed,
      total,
      position,
      next,
      countdownRemaining: Math.max(0, this.countdown),
      waitingForActivity: this.status === 'arming' && !this.isActiveNow(),
      showTransition: this.status === 'running' && performance.now() < this.transitionUntil,
    });
  }
}
