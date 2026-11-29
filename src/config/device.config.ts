/**
 * Yesoul device identity and candidate-ranking policy shared by the Node and
 * Web Bluetooth adapters.
 */
export const DEVICE_CONFIG = {
  strictNamePattern: /^(ys[_-]?g1|yesoul)/i,
  looseNamePattern: /yesoul/i,
  webNamePrefixes: ['YESOUL', 'YS_G1'],
  defaultDeviceName: 'Yesoul S3',
  /** Company id used by Yesoul's legacy BMC protocol, seen in advertising data. */
  companyId: 637,
  ranking: {
    strictName: 100,
    looseName: 90,
    company: 80,
    ftms: 40,
    cyclingPower: 10,
    csc: 10,
    minScore: 1,
    starScore: 80,
  },
} as const;
