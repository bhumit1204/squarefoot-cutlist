import { randomUUID } from 'node:crypto';
import {
  can, companyProblems, financialYear, formatNumber, gstinProblem, hideRates, indianDate, jobProblem, netPaid, nextNumber, optimize, orderProblems,
  orderToCut, priceJob, type DocumentCustomer, type DocumentKind, type DocumentSummary, type Order, type PricingMode,
  type SavedDocument, type User,
} from '@squarefoot/core';
import type { Db, Row } from './db';
import { Problem } from './problem';
import { listPayments, paidFor } from './payments';
import { findCustomer, readJob, readSettings } from './store';

const toSummary = (row: Row): DocumentSummary => ({
  id: row.id as string, kind: row.kind as DocumentKind, number: row.number as string, revision: row.revision as number,
  demo: row.demo as boolean, date: row.date as string, jobId: row.jobId as string, jobNumber: row.jobNumber as string,
  customerName: row.customerName as string, customerPhone: row.customerPhone as string, total: Number(row.total),
  createdBy: row.createdBy as string, createdAt: row.createdAt as string,
  ...(row.cancelledAt !== null && { cancelled: { at: row.cancelledAt as string, by: row.cancelledBy as string, reason: row.cancelReason as string } }),
});

/** Without `data`, which is large. */
const SUMMARY = `id, kind, number, revision, demo, date, "jobId", "jobNumber", "customerName", "customerPhone", total, "createdBy", "createdAt",
  "cancelledAt", "cancelledBy", "cancelReason"`;

const canSee = (user: User, kind: DocumentKind) => (kind === 'bill' ? can(user, 'bills', 'cancelBills', 'payments') : can(user, 'quotations'));

export const listDocuments = async (db: Db, user: User): Promise<DocumentSummary[]> => {
  const [rows, payments] = await Promise.all([
    db.query(`SELECT ${SUMMARY} FROM squarefoot.documents ORDER BY seq DESC`), canSee(user, 'bill') ? listPayments(db) : [],
  ]);
  const paid = new Map<string, number>();
  for (const payment of payments) paid.set(payment.jobId, (paid.get(payment.jobId) ?? 0) + netPaid([payment]));
  return rows.map(toSummary).filter((d) => canSee(user, d.kind))
    .map((d) => (d.kind === 'bill' && !d.cancelled && !d.demo ? { ...d, paid: paid.get(d.jobId) ?? 0 } : d));
}

export async function readDocument(db: Db, user: User, id: string): Promise<SavedDocument> {
  const [row] = await db.query('SELECT * FROM squarefoot.documents WHERE id = $1', [id]);
  if (!row) throw new Problem(404, 'This document doesn’t exist');
  if (!canSee(user, row.kind as DocumentKind)) throw new Problem(403, 'You don’t have the right to open this');
  const summary = toSummary(row);
  return {
    ...summary,
    ...(summary.kind === 'bill' && !summary.cancelled && !summary.demo && { paid: await paidFor(db, summary.jobId) }),
    ...(JSON.parse(row.data as string) as Pick<SavedDocument, 'pricing' | 'order' | 'customer' | 'amounts' | 'advance'>),
    ...(user.role === 'owner' && { cost: Number(row.cost) }),
  };
}

/**
 * Makes a quotation or bill from a saved job. Everything on it is worked out here, so that it
 * doesn't depend on what a browser sends.
 */
export async function issueDocument(
  db: Db, user: User, input: { jobId: string; version: number; kind: DocumentKind; pricing: PricingMode }, time: Date,
): Promise<SavedDocument> {
  if (!['quotation', 'bill'].includes(input.kind) || !['cost', 'sqft'].includes(input.pricing)) throw new Problem(400, 'Choose quotation or bill');
  if (!can(user, input.kind === 'bill' ? 'bills' : 'quotations')) throw new Problem(403, 'You don’t have the right to make this');
  return db.transaction((tx) => issueIn(tx, user, input, time));
}

async function issueIn(
  db: Db, user: User, { jobId, version, kind, pricing }: Parameters<typeof issueDocument>[2], time: Date,
): Promise<SavedDocument> {
  const job = await readJob(db, jobId);
  if (!job) throw new Problem(404, 'Save the job first');
  if (job.version !== version) throw new Problem(409, `${job.updatedBy} changed this job on another computer`, 'changed');

  // The company's details are always today's.
  const { company, units } = (await readSettings(db)).settings;
  const saved: Order = { ...job.order, settingsSnapshot: { ...job.order.settingsSnapshot, company, units } };
  const customer = await findCustomer(db, saved.customerId);
  if (!customer) throw new Problem(400, 'Choose a customer first');
  if (kind === 'bill') {
    if (!customer.stateCode) throw new Problem(400, 'Enter the customer’s state first');
    if (customer.gstin && gstinProblem(customer.gstin, customer.stateCode)) throw new Problem(400, 'Check the customer’s GSTIN');
    const missing = companyProblems(company);
    if (missing.length > 0) throw new Problem(400, `My company isn’t complete. ${missing.join('. ')}`);
  }
  const problems = orderProblems(saved);
  if (problems.length > 0) throw new Problem(400, problems[0]!);

  const order = orderToCut(saved);
  const layout = optimize(order.panels, order.settingsSnapshot);
  const problem = jobProblem(order, layout, pricing);
  if (problem) throw new Problem(400, problem);
  const { cost, amounts } = priceJob(order, layout, customer, pricing);

  const { name, phone, address, stateCode, gstin } = customer;
  const shownCustomer: DocumentCustomer = { name, phone, address, stateCode, ...(gstin && { gstin }) };
  const advance = kind === 'bill' ? await paidFor(db, jobId) : 0;
  const data = JSON.stringify({
    pricing, amounts, ...(advance > 0 && { advance }), customer: shownCustomer,
    order: { number: order.number, products: order.products, settingsSnapshot: hideRates(order.settingsSnapshot, '') },
  });

  const [earlier] = await db.query(
    'SELECT * FROM squarefoot.documents WHERE "jobId" = $1 AND kind = $2 AND "cancelledAt" IS NULL AND NOT demo ORDER BY seq DESC LIMIT 1', [jobId, kind],
  );
  if (kind === 'bill' && earlier) {
    throw new Problem(400, `This job already has bill ${earlier.number}. Cancel it first to make a new one.`, 'hasBill');
  }
  const date = indianDate(time);
  // A changed quotation is a new revision of the same number.
  const same = kind === 'quotation' ? earlier : undefined;
  if (same?.data === data) return readDocument(db, user, same.id as string);

  const year = same ? (same.year as string) : financialYear(date);
  const [used] = await db.query<{ last: number }>(
    'SELECT coalesce(max(sequence), 0) AS last FROM squarefoot.documents WHERE kind = $1 AND NOT demo AND year = $2', [kind, year],
  );
  const sequence = same ? (same.sequence as number) : nextNumber(used!.last, year, kind === 'bill' ? company.billStart : { year: '', number: 1 });
  const prefix = kind === 'bill' ? company.billPrefix : company.quotationPrefix;
  const number = same ? (same.number as string) : formatNumber(prefix, year, sequence);
  const id = randomUUID();
  await db.query(
    `INSERT INTO squarefoot.documents (id, kind, number, revision, demo, year, sequence, date, "jobId", "jobNumber", "customerName",
       "customerPhone", total, cost, data, "createdBy", "createdAt")
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)`,
    [
      id, kind, number, same ? (same.revision as number) + 1 : 1, false, year, sequence, date, jobId, order.number, name, phone,
      amounts!.total, cost.cost, data, user.name, time.toISOString(),
    ],
  );
  return readDocument(db, user, id);
}

export async function cancelBill(db: Db, user: User, id: string, reason: unknown, time: Date): Promise<SavedDocument> {
  if (typeof reason !== 'string' || !reason.trim() || reason.length > 300) throw new Problem(400, 'Say why the bill is cancelled');
  return db.transaction(async (tx) => {
    const document = await readDocument(tx, user, id);
    if (document.kind !== 'bill') throw new Problem(400, 'Only a bill can be cancelled');
    if (document.cancelled) throw new Problem(400, 'This bill is already cancelled');
    await tx.query(
      'UPDATE squarefoot.documents SET "cancelledAt" = $1, "cancelledBy" = $2, "cancelReason" = $3, "storedAt" = NULL WHERE id = $4',
      [time.toISOString(), user.name, reason.trim(), id],
    );
    return readDocument(tx, user, id);
  });
}
