import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const SRC = join(ROOT, 'src');
const MCP = join(SRC, 'transport', 'mcp');

// Static `from` imports/re-exports, side-effect imports and dynamic imports.
const IMPORT_SPECIFIER =
  /(?:import|export)[^'"]*?from\s*['"]([^'"]+)['"]|import\s*['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)/g;

const SDK_SPECIFIER = '@modelcontextprotocol/sdk';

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

function underMcp(file: string): boolean {
  return file.startsWith(MCP + sep);
}

describe('mcp subpath isolation', () => {
  it('keeps the MCP SDK and the mcp subpath out of every source file outside src/transport/mcp', () => {
    const violations = sourceFiles(SRC)
      .filter((file) => !underMcp(file))
      .flatMap((file) =>
        importSpecifiers(file)
          .filter((specifier) => {
            if (specifier.startsWith(SDK_SPECIFIER)) return true;
            if (specifier === '@jsisques/ddd-kit/mcp') return true;
            return specifier.startsWith('.') && resolve(dirname(file), specifier).startsWith(MCP + sep);
          })
          .map((specifier) => `${file.slice(SRC.length + 1)} -> ${specifier}`),
      );
    expect(violations).toEqual([]);
  });

  it('lets src/transport/mcp import only the SDK, the application and domain layers and the transport errors of the kit', () => {
    const violations = sourceFiles(MCP)
      .flatMap((file) =>
        importSpecifiers(file)
          .filter((specifier) => {
            if (specifier.startsWith('node:')) return false;
            if (specifier.startsWith(SDK_SPECIFIER)) return false;
            if (!specifier.startsWith('.')) return true;
            const target = resolve(dirname(file), specifier);
            if (target.startsWith(MCP + sep)) return false; // relative imports within src/transport/mcp
            const inFolder = (...path: string[]) => target.startsWith(join(SRC, ...path) + sep);
            return !inFolder('application') && !inFolder('domain') && !inFolder('transport', 'errors');
          })
          .map((specifier) => `${file.slice(MCP.length + 1)} -> ${specifier}`),
      );
    expect(violations).toEqual([]);
  });

  it('exposes an mcp entry point', () => {
    expect(existsSync(join(MCP, 'index.ts'))).toBe(true);
  });
});

describe('mcp subpath packaging', () => {
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as {
    exports: Record<string, { types: string; default: string }>;
    peerDependencies?: Record<string, string>;
    peerDependenciesMeta?: Record<string, { optional?: boolean }>;
  };

  it('exports ./mcp following the subpath pattern', () => {
    expect(pkg.exports['./mcp']).toEqual({
      types: './dist/transport/mcp/index.d.ts',
      default: './dist/transport/mcp/index.js',
    });
  });

  it('declares the MCP SDK as an optional peer dependency', () => {
    expect(pkg.peerDependencies?.[SDK_SPECIFIER]).toBeDefined();
    expect(pkg.peerDependenciesMeta?.[SDK_SPECIFIER]?.optional).toBe(true);
  });
});