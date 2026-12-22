export const SORT_DIRECTION = ['asc', 'desc'] as const;

export type SortDirection = (typeof SORT_DIRECTION)[number];
