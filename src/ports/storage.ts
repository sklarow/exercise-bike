export type ThemePreference = 'light' | 'dark';

/**
 * Typed application preferences. Browser adapters may use localStorage; tests
 * use an in-memory implementation with the same contract. Profile data lives
 * behind the separate ProfileStore port.
 */
export interface AppStorage {
  loadTheme(): ThemePreference | undefined;
  saveTheme(theme: ThemePreference): void;
}
