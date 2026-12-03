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

export const PROGRAMS: WorkoutProgram[] = [
  CADENCE_HIIT,
  NEON_FLOW,
  NEON_FLOW_5K,
];
