import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { importSpecifiers, importSpecifiersFromSource, isPackageSpecifier, sourceFiles } from './import-specifiers.js';

const TEMP_DIR = mkdtempSync(join(tmpdir(), 'architecture-import-specifiers-'));

afterAll(() => {
  rmSync(TEMP_DIR, { recursive: true, force: true });
});

describe('import specifiers from source text', () => {
  it('catches dynamic imports with a trailing comma', () => {
    expect(importSpecifiersFromSource("import('x',)")).toEqual(['x']);
  });

  it('catches dynamic imports with import attributes', () => {
    expect(importSpecifiersFromSource("import('x', { with: { type: 'json' } })")).toEqual(['x']);
  });

  it('catches dynamic imports with a comment before the specifier', () => {
    expect(importSpecifiersFromSource("import(/* comment */ 'x')")).toEqual(['x']);
  });

  it('catches dynamic imports of a template literal without substitutions', () => {
    expect(importSpecifiersFromSource('import(`x`)')).toEqual(['x']);
  });

  it('catches require() calls', () => {
    expect(importSpecifiersFromSource("require('x')")).toEqual(['x']);
  });

  it('catches import-equals declarations of require()', () => {
    expect(importSpecifiersFromSource("import x = require('x')")).toEqual(['x']);
  });

  it('catches quoted import names', () => {
    expect(importSpecifiersFromSource("import { 'a-b' as c } from 'x'")).toEqual(['x']);
  });

  it('keeps catching static imports and re-exports, including type imports and side-effect imports', () => {
    const code = [
      "import { a } from 'x';",
      "import type { B } from 'y';",
      "export { c } from 'z';",
      "export type { D } from 'e';",
      "export * from 'w';",
      "import 'side-effect';",
    ].join('\n');
    expect(importSpecifiersFromSource(code)).toEqual(['x', 'y', 'z', 'e', 'w', 'side-effect']);
  });

  it('keeps catching dynamic imports and type-position import types', () => {
    const code = ["const d = import('dynamic');", "type T = import('type-position').Foo;"].join('\n');
    expect(importSpecifiersFromSource(code)).toEqual(['dynamic', 'type-position']);
  });

  it('catches imports nested anywhere in the file', () => {
    const code = [
      'export function load(): void {',
      "  const lazy = import('nested');",
      "  type Inner = import('nested-inner').Foo;",
      '}',
    ].join('\n');
    expect(importSpecifiersFromSource(code)).toEqual(['nested', 'nested-inner']);
  });

  it('ignores import-like text in comments', () => {
    const code = [
      "// import { a } from 'comment';",
      "/* import('block-comment'); */",
      'const safe = 1;',
    ].join('\n');
    expect(importSpecifiersFromSource(code)).toEqual([]);
  });

  it('ignores import-like text in strings', () => {
    const code = ['const s = "import(\'string\');";', "const t = `import('template')`;"].join('\n');
    expect(importSpecifiersFromSource(code)).toEqual([]);
  });

  it('skips specifiers that are not statically known', () => {
    const code = ['const name = "mod";', 'import(`./${name}.js`);', 'import(name);'].join('\n');
    expect(importSpecifiersFromSource(code)).toEqual([]);
  });
});

describe('import specifiers from a file', () => {
  it('reads the specifiers of a file', () => {
    const file = join(TEMP_DIR, 'sample.ts');
    writeFileSync(file, "import x = require('@forbidden/sdk');\nconst lazy = import('lazy',);\n");
    expect(importSpecifiers(file)).toEqual(['@forbidden/sdk', 'lazy']);
  });
});

describe('package specifiers', () => {
  it('matches the exact package name and its deep imports, not packages that only share the prefix', () => {
    expect(isPackageSpecifier('graphql', 'graphql')).toBe(true);
    expect(isPackageSpecifier('graphql/language/index.js', 'graphql')).toBe(true);
    expect(isPackageSpecifier('graphql-yoga', 'graphql')).toBe(false);
    expect(isPackageSpecifier('graphql-tag', 'graphql')).toBe(false);
  });
});

describe('source files', () => {
  it('collects the TypeScript files of a directory recursively, skipping spec files', () => {
    const dir = join(TEMP_DIR, 'tree');
    mkdirSync(join(dir, 'nested'), { recursive: true });
    writeFileSync(join(dir, 'a.ts'), '');
    writeFileSync(join(dir, 'a.spec.ts'), '');
    writeFileSync(join(dir, 'nested', 'b.ts'), '');
    writeFileSync(join(dir, 'notes.txt'), '');
    expect(sourceFiles(dir).sort()).toEqual([join(dir, 'a.ts'), join(dir, 'nested', 'b.ts')].sort());
  });
});
