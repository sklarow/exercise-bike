import type { HeartRateMeasurement } from '../../domain/heart-rate/types';
import { toHexCompact } from '../../format/bytes';
import { formatTimestamp } from './live';

function contactLabel(contact: HeartRateMeasurement['contact']): string {
  return contact === 'contact'
    ? 'contact'
    : contact === 'no-contact'
      ? 'no contact'
      : 'contact n/a';
}

export function presentHeartRateLine(
  nowMs: number,
  sample: HeartRateMeasurement,
  rawPacket?: Uint8Array,
): string {
  const rr =
    sample.rrIntervalsMs.length > 0
      ? `  RR ${sample.rrIntervalsMs
          .map((value) => value.toFixed(1))
          .join(', ')} ms`
      : '';
  const energy =
    sample.energyExpendedKj !== undefined
      ? `  energy ${sample.energyExpendedKj} kJ`
      : '';
  const raw = rawPacket ? `   [${toHexCompact(rawPacket)}]` : '';
  return `[${formatTimestamp(nowMs)}]  ${sample.bpm} bpm  ${contactLabel(
    sample.contact,
  )}${rr}${energy}${raw}`;
}

export function presentHeartRateJson(
  nowMs: number,
  sample: HeartRateMeasurement,
  packet: Uint8Array,
): string {
  return JSON.stringify({
    time: new Date(nowMs).toISOString(),
    ...sample,
    raw: toHexCompact(packet),
  });
}

export function presentHeartRateStopped(
  reason: 'sigint' | 'disconnect',
  samples: number,
  failures: number,
): string {
  const failureNote =
    failures > 0 ? `, ${failures} decode failure(s)` : '';
  const reasonNote =
    reason === 'disconnect' ? ' (strap disconnected)' : '';
  return `Stopped${reasonNote} after ${samples} sample(s)${failureNote}.`;
}
