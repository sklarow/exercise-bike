import { FTMS_PROTOCOL } from '../config/protocol.config';

const BASE_UUID_SUFFIX = `-${FTMS_PROTOCOL.baseUuidSuffix}`;

/**
 * Bluetooth SIG UUIDs come in three shapes: a 4-char short form ("2ad2"), a
 * 128-bit UUID built from the Bluetooth base UUID, or a vendor UUID. Reduce to
 * the short form when possible so lookups have one key.
 */
export function normalizeUuid(uuid: string): string {
  const normalized = uuid.toLowerCase();
  if (normalized.length === 4) return normalized;
  if (normalized.endsWith(BASE_UUID_SUFFIX) && normalized.length === 36) {
    return normalized.slice(4, 8);
  }
  return normalized;
}
