import type { Criteria } from '../../domain/querying/criteria/criteria.js';
import type { PaginatedResult } from '../../domain/querying/paginated-result.js';
import type { IReadRepository } from '../../domain/repositories/read.repository.js';
import { applyCriteria, type FieldReader } from '../querying/apply-criteria.js';
import { storageKey } from './storage-key.js';

export interface IInMemoryReadRepositoryOptions<TId, TView> {
  /** The id of a view. Value-object ids are compared by their primitives. */
  idOf(view: TView): TId;
  /** How `findByCriteria` reads a field. Defaults to dotted paths such as `author.name`. */
  readField?: FieldReader<TView>;
}

/**
 * Read repository for tests and prototypes: one process, nothing survives a restart.
 * Projections fill it with `put` and `remove`; `findByCriteria` uses `applyCriteria`.
 */
export class InMemoryReadRepository<TId, TView> implements IReadRepository<TId, TView> {
  private readonly views = new Map<string, TView>();

  constructor(private readonly options: IInMemoryReadRepositoryOptions<TId, TView>) {}

  /** Adds the view, or replaces the one with the same id. */
  put(view: TView): void {
    this.views.set(storageKey(this.options.idOf(view)), view);
  }

  remove(id: TId): void {
    this.views.delete(storageKey(id));
  }

  async findById(id: TId): Promise<TView | null> {
    return this.views.get(storageKey(id)) ?? null;
  }

  async findByCriteria(criteria: Criteria): Promise<PaginatedResult<TView>> {
    return applyCriteria([...this.views.values()], criteria, this.options.readField);
  }
}
