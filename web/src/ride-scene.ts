/** Shared contract between the app and the ride renderer. */
export interface RideSceneHandle {
  setMotion(speedKmh: number, cadenceRpm: number, distanceM?: number): void;
  setHeartRate(bpm: number | undefined, maxHr: number): void;
  start(): void;
  stop(): void;
  destroy(): void;
}
