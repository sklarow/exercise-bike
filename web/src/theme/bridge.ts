import {
  THEME_TOKEN_VARS,
  type RenderThemeTokens,
  type ThemeTokens,
} from './config';

type Unsubscribe = () => void;

let cachedMode: ThemeTokens['mode'] | undefined;
let cachedTokens: ThemeTokens | undefined;
let observer: MutationObserver | undefined;
const subscribers = new Set<(tokens: ThemeTokens) => void>();

function root(): HTMLElement {
  return document.documentElement;
}

function media(): MediaQueryList {
  return window.matchMedia('(prefers-color-scheme: dark)');
}

export function themeMode(): ThemeTokens['mode'] {
  const stamped = root().dataset.theme;
  if (stamped === 'light' || stamped === 'dark') return stamped;
  return media().matches ? 'dark' : 'light';
}

function read(style: CSSStyleDeclaration, name: string): string {
  return style.getPropertyValue(name).trim();
}

export function readThemeTokens(): ThemeTokens {
  const style = getComputedStyle(root());
  const mode = themeMode();
  const render = Object.fromEntries(
    Object.entries(THEME_TOKEN_VARS.render).map(([key, token]) => [
      key,
      read(style, token),
    ]),
  ) as unknown as RenderThemeTokens;
  return {
    mode,
    hrZones: THEME_TOKEN_VARS.hrZone.map((token) =>
      read(style, token),
    ) as unknown as ThemeTokens['hrZones'],
    hrZoneMuted: read(style, THEME_TOKEN_VARS.hrZoneMuted),
    confetti: THEME_TOKEN_VARS.confetti.map((token) => read(style, token)),
    render,
  };
}

/** Cached read of the active theme, refreshed when data-theme changes. */
export function getThemeTokens(): ThemeTokens {
  const mode = themeMode();
  if (!cachedTokens || cachedMode !== mode) {
    cachedTokens = readThemeTokens();
    cachedMode = mode;
  }
  return cachedTokens;
}

export function invalidateThemeTokens(): void {
  cachedTokens = undefined;
  cachedMode = undefined;
}

function notify(): void {
  invalidateThemeTokens();
  const tokens = getThemeTokens();
  for (const subscriber of subscribers) subscriber(tokens);
}

function ensureObserver(): void {
  if (observer) return;
  observer = new MutationObserver(notify);
  observer.observe(root(), { attributes: true, attributeFilter: ['data-theme'] });
  media().addEventListener('change', () => {
    if (!root().dataset.theme) notify();
  });
}

export function subscribeTheme(
  subscriber: (tokens: ThemeTokens) => void,
): Unsubscribe {
  ensureObserver();
  subscribers.add(subscriber);
  return () => {
    subscribers.delete(subscriber);
  };
}
