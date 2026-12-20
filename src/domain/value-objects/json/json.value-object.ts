import { ValueObject } from '../value-object.js';
import { InvalidJsonException } from './invalid-json.exception.js';

export interface IJsonValueObjectOptions {
  allowEmpty?: boolean;
  maxDepth?: number;
  requiredKeys?: string[];
  allowedKeys?: string[];
  schema?: Record<string, unknown>;
}

/**
 * JSON object: parses strings, validates the shape against options, and exposes manipulation utilities.
 * Empty objects are allowed by default; pass `allowEmpty: false` to reject them. Ported from nestjs-kit.
 */
export class JsonValueObject extends ValueObject<Record<string, unknown>, IJsonValueObjectOptions> {
  constructor(value?: Record<string, unknown> | string, options: IJsonValueObjectOptions = {}) {
    super(JsonValueObject.processValue(value), options);
  }

  get value(): Record<string, unknown> {
    return this._value;
  }

  toString(pretty = false): string {
    return pretty ? JSON.stringify(this._value, null, 2) : JSON.stringify(this._value);
  }

  isEmpty(): boolean {
    return Object.keys(this._value).length === 0;
  }

  isNotEmpty(): boolean {
    return Object.keys(this._value).length > 0;
  }

  size(): number {
    return Object.keys(this._value).length;
  }

  hasKey(key: string): boolean {
    return key in this._value;
  }

  get(key: string): unknown {
    return this._value[key];
  }

  getOrDefault(key: string, defaultValue: unknown): unknown {
    return this._value[key] ?? defaultValue;
  }

  keys(): string[] {
    return Object.keys(this._value);
  }

  values(): unknown[] {
    return Object.values(this._value);
  }

  entries(): [string, unknown][] {
    return Object.entries(this._value);
  }

  merge(other: JsonValueObject, deep = false): JsonValueObject {
    if (deep) return new JsonValueObject(JsonValueObject.deepMerge(this._value, other.value), this.options);
    return new JsonValueObject({ ...this._value, ...other.value }, this.options);
  }

  pick(keys: string[]): JsonValueObject {
    const picked: Record<string, unknown> = {};
    keys.forEach((key) => {
      if (key in this._value) picked[key] = this._value[key];
    });
    return new JsonValueObject(picked, this.options);
  }

  omit(keys: string[]): JsonValueObject {
    const omitted: Record<string, unknown> = { ...this._value };
    keys.forEach((key) => {
      delete omitted[key];
    });
    return new JsonValueObject(omitted, this.options);
  }

  transform(transformer: (key: string, value: unknown) => [string, unknown]): JsonValueObject {
    const transformed: Record<string, unknown> = {};
    Object.entries(this._value).forEach(([key, value]) => {
      const [newKey, newValue] = transformer(key, value);
      transformed[newKey] = newValue;
    });
    return new JsonValueObject(transformed, this.options);
  }

  filter(predicate: (key: string, value: unknown) => boolean): JsonValueObject {
    const filtered: Record<string, unknown> = {};
    Object.entries(this._value).forEach(([key, value]) => {
      if (predicate(key, value)) filtered[key] = value;
    });
    return new JsonValueObject(filtered, this.options);
  }

  validateSchema(schema: Record<string, unknown>): boolean {
    return JsonValueObject.validateAgainstSchema(this._value, schema);
  }

  getNested(path: string): unknown {
    return path.split('.').reduce<unknown>((obj, key) => (obj as Record<string, unknown> | undefined)?.[key], this._value);
  }

  setNested(path: string, value: unknown): JsonValueObject {
    const keys = path.split('.');
    const lastKey = keys.pop() as string;
    const root: Record<string, unknown> = { ...this._value };
    let target = root;
    for (const key of keys) {
      // Copy each level along the path so the original value is never mutated.
      const next = target[key];
      target[key] =
        next !== null && typeof next === 'object' && !Array.isArray(next)
          ? { ...(next as Record<string, unknown>) }
          : {};
      target = target[key] as Record<string, unknown>;
    }
    target[lastKey] = value;
    return new JsonValueObject(root, this.options);
  }

  clone(deep = false): JsonValueObject {
    if (deep) return new JsonValueObject(JSON.parse(JSON.stringify(this._value)) as Record<string, unknown>, this.options);
    return new JsonValueObject({ ...this._value }, this.options);
  }

  /**
   * Compact JSON string, so the inherited `equals()` reproduces nestjs-kit's JSON.stringify-based equality.
   */
  toPrimitives(): string {
    return JSON.stringify(this._value);
  }

  private static processValue(value: Record<string, unknown> | string | undefined): Record<string, unknown> {
    if (value === undefined || value === null) return {};

    if (typeof value === 'string') {
      let parsed: unknown;
      try {
        parsed = JSON.parse(value);
      } catch {
        throw new InvalidJsonException('Invalid JSON string format');
      }
      // Upstream threw this inside its own try block, so the catch swallowed it; both messages must survive.
      if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
        throw new InvalidJsonException('JSON must be an object, not an array or primitive');
      }
      return parsed as Record<string, unknown>;
    }

    if (typeof value !== 'object' || Array.isArray(value)) {
      throw new InvalidJsonException('Value must be an object, not an array or primitive');
    }

    return value;
  }

  protected validate(): void {
    this.checkEmpty();
    this.checkDepth();
    this.checkRequiredKeys();
    this.checkAllowedKeys();
    this.checkSchema();
  }

  private checkEmpty(): void {
    if (this.options.allowEmpty === false && this.isEmpty()) {
      throw new InvalidJsonException('JSON cannot be empty');
    }
  }

  private checkDepth(): void {
    const { maxDepth } = this.options;
    if (maxDepth !== undefined) {
      const depth = this.getDepth(this._value);
      if (depth > maxDepth) {
        throw new InvalidJsonException(`JSON depth (${depth}) exceeds maximum allowed depth (${maxDepth})`);
      }
    }
  }

  private checkRequiredKeys(): void {
    const { requiredKeys } = this.options;
    if (requiredKeys) {
      const missingKeys = requiredKeys.filter((key) => !(key in this._value));
      if (missingKeys.length > 0) {
        throw new InvalidJsonException(`Missing required keys: ${missingKeys.join(', ')}`);
      }
    }
  }

  private checkAllowedKeys(): void {
    const { allowedKeys } = this.options;
    if (allowedKeys) {
      const invalidKeys = Object.keys(this._value).filter((key) => !allowedKeys.includes(key));
      if (invalidKeys.length > 0) {
        throw new InvalidJsonException(
          `Invalid keys: ${invalidKeys.join(', ')}. Allowed keys: ${allowedKeys.join(', ')}`,
        );
      }
    }
  }

  private checkSchema(): void {
    const { schema } = this.options;
    if (schema && !JsonValueObject.validateAgainstSchema(this._value, schema)) {
      throw new InvalidJsonException('JSON does not match required schema');
    }
  }

  private getDepth(obj: unknown, currentDepth = 0): number {
    if (typeof obj !== 'object' || obj === null) return currentDepth;

    let maxDepth = currentDepth;
    Object.values(obj).forEach((value) => {
      maxDepth = Math.max(maxDepth, this.getDepth(value, currentDepth + 1));
    });
    return maxDepth;
  }

  private static deepMerge(target: Record<string, unknown>, source: Record<string, unknown>): Record<string, unknown> {
    const result: Record<string, unknown> = { ...target };

    Object.keys(source).forEach((key) => {
      const value = source[key];
      if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
        const base = result[key];
        result[key] = JsonValueObject.deepMerge(
          base !== null && typeof base === 'object' && !Array.isArray(base) ? (base as Record<string, unknown>) : {},
          value as Record<string, unknown>,
        );
      } else {
        result[key] = value;
      }
    });

    return result;
  }

  /** Simple schema check: every schema key must exist, and its type must match ('array' via Array.isArray). */
  private static validateAgainstSchema(obj: unknown, schema: unknown): boolean {
    if (typeof schema !== 'object' || schema === null) return false;

    const record = obj as Record<string, unknown>;
    for (const [key, expectedType] of Object.entries(schema)) {
      if (!(key in record)) return false;
      if (expectedType === 'array') {
        if (!Array.isArray(record[key])) return false;
      } else if (typeof record[key] !== expectedType) {
        return false;
      }
    }

    return true;
  }
}