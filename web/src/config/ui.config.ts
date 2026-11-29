/** Presentation policy that is not a shared trade/domain rule. */
export const UI_CONFIG = {
  scoreGrades: [
    { min: 90, label: 'Outstanding' },
    { min: 80, label: 'Strong ride' },
    { min: 65, label: 'Solid effort' },
    { min: 50, label: 'Good work' },
    { min: 0, label: 'Keep building' },
  ],
  /** Values at or above this are shown with km instead of m. */
  metersPerKilometer: 1000,
  kilometersDecimals: 2,
} as const;
