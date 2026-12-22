import type { SortDirection } from './sort-direction.constants.js';

export interface ISort {
  readonly field: string;
  readonly direction: SortDirection;
}
