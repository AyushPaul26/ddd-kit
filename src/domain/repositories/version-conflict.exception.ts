import { DomainException } from '../value-objects/domain.exception.js';

/**
 * Part of the `IWriteRepository` contract: the aggregate being saved was loaded at a version that is
 * no longer the stored one, so another save got there first. The caller reloads and retries, or gives up.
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
