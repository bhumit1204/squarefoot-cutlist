import type { DocumentSummary, Paise } from '@squarefoot/core';

export interface MonthOfSales {
  /** Such as '2026-12' */
  month: string;
  total: Paise;
  bills: number;
}

/** Bills of the last months, with GST. This month comes last, and months without a bill are there too. */
export function salesByMonth(documents: DocumentSummary[], today: string, months = 6): MonthOfSales[] {
  const [year, month] = today.split('-').map(Number) as [number, number];
  const valid = documents.filter((d) => d.kind === 'bill' && !d.demo && !d.cancelled);
  return Array.from({ length: months }, (_, i) => {
    const id = new Date(Date.UTC(year, month - months + i, 1)).toISOString().slice(0, 7);
    const own = valid.filter((d) => d.date.startsWith(id));
    return { month: id, total: own.reduce((sum, d) => sum + d.total, 0), bills: own.length };
  });
}
