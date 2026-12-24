import { indianDate } from './documents';
import type { JobMoney } from './payments';
import type { DocumentCustomer, Payment, PaymentMethod, StockMove } from './records';
import type { Paise, QuotationAmounts } from './types';

/** A bill as the report needs it. */
export interface BilledRow {
  id: string;
  number: string;
  date: string;
  jobNumber: string;
  customer: DocumentCustomer;
  hsn: string;
  /** In hundredths of a percent. */
  gstRate: number;
  amounts: Pick<QuotationAmounts, 'taxable' | 'gst' | 'roundOff' | 'total'>;
  /** What the job cost to make. */
  cost: Paise;
  /** The date by the clock in India. */
  cancelledOn?: string;
}

export interface Report {
  from: string;
  to: string;
  /** Every bill dated in the period, cancelled ones too. The oldest first. */
  bills: BilledRow[];
  /** Of the valid bills. */
  sales: { count: number; taxable: Paise; cgst: Paise; sgst: Paise; igst: Paise; roundOff: Paise; total: Paise; cost: Paise; profit: Paise };
  /** By when the money changed hands, less what was given back. */
  received: { total: Paise; byMethod: { method: PaymentMethod; amount: Paise }[] };
  /** Whole sheets cut for jobs marked as cut in the period. */
  sheets: { name: string; sheets: number }[];
  /** What is still to be paid today, for bills of any date. */
  due: Paise;
}

export function makeReport(
  from: string, to: string, all: { bills: BilledRow[]; payments: Payment[]; moves: StockMove[]; jobs: JobMoney[] },
): Report {
  const isIn = (date: string) => date >= from && date <= to;
  const bills = all.bills.filter((b) => isIn(b.date));
  const valid = bills.filter((b) => !b.cancelledOn);
  const sum = (of: (b: BilledRow) => Paise) => valid.reduce((total, b) => total + of(b), 0);
  const [taxable, cost] = [sum((b) => b.amounts.taxable), sum((b) => b.cost)];

  const methods = new Map<PaymentMethod, Paise>();
  for (const p of all.payments) {
    if (p.cancelled || !isIn(p.date)) continue;
    methods.set(p.method, (methods.get(p.method) ?? 0) + (p.kind === 'received' ? p.amount : -p.amount));
  }
  const sheets = new Map<string, number>();
  for (const move of all.moves) {
    if ((move.kind !== 'cut' && move.kind !== 'notCut') || !isIn(indianDate(new Date(move.createdAt)))) continue;
    sheets.set(move.name, (sheets.get(move.name) ?? 0) - move.sheets);
  }
  return {
    from, to, bills,
    sales: {
      count: valid.length, taxable, cgst: sum((b) => b.amounts.gst.cgst), sgst: sum((b) => b.amounts.gst.sgst), igst: sum((b) => b.amounts.gst.igst),
      roundOff: sum((b) => b.amounts.roundOff), total: sum((b) => b.amounts.total), cost, profit: taxable - cost,
    },
    received: { total: [...methods.values()].reduce((a, b) => a + b, 0), byMethod: [...methods].map(([method, amount]) => ({ method, amount })) },
    sheets: [...sheets].filter(([, n]) => n !== 0).map(([name, n]) => ({ name, sheets: n })),
    due: all.jobs.reduce((total, j) => total + Math.max(j.balance, 0), 0),
  };
}

/** One value of a CSV file. A text that a spreadsheet would run as a formula gets a quote in front. */
const cell = (value: string | number): string => {
  const text = typeof value === 'string' && /^[=+\-@\t\r]/.test(value) ? `'${value}` : String(value);
  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};
const money = (paise: Paise) => (paise / 100).toFixed(2);

/** The bills for the accountant, to open in Excel. Cancelled ones are listed with their amounts at 0. */
export function gstCsv(report: Report, stateName: (code: string) => string): string {
  const header = [
    'Bill number', 'Date', 'Customer', 'Customer GSTIN', 'Place of supply', 'HSN', 'GST %', 'Taxable value', 'CGST', 'SGST', 'IGST', 'Round off', 'Total', 'Status',
  ];
  const rows = report.bills.map((b) => {
    const { taxable, gst, roundOff, total } = b.amounts;
    const amounts = [taxable, gst.cgst, gst.sgst, gst.igst, roundOff, total].map((n) => money(b.cancelledOn ? 0 : n));
    return [
      b.number, b.date, b.customer.name, b.customer.gstin ?? '', stateName(b.customer.stateCode), b.hsn, money(b.gstRate), ...amounts,
      b.cancelledOn ? `Cancelled on ${b.cancelledOn}` : 'Valid',
    ];
  });
  // Numbers below 0, such as a round-off, aren't formulas. The mark at the start tells Excel that it is UTF-8.
  const numeric = (i: number) => i >= 6 && i <= 12;
  return '\uFEFF' + [header, ...rows].map((row) => row.map((v, i) => (row !== header && numeric(i) ? v : cell(v))).join(',')).join('\r\n') + '\r\n';
}
