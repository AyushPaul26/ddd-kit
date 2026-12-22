import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import * as ts from 'typescript';

/**
 * Statically known import specifiers of a TypeScript source text, read with the TypeScript
 * parser instead of a regex so no import form slips through: static imports and `export ... from`
 * (including `import type`, side-effect imports and quoted import names), dynamic `import()`
 * (with trailing commas, import attributes and comments), type-position `import('x').T`,
 * `import x = require('x')` and plain `require('x')` calls, nested anywhere in the file.
 *
 * Only statically known specifiers can be reported: string literals and template literals
 * without substitutions. Templates with substitutions (`` import(`./${name}.js`) ``) and other
 * computed specifiers are skipped.
 */
export function importSpecifiersFromSource(code: string): string[] {
  const sourceFile = ts.createSourceFile('source.ts', code, ts.ScriptTarget.Latest, true);
  const specifiers: string[] = [];

  const visit = (node: ts.Node): void => {
    const specifier = staticSpecifierOf(node);
    if (specifier !== undefined) specifiers.push(specifier);
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);

  return specifiers;
}

function staticSpecifierOf(node: ts.Node): string | undefined {
  if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
    return staticText(node.moduleSpecifier);
  }
  if (ts.isImportEqualsDeclaration(node) && ts.isExternalModuleReference(node.moduleReference)) {
    return staticText(node.moduleReference.expression);
  }
  if (ts.isCallExpression(node)) {
    if (node.expression.kind === ts.SyntaxKind.ImportKeyword) return staticText(node.arguments[0]);
    if (ts.isIdentifier(node.expression) && node.expression.text === 'require') return staticText(node.arguments[0]);
    return undefined;
  }
  if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
    return staticText(node.argument.literal);
  }
  return undefined;
}

function staticText(node: ts.Node | undefined): string | undefined {
  if (node === undefined) return undefined;
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  return undefined;
}

export function importSpecifiers(file: string): string[] {
  return importSpecifiersFromSource(readFileSync(file, 'utf8'));
}

/** True for the package itself and its deep imports, not for packages that only share the prefix. */
export function isPackageSpecifier(specifier: string, packageName: string): boolean {
  return specifier === packageName || specifier.startsWith(`${packageName}/`);
}

export function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return path.endsWith('.ts') && !path.endsWith('.spec.ts') ? [path] : [];
  });
}
