import { expect, test } from 'vitest';
import { gstCsv, makeReport, type BilledRow, type Payment, type StockMove } from '../src';

const bill = (number: string, date: string, taxable: number, changes: Partial<BilledRow> = {}): BilledRow => ({
  id: number, number, date, jobNumber: 'J', customer: { name: 'A', phone: '', address: '', stateCode: '27' }, hsn: '9403', gstRate: 1800, cost: 600,
  amounts: { taxable, gst: { kind: 'sameState', cgst: taxable * 0.09, sgst: taxable * 0.09, igst: 0, total: taxable * 0.18 }, roundOff: -10, total: taxable * 1.18 - 10 }, ...changes,
});
const payment = (date: string, amount: number, changes: Partial<Payment> = {}) => ({ date, amount, kind: 'received', method: 'cash', ...changes }) as Payment;
const move = (kind: StockMove['kind'], sheets: number, createdAt: string) => ({ kind, sheets, createdAt, name: 'Ply' }) as StockMove;

const report = makeReport('2026-12-01', '2026-12-31', {
  bills: [
    bill('1', '2026-12-01', 1000), bill('2', '2026-12-31', 2000), bill('3', '2026-12-10', 5000, { cancelledOn: '2027-01-02' }), bill('4', '2027-01-01', 9000),
  ],
  payments: [
    payment('2026-12-05', 700), payment('2026-12-06', 200, { kind: 'returned' }), payment('2026-12-07', 50, { method: 'upi' }),
    payment('2026-11-30', 9), payment('2026-12-08', 9, { cancelled: { at: '', by: '', reason: '' } }),
  ],
  // 19:00 UTC on 30 November is already December in India.
  moves: [move('cut', -5, '2026-11-30T19:00:00Z'), move('notCut', 2, '2026-12-03T10:00:00Z'), move('bought', 50, '2026-12-03T10:00:00Z'), move('cut', -9, '2026-12-31T19:00:00Z')],
  jobs: [{ jobId: '', jobNumber: '', customerName: '', customerPhone: '', paid: 0, balance: 300 }, { jobId: '', jobNumber: '', customerName: '', customerPhone: '', paid: 0, balance: -50 }],
});

test('a report counts valid bills, money and sheets of its period only', () => {
  expect(report.bills.map((b) => b.number)).toEqual(['1', '2', '3']);
  expect(report.sales).toMatchObject({ count: 2, taxable: 3000, cgst: 270, sgst: 270, igst: 0, total: 3520, cost: 1200, profit: 1800 });
  expect(report.received).toEqual({ total: 550, byMethod: [{ method: 'cash', amount: 500 }, { method: 'upi', amount: 50 }] });
  expect(report.sheets).toEqual([{ name: 'Ply', sheets: 3 }]);
  expect(report.due).toBe(300);
});

test('the GST list opens safely in Excel', () => {
  const bills = [bill('1', '2026-12-01', 1000, { customer: { name: '=HYPERLINK("x")', phone: '', address: '', stateCode: '27' } }), bill('2', '2026-12-02', 1000, { cancelledOn: '2026-12-03' })];
  const [, first, second] = gstCsv({ ...report, bills }, (code) => `Maharashtra (${code})`).split('\r\n');
  expect(first).toBe(`1,2026-12-01,"'=HYPERLINK(""x"")",,Maharashtra (27),9403,18.00,10.00,0.90,0.90,0.00,-0.10,11.70,Valid`);
  expect(second).toBe('2,2026-12-02,A,,Maharashtra (27),9403,18.00,0.00,0.00,0.00,0.00,0.00,0.00,Cancelled on 2026-12-03');
});
