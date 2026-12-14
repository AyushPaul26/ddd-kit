import { ValueObject } from '../value-object.js';
import { InvalidUrlException } from './invalid-url.exception.js';

/** URL: non-empty and starting with `http`, with nestjs-kit's rules. */
export class UrlValueObject extends ValueObject<string> {
  constructor(value: string) {
    super(value);
  }

  get value(): string {
    return this._value;
  }

  protected validate(): void {
    if (!this._value) throw new InvalidUrlException('URL cannot be empty');
    if (!this._value.startsWith('http')) throw new InvalidUrlException('URL must start with http');
  }

  toPrimitives(): string {
    return this._value;
  }
}