/** Controls exposed only by the simulated telemetry source. */
export interface SimulationInputs {
  pedaling: boolean;
  cadenceRpm: number;
  powerW: number;
  resistance: number;
  heartRateConnected: boolean;
  heartRateBpm: number;
  autoVary: boolean;
}

export interface SimulationControls {
  getInputs(): SimulationInputs;
  setInputs(patch: Partial<SimulationInputs>): void;
  /** Named to avoid colliding with the telemetry event subscription. */
  subscribeControls(listener: (inputs: SimulationInputs) => void): () => void;
}
