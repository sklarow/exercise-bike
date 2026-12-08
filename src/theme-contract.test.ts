import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const tokensCss = readFileSync('web/src/styles/tokens.css', 'utf8');
const stylesCss = readFileSync('web/src/styles.css', 'utf8');
const indexHtml = readFileSync('web/index.html', 'utf8');

function walkCss(directory: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(directory)) {
    const full = path.join(directory, entry);
    if (statSync(full).isDirectory()) files.push(...walkCss(full));
    else if (full.endsWith('.css')) files.push(full);
  }
  return files;
}

function walkTs(directory: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(directory)) {
    const full = path.join(directory, entry);
    if (statSync(full).isDirectory()) files.push(...walkTs(full));
    else if (full.endsWith('.ts')) files.push(full);
  }
  return files;
}

const REQUIRED_TOKENS = [
  '--plane',
  '--surface',
  '--ink',
  '--ink-secondary',
  '--ink-muted',
  '--border',
  '--accent',
  '--good',
  '--warning',
  '--critical',
  '--ride-on-surface',
  '--ride-on-variant',
  '--ride-green',
  '--ride-amber',
  '--ride-error',
  '--hr-zone-1',
  '--hr-zone-2',
  '--hr-zone-3',
  '--hr-zone-4',
  '--hr-zone-5',
  '--hr-zone-muted',
  '--render-scene-bg',
  '--render-scene-fog',
  '--render-road',
  '--render-neon-left',
  '--render-neon-right',
  '--render-sky-top',
  '--render-sky-horizon',
  '--render-sky-ground',
  '--render-star',
  '--render-pole',
  '--render-streak',
  '--render-sign-major',
  '--render-sign-minor',
  '--render-sign-default',
  '--render-sign-surface',
  '--render-milestone-pole',
  '--render-ground-fine',
  '--render-ground-major',
  '--render-monolith-a',
  '--render-monolith-b',
  '--render-base',
  '--confetti-1',
  '--confetti-2',
  '--confetti-3',
  '--confetti-4',
  '--confetti-5',
  '--confetti-6',
  '--confetti-7',
];

const REQUIRED_DESIGN_TOKENS = [
  '--space-1',
  '--space-2',
  '--space-3',
  '--space-4',
  '--space-5',
  '--space-6',
  '--space-8',
  '--space-9',
  '--space-10',
  '--space-12',
  '--space-14',
  '--space-15',
  '--space-16',
  '--space-18',
  '--space-20',
  '--space-22',
  '--space-24',
  '--space-26',
  '--space-28',
  '--space-30',
  '--space-32',
  '--space-40',
  '--space-neg-1',
  '--space-neg-6',
  '--space-neg-8',
  '--space-fluid-page',
  '--space-fluid-gap',
  '--space-fluid-card',
  '--space-fluid-overlay',
  '--space-fluid-hud-x',
  '--border-width',
  '--focus-ring-width',
  '--focus-ring-offset',
  '--blur-dialog',
  '--blur-finish',
  '--blur-menu',
  '--blur-sim',
  '--leading-body',
  '--leading-relaxed',
  '--tracking-normal',
  '--tracking-caps-wide',
  '--layout-safe-top',
  '--layout-content-width',
  '--layout-menu-width',
  '--layout-overlay-width',
  '--layout-modal-width',
  '--layout-confirm-width',
  '--layout-score-dial',
  '--control-size-sm',
  '--control-size-md',
  '--control-size-lg',
  '--icon-size-xs',
  '--icon-size-md',
  '--ride-control-size',
  '--menu-toggle-size',
  '--progress-height',
  '--meter-height',
  '--timeline-height',
];

test('design token contract contains every runtime-read token', () => {
  for (const token of REQUIRED_TOKENS) {
    assert.ok(
      tokensCss.includes(`${token}:`),
      `missing design token ${token}`,
    );
  }
});

test('spacing, layout, and type tokens are declared', () => {
  for (const token of REQUIRED_DESIGN_TOKENS) {
    assert.ok(
      tokensCss.includes(`${token}:`),
      `missing design token ${token}`,
    );
  }
});

test('every custom property reference resolves to a token', () => {
  const defined = new Set(
    [...tokensCss.matchAll(/(--[a-z0-9-]+)\s*:/g)].map((match) => match[1]),
  );
  const violations: string[] = [];
  for (const file of ['web/src/styles.css', ...walkCss('web/src/styles')]) {
    const content = readFileSync(file, 'utf8');
    for (const match of content.matchAll(/var\((--[a-z0-9-]+)/g)) {
      if (!defined.has(match[1])) {
        violations.push(`${file}: ${match[1]}`);
      }
    }
  }
  assert.deepEqual(violations, []);
});

test('simple spacing values are tokenized', () => {
  const spacingProperties = new Set([
    'gap',
    'row-gap',
    'column-gap',
    'padding',
    'padding-top',
    'padding-right',
    'padding-bottom',
    'padding-left',
    'margin',
    'margin-top',
    'margin-right',
    'margin-bottom',
    'margin-left',
    'inset',
    'top',
    'right',
    'bottom',
    'left',
  ]);
  const violations: string[] = [];
  for (const file of walkCss('web/src/styles')) {
    if (file.endsWith('tokens.css')) continue;
    const content = readFileSync(file, 'utf8');
    for (const match of content.matchAll(/([a-z-]+)\s*:\s*([^;{}]+);/g)) {
      if (!spacingProperties.has(match[1])) continue;
      const value = match[2];
      if (/calc\(|clamp\(|max\(|min\(|env\(|var\(/.test(value)) continue;
      if (/-?\d*\.?\d+px/.test(value)) {
        violations.push(`${file}: ${match[1]}: ${value.trim()}`);
      }
    }
  }
  assert.deepEqual(violations, []);
});

test('type, shape, border, blur, and layer values are tokenized', () => {
  const unitlessProperties = new Set([
    'font-size',
    'font-weight',
    'border-radius',
    'z-index',
    'line-height',
    'letter-spacing',
    'outline-offset',
    'border-width',
  ]);
  const shorthandProperties = new Set([
    'outline',
    'border',
    'border-top',
    'border-right',
    'border-bottom',
    'border-left',
  ]);
  const violations: string[] = [];
  for (const file of walkCss('web/src/styles')) {
    if (file.endsWith('tokens.css')) continue;
    const content = readFileSync(file, 'utf8');
    for (const match of content.matchAll(/([a-z-]+)\s*:\s*([^;{}]+);/g)) {
      const property = match[1];
      const value = match[2];
      if (/var\(/.test(value)) continue;
      if (
        (unitlessProperties.has(property) && /\d/.test(value)) ||
        (shorthandProperties.has(property) &&
          /\b\d*\.?\d+(px|em|rem)\b/.test(value)) ||
        (property === 'backdrop-filter' && /blur\(/.test(value))
      ) {
        violations.push(`${file}: ${property}: ${value.trim()}`);
      }
    }
  }
  assert.deepEqual(violations, []);
});

test('tokens load before the app styles and are not duplicated', () => {
  assert.ok(
    indexHtml.includes(
      '<link rel="stylesheet" href="./src/styles/tokens.css" />',
    ),
  );
  assert.ok(indexHtml.includes("document.documentElement.dataset.theme"));
  assert.ok(!stylesCss.includes("styles/tokens.css"));
  assert.ok(!stylesCss.includes('--plane:'));
  assert.ok(!stylesCss.includes('--hr-zone-1:'));
});

test('the app stylesheet is a layered import manifest', () => {
  for (const layer of [
    'base.css',
    'menu.css',
    'views/metrics.css',
    'views/ride.css',
    'dev/simulation.css',
    'views/programs.css',
    'views/dashboard.css',
    'views/profiles.css',
    'components/program-modal.css',
    'components/finish.css',
    'components/confirm.css',
    'responsive.css',
    'motion.css',
  ]) {
    assert.ok(
      stylesCss.includes(`@import './styles/${layer}';`),
      `missing CSS layer ${layer}`,
    );
  }
});

test('dark theme tokens are declared once', () => {
  const matches = tokensCss.match(/:root\[data-theme='dark'\]/g);
  assert.equal(matches?.length, 1);
  assert.ok(!tokensCss.includes('@media (prefers-color-scheme: dark)'));
});

test('raw colors live only in the token source', () => {
  const violations: string[] = [];
  const files = ['web/src/styles.css', ...walkCss('web/src/styles')];
  for (const file of files) {
    if (file.endsWith('tokens.css')) continue;
    const content = readFileSync(file, 'utf8');
    if (/#[0-9a-fA-F]{3,8}\b|rgba?\(/.test(content)) {
      violations.push(file);
    }
  }
  assert.deepEqual(violations, []);
});

test('JS color literals live only in the token source', () => {
  const violations: string[] = [];
  for (const file of walkTs('web/src')) {
    if (file.endsWith('.test.ts')) continue;
    const content = readFileSync(file, 'utf8');
    if (
      /#[0-9a-fA-F]{3,8}\b|rgba?\(|0x[0-9a-fA-F]{6}(?![0-9a-fA-F])/.test(
        content,
      )
    ) {
      violations.push(file);
    }
  }
  assert.deepEqual(violations, []);
});

test('responsive and motion rules are centralized', () => {
  const violations: string[] = [];
  const files = walkCss('web/src/styles');
  for (const file of files) {
    if (
      file.endsWith('responsive.css') ||
      file.endsWith('motion.css') ||
      file.endsWith('tokens.css')
    ) {
      continue;
    }
    if (readFileSync(file, 'utf8').includes('@media')) {
      violations.push(file);
    }
  }
  assert.deepEqual(violations, []);
  assert.equal(
    (readFileSync('web/src/styles/motion.css', 'utf8').match(
      /@media \(prefers-reduced-motion: reduce\)/g,
    ) ?? []).length,
    1,
  );
});
