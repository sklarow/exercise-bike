import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { defineConfig, type Plugin } from 'vite';

import { STORAGE_KEYS } from './web/src/config/app.config';
import { PWA_CONFIG } from './web/src/config/pwa.config';
import { renderManifest } from './web/src/pwa/manifest';
import { renderServiceWorker } from './web/src/pwa/service-worker';
import { readThemePlanes } from './web/src/pwa/theme-colors';

/**
 * Generate the manifest and service worker from PWA config plus the emitted
 * bundle, and stamp the prepaint chrome color/storage key from the same
 * sources. Dev serves the manifest from memory so the link never 404s.
 */
function pwaPlugin(): Plugin {
  const tokensCss = readFileSync(
    path.resolve('web/src/styles/tokens.css'),
    'utf8',
  );
  const colors = readThemePlanes(tokensCss);
  const manifestColor =
    PWA_CONFIG.manifestTheme === 'dark' ? colors.dark : colors.light;
  const manifest = renderManifest(PWA_CONFIG, {
    themeColor: manifestColor,
    backgroundColor: manifestColor,
  });

  return {
    name: 'yesoul-pwa',
    transformIndexHtml(html) {
      return html
        .replace('__PWA_THEME_COLOR__', colors.light)
        .replaceAll('__PWA_THEME_STORAGE_KEY__', STORAGE_KEYS.theme)
        .replaceAll('__PWA_SHORT_NAME__', PWA_CONFIG.shortName);
    },
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const url = (request.url ?? '').split('?')[0];
        if (url === '/manifest.json') {
          response.setHeader('Content-Type', 'application/manifest+json');
          response.end(manifest);
          return;
        }
        next();
      });
    },
    generateBundle(_options, bundle) {
      const files = Object.keys(bundle).sort();
      const hash = createHash('sha256');
      for (const file of files) {
        const item = bundle[file];
        const content =
          item.type === 'chunk' ? item.code : String(item.source);
        hash.update(`${file}:${content}\n`);
      }
      hash.update(manifest);

      const cacheName = `${PWA_CONFIG.cachePrefix}-${hash
        .digest('hex')
        .slice(0, 12)}`;
      const shell = [
        ...new Set([
          './',
          './index.html',
          ...PWA_CONFIG.shell,
          ...files.map((file) => `./${file}`),
        ]),
      ];

      this.emitFile({
        type: 'asset',
        fileName: 'manifest.json',
        source: manifest,
      });
      this.emitFile({
        type: 'asset',
        fileName: PWA_CONFIG.serviceWorkerPath,
        source: renderServiceWorker({
          cacheName,
          cachePrefix: PWA_CONFIG.cachePrefix,
          shell,
        }),
      });
    },
  };
}

export default defineConfig({
  root: 'web',
  base: './',
  plugins: [pwaPlugin()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2022',
    // The Three.js prototype is a lazy chunk; its size is expected.
    chunkSizeWarningLimit: 700,
  },
});
