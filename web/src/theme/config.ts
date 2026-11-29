/** Token names shared by CSS and the runtime bridge. */
export const THEME_TOKEN_VARS = {
  hrZone: [
    '--hr-zone-1',
    '--hr-zone-2',
    '--hr-zone-3',
    '--hr-zone-4',
    '--hr-zone-5',
  ],
  hrZoneMuted: '--hr-zone-muted',
  confetti: [
    '--confetti-1',
    '--confetti-2',
    '--confetti-3',
    '--confetti-4',
    '--confetti-5',
    '--confetti-6',
    '--confetti-7',
  ],
  render: {
    sceneBackground: '--render-scene-bg',
    sceneFog: '--render-scene-fog',
    road: '--render-road',
    neonLeft: '--render-neon-left',
    neonRight: '--render-neon-right',
    skyTop: '--render-sky-top',
    skyHorizon: '--render-sky-horizon',
    skyGround: '--render-sky-ground',
    star: '--render-star',
    pole: '--render-pole',
    streak: '--render-streak',
    signMajor: '--render-sign-major',
    signMinor: '--render-sign-minor',
    signDefault: '--render-sign-default',
    signSurface: '--render-sign-surface',
    milestonePole: '--render-milestone-pole',
    groundFine: '--render-ground-fine',
    groundMajor: '--render-ground-major',
    monolithA: '--render-monolith-a',
    monolithB: '--render-monolith-b',
    base: '--render-base',
  },
} as const;

export interface RenderThemeTokens {
  sceneBackground: string;
  sceneFog: string;
  road: string;
  neonLeft: string;
  neonRight: string;
  skyTop: string;
  skyHorizon: string;
  skyGround: string;
  star: string;
  pole: string;
  streak: string;
  signMajor: string;
  signMinor: string;
  signDefault: string;
  signSurface: string;
  milestonePole: string;
  groundFine: string;
  groundMajor: string;
  monolithA: string;
  monolithB: string;
  base: string;
}

export interface ThemeTokens {
  mode: 'light' | 'dark';
  hrZones: readonly [string, string, string, string, string];
  hrZoneMuted: string;
  confetti: readonly string[];
  render: RenderThemeTokens;
}
