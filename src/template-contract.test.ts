import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const indexHtml = readFileSync('web/index.html', 'utf8');
const elementsTs = readFileSync('web/src/ui/elements.ts', 'utf8');
const templateFiles = [
  'web/src/ui/templates/shell.html',
  'web/src/ui/templates/views.html',
  'web/src/ui/templates/flow.html',
  'web/src/ui/templates/overlays.html',
  'web/src/ui/templates/simulation.html',
];
const templates = templateFiles
  .map((file) => readFileSync(file, 'utf8'))
  .join('\n');

function idsIn(source: string): string[] {
  return [...source.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
}

test('index is a shell and templates mount into it', () => {
  assert.ok(indexHtml.includes('<div id="app-root"></div>'));
  assert.ok(indexHtml.includes('src="/src/main.ts"'));
  assert.ok(!indexHtml.includes('<main class="app"'));
  assert.ok(!indexHtml.includes('id="program-modal"'));
  for (const file of templateFiles) {
    assert.ok(
      readFileSync('web/src/ui/templates/index.ts', 'utf8').includes(
        `./${file.split('/').at(-1)}?raw`,
      ),
      `template/index.ts does not import ${file}`,
    );
  }
});

test('template ids are unique and non-executable', () => {
  const ids = idsIn(templates);
  const duplicates = ids.filter((id, index) => ids.indexOf(id) !== index);
  assert.deepEqual([...new Set(duplicates)], []);
  assert.ok(!/<script\b|<html\b|<head\b|<body\b/i.test(templates));
});

test('every looked-up element exists in a template', () => {
  const required = [
    ...elementsTs.matchAll(/byId(?:<[^>]+>)?\('([^']+)'\)/g),
  ].map((match) => match[1]);
  const templateIds = new Set(idsIn(templates));
  const missing = required.filter((id) => !templateIds.has(id));
  assert.deepEqual(missing, []);
  assert.ok(templateIds.has('app'));
  assert.ok(templateIds.has('ride-canvas'));
  assert.ok(templates.includes('class="app-menu-view"'));
});
