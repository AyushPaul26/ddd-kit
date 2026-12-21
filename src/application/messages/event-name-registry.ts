/** A class that declares its stable event name, like the `static readonly EVENT_NAME` convention of `DomainEvent` subclasses. */
export interface IEventClassWithName {
  readonly EVENT_NAME: string;
}

/** The constructor of a class carrying `EVENT_NAME` on its static side: what the registry maps names to. */
export type EventClassWithNameConstructor = (abstract new (...args: never[]) => unknown) & IEventClassWithName;

/**
 * Maps each event `EVENT_NAME` to its class, the registry `IMessageSerializer` implementations use to
 * reconstruct an event from the wire format ([ADR-0016](../../../docs/decisions/0016-integration-events-travel-through-an-outbox-and-an-inbox.md)).
 * Pure logic, no I/O. The set of names stays open: every bounded context registers its own events.
 */
export class EventNameRegistry {
  private readonly byName = new Map<string, EventClassWithNameConstructor>();

  /**
   * Registers the class under its `static readonly EVENT_NAME`. Throws a `TypeError` when the class
   * carries no non-empty `EVENT_NAME`, and an `Error` when the name is already registered with a
   * different class: a duplicate name is a programming error, not a runtime condition. Registering
   * the same class again under its own name is a no-op.
   */
  register(eventClass: EventClassWithNameConstructor): void {
    const name = eventClass.EVENT_NAME;
    if (typeof name !== 'string' || name.trim() === '') {
      throw new TypeError('EventNameRegistry.register: the event class must declare a non-empty static EVENT_NAME');
    }
    const existing = this.byName.get(name);
    if (existing !== undefined && existing !== eventClass) {
      throw new Error(`EventNameRegistry: EVENT_NAME "${name}" is already registered with a different class`);
    }
    this.byName.set(name, eventClass);
  }

  /** The class registered under `name`, or `undefined` when no class carries that name. */
  resolve(name: string): EventClassWithNameConstructor | undefined {
    return this.byName.get(name);
  }
}