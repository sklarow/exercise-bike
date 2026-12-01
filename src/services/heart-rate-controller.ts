/**
 * Owns a heart-rate strap source and acts as the freshness/validity provider
 * for the bike telemetry merge. Strap events never enter the session tracker
 * directly and a strap disconnect is not a bike-session disconnect.
 */
import { HEART_RATE_STRAP_CONFIG } from '../config/heart-rate-strap.config';
import type { HeartRateMeasurement } from '../domain/heart-rate/types';
import type { Clock } from '../ports/clock';
import type {
  HeartRateConnectionInfo,
  HeartRateEvent,
  HeartRateSource,
} from '../ports/heart-rate-source';

export type HeartRateConnectionState =
  | 'disconnected'
  | 'connecting'
  | 'connected';

export interface HeartRateProvider {
  /** Fresh, plausible, in-contact bpm at call time; undefined otherwise. */
  bpm(): number | undefined;
}

export interface HeartRateControllerHandlers {
  onStateChange?(state: HeartRateConnectionState): void;
  onSample?(sample: HeartRateMeasurement): void;
  onBattery?(level: number): void;
  onDisconnected?(): void;
  onDiagnostic?(message: string, error?: unknown): void;
  onError?(error: Error, fatal: boolean): void;
}

interface LatestSample {
  sample: HeartRateMeasurement;
  at: number;
}

export class HeartRateController implements HeartRateProvider {
  private source?: HeartRateSource;
  private unsubscribe?: () => void;
  private latest?: LatestSample;
  private state: HeartRateConnectionState = 'disconnected';
  private info?: HeartRateConnectionInfo;

  constructor(
    private readonly clock: Clock,
    private readonly handlers: HeartRateControllerHandlers = {},
  ) {}

  get connectionState(): HeartRateConnectionState {
    return this.state;
  }

  get isConnected(): boolean {
    return this.state === 'connected';
  }

  get connectionInfo(): HeartRateConnectionInfo | undefined {
    return this.info;
  }

  get latestSample(): HeartRateMeasurement | undefined {
    return this.latest?.sample;
  }

  async connect(source: HeartRateSource): Promise<HeartRateConnectionInfo> {
    this.disconnect();
    this.source = source;
    this.unsubscribe = source.subscribe((event) => this.handle(event));
    this.setState('connecting');
    try {
      const info = await source.connect();
      this.info = info;
      this.setState('connected');
      return info;
    } catch (error) {
      this.cleanup();
      this.setState('disconnected');
      throw error;
    }
  }

  disconnect(): void {
    const hadSource = this.source !== undefined;
    this.cleanup();
    this.latest = undefined;
    this.info = undefined;
    if (hadSource || this.state !== 'disconnected') {
      this.setState('disconnected');
    }
  }

  bpm(): number | undefined {
    const latest = this.latest;
    if (!latest || this.state !== 'connected') return undefined;
    if (latest.sample.contact === 'no-contact') return undefined;
    if (
      this.clock.now() - latest.at >
      HEART_RATE_STRAP_CONFIG.staleAfterMs
    ) {
      return undefined;
    }

    const bpm = latest.sample.bpm;
    if (
      !Number.isFinite(bpm) ||
      bpm < HEART_RATE_STRAP_CONFIG.minBpm ||
      bpm > HEART_RATE_STRAP_CONFIG.maxBpm
    ) {
      return undefined;
    }
    return Math.round(bpm);
  }

  private handle(event: HeartRateEvent): void {
    switch (event.type) {
      case 'sample':
        this.latest = { sample: event.sample, at: this.clock.now() };
        this.handlers.onSample?.(event.sample);
        return;
      case 'battery':
        this.handlers.onBattery?.(event.level);
        return;
      case 'diagnostic':
        this.handlers.onDiagnostic?.(event.message, event.error);
        return;
      case 'error':
        this.handlers.onError?.(event.error, event.fatal);
        return;
      case 'disconnected':
        this.cleanup();
        this.latest = undefined;
        this.info = undefined;
        this.setState('disconnected');
        this.handlers.onDisconnected?.();
        return;
    }
  }

  private cleanup(): void {
    this.unsubscribe?.();
    this.unsubscribe = undefined;
    this.source?.disconnect();
    this.source = undefined;
  }

  private setState(state: HeartRateConnectionState): void {
    if (this.state === state) return;
    this.state = state;
    this.handlers.onStateChange?.(state);
  }
}
