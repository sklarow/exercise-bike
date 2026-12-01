/** Decoded values from the Bluetooth Heart Rate Measurement (0x2A37). */

export type HeartRateContact = 'contact' | 'no-contact' | 'unsupported';

export interface HeartRateMeasurement {
  /** Raw HRS flags byte (kept for logging/diagnostics). */
  flags: number;
  /** Beats per minute; 0 is preserved and left to source policy. */
  bpm: number;
  contact: HeartRateContact;
  /** RR intervals converted from HRS 1/1024 s units to milliseconds. */
  rrIntervalsMs: number[];
  /** HRS Energy Expended is kilojoules, not kcal. */
  energyExpendedKj?: number;
}
