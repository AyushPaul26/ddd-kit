import type { Command } from '../../application/commands/command.js';
import type { IBusMiddleware } from '../../application/middleware/bus-middleware.js';
import type { IUnitOfWork } from '../../application/persistence/unit-of-work.js';

/**
 * Runs each command inside the unit of work (ADR-0015): `handle` returns `unitOfWork.run(next)`,
 * so the handler runs inside the transaction and every change it registered commits when the
 * command succeeds or is discarded when it throws. Register it at the composition root with
 * `bus.use(new UnitOfWorkCommandBusMiddleware(uow))`; the buses are untouched (ADR-0014) and the
 * middleware never calls `next` twice.
 */
export class UnitOfWorkCommandBusMiddleware implements IBusMiddleware<Command<unknown>, unknown> {
  constructor(private readonly unitOfWork: IUnitOfWork) {}

  handle(_message: Command<unknown>, next: () => Promise<unknown>): Promise<unknown> {
    return this.unitOfWork.run(next);
  }
}