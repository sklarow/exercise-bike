/** Controls exposed only by the simulated telemetry source. */
export interface SimulationInputs {
  pedaling: boolean;
  cadenceRpm: number;
  powerW: number;
  resistance: number;
  /** Simulated bike/DUT heart-rate sensor. */
  heartRateConnected: boolean;
  heartRateBpm: number;
  /** Simulated chest strap; overrides bike HR when connected. */
  strapConnected: boolean;
  autoVary: boolean;
}

export interface SimulationControls {
  getInputs(): SimulationInputs;
  setInputs(patch: Partial<SimulationInputs>): void;
  /** Named to avoid colliding with the telemetry event subscription. */
  subscribeControls(listener: (inputs: SimulationInputs) => void): () => void;
}
