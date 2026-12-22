export const FILTER_OPERATOR = ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'in', 'contains'] as const;

export type FilterOperator = (typeof FILTER_OPERATOR)[number];
