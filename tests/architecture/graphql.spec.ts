import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const SRC = join(ROOT, 'src');
const GRAPHQL = join(SRC, 'transport', 'graphql');

// Static `from` imports/re-exports, side-effect imports and dynamic imports.
const IMPORT_SPECIFIER =
  /(?:import|export)[^'"]*?from\s*['"]([^'"]+)['"]|import\s*['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)/g;

const PACKAGE_SPECIFIER = 'graphql';
const SUBPATH_SPECIFIER = '@jsisques/ddd-kit/graphql';

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return path.endsWith('.ts') && !path.endsWith('.spec.ts') ? [path] : [];
  });
}

function importSpecifiers(file: string): string[] {
  const code = readFileSync(file, 'utf8');
  return [...code.matchAll(IMPORT_SPECIFIER)].map((match) => match[1] ?? match[2] ?? match[3] ?? '');
}

function underGraphql(file: string): boolean {
  return file.startsWith(GRAPHQL + sep);
}

describe('graphql subpath isolation', () => {
  it('keeps the graphql package and the graphql subpath out of every source file outside src/transport/graphql', () => {
    const violations = sourceFiles(SRC)
      .filter((file) => !underGraphql(file))
      .flatMap((file) =>
        importSpecifiers(file)
          .filter((specifier) => {
            if (specifier === PACKAGE_SPECIFIER || specifier === SUBPATH_SPECIFIER) return true;
            return specifier.startsWith('.') && resolve(dirname(file), specifier).startsWith(GRAPHQL + sep);
          })
          .map((specifier) => `${file.slice(SRC.length + 1)} -> ${specifier}`),
      );
    expect(violations).toEqual([]);
  });

  it('lets src/transport/graphql import only graphql, itself and the domain, application and transport layers of the kit', () => {
    const violations = sourceFiles(GRAPHQL)
      .flatMap((file) =>
        importSpecifiers(file)
          .filter((specifier) => {
            if (specifier.startsWith('node:')) return false;
            if (specifier === PACKAGE_SPECIFIER) return false;
            if (!specifier.startsWith('.')) return true;
            const target = resolve(dirname(file), specifier);
            if (target.startsWith(GRAPHQL + sep)) return false; // relative imports within src/transport/graphql
            const inLayer = (layer: string) => target.startsWith(join(SRC, layer) + sep);
            return !inLayer('domain') && !inLayer('application') && !inLayer('transport');
          })
          .map((specifier) => `${file.slice(GRAPHQL.length + 1)} -> ${specifier}`),
      );
    expect(violations).toEqual([]);
  });

  it('exposes a graphql entry point', () => {
    expect(existsSync(join(GRAPHQL, 'index.ts'))).toBe(true);
  });
});

describe('graphql subpath packaging', () => {
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as {
    exports: Record<string, { types: string; default: string }>;
    peerDependencies?: Record<string, string>;
    peerDependenciesMeta?: Record<string, { optional?: boolean }>;
  };

  it('exports ./graphql following the subpath pattern', () => {
    expect(pkg.exports['./graphql']).toEqual({
      types: './dist/transport/graphql/index.d.ts',
      default: './dist/transport/graphql/index.js',
    });
  });

  it('declares graphql as an optional peer dependency', () => {
    expect(pkg.peerDependencies?.[PACKAGE_SPECIFIER]).toBeDefined();
    expect(pkg.peerDependenciesMeta?.[PACKAGE_SPECIFIER]?.optional).toBe(true);
  });
});