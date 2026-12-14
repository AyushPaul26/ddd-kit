import { ValueObject } from '../value-object.js';
import { InvalidIpException } from './invalid-ip.exception.js';

/** IP address (IPv4 or IPv6): trimmed before validation, with nestjs-kit's rules. */
export class IpValueObject extends ValueObject<string> {
  private static readonly IPV4_PATTERN = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
  // Simplified IPv6 patterns, verbatim from the reference: full validation would be more complex.
  private static readonly IPV6_PATTERN = /^([0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}$/;
  private static readonly IPV6_COMPRESSED_PATTERN =
    /^([0-9a-fA-F]{1,4}:)*::([0-9a-fA-F]{1,4}:)*[0-9a-fA-F]{1,4}$/;

  constructor(value: string) {
    // Nullish input coerces to '' so validation fails with the empty error instead of a TypeError.
    super((value ?? '').trim());
  }

  get value(): string {
    return this._value;
  }

  protected validate(): void {
    if (!this._value) throw new InvalidIpException('IP address cannot be empty');
    if (!IpValueObject.isValidIPv4(this._value) && !IpValueObject.isValidIPv6(this._value))
      throw new InvalidIpException('Invalid IP address format');
  }

  private static isValidIPv4(ip: string): boolean {
    const match = ip.match(IpValueObject.IPV4_PATTERN);
    if (!match) return false;

    return match.slice(1).every((octet) => parseInt(octet, 10) <= 255);
  }

  private static isValidIPv6(ip: string): boolean {
    return IpValueObject.IPV6_PATTERN.test(ip) || IpValueObject.IPV6_COMPRESSED_PATTERN.test(ip);
  }

  toPrimitives(): string {
    return this._value;
  }
}