import {
  financialYear, formatNumber, indianDate, netPaid, PAYMENT_METHODS, type Company, type Paise, type Payment, type PaymentInput,
  type PaymentMethod, type SavedPayment, type User,
} from '@squarefoot/core';
import type { Db, Row } from './db';
import { Problem } from './problem';
import { checkId, findCustomer, readJob, readSettings } from './store';

const toPayment = (row: Row): Payment => ({
  id: row.id as string, kind: row.kind as Payment['kind'], number: row.number as string, date: row.date as string,
  jobId: row.jobId as string, jobNumber: row.jobNumber as string, billNumber: row.billNumber as string | null,
  customerName: row.customerName as string, customerPhone: row.customerPhone as string, amount: Number(row.amount),
  method: row.method as PaymentMethod, note: row.note as string, createdBy: row.createdBy as string, createdAt: row.createdAt as string,
  ...(row.cancelledAt !== null && { cancelled: { at: row.cancelledAt as string, by: row.cancelledBy as string, reason: row.cancelReason as string } }),
});

/** Newest first. */
export const listPayments = async (db: Db): Promise<Payment[]> =>
  (await db.query('SELECT * FROM squarefoot.payments ORDER BY seq DESC')).map(toPayment);

export async function readPayment(db: Db, id: string): Promise<SavedPayment> {
  const [row] = await db.query('SELECT * FROM squarefoot.payments WHERE id = $1', [id]);
  if (!row) throw new Problem(404, 'This payment doesn’t exist');
  return { ...toPayment(row), company: JSON.parse(row.company as string) as Company };
}

/** What the customer has paid for a job so far. */
export const paidFor = async (db: Db, jobId: string): Promise<Paise> =>
  netPaid((await db.query('SELECT * FROM squarefoot.payments WHERE "jobId" = $1', [jobId])).map(toPayment));

const rupees = (paise: Paise) => `₹${(paise / 100).toLocaleString('en-IN')}`;
const PREFIX = { received: 'REC', returned: 'RET' };

export async function addPayment(db: Db, user: User, input: PaymentInput, time: Date): Promise<SavedPayment> {
  const { kind, amount, method, date } = input;
  const today = indianDate(time);
  if (kind !== 'received' && kind !== 'returned') throw new Problem(400, 'Choose received or returned');
  if (!Number.isSafeInteger(amount) || amount <= 0) throw new Problem(400, 'Enter the amount');
  if (!PAYMENT_METHODS.includes(method)) throw new Problem(400, 'Choose how it was paid');
  if (typeof date !== 'string' || !/^20\d\d-\d\d-\d\d$/.test(date) || Number.isNaN(Date.parse(date))) throw new Problem(400, 'Enter the date');
  if (date > today) throw new Problem(400, 'The date can’t be in the future');
  if (typeof input.note !== 'string' || input.note.length > 200) throw new Problem(400, 'The note is too long');
  const id = checkId(input.id);

  return db.transaction(async (tx) => {
    // The same one again, after a bad connection or a double click.
    const [sent] = await tx.query('SELECT 1 FROM squarefoot.payments WHERE id = $1', [id]);
    if (sent) return readPayment(tx, id);

    const job = await readJob(tx, checkId(input.jobId));
    if (!job) throw new Problem(404, 'This job doesn’t exist');
    const customer = await findCustomer(tx, job.order.customerId);
    if (!customer) throw new Problem(400, 'This job has no customer yet');
    const [bill] = await tx.query(
      `SELECT number, total FROM squarefoot.documents WHERE "jobId" = $1 AND kind = 'bill' AND "cancelledAt" IS NULL AND NOT demo`, [input.jobId],
    );
    const paid = await paidFor(tx, input.jobId);
    // These catch an extra zero.
    if (kind === 'returned' && amount > paid) throw new Problem(400, `Only ${rupees(paid)} was received for this job`);
    if (kind === 'received' && bill && amount > Number(bill.total) - paid) {
      const balance = Number(bill.total) - paid;
      throw new Problem(400, balance > 0 ? `Only ${rupees(balance)} is still to be paid on bill ${bill.number}` : `Bill ${bill.number} is already paid`);
    }

    const year = financialYear(today);
    const [used] = await tx.query<{ last: number }>(
      'SELECT coalesce(max(sequence), 0) AS last FROM squarefoot.payments WHERE kind = $1 AND year = $2', [kind, year],
    );
    const sequence = used!.last + 1;
    const { company } = (await readSettings(tx)).settings;
    await tx.query(
      `INSERT INTO squarefoot.payments (id, kind, number, year, sequence, date, "jobId", "jobNumber", "billNumber", "customerName",
         "customerPhone", amount, method, note, company, "createdBy", "createdAt")
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)`,
      [
        id, kind, formatNumber(PREFIX[kind], year, sequence), year, sequence, date, input.jobId, job.order.number,
        (bill?.number as string | undefined) ?? null, customer.name, customer.phone, amount, method, input.note.trim(),
        JSON.stringify(company), user.name, time.toISOString(),
      ],
    );
    return readPayment(tx, id);
  });
}

export async function cancelPayment(db: Db, user: User, id: string, reason: unknown, time: Date): Promise<SavedPayment> {
  if (typeof reason !== 'string' || !reason.trim() || reason.length > 300) throw new Problem(400, 'Say why it is cancelled');
  return db.transaction(async (tx) => {
    const payment = await readPayment(tx, id);
    if (payment.cancelled) throw new Problem(400, 'This payment is already cancelled');
    if (payment.kind === 'received' && (await paidFor(tx, payment.jobId)) < payment.amount) {
      throw new Problem(400, 'Part of this money was returned. Cancel that entry first');
    }
    await tx.query(
      'UPDATE squarefoot.payments SET "cancelledAt" = $1, "cancelledBy" = $2, "cancelReason" = $3 WHERE id = $4',
      [time.toISOString(), user.name, reason.trim(), id],
    );
    return readPayment(tx, id);
  });
}
