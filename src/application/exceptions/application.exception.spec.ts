import { describe, expect, expectTypeOf, it } from 'vitest';

import { ApplicationException } from './application.exception.js';

class OrderNotFoundException extends ApplicationException<typeof OrderNotFoundException.CODE> {
  static readonly CODE = 'ORDER_NOT_FOUND';

  constructor(orderId: string, cause?: unknown) {
    super(OrderNotFoundException.CODE, `Order not found: ${orderId}`, cause === undefined ? {} : { cause });
  }
}

describe('ApplicationException', () => {
  it('carries its code typed as the literal of its class', () => {
    const error = new OrderNotFoundException('42');

    expect(error.code).toBe('ORDER_NOT_FOUND');
    expect(error.code).toBe(OrderNotFoundException.CODE);
    expectTypeOf(error.code).toEqualTypeOf<'ORDER_NOT_FOUND'>();
  });

  it('keeps the message, the subclass name and the Error prototype chain', () => {
    const error = new OrderNotFoundException('42');

    expect(error.message).toBe('Order not found: 42');
    expect(error.name).toBe('OrderNotFoundException');
    expect(error).toBeInstanceOf(ApplicationException);
    expect(error).toBeInstanceOf(Error);
  });

  it('keeps the cause when one is given', () => {
    const cause = new Error('connection lost');

    expect(new OrderNotFoundException('42', cause).cause).toBe(cause);
  });

  it('has no cause when none is given', () => {
    expect('cause' in new OrderNotFoundException('42')).toBe(false);
  });
});
