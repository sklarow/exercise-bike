/**
 * Bluetooth GATT constants shared by Node, Web Bluetooth, and the FTMS decoder.
 * Short UUIDs are the 16-bit Bluetooth SIG identifiers normalized by `uuids.ts`.
 */
/**
 * Bluetooth Heart Rate Service and Measurement constants shared by the Web
 * Bluetooth strap adapter and the Node CLI.
 */
export const HEART_RATE_PROTOCOL = {
  serviceUuid16: '180d',
  measurementUuid16: '2a37',
  bodySensorLocationUuid16: '2a38',
  /** HRS RR intervals are UINT16 values in 1/1024 s units. */
  rrUnitSeconds: 1 / 1024,
} as const;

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
