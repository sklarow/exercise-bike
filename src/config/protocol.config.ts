/**
 * Bluetooth GATT constants shared by Node, Web Bluetooth, and the FTMS decoder.
 * Short UUIDs are the 16-bit Bluetooth SIG identifiers normalized by `uuids.ts`.
 */
export const FTMS_PROTOCOL = {
  baseUuidSuffix: '0000-1000-8000-00805f9b34fb',
  serviceUuid16: '1826',
  indoorBikeDataUuid16: '2ad2',
  trainingStatusUuid16: '2ad3',
  batteryServiceUuid16: '180f',
  batteryLevelUuid16: '2a19',
  cyclingPowerServiceUuid16: '1818',
  cscServiceUuid16: '1816',
  unavailableU16: 0xffff,
  unavailableU8: 0xff,
  speedScale: 100,
  cadenceScale: 2,
  metabolicEquivalentScale: 10,
  idleTrainingStatusCode: 0x01,
} as const;
