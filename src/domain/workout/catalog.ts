import type {
  DistanceWorkoutProgram,
  TimeWorkoutProgram,
  WorkoutProgram,
} from './types';

export const CADENCE_HIIT: TimeWorkoutProgram = {
  id: 'cadence-hiit-10',
  name: 'Cadence HIIT',
  description:
    '10-minute alternating cadence HIIT: four high-intensity intervals with a quick warm-up and cool-down.',
  metric: 'time',
  phases: [
    {
      id: 'warmup',
      title: 'Warm-Up',
      kind: 'warmup',
      durationSec: 120,
      rpm: [80, 90],
      effort: [3, 4],
      focus: 'Gradually spin legs up to wake up joints and muscles',
    },
    {
      id: 'interval-1',
      title: 'Interval 1 · Climb',
      kind: 'interval',
      durationSec: 60,
      rpm: [65, 75],
      effort: [8, 8],
      focus: 'Strong, controlled downward and upward pedal strokes',
    },
    {
      id: 'recovery-1',
      title: 'Recovery 1',
      kind: 'recovery',
      durationSec: 60,
      rpm: [90, 100],
      effort: [4, 4],
      focus: 'Fast, easy spin to clear muscle burn',
    },
    {
      id: 'interval-2',
      title: 'Interval 2 · Climb',
      kind: 'interval',
      durationSec: 60,
      rpm: [65, 75],
      effort: [8.5, 8.5],
      focus: 'Keep upper body still; drive power from your hips and glutes',
    },
    {
      id: 'recovery-2',
      title: 'Recovery 2',
      kind: 'recovery',
      durationSec: 60,
      rpm: [90, 100],
      effort: [4, 4],
      focus: 'Deep breathing; relax shoulders and grip',
    },
    {
      id: 'interval-3',
      title: 'Interval 3 · Power',
      kind: 'interval',
      durationSec: 60,
      rpm: [75, 85],
      effort: [9, 9],
      focus: 'Push peak wattage by blending speed and heavy tension',
    },
    {
      id: 'recovery-3',
      title: 'Recovery 3',
      kind: 'recovery',
      durationSec: 60,
      rpm: [90, 100],
      effort: [4, 4],
      focus: 'Quick leg turnover with minimal tension',
    },
    {
      id: 'interval-4',
      title: 'Interval 4 · Sprint',
      kind: 'interval',
      durationSec: 60,
      rpm: [100, 110],
      rpmOpenMax: true,
      effort: [9.5, 9.5],
      focus: 'Max-effort fast legs without bouncing in the saddle',
    },
    {
      id: 'cooldown',
      title: 'Cool-Down',
      kind: 'cooldown',
      durationSec: 60,
      rpm: [65, 75],
      effort: [2, 2],
      focus: 'Slow spin to bring heart rate and breathing down',
    },
  ],
};

/**
 * A 3 km distance time trial. Distance advances while the reported resistance
 * is within ±1 of the segment target; the final 200 m before a new segment is
 * free for adjusting. No cadence or focus suggestions.
 */
export const NEON_FLOW: DistanceWorkoutProgram = {
  id: 'neon-flow-30',
  name: 'Neon Flow',
  description:
    'A 3 km arcade time trial. Hold each resistance target to keep the distance moving; the last 200 m before a new segment is free for adjusting.',
  metric: 'distance',
  phases: [
    {
      id: 'segment-warmup',
      title: 'Warm-Up',
      kind: 'warmup',
      distanceM: 750,
      resistance: 30,
    },
    {
      id: 'segment-climb-1',
      title: 'First Climb',
      kind: 'interval',
      distanceM: 800,
      resistance: 45,
    },
    {
      id: 'segment-power',
      title: 'Power Push',
      kind: 'interval',
      distanceM: 750,
      resistance: 50,
    },
    {
      id: 'segment-cooldown',
      title: 'Cool-Down',
      kind: 'cooldown',
      distanceM: 700,
      resistance: 20,
    },
  ],
};

/**
 * A beginner-friendly 5 km distance time trial. It follows Neon Flow's
 * four-segment arc with slightly firmer resistance targets.
 */
export const NEON_FLOW_5K: DistanceWorkoutProgram = {
  id: 'neon-flow-50',
  name: 'Neon Flow 5K',
  description:
    'A beginner-friendly 5 km arcade time trial. The longer companion to Neon Flow, with slightly firmer resistance targets; the last 200 m before a new segment is free for adjusting.',
  metric: 'distance',
  phases: [
    {
      id: 'segment-warmup',
      title: 'Warm-Up',
      kind: 'warmup',
      distanceM: 1000,
      resistance: 32,
    },
    {
      id: 'segment-climb-1',
      title: 'First Climb',
      kind: 'interval',
      distanceM: 1500,
      resistance: 47,
    },
    {
      id: 'segment-power',
      title: 'Power Push',
      kind: 'interval',
      distanceM: 1500,
      resistance: 52,
    },
    {
      id: 'segment-cooldown',
      title: 'Cool-Down',
      kind: 'cooldown',
      distanceM: 1000,
      resistance: 20,
    },
  ],
};

/**
 * A gentle introduction to structured riding: two short pushes with easy
 * spins between, framed by a long warm-up and cool-down.
 */
export const NEON_START: TimeWorkoutProgram = {
  id: 'neon-start-10',
  name: 'Neon Start',
  description:
    'A gentle 10-minute first program: two short pushes with easy spins between, framed by a long warm-up and cool-down.',
  metric: 'time',
  phases: [
    {
      id: 'warmup',
      title: 'Warm-Up',
      kind: 'warmup',
      durationSec: 180,
      rpm: [60, 70],
      effort: [2.5, 3],
      focus: 'Long, easy spin to warm up your legs and find a smooth rhythm',
    },
    {
      id: 'interval-1',
      title: 'Push 1',
      kind: 'interval',
      durationSec: 90,
      rpm: [65, 75],
      effort: [3.5, 4],
      focus: 'Lift the pace slightly while keeping your upper body relaxed',
    },
    {
      id: 'recovery-1',
      title: 'Easy Spin',
      kind: 'recovery',
      durationSec: 60,
      rpm: [55, 65],
      effort: [2.5, 3],
      focus: 'Back off the pressure and let your breathing settle',
    },
    {
      id: 'interval-2',
      title: 'Push 2',
      kind: 'interval',
      durationSec: 90,
      rpm: [65, 75],
      effort: [3.5, 4],
      focus: 'Same steady push — smooth circles through the whole stroke',
    },
    {
      id: 'recovery-2',
      title: 'Steady Spin',
      kind: 'recovery',
      durationSec: 60,
      rpm: [60, 70],
      effort: [3, 3.5],
      focus: 'Hold a calm, even rhythm before backing all the way down',
    },
    {
      id: 'cooldown',
      title: 'Cool-Down',
      kind: 'cooldown',
      durationSec: 120,
      rpm: [55, 65],
      effort: [2, 2],
      focus: 'Slow the legs and let your heart rate come down',
    },
  ],
};

/**
 * A beginner cadence builder: four light one-minute spins separated by easy
 * recoveries, with the final spin running into the cool-down.
 */
export const CADENCE_BLOOM: TimeWorkoutProgram = {
  id: 'cadence-bloom-12',
  name: 'Cadence Bloom',
  description:
    'A 12-minute cadence builder: four light one-minute spins with easy recoveries, framed by a warm-up and cool-down.',
  metric: 'time',
  phases: [
    {
      id: 'warmup',
      title: 'Warm-Up',
      kind: 'warmup',
      durationSec: 120,
      rpm: [60, 70],
      effort: [2.5, 3],
      focus: 'Easy spin to wake up the legs before the cadence work',
    },
    {
      id: 'interval-1',
      title: 'Spin 1',
      kind: 'interval',
      durationSec: 60,
      rpm: [75, 85],
      effort: [3, 3.5],
      focus: 'Quick, light legs — stay relaxed in the saddle',
    },
    {
      id: 'recovery-1',
      title: 'Easy 1',
      kind: 'recovery',
      durationSec: 60,
      rpm: [60, 70],
      effort: [2.5, 2.5],
      focus: 'Soft pedal and reset your breathing',
    },
    {
      id: 'interval-2',
      title: 'Spin 2',
      kind: 'interval',
      durationSec: 60,
      rpm: [75, 85],
      effort: [3, 3.5],
      focus: 'Keep the cadence high without bouncing',
    },
    {
      id: 'recovery-2',
      title: 'Easy 2',
      kind: 'recovery',
      durationSec: 60,
      rpm: [60, 70],
      effort: [2.5, 2.5],
      focus: 'Easy spin; shake out the legs',
    },
    {
      id: 'interval-3',
      title: 'Spin 3',
      kind: 'interval',
      durationSec: 60,
      rpm: [75, 85],
      effort: [3, 3.5],
      focus: 'Smooth circles, tall posture, loose shoulders',
    },
    {
      id: 'recovery-3',
      title: 'Easy 3',
      kind: 'recovery',
      durationSec: 60,
      rpm: [60, 70],
      effort: [2.5, 2.5],
      focus: 'Recover and prepare for one last spin',
    },
    {
      id: 'interval-4',
      title: 'Spin 4',
      kind: 'interval',
      durationSec: 60,
      rpm: [75, 85],
      effort: [3, 3.5],
      focus: 'Finish strong with the same quick, quiet legs',
    },
    {
      id: 'cooldown',
      title: 'Cool-Down',
      kind: 'cooldown',
      durationSec: 180,
      rpm: [55, 65],
      effort: [2, 2],
      focus: 'Let the legs slow and your breathing return to normal',
    },
  ],
};

/**
 * A beginner climb session: two seated climbs with easy recoveries between,
 * framed by a long warm-up and cool-down.
 */
export const NEON_CLIMB: TimeWorkoutProgram = {
  id: 'neon-climb-15',
  name: 'Neon Climb',
  description:
    'A 15-minute beginner climb: two seated climbs with easy recoveries between, framed by a long warm-up and cool-down.',
  metric: 'time',
  phases: [
    {
      id: 'warmup',
      title: 'Warm-Up',
      kind: 'warmup',
      durationSec: 180,
      rpm: [60, 70],
      effort: [2.5, 3],
      focus: 'Easy spin to warm up before adding resistance',
    },
    {
      id: 'interval-1',
      title: 'Climb 1',
      kind: 'interval',
      durationSec: 120,
      rpm: [55, 65],
      effort: [4.5, 5],
      focus: 'Sit tall and drive through the whole pedal stroke',
    },
    {
      id: 'recovery-1',
      title: 'Recovery 1',
      kind: 'recovery',
      durationSec: 120,
      rpm: [65, 75],
      effort: [2.5, 3],
      focus: 'Easy spin to clear the legs before the next climb',
    },
    {
      id: 'interval-2',
      title: 'Climb 2',
      kind: 'interval',
      durationSec: 120,
      rpm: [55, 65],
      effort: [5, 5],
      focus: 'Same strong climb — keep your upper body quiet',
    },
    {
      id: 'recovery-2',
      title: 'Recovery 2',
      kind: 'recovery',
      durationSec: 120,
      rpm: [65, 75],
      effort: [2.5, 3],
      focus: 'Back off and let your breathing settle',
    },
    {
      id: 'cooldown',
      title: 'Cool-Down',
      kind: 'cooldown',
      durationSec: 240,
      rpm: [55, 65],
      effort: [2, 2],
      focus: 'Slow, easy spin to bring everything down',
    },
  ],
};

/**
 * A beginner 6 km distance ride: a long warm-up and gentle resistance steps,
 * with a slightly easier intensity than Neon Flow 5K.
 */
export const NEON_FLOW_6K: DistanceWorkoutProgram = {
  id: 'neon-flow-60',
  name: 'Neon Flow 6K',
  description:
    'A beginner-friendly 6 km arcade time trial with a long warm-up and gentle resistance steps; the last 200 m before a new segment is free for adjusting.',
  metric: 'distance',
  phases: [
    {
      id: 'segment-warmup',
      title: 'Warm-Up',
      kind: 'warmup',
      distanceM: 1000,
      resistance: 30,
    },
    {
      id: 'segment-climb-1',
      title: 'First Glow',
      kind: 'interval',
      distanceM: 2000,
      resistance: 42,
    },
    {
      id: 'segment-power',
      title: 'Power Push',
      kind: 'interval',
      distanceM: 2000,
      resistance: 46,
    },
    {
      id: 'segment-cooldown',
      title: 'Cool-Down',
      kind: 'cooldown',
      distanceM: 1000,
      resistance: 20,
    },
  ],
};

/**
 * The longest beginner distance ride: three steady low-resistance segments
 * after a long warm-up.
 */
export const NEON_FLOW_8K: DistanceWorkoutProgram = {
  id: 'neon-flow-80',
  name: 'Neon Flow 8K',
  description:
    'A longer, gentler 8 km arcade time trial with three steady resistance segments; the last 200 m before a new segment is free for adjusting.',
  metric: 'distance',
  phases: [
    {
      id: 'segment-warmup',
      title: 'Warm-Up',
      kind: 'warmup',
      distanceM: 1500,
      resistance: 30,
    },
    {
      id: 'segment-climb-1',
      title: 'First Glow',
      kind: 'interval',
      distanceM: 2000,
      resistance: 40,
    },
    {
      id: 'segment-power',
      title: 'Power Push',
      kind: 'interval',
      distanceM: 2000,
      resistance: 45,
    },
    {
      id: 'segment-steady',
      title: 'Steady Glow',
      kind: 'interval',
      distanceM: 1500,
      resistance: 38,
    },
    {
      id: 'segment-cooldown',
      title: 'Cool-Down',
      kind: 'cooldown',
      distanceM: 1000,
      resistance: 20,
    },
  ],
};

export const PROGRAMS: WorkoutProgram[] = [
  NEON_START,
  CADENCE_BLOOM,
  NEON_CLIMB,
  CADENCE_HIIT,
  NEON_FLOW,
  NEON_FLOW_5K,
  NEON_FLOW_6K,
  NEON_FLOW_8K,
];
