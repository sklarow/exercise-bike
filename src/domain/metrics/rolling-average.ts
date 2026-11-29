/** Time-windowed mean used to settle jumpy BLE readings for display. */
export class RollingAverage {
  private readonly samples: { at: number; value: number }[] = [];

  constructor(private readonly windowMs: number) {
    if (!(windowMs > 0)) throw new Error('windowMs must be positive');
  }

  push(value: number, at: number): void {
    if (!Number.isFinite(value) || !Number.isFinite(at)) return;
    this.prune(at);
    this.samples.push({ at, value });
  }

  value(now?: number): number | undefined {
    if (now !== undefined) this.prune(now);
    if (this.samples.length === 0) return undefined;
    return this.samples.reduce((sum, sample) => sum + sample.value, 0) / this.samples.length;
  }

  reset(): void {
    this.samples.length = 0;
  }

  private prune(now: number): void {
    const oldest = now - this.windowMs;
    while (this.samples.length > 0 && this.samples[0].at < oldest) {
      this.samples.shift();
    }
  }
}
