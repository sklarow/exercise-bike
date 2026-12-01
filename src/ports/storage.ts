export type ThemePreference = 'light' | 'dark';

/**
 * Typed application preferences. Browser adapters may use localStorage; tests
 * use an in-memory implementation with the same contract.
 */
export interface AppStorage {
  loadDeviceId(): string | undefined;
  saveDeviceId(deviceId: string): void;
  loadHeartRateDeviceId(): string | undefined;
  saveHeartRateDeviceId(deviceId: string): void;
  clearHeartRateDeviceId(): void;
  loadAge(): number;
  saveAge(age: number): number;
  loadTheme(): ThemePreference | undefined;
  saveTheme(theme: ThemePreference): void;
}
