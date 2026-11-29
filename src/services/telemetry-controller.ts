import { mergeBikeState } from '../domain/telemetry/merge';
import type {
  BikeState,
  IndoorBikeData,
  TrainingStatus,
} from '../domain/telemetry/types';
import type {
  TelemetryActivity,
  TelemetryConnectionInfo,
  TelemetryEvent,
  TelemetrySource,
} from '../ports/telemetry-source';
import type { SessionTracker, SessionSnapshot } from './session-tracker';

export interface TelemetryControllerHandlers {
  onSnapshot(snapshot: SessionSnapshot, activity?: TelemetryActivity): void;
  onActivity(activity: TelemetryActivity): void;
  onTrainingStatus?(status: TrainingStatus): void;
  onBattery(level: number): void;
  onDisconnected(): void;
  onDiagnostic(message: string, error?: unknown): void;
  onError(error: Error, fatal: boolean): void;
}

/**
 * Coordinates one normalized telemetry source with the session tracker. Keeps
 * the raw merged bike state out of the UI and owns source subscriptions.
 */
export class TelemetryController {
  private source?: TelemetrySource;
  private unsubscribe?: () => void;
  private raw?: BikeState;
  private connected = false;

  constructor(
    private readonly tracker: SessionTracker,
    private readonly handlers: TelemetryControllerHandlers,
  ) {}

  get isConnected(): boolean {
    return this.connected;
  }

  /** Latest merged raw packet state, used when starting a new display session. */
  get rawState(): BikeState | undefined {
    return this.raw;
  }

  async connect(source: TelemetrySource): Promise<TelemetryConnectionInfo> {
    this.disconnect();
    this.raw = undefined;
    this.source = source;
    this.unsubscribe = source.subscribe((event) => this.handle(event));
    try {
      const info = await source.connect();
      this.connected = true;
      return info;
    } catch (error) {
      this.cleanup();
      throw error;
    }
  }

  disconnect(): void {
    this.connected = false;
    this.raw = undefined;
    this.cleanup();
  }

  private cleanup(): void {
    this.unsubscribe?.();
    this.unsubscribe = undefined;
    this.source?.disconnect();
    this.source = undefined;
  }

  private handle(event: TelemetryEvent): void {
    switch (event.type) {
      case 'data': {
        this.raw = this.merge(event.data, event.clear);
        const snapshot = this.tracker.ingest(this.raw);
        this.handlers.onSnapshot(snapshot, event.activity);
        return;
      }
      case 'activity':
        this.handlers.onActivity(event.activity);
        return;
      case 'training-status':
        this.handlers.onTrainingStatus?.(event.status);
        return;
      case 'battery':
        this.handlers.onBattery(event.level);
        return;
      case 'diagnostic':
        this.handlers.onDiagnostic(event.message, event.error);
        return;
      case 'disconnected':
        this.connected = false;
        this.raw = undefined;
        this.cleanup();
        this.handlers.onDisconnected();
        return;
      case 'error':
        this.handlers.onError(event.error, event.fatal);
        return;
    }
  }

  private merge(
    data: IndoorBikeData,
    clear?: readonly (keyof IndoorBikeData)[],
  ): BikeState {
    const base = this.raw ? { ...this.raw } : undefined;
    if (base && clear) {
      for (const field of clear) delete base[field];
    }
    return mergeBikeState(base, data);
  }
}
