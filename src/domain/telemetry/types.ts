export interface IndoorBikeData {
  /** km/h */
  instantaneousSpeed?: number;
  /** km/h */
  averageSpeed?: number;
  /** rpm */
  instantaneousCadence?: number;
  /** rpm */
  averageCadence?: number;
  /** metres */
  totalDistance?: number;
  /** raw resistance value; the Yesoul S3 reports a 0-100 knob scale */
  resistanceLevel?: number;
  /** watts */
  instantaneousPower?: number;
  /** watts */
  averagePower?: number;
  /** kcal */
  totalEnergy?: number;
  /** kcal/h */
  energyPerHour?: number;
  /** kcal/min */
  energyPerMinute?: number;
  /** bpm */
  heartRate?: number;
  /** METs */
  metabolicEquivalent?: number;
  /** seconds */
  elapsedTime?: number;
  /** seconds */
  remainingTime?: number;
}

export interface DecodedIndoorBikeData {
  /** raw 16-bit flags word, useful when logging */
  flags: number;
  data: IndoorBikeData;
}

export interface BikeState extends IndoorBikeData {
  /** epoch ms of the last notification folded into this state */
  lastUpdate: number;
  /** number of notifications folded in */
  packetCount: number;
}

export interface TrainingStatus {
  /** raw status code from the characteristic */
  code: number;
  /** human-readable status */
  label: string;
  /** flags bit 0: an optional status string follows the status byte */
  stringPending: boolean;
}
