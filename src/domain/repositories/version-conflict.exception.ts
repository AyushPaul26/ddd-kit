import { DomainException } from '../value-objects/domain.exception.js';

/**
 * Part of the `IWriteRepository` contract: the aggregate being saved was loaded at a version that is
 * no longer the stored one, so another save got there first. The caller reloads and retries, or gives up.
 *
 * The exception is also thrown by the event store port (`IEventStore.append` in
 * `src/domain/events/event-store.ts`) when the `expectedVersion` given does not match the stored version.
 */
export class VersionConflictException extends DomainException<typeof VersionConflictException.CODE> {
  static readonly CODE = 'VERSION_CONFLICT';

  readonly expectedVersion: number;
  readonly actualVersion: number;

  constructor(aggregateId: string, expectedVersion: number, actualVersion: number) {
    super(
      VersionConflictException.CODE,
      `Version conflict on ${aggregateId}: stored version is ${expectedVersion}, the aggregate has ${actualVersion}`,
    );
    this.expectedVersion = expectedVersion;
    this.actualVersion = actualVersion;
  }
}
