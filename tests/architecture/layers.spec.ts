import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { importSpecifiers, sourceFiles } from './import-specifiers.js';

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '../../src');

const LAYERS = ['domain', 'application', 'infrastructure', 'presentation', 'transport'] as const;
type Layer = (typeof LAYERS)[number];

// Inbound adapters (presentation = frontend, transport = backend) and outbound
// adapters (infrastructure) depend on the core only, never on each other.
const ALLOWED: Record<Layer, readonly Layer[]> = {
  domain: [],
  application: ['domain'],
  infrastructure: ['domain', 'application'],
  presentation: ['domain', 'application'],
  transport: ['domain', 'application'],
};

function layerOf(path: string): Layer | undefined {
  const [first] = relative(SRC, path).split(sep);
  return LAYERS.find((layer) => layer === first);
}

function importedPaths(file: string): string[] {
  return importSpecifiers(file)
    .filter((specifier) => specifier.startsWith('.'))
    .map((specifier) => resolve(dirname(file), specifier));
}

describe('layer scaffolding', () => {
  it.each(LAYERS)('exposes a %s entry point', (layer) => {
    expect(existsSync(join(SRC, layer, 'index.ts'))).toBe(true);
  });

  it.each(LAYERS)('exports ./%s as a package subpath', (layer) => {
    const pkg = JSON.parse(readFileSync(resolve(SRC, '../package.json'), 'utf8')) as {
      exports: Record<string, { types: string; default: string }>;
    };
    expect(pkg.exports[`./${layer}`]).toEqual({
      types: `./dist/${layer}/index.d.ts`,
      default: `./dist/${layer}/index.js`,
    });
  });
});

describe('layer dependency rule', () => {
  it.each(LAYERS)('%s only imports from its allowed layers', (layer) => {
    const violations = sourceFiles(join(SRC, layer)).flatMap((file) =>
      importedPaths(file)
        .map((target) => layerOf(target))
        .filter((target): target is Layer => target !== undefined && target !== layer)
        .filter((target) => !ALLOWED[layer].includes(target))
        .map((target) => `${relative(SRC, file)} -> ${target}`),
    );
    expect(violations).toEqual([]);
  });
});
