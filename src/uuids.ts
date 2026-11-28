const BASE_UUID_SUFFIX = '-0000-1000-8000-00805f9b34fb';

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

export const SERVICE_NAMES: Record<string, string> = {
  '1800': 'Generic Access',
  '1801': 'Generic Attribute',
  '180a': 'Device Information',
  '180d': 'Heart Rate',
  '180f': 'Battery Service',
  '1814': 'Running Speed and Cadence',
  '1816': 'Cycling Speed and Cadence',
  '1818': 'Cycling Power',
  '1826': 'Fitness Machine (FTMS)',
  fff0: 'Yesoul legacy service',
  fab0: 'Unknown vendor service (0xFAB0)',
};

export const CHARACTERISTIC_NAMES: Record<string, string> = {
  '2a00': 'Device Name',
  '2a01': 'Appearance',
  '2a19': 'Battery Level',
  '2a23': 'System ID',
  '2a24': 'Model Number String',
  '2a25': 'Serial Number String',
  '2a26': 'Firmware Revision String',
  '2a27': 'Hardware Revision String',
  '2a28': 'Software Revision String',
  '2a29': 'Manufacturer Name String',
  '2a2b': 'Current Time',
  '2a37': 'Heart Rate Measurement',
  '2a38': 'Body Sensor Location',
  '2a5b': 'CSC Measurement',
  '2a63': 'Cycling Power Measurement',
  '2acc': 'Fitness Machine Feature',
  '2ad2': 'Indoor Bike Data',
  '2ad3': 'Training Status',
  '2ad4': 'Supported Speed Range',
  '2ad5': 'Supported Inclination Range',
  '2ad6': 'Supported Resistance Level Range',
  '2ad7': 'Supported Heart Rate Range',
  '2ad8': 'Supported Power Range',
  '2ad9': 'Fitness Machine Control Point',
  '2ada': 'Fitness Machine Status',
  fff1: 'Yesoul legacy write',
  fff2: 'Yesoul legacy notify/write',
  fff3: 'Yesoul legacy read/write',
  fff4: 'Yesoul legacy notify',
  fff5: 'Yesoul legacy read',
  fab1: 'Vendor write (0xFAB1)',
  fab2: 'Vendor write (0xFAB2)',
  fab3: 'Vendor notify (0xFAB3)',
  d18d2c10c44c11e8a355529269fb1459: 'Huawei Fitness Extension Data',
};

export const DESCRIPTOR_NAMES: Record<string, string> = {
  '2900': 'Characteristic Extended Properties',
  '2901': 'Characteristic User Description',
  '2902': 'Client Characteristic Configuration',
  '2903': 'Server Characteristic Configuration',
  '2904': 'Characteristic Presentation Format',
  '2905': 'Characteristic Aggregate Format',
};

export function serviceName(uuid: string): string {
  return SERVICE_NAMES[uuid] ?? 'Unknown service';
}

export function characteristicName(uuid: string): string {
  return CHARACTERISTIC_NAMES[uuid] ?? 'Unknown characteristic';
}

export function descriptorName(uuid: string): string {
  return DESCRIPTOR_NAMES[uuid] ?? 'Unknown descriptor';
}
