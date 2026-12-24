import type { DocumentSummary, Payment } from './records';
import type { Paise } from './types';

/** What was received, less what was given back. */
export const netPaid = (payments: Pick<Payment, 'kind' | 'amount' | 'cancelled'>[]): Paise =>
  payments.reduce((sum, p) => sum + (p.cancelled ? 0 : p.kind === 'received' ? p.amount : -p.amount), 0);

export type PaymentStatus = 'paid' | 'part' | 'due';
export const paymentStatus = (total: Paise, paid: Paise): PaymentStatus => (paid >= total ? 'paid' : paid > 0 ? 'part' : 'due');

/** From one date to another, both as '2026-12-23'. */
export const daysBetween = (from: string, to: string): number => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

export interface JobMoney {
  jobId: string;
  jobNumber: string;
  customerName: string;
  customerPhone: string;
  /** The valid bill, if there is one. */
  bill?: DocumentSummary;
  paid: Paise;
  /** What the customer still owes. Less than 0 if money must go back. 0 without a bill. */
  balance: Paise;
}

/** How every job with a bill or a payment stands. The oldest bill first, and then those without one. */
export function moneyByJob(documents: DocumentSummary[], payments: Payment[]): JobMoney[] {
  const jobs = new Map<string, JobMoney>();
  for (const bill of documents) {
    if (bill.kind !== 'bill' || bill.cancelled || bill.demo) continue;
    const { jobId, jobNumber, customerName, customerPhone } = bill;
    jobs.set(jobId, { jobId, jobNumber, customerName, customerPhone, bill, paid: 0, balance: bill.total });
  }
  for (const payment of payments) {
    const { jobId, jobNumber, customerName, customerPhone } = payment;
    const job = jobs.get(jobId) ?? { jobId, jobNumber, customerName, customerPhone, paid: 0, balance: 0 };
    job.paid += netPaid([payment]);
    if (job.bill) job.balance = job.bill.total - job.paid;
    jobs.set(jobId, job);
  }
  return [...jobs.values()].sort((a, b) => (a.bill?.date ?? '9').localeCompare(b.bill?.date ?? '9'));
}
