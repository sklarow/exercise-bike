import type { BikeState } from '../../domain/telemetry/types';
import { formatBikeState } from '../../format/bike-state';
import { toHexCompact } from '../../format/bytes';

/** Local `HH:MM:SS.cc` timestamp used on each live line. */
export function formatTimestamp(nowMs: number): string {
  const now = new Date(nowMs);
  return `${now.toTimeString().slice(0, 8)}.${Math.floor(
    now.getMilliseconds() / 100,
  )}`;
}

export function presentLiveLine(
  nowMs: number,
  state: BikeState,
  rawPacket?: Uint8Array,
): string {
  const suffix = rawPacket ? `   [${toHexCompact(rawPacket)}]` : '';
  return `[${formatTimestamp(nowMs)}]  ${formatBikeState(state)}${suffix}`;
}

export function presentLiveJson(
  nowMs: number,
  flags: number,
  state: BikeState,
  packet: Uint8Array,
): string {
  return JSON.stringify({
    time: new Date(nowMs).toISOString(),
    flags: `0x${flags.toString(16).padStart(4, '0')}`,
    ...state,
    raw: toHexCompact(packet),
  });
}

export function presentDecodeFailure(
  nowMs: number,
  message: string,
  packet: Uint8Array,
): string {
  return `[${formatTimestamp(
    nowMs,
  )}]  decode failed: ${message} (raw ${toHexCompact(packet)})`;
}

export function presentStopped(
  reason: 'sigint' | 'disconnect',
  notifications: number,
  failures: number,
): string {
  const failureNote = failures > 0 ? `, ${failures} decode failure(s)` : '';
  const reasonNote = reason === 'disconnect' ? ' (bike disconnected)' : '';
  return `Stopped${reasonNote} after ${notifications} notification(s)${failureNote}.`;
}
