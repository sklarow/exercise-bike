/**
 * Move Points policy: a 100-point daily goal, calibrated at two points per
 * minute of baseline moderate effort.
 */
export const MOVE_POINTS_CONFIG = {
  dailyGoal: 100,
  baseRate: 2,
  pointsRulesVersion: 1,
  intensity: {
    min: 0.25,
    max: 2.5,
    bpmOnlyMax: 2.2,
    fallbackLight: 0.75,
    fallbackSteady: 1.0,
  },
  activeCadenceRpm: 0.5,
  lightSpinCadenceRpm: 60,
  coastWatts: 15,
  coastCadenceRpm: 10,
  fallbackModerateWatts: 100,
  fallbackRestingHr: 70,
  fallbackMaxHr: 190,
  minWorkoutSeconds: 30,
  freeRideIdleMs: 120_000,
  freshSampleMs: 2_000,
  maxTickSeconds: 2,
} as const;
