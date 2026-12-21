import { describe, expect, it } from 'vitest';

import { EventNameRegistry } from './event-name-registry.js';

class OrderShipped {
  static readonly EVENT_NAME = 'ORDER_SHIPPED';
}

class PaymentReceived {
  static readonly EVENT_NAME = 'PAYMENT_RECEIVED';
}

class OtherOrderShipped {
  static readonly EVENT_NAME = 'ORDER_SHIPPED';
}

describe('EventNameRegistry', () => {
  it('registers a class under its EVENT_NAME and resolves it back', () => {
    const registry = new EventNameRegistry();

    registry.register(OrderShipped);

    expect(registry.resolve('ORDER_SHIPPED')).toBe(OrderShipped);
  });

  it('resolves unknown names to undefined', () => {
    const registry = new EventNameRegistry();
    registry.register(OrderShipped);

    expect(registry.resolve('PAYMENT_RECEIVED')).toBeUndefined();
  });

  it('keeps every registered name', () => {
    const registry = new EventNameRegistry();

    registry.register(OrderShipped);
    registry.register(PaymentReceived);

    expect(registry.resolve('ORDER_SHIPPED')).toBe(OrderShipped);
    expect(registry.resolve('PAYMENT_RECEIVED')).toBe(PaymentReceived);
  });

  it('throws when the same name is registered with a different class', () => {
    const registry = new EventNameRegistry();
    registry.register(OrderShipped);

    expect(() => registry.register(OtherOrderShipped)).toThrow();
    expect(registry.resolve('ORDER_SHIPPED')).toBe(OrderShipped);
  });

  it('accepts registering the same class again under its own name', () => {
    const registry = new EventNameRegistry();

    registry.register(OrderShipped);
    registry.register(OrderShipped);

    expect(registry.resolve('ORDER_SHIPPED')).toBe(OrderShipped);
  });

  it('throws when the class carries no usable EVENT_NAME', () => {
    const registry = new EventNameRegistry();
    const withoutName = class {
      static readonly EVENT_NAME = '';
    };

    expect(() => registry.register(withoutName)).toThrow(TypeError);
  });
});