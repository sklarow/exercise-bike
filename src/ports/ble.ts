/**
 * Bluetooth LE ports for scanning, connection, and Indoor Bike Data
 * notifications. Advertised devices are plain data so ranking and CLI
 * commands stay testable without noble or CoreBluetooth.
 */
export interface AdvertisedDevice {
  /** Stable per-scan identifier (the CoreBluetooth peripheral id). */
  id: string;
  /** Advertised local name; empty when the device advertises none. */
  name: string;
  /** Received signal strength in dBm. */
  rssi: number;
  /** Advertised service UUIDs, normalized to short form when possible. */
  serviceUuids: string[];
  /** Bluetooth company identifier from manufacturer data, when present. */
  manufacturerId?: number;
}

export interface BleScanner {
  /** Resolve the adapter and wait until it is powered on. */
  ensureReady(): Promise<void>;
  /** Scan for `durationMs`; duplicate advertisements collapse by device id. */
  scan(durationMs: number, serviceFilter?: string[]): Promise<AdvertisedDevice[]>;
}

export interface BleConnection {
  connect(device: AdvertisedDevice): Promise<void>;
  disconnect(device: AdvertisedDevice): Promise<void>;
}

export interface IndoorBikeDataSubscription {
  /** Stop notifications and release the characteristic listener. */
  unsubscribe(): Promise<void>;
  /** Invoke `listener` once when the bike disconnects; returns a cleanup. */
  onDisconnect(listener: () => void): () => void;
}

export interface IndoorBikeDataNotifications {
  /** Subscribe to raw FTMS Indoor Bike Data (0x2AD2) packets. */
  subscribe(
    device: AdvertisedDevice,
    onPacket: (packet: Uint8Array) => void,
  ): Promise<IndoorBikeDataSubscription>;
}

/** Notification subscription shape shared by bike and heart-rate streams. */
export type BleNotificationSubscription = IndoorBikeDataSubscription;

export interface HeartRateNotifications {
  /** Subscribe to raw Heart Rate Measurement (0x2A37) packets. */
  subscribeHeartRate(
    device: AdvertisedDevice,
    onPacket: (packet: Uint8Array) => void,
  ): Promise<BleNotificationSubscription>;
}
