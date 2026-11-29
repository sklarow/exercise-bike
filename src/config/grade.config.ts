/**
 * Resistance-driven grade and the distance fade used by the elevation warp.
 */
export const GRADE_CONFIG = {
  neutralResistance: 40,
  gradePerResistanceLevel: 0.0015,
  minGrade: -0.06,
  maxGrade: 0.09,
  elevationFadeStartM: 200,
  elevationFadeEndM: 400,
} as const;
