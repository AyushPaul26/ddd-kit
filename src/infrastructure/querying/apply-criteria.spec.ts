import { describe, expect, it } from 'vitest';

import { Criteria } from '../../domain/querying/criteria/criteria.js';
import { applyCriteria } from './apply-criteria.js';

interface IBook {
  title: string;
  pages: number;
  published: Date;
  inPrint: boolean;
  series: string | null;
  author: { name: string };
}

const BOOKS: readonly IBook[] = [
  {
    title: 'Dune',
    pages: 412,
    published: new Date('1965-08-01'),
    inPrint: true,
    series: 'Dune',
    author: { name: 'Herbert' },
  },
  {
    title: 'Emma',
    pages: 474,
    published: new Date('1815-12-23'),
    inPrint: true,
    series: null,
    author: { name: 'Austen' },
  },
  {
    title: 'Ubik',
    pages: 202,
    published: new Date('1969-05-01'),
    inPrint: false,
    series: null,
    author: { name: 'Dick' },
  },
  {
    title: 'Children of Dune',
    pages: 444,
    published: new Date('1976-04-01'),
    inPrint: true,
    series: 'Dune',
    author: { name: 'Herbert' },
  },
];

const titles = (criteria: Criteria): string[] => applyCriteria(BOOKS, criteria).items.map((book) => book.title);

describe('applyCriteria', () => {
  it('returns every item, unsorted and on one page, for an empty criteria', () => {
    const result = applyCriteria(BOOKS, new Criteria());

    expect(result.items).toEqual(BOOKS);
    expect(result.total).toBe(4);
    expect(result.page).toBe(1);
    expect(result.pageSize).toBe(4);
  });

  it.each([
    ['eq', 'title', 'Ubik', ['Ubik']],
    ['neq', 'inPrint', true, ['Ubik']],
    ['gt', 'pages', 444, ['Emma']],
    ['gte', 'pages', 444, ['Emma', 'Children of Dune']],
    ['lt', 'pages', 412, ['Ubik']],
    ['lte', 'pages', 412, ['Dune', 'Ubik']],
    ['in', 'title', ['Emma', 'Ubik', 'Missing'], ['Emma', 'Ubik']],
    ['contains', 'title', 'Dune', ['Dune', 'Children of Dune']],
  ] as const)('filters with %s', (operator, field, value, expected) => {
    expect(titles(new Criteria().addFilter({ field, operator, value }))).toEqual(expected);
  });

  it('compares dates by their time', () => {
    const criteria = new Criteria()
      .addFilter({ field: 'published', operator: 'gte', value: new Date('1965-08-01') })
      .addFilter({ field: 'published', operator: 'lt', value: new Date('1976-04-01') });

    expect(titles(criteria)).toEqual(['Dune', 'Ubik']);
    expect(titles(new Criteria().addFilter({ field: 'published', operator: 'eq', value: new Date('1969-05-01') }))).toEqual(
      ['Ubik'],
    );
  });

  it('matches null only with eq null and excludes it from ordered comparisons', () => {
    expect(titles(new Criteria().addFilter({ field: 'series', operator: 'eq', value: null }))).toEqual(['Emma', 'Ubik']);
    expect(titles(new Criteria().addFilter({ field: 'series', operator: 'gte', value: 'A' }))).toEqual([
      'Dune',
      'Children of Dune',
    ]);
  });

  it('does not match values of a different type', () => {
    expect(titles(new Criteria().addFilter({ field: 'pages', operator: 'eq', value: '412' }))).toEqual([]);
    expect(titles(new Criteria().addFilter({ field: 'pages', operator: 'contains', value: '41' }))).toEqual([]);
  });

  it('reads nested fields with a dotted path', () => {
    expect(titles(new Criteria().addFilter({ field: 'author.name', operator: 'eq', value: 'Herbert' }))).toEqual([
      'Dune',
      'Children of Dune',
    ]);
  });

  it('combines filters with AND', () => {
    const criteria = new Criteria()
      .addFilter({ field: 'series', operator: 'eq', value: 'Dune' })
      .addFilter({ field: 'pages', operator: 'gt', value: 420 });

    expect(titles(criteria)).toEqual(['Children of Dune']);
  });

  it('sorts by several fields in order, with nulls last in both directions', () => {
    const bySeries = new Criteria().addSort({ field: 'series', direction: 'asc' }).addSort({ field: 'pages', direction: 'desc' });
    const bySeriesDesc = new Criteria().addSort({ field: 'series', direction: 'desc' }).addSort({ field: 'title', direction: 'asc' });

    expect(titles(bySeries)).toEqual(['Children of Dune', 'Dune', 'Emma', 'Ubik']);
    expect(titles(bySeriesDesc)).toEqual(['Children of Dune', 'Dune', 'Emma', 'Ubik']);
  });

  it('sorts by date', () => {
    expect(titles(new Criteria().addSort({ field: 'published', direction: 'desc' }))).toEqual([
      'Children of Dune',
      'Ubik',
      'Dune',
      'Emma',
    ]);
  });

  it('paginates after filtering and sorting, and counts every match', () => {
    const criteria = new Criteria()
      .addFilter({ field: 'inPrint', operator: 'eq', value: true })
      .addSort({ field: 'pages', direction: 'asc' })
      .paginate({ page: 2, pageSize: 2 });

    const result = applyCriteria(BOOKS, criteria);

    expect(result.items.map((book) => book.title)).toEqual(['Emma']);
    expect(result.total).toBe(3);
    expect(result.page).toBe(2);
    expect(result.pageSize).toBe(2);
    expect(result.totalPages).toBe(2);
  });

  it('returns an empty page past the last one', () => {
    const result = applyCriteria(BOOKS, new Criteria().paginate({ page: 9, pageSize: 2 }));

    expect(result.items).toEqual([]);
    expect(result.total).toBe(4);
  });

  it('does not reorder or change the input', () => {
    const input = [...BOOKS];

    applyCriteria(input, new Criteria().addSort({ field: 'pages', direction: 'asc' }));

    expect(input).toEqual(BOOKS);
  });

  it('reads fields through a custom reader', () => {
    const criteria = new Criteria().addFilter({ field: 'length', operator: 'lt', value: 300 });
    const readField = (book: IBook, field: string): unknown => (field === 'length' ? book.pages : undefined);

    expect(applyCriteria(BOOKS, criteria, readField).items.map((book) => book.title)).toEqual(['Ubik']);
  });
});
