import { ApplicationException } from '../../application/exceptions/application.exception.js';

/** A change was registered with no unit-of-work run in progress: `registerChange` was called outside `IUnitOfWork.run`. A wiring mistake. */
export class UnitOfWorkNotActiveException extends ApplicationException<typeof UnitOfWorkNotActiveException.CODE> {
  static readonly CODE = 'UNIT_OF_WORK_NOT_ACTIVE';

  constructor() {
    super(
      UnitOfWorkNotActiveException.CODE,
      'No unit of work is running: registerChange must be called inside IUnitOfWork.run(work)',
    );
  }
}