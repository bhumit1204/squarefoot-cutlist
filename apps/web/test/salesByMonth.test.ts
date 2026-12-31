import type { DocumentSummary } from '@squarefoot/core';
import { expect, test } from 'vitest';
import { salesByMonth } from '../src/pages/home/salesByMonth';

const bill = (date: string, total: number, more: Partial<DocumentSummary> = {}) =>
  ({ kind: 'bill', date, total, demo: false, ...more }) as DocumentSummary;

test('adds up the bills of each month, across the new year', () => {
  const months = salesByMonth([
    bill('2027-01-02', 500), bill('2027-01-31', 700), bill('2026-12-31', 300), bill('2026-07-31', 900),
    bill('2027-01-05', 1, { cancelled: { at: '', by: '', reason: '' } }), bill('2027-01-05', 2, { demo: true }), bill('2027-01-05', 4, { kind: 'quotation' }),
  ], '2027-01-15');
  expect(months.map((m) => m.month)).toEqual(['2026-08', '2026-09', '2026-10', '2026-11', '2026-12', '2027-01']);
  expect(months.at(-1)).toEqual({ month: '2027-01', total: 1200, bills: 2 });
  expect(months.at(-2)).toEqual({ month: '2026-12', total: 300, bills: 1 });
  expect(months[0]).toEqual({ month: '2026-08', total: 0, bills: 0 });
});
