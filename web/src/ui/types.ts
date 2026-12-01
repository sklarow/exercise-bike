import type { SessionAverageValues } from '../../../src/domain/metrics/session-averages';
import type { BikeState } from '../../../src/domain/telemetry/types';
import type { ProgramScoreResult } from '../../../src/domain/workout/scoring';
import type { WorkoutSessionView as ProgramView } from '../../../src/services/workout-session';

export type ConnectionState = 'disconnected' | 'connecting' | 'connected';
export type ActivityState = 'unknown' | 'idle' | 'riding';
export type ViewMode = 'metrics' | 'programs' | 'ride';

export interface ProgramFinishView {
  distance?: number;
  energy?: number;
  seconds?: number;
}

export interface ViewState {
  connection: ConnectionState;
  activity: ActivityState;
  mode: ViewMode;
  bike?: BikeState;
  averages?: SessionAverageValues;
  maxHeartRate: number;
  savedDevice?: boolean;
  battery?: number;
  error?: string;
  unsupported?: boolean;
  simulated?: boolean;
  program?: ProgramView | null;
  programScore?: ProgramScoreResult;
  programFinish?: ProgramFinishView;
}

