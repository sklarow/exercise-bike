/** Bluetooth Body Sensor Location (0x2A38) display names. */
const BODY_SENSOR_LOCATIONS = [
  'Other',
  'Chest',
  'Wrist',
  'Finger',
  'Hand',
  'Ear Lobe',
  'Foot',
] as const;

export function bodySensorLocationName(value: number): string {
  return BODY_SENSOR_LOCATIONS[value] ?? `Unknown (${value})`;
}
