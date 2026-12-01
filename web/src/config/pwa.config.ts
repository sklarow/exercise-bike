/**
 * PWA identity, install assets, and offline cache policy. The manifest and
 * service worker are generated from this config and the Vite asset bundle;
 * theme colors come from `styles/tokens.css`.
 */
export const PWA_CONFIG = {
  name: 'Yesoul S3 Ride',
  shortName: 'Yesoul S3',
  description:
    'Read-only ride dashboard and interval coach for the Yesoul S3 indoor bike.',
  lang: 'en',
  dir: 'ltr',
  startUrl: './',
  scope: './',
  display: 'standalone',
  orientation: 'any',
  categories: ['fitness', 'health', 'sports'],
  preferRelatedApplications: false,
  /** Theme whose `--plane` token supplies the manifest's static colors. */
  manifestTheme: 'dark',
  icons: [
    {
      src: './icons/icon-192.png',
      sizes: '192x192',
      type: 'image/png',
      purpose: 'any',
    },
    {
      src: './icons/icon-512.png',
      sizes: '512x512',
      type: 'image/png',
      purpose: 'any',
    },
    {
      src: './icons/icon-maskable-512.png',
      sizes: '512x512',
      type: 'image/png',
      purpose: 'maskable',
    },
  ],
  /** Public assets precached alongside the generated Vite bundle files. */
  shell: [
    './favicon.svg',
    './icons/apple-touch-icon.png',
    './icons/icon-192.png',
    './icons/icon-512.png',
    './icons/icon-maskable-512.png',
    './manifest.json',
  ],
  cachePrefix: 'yesoul-ride',
  serviceWorkerPath: 'sw.js',
} as const;
