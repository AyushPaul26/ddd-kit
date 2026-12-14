/** A page as it arrives from the backend: a `PaginatedResult` serialized to JSON. */
export interface IPageData<T> {
  readonly items: readonly T[];
  readonly total: number;
  /** 1-based. */
  readonly page: number;
  readonly pageSize: number;
}

/** A page as the UI shows it, with what pagination controls need. */
export interface IPageViewModel<T> extends IPageData<T> {
  readonly totalPages: number;
  readonly hasPrevious: boolean;
  readonly hasNext: boolean;
}

export function toPageViewModel<T>({ items, total, page, pageSize }: IPageData<T>): IPageViewModel<T> {
  const totalPages = pageSize === 0 ? 0 : Math.ceil(total / pageSize);
  return Object.freeze({
    items,
    total,
    page,
    pageSize,
    totalPages,
    hasPrevious: page > 1 && totalPages > 0,
    hasNext: page < totalPages,
  });
}
