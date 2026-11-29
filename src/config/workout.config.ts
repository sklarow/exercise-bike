/**
 * Workout policy shared by the program engine, scoring, and presentation.
 * Values are immutable and use unit suffixes in their names.
 */
export const WORKOUT_CONFIG = {
  /** Fixed warm-up before every program starts. */
  initialAdjustmentSeconds: 30,
  /** Activity grace before the program auto-pauses. */
  autoPauseGraceMs: 3_000,
  /** Phase-change glow duration. */
  phaseTransitionMs: 4_000,
  /** Program state-machine tick. */
  tickMs: 100,
  /** Maximum accepted wall-clock delta for one tick. */
  maxTickDeltaSeconds: 0.5,
  /** Reject odometer/session jumps larger than this between samples. */
  maxDistanceSampleM: 250,
  /** Displayed distance resistance can be rounded one level away from target. */
  distanceResistanceTolerance: 1,
  /** Final stretch of a segment that is unlocked for the next target. */
  distanceFreeWindowM: 200,
  /** Distance from the phase start that glows as the opening cue. */
  phaseStartingCueDistanceM: 50,
  /** Distance from the phase end that blinks as the ending cue. */
  phaseEndingCueDistanceM: 50,
  /** Timed phase cue windows in seconds. */
  phaseStartingCueSeconds: 10,
  phaseEndingCueSeconds: 10,
  /** Timed effort is mapped to the resistance scale with this factor. */
  effortToResistanceScale: 10,
  /** A point effort gets this half-width around its derived resistance. */
  pointEffortResistanceHalfWidth: 5,
  /** Upper bound used by open-ended cadence targets. */
  cadenceScaleMaxRpm: 130,
  /** Confetti intensity used by distance-program completion (no score). */
  distanceFinishConfettiIntensity: 80,
  scoring: {
    cadenceWeight: 0.5,
    resistanceWeight: 0.5,
    cadenceToleranceRpm: 10,
    resistanceTolerance: 10,
    phaseAdjustmentSeconds: 10,
  },
} as const;

/** Resistance input bounds shared by targets and gate validation. */
export const RESISTANCE_SCALE = {
  min: 0,
  max: 100,
} as const;
