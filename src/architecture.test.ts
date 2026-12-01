import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import ts from 'typescript';

const ROOT = process.cwd();

const SHARED_PURE_DIRS = [
  'src/config',
  'src/domain',
  'src/format',
  'src/ports',
  'src/services',
];

const SHARED_PURE_PREFIXES = SHARED_PURE_DIRS.map(
  (directory) => `${ROOT.replaceAll(path.sep, '/')}/${directory}/`,
);

const FORBIDDEN_SHARED_GLOBALS = new Set([
  'window',
  'document',
  'localStorage',
  'navigator',
  'requestAnimationFrame',
  'cancelAnimationFrame',
  'performance',
  'setInterval',
  'clearInterval',
  'setTimeout',
  'clearTimeout',
]);

const UI_FORBIDDEN_IMPORT_SEGMENTS = [
  '/adapters/',
  '/main',
  '/ble',
  '/mock',
  '/render/',
];

const RENDER_FORBIDDEN_IMPORT_SEGMENTS = [
  '/ui/',
  '/app/',
  '/main',
  '/adapters/',
];

function walk(directory: string): string[] {
  if (!existsSync(directory)) return [];
  const files: string[] = [];
  for (const entry of readdirSync(directory)) {
    const full = path.join(directory, entry);
    if (statSync(full).isDirectory()) files.push(...walk(full));
    else if (full.endsWith('.ts') && !full.endsWith('.test.ts')) files.push(full);
  }
  return files;
}

function sourceFile(file: string): ts.SourceFile {
  return ts.createSourceFile(
    file,
    readFileSync(file, 'utf8'),
    ts.ScriptTarget.Latest,
    true,
  );
}

function importsOf(source: ts.SourceFile): string[] {
  const imports: string[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      imports.push(node.moduleSpecifier.text);
    } else if (ts.isExportDeclaration(node) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
      imports.push(node.moduleSpecifier.text);
    } else if (
      ts.isCallExpression(node) &&
      node.expression.kind === ts.SyntaxKind.ImportKeyword &&
      node.arguments[0] &&
      ts.isStringLiteral(node.arguments[0])
    ) {
      imports.push(node.arguments[0].text);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return imports;
}

function importedGlobals(source: ts.SourceFile): string[] {
  const names = new Set<string>();
  const visit = (node: ts.Node): void => {
    if (ts.isIdentifier(node) && FORBIDDEN_SHARED_GLOBALS.has(node.text)) {
      names.add(node.text);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return [...names];
}

function resolvedRelative(file: string, specifier: string): string | undefined {
  if (!specifier.startsWith('.')) return undefined;
  return path.resolve(path.dirname(file), specifier).replaceAll(path.sep, '/');
}

function isBareNodeBuiltin(specifier: string): boolean {
  return specifier.startsWith('node:');
}

test('shared pure layers stay platform-free', () => {
  const violations: string[] = [];

  for (const directory of SHARED_PURE_DIRS) {
    for (const file of walk(path.join(ROOT, directory))) {
      const source = sourceFile(file);
      for (const specifier of importsOf(source)) {
        const resolved = resolvedRelative(file, specifier);
        if (!specifier.startsWith('.')) {
          violations.push(
            `${path.relative(ROOT, file)}: imports external package ${specifier}`,
          );
        } else if (
          resolved === undefined ||
          !SHARED_PURE_PREFIXES.some((prefix) => resolved.startsWith(prefix))
        ) {
          violations.push(
            `${path.relative(ROOT, file)}: imports outside shared layers ${specifier}`,
          );
        }
      }
      for (const name of importedGlobals(source)) {
        violations.push(`${path.relative(ROOT, file)}: uses ${name}`);
      }
    }
  }

  assert.deepEqual(violations, []);
});

test('the legacy shared tree never imports web code', () => {
  const violations: string[] = [];
  const shared = walk(path.join(ROOT, 'src'));
  const webRoot = path.join(ROOT, 'web').replaceAll(path.sep, '/');

  for (const file of shared) {
    for (const specifier of importsOf(sourceFile(file))) {
      const resolved = resolvedRelative(file, specifier);
      if (resolved !== undefined && resolved.startsWith(`${webRoot}/`)) {
        violations.push(`${path.relative(ROOT, file)}: imports ${specifier}`);
      }
    }
  }

  assert.deepEqual(violations, []);
});

test('web UI and render layers do not import app implementation layers', () => {
  const violations: string[] = [];
  const roots: Array<[string, string[]]> = [
    [path.join(ROOT, 'web/src/ui'), UI_FORBIDDEN_IMPORT_SEGMENTS],
    [path.join(ROOT, 'web/src/render'), RENDER_FORBIDDEN_IMPORT_SEGMENTS],
  ];

  for (const [directory, forbiddenSegments] of roots) {
    for (const file of walk(directory)) {
      for (const specifier of importsOf(sourceFile(file))) {
        const resolved = resolvedRelative(file, specifier);
        if (resolved === undefined) continue;
        const normalized = `/${path.relative(ROOT, resolved).replaceAll(path.sep, '/')}`;
        if (forbiddenSegments.some((segment) => normalized.includes(segment))) {
          violations.push(`${path.relative(ROOT, file)}: imports ${specifier}`);
        }
      }
    }
  }

  assert.deepEqual(violations, []);
});

test('browser storage access is confined to its adapter', () => {
  const violations: string[] = [];
  const allowed = path.join(
    ROOT,
    'web/src/adapters/local-storage.ts',
  );
  for (const file of walk(path.join(ROOT, 'web/src'))) {
    if (file === allowed) continue;
    const content = readFileSync(file, 'utf8');
    if (/\blocalStorage\b|\bsessionStorage\b/.test(content)) {
      violations.push(path.relative(ROOT, file));
    }
  }
  assert.deepEqual(violations, []);
});

test('web code never imports the Node BLE adapter', () => {
  const violations: string[] = [];
  for (const file of walk(path.join(ROOT, 'web/src'))) {
    for (const specifier of importsOf(sourceFile(file))) {
      if (specifier === '@stoprocent/noble' || isBareNodeBuiltin(specifier)) {
        violations.push(`${path.relative(ROOT, file)}: imports ${specifier}`);
      }
    }
  }
  assert.deepEqual(violations, []);
});

test('CLI commands reach hardware through ports, not adapters', () => {
  const violations: string[] = [];
  const cliRoot = path.join(ROOT, 'src/cli');
  const mainEntry = path.join(cliRoot, 'main.ts');
  const adaptersRoot = `${ROOT.replaceAll(path.sep, '/')}/src/adapters/`;

  for (const file of walk(cliRoot)) {
    if (file === mainEntry) continue;
    for (const specifier of importsOf(sourceFile(file))) {
      const resolved = resolvedRelative(file, specifier);
      if (
        specifier === '@stoprocent/noble' ||
        (resolved !== undefined && resolved.startsWith(adaptersRoot))
      ) {
        violations.push(`${path.relative(ROOT, file)}: imports ${specifier}`);
      }
    }
  }
  assert.deepEqual(violations, []);
});

test('noble imports stay inside the noble adapter', () => {
  const violations: string[] = [];
  const adapterRoot = `${ROOT.replaceAll(path.sep, '/')}/src/adapters/noble/`;

  for (const file of walk(path.join(ROOT, 'src'))) {
    if (file.replaceAll(path.sep, '/').startsWith(adapterRoot)) continue;
    for (const specifier of importsOf(sourceFile(file))) {
      if (specifier === '@stoprocent/noble') {
        violations.push(`${path.relative(ROOT, file)}: imports ${specifier}`);
      }
    }
  }
  assert.deepEqual(violations, []);
});

test('storage, query, and cache keys come from config', () => {
  const violations: string[] = [];
  const configRoot = `${ROOT.replaceAll(path.sep, '/')}/web/src/config/`;
  const keyPattern =
    /['"]yesoul-[a-z0-9-]+['"]|['"](?:mock|demo|programSpeed)['"]/;

  for (const file of walk(path.join(ROOT, 'web/src'))) {
    if (file.replaceAll(path.sep, '/').startsWith(configRoot)) continue;
    if (keyPattern.test(readFileSync(file, 'utf8'))) {
      violations.push(path.relative(ROOT, file));
    }
  }
  assert.deepEqual(violations, []);
});
