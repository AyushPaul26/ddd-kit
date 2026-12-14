import { describe, expect, it } from 'vitest';

import { IpValueObject } from './ip.value-object.js';
import { InvalidIpException } from './invalid-ip.exception.js';

describe('IpValueObject', () => {
  it('accepts a valid IPv4 address', () => {
    const vo = new IpValueObject('192.168.1.1');

    expect(vo.value).toBe('192.168.1.1');
    expect(vo.toPrimitives()).toBe('192.168.1.1');
  });

  it.each([
    ['a full IPv6 address', '2001:0db8:85a3:0000:0000:8a2e:0370:7334'],
    ['a compressed IPv6 address', '::1'],
    ['a compressed IPv6 address with trailing groups', '::1:2:3'],
    ['the highest IPv4 octets', '255.255.255.255'],
    ['the lowest IPv4 address', '0.0.0.0'],
    ['eight full IPv6 groups', '1:2:3:4:5:6:7:8'],
  ])('accepts %s', (_label, value) => {
    expect(new IpValueObject(value).value).toBe(value);
  });

  it.each([
    ['an empty string', ''],
    ['an IPv4 octet above 255', '256.256.256.256'],
    ['an IPv4 address with three octets', '192.168.1'],
    ['an IPv6 address with invalid hex digits', 'gggg::1'],
    ['the all-zeros address, outside the reference compressed pattern', '::'],
    ['an address with a group before ::, outside the reference compressed pattern', 'fe80::1'],
  ])('rejects %s', (_label, value) => {
    expect(() => new IpValueObject(value)).toThrow(InvalidIpException);
  });

  it('rejects nullish values, coerced to an empty string', () => {
    expect(() => new IpValueObject(null as unknown as string)).toThrow(InvalidIpException);
    expect(() => new IpValueObject(undefined as unknown as string)).toThrow(InvalidIpException);
  });

  it('throws an exception with a code', () => {
    expect(() => new IpValueObject('256.256.256.256')).toThrow(
      expect.objectContaining({ code: InvalidIpException.CODE }),
    );
  });

  it('reports the failure reason in the message', () => {
    expect(() => new IpValueObject('')).toThrow('Invalid IP: IP address cannot be empty');
    expect(() => new IpValueObject('256.256.256.256')).toThrow('Invalid IP: Invalid IP address format');
  });

  it('trims the value before validating', () => {
    expect(new IpValueObject('  192.168.1.1  ').value).toBe('192.168.1.1');
  });

  it('is equal to another instance with the same IP', () => {
    const a = new IpValueObject('192.168.1.1');

    expect(a.equals(new IpValueObject('192.168.1.1'))).toBe(true);
    expect(a.equals(new IpValueObject('192.168.1.2'))).toBe(false);
  });
});