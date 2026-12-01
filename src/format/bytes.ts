/** Byte formatting shared by the CLI and GATT presenters. */

/** Space-separated lowercase hex, the diagnostic format used by dumps. */
export function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join(' ');
}

/** Compact lowercase hex used in JSON and raw packet suffixes. */
export function toHexCompact(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** Decode a UTF-8 GATT string value, dropping NUL padding and whitespace. */
export function decodeUtf8(bytes: Uint8Array): string {
  return new TextDecoder().decode(bytes).replace(/\0/g, '').trim();
}
