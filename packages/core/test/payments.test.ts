import { expect, test } from 'vitest';
import { daysBetween, moneyByJob, netPaid, paymentStatus, type DocumentSummary, type Payment } from '../src';

const payment = (jobId: string, amount: number, changes: Partial<Payment> = {}): Payment => ({
  id: '', jobId, kind: 'received', amount, method: 'upi', date: '2026-12-01', note: '', number: '', jobNumber: jobId, billNumber: null,
  customerName: '', customerPhone: '', createdBy: '', createdAt: '', ...changes,
});
const bill = (jobId: string, date: string, total: number, changes: Partial<DocumentSummary> = {}): DocumentSummary => ({
  id: '', kind: 'bill', number: '', revision: 1, demo: false, date, jobId, jobNumber: jobId, customerName: '', customerPhone: '', total,
  createdBy: '', createdAt: '', ...changes,
});
const cancelled = { at: '', by: '', reason: '' };

test('returned and cancelled money doesn’t count as paid', () => {
  expect(netPaid([payment('a', 500), payment('a', 200, { kind: 'returned' }), payment('a', 900, { cancelled })])).toBe(300);
  expect([paymentStatus(100, 0), paymentStatus(100, 99), paymentStatus(100, 100)]).toEqual(['due', 'part', 'paid']);
  expect(daysBetween('2026-12-24', '2027-03-01')).toBe(67);
});

test('an advance counts for the job’s valid bill, and the oldest bill comes first', () => {
  const documents = [bill('new', '2026-12-20', 1000), bill('old', '2026-11-01', 500), bill('old', '2026-10-01', 9, { cancelled }), bill('trial', '2026-10-01', 9, { demo: true })];
  const money = moneyByJob(documents, [payment('old', 200), payment('advance', 700), payment('new', 1200)]);
  expect(money.map((m) => [m.jobId, m.paid, m.balance])).toEqual([['old', 200, 300], ['new', 1200, -200], ['advance', 700, 0]]);
});
