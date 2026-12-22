import { ValueObject } from '../value-object.js';
import { InvalidIpException } from './invalid-ip.exception.js';

/** IP address (IPv4, or IPv6 in any of its RFC 4291 text forms): trimmed before validation. */
export class IpValueObject extends ValueObject<string> {
  // No leading zeros: some parsers read '010' as octal, so the same text would name two addresses.
  private static readonly IPV4_PATTERN = /^(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(?:\.(?!$)|$)){4}$/;
  private static readonly IPV6_GROUP_PATTERN = /^[0-9a-fA-F]{1,4}$/;
  private static readonly IPV6_GROUPS = 8;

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
    return IpValueObject.IPV4_PATTERN.test(ip);
  }

  private static isValidIPv6(ip: string): boolean {
    // A trailing IPv4 address (::ffff:192.168.1.1) takes the place of the last two groups.
    const tailStart = ip.lastIndexOf(':') + 1;
    const address = IpValueObject.isValidIPv4(ip.slice(tailStart)) ? `${ip.slice(0, tailStart)}0:0` : ip;

    const parts = address.split('::');
    const groups = parts.flatMap((part) => (part === '' ? [] : part.split(':')));
    if (!groups.every((group) => IpValueObject.IPV6_GROUP_PATTERN.test(group))) return false;

    // '::' appears at most once and stands for at least one group.
    if (parts.length === 1) return groups.length === IpValueObject.IPV6_GROUPS;
    return parts.length === 2 && groups.length < IpValueObject.IPV6_GROUPS;
  }

  toPrimitives(): string {
    return this._value;
  }
}