import assert from 'node:assert/strict';
import test from 'node:test';

import { PWA_CONFIG } from '../config/pwa.config';
import { renderManifest } from './manifest';
import { renderServiceWorker } from './service-worker';
import { readThemePlanes } from './theme-colors';

const TOKENS = `
:root {
  --plane: #f9f9f7;
  --surface: #fcfcfb;
}

:root[data-theme='dark'] {
  --plane: #0d0d0d;
  --surface: #1a1a19;
}
`;

test('reads light and dark plane tokens', () => {
  assert.deepEqual(readThemePlanes(TOKENS), {
    light: '#f9f9f7',
    dark: '#0d0d0d',
  });
});

test('fails when a plane token is missing', () => {
  assert.throws(
    () => readThemePlanes(":root { --plane: #fff; }"),
    /must define --plane/,
  );
});

test('renders a manifest from config and token colors', () => {
  const manifest = JSON.parse(
    renderManifest(PWA_CONFIG, {
      themeColor: '#0d0d0d',
      backgroundColor: '#0d0d0d',
    }),
  ) as Record<string, unknown>;

  assert.equal(manifest.name, PWA_CONFIG.name);
  assert.equal(manifest.short_name, PWA_CONFIG.shortName);
  assert.equal(manifest.start_url, './');
  assert.equal(manifest.scope, './');
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.theme_color, '#0d0d0d');
  assert.equal(manifest.background_color, '#0d0d0d');
  assert.deepEqual(manifest.categories, ['fitness', 'health', 'sports']);
  assert.equal((manifest.icons as unknown[]).length, 3);
});

test('renders a service worker with the generated cache and shell', () => {
  const source = renderServiceWorker({
    cacheName: 'yesoul-ride-abc123',
    cachePrefix: 'yesoul-ride',
    shell: [
      './',
      './index.html',
      './assets/index-deadbeef.js',
      './favicon.svg',
    ],
  });

  assert.ok(source.includes("const CACHE = \"yesoul-ride-abc123\";"));
  assert.ok(source.includes('const CACHE_PREFIX = "yesoul-ride";'));
  assert.ok(source.includes('./assets/index-deadbeef.js'));
  assert.ok(source.includes('./favicon.svg'));
  assert.ok(source.includes('key.startsWith(CACHE_PREFIX + \'-\')'));
  assert.ok(source.includes('networkFirst(request)'));
  assert.ok(source.includes("cache.match('./index.html', { ignoreVary: true })"));
  assert.ok(source.includes('ignoreVary: true'));
});
