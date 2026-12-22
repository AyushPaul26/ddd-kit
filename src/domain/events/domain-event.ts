import { generateUuidV7 } from '../value-objects/uuid/generate-uuid-v7.js';
import { DEFAULT_EVENT_SCHEMA_VERSION } from './default-event-schema-version.constants.js';

/** Envelope fields carried by every domain event. */
export interface IEventMetadata {
  /** UUID v7 that identifies this event. */
  eventId: string;
  schemaVersion: number;
  /** Groups every event produced by one business operation. */
  correlationId: string;
  /** Id of the message that caused this event, or null when it has no cause. */
  causationId: string | null;
  /** Id of the aggregate that produced this event. */
  aggregateId: string;
  /** Name of the aggregate class that produced this event. */
  aggregateType: string;
  /** Version of the aggregate when the event was produced. */
  aggregateVersion: number;
  occurredAt: Date;
}

/** Inputs for `generateEventMetadata`: the caller supplies the time and the aggregate identity. */
export interface IEventMetadataInput {
  occurredAt: Date;
  aggregateId: string;
  aggregateType: string;
  aggregateVersion: number;
  eventId?: string;
  schemaVersion?: number;
  correlationId?: string;
  causationId?: string | null;
}

function randomUuid(): string {
  const runtimeCrypto = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (runtimeCrypto?.randomUUID === undefined) {
    throw new Error('crypto.randomUUID is not available in this runtime');
  }
  return runtimeCrypto.randomUUID();
}

/** Builds a fresh envelope. The time comes from the caller (an `IClock` in the application layer); the domain never reads the clock. */
export function generateEventMetadata(input: IEventMetadataInput): IEventMetadata {
  return {
    eventId: input.eventId ?? generateUuidV7(),
    schemaVersion: input.schemaVersion ?? DEFAULT_EVENT_SCHEMA_VERSION,
    correlationId: input.correlationId ?? randomUuid(),
    causationId: input.causationId ?? null,
    aggregateId: input.aggregateId,
    aggregateType: input.aggregateType,
    aggregateVersion: input.aggregateVersion,
    occurredAt: input.occurredAt,
  };
}

/**
 * Base for every domain event: the envelope plus the event's own payload in subclasses.
 * Each subclass declares its name once as `static readonly EVENT_NAME`, the stable name used to
 * serialize and route the event instead of the class name, which a minifier can change. The set
 * of names stays open: every bounded context adds its own events.
 */
export abstract class DomainEvent implements IEventMetadata {
  readonly eventId: string;
  readonly schemaVersion: number;
  readonly correlationId: string;
  readonly causationId: string | null;
  readonly aggregateId: string;
  readonly aggregateType: string;
  readonly aggregateVersion: number;
  readonly occurredAt: Date;

  protected constructor(metadata: IEventMetadata) {
    this.eventId = metadata.eventId;
    this.schemaVersion = metadata.schemaVersion;
    this.correlationId = metadata.correlationId;
    this.causationId = metadata.causationId;
    this.aggregateId = metadata.aggregateId;
    this.aggregateType = metadata.aggregateType;
    this.aggregateVersion = metadata.aggregateVersion;
    this.occurredAt = metadata.occurredAt;
  }
}