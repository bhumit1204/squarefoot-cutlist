import { randomUUID } from 'node:crypto';
import {
  financialYear, formatNumber, goLiveProblems, gstinProblem, hideRates, indianDate, jobProblem, nextNumber, optimize, orderProblems,
  orderToCut, priceJob, type DocumentCustomer, type DocumentKind, type DocumentSummary, type Order, type PricingMode,
  type SavedDocument, type User,
} from '@squarefoot/core';
import { inTransaction, type Db } from './db';
import { Problem } from './problem';
import { listCustomers, readJob, readSettings } from './store';

type Row = Record<string, string | number | null>;

const toSummary = (row: Row): DocumentSummary => ({
  id: row.id as string, kind: row.kind as DocumentKind, number: row.number as string, revision: row.revision as number,
  demo: row.demo === 1, date: row.date as string, jobId: row.jobId as string, jobNumber: row.jobNumber as string,
  customerName: row.customerName as string, customerPhone: row.customerPhone as string, total: row.total as number,
  createdBy: row.createdBy as string, createdAt: row.createdAt as string,
  ...(row.cancelledAt && { cancelled: { at: row.cancelledAt as string, by: row.cancelledBy as string, reason: row.cancelReason as string } }),
});

export const listDocuments = (db: Db): DocumentSummary[] =>
  (db.prepare('SELECT * FROM documents ORDER BY createdAt DESC, rowid DESC').all() as Row[]).map(toSummary);

export function readDocument(db: Db, user: User, id: string): SavedDocument {
  const row = db.prepare('SELECT * FROM documents WHERE id = ?').get(id) as Row | undefined;
  if (!row) throw new Problem(404, 'This document doesn’t exist');
  return {
    ...toSummary(row),
    ...(JSON.parse(row.data as string) as Pick<SavedDocument, 'pricing' | 'order' | 'customer' | 'amounts'>),
    ...(user.role === 'owner' && { cost: row.cost as number }),
  };
}

/**
 * Makes a quotation or bill from a saved job. Everything on it is worked out here, so that it
 * doesn't depend on what a browser sends.
 */
export function issueDocument(
  db: Db, user: User, input: { jobId: string; version: number; kind: DocumentKind; pricing: PricingMode }, time: Date,
): SavedDocument {
  const { jobId, version, kind, pricing } = input;
  if (!['quotation', 'bill'].includes(kind) || !['cost', 'sqft'].includes(pricing)) throw new Problem(400, 'Choose quotation or bill');
  const job = readJob(db, jobId);
  if (!job) throw new Problem(404, 'Save the job first');
  if (job.version !== version) throw new Problem(409, `${job.updatedBy} changed this job on another computer`, 'changed');

  // The company's details are always today's.
  const { company, units } = readSettings(db).settings;
  const saved: Order = { ...job.order, settingsSnapshot: { ...job.order.settingsSnapshot, company, units } };
  const customer = listCustomers(db).find((c) => c.id === saved.customerId);
  if (!customer) throw new Problem(400, 'Choose a customer first');
  if (kind === 'bill') {
    if (!customer.stateCode) throw new Problem(400, 'Enter the customer’s state first');
    if (customer.gstin && gstinProblem(customer.gstin, customer.stateCode)) throw new Problem(400, 'Check the customer’s GSTIN');
    const missing = company.demo ? [] : goLiveProblems(company);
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
  const data = JSON.stringify({
    pricing, amounts, customer: shownCustomer,
    order: { number: order.number, products: order.products, settingsSnapshot: hideRates(order.settingsSnapshot, '') },
  });

  return inTransaction(db, () => {
    const earlier = db.prepare('SELECT * FROM documents WHERE jobId = ? AND kind = ? AND cancelledAt IS NULL ORDER BY rowid DESC LIMIT 1')
      .get(jobId, kind) as Row | undefined;
    if (kind === 'bill' && earlier && (earlier.demo === 1) === company.demo) {
      throw new Problem(400, `This job already has bill ${earlier.number}. Cancel it first to make a new one.`, 'hasBill');
    }
    const date = indianDate(time);
    const demo = company.demo ? 1 : 0;
    // A changed quotation is a new revision of the same number.
    const same = kind === 'quotation' && earlier?.demo === demo ? earlier : undefined;
    if (same?.data === data) return readDocument(db, user, same.id as string);

    const year = same ? (same.year as string) : financialYear(date);
    const { last } = db.prepare('SELECT coalesce(max(sequence), 0) AS last FROM documents WHERE kind = ? AND demo = ? AND year = ?')
      .get(kind, demo, year) as { last: number };
    const isRealBill = kind === 'bill' && !company.demo;
    const sequence = same ? (same.sequence as number) : nextNumber(last, year, isRealBill ? company.billStart : { year: '', number: 1 });
    const prefix = (company.demo ? 'DEMO-' : '') + (kind === 'bill' ? company.billPrefix : company.quotationPrefix);
    const number = same ? (same.number as string) : formatNumber(prefix, year, sequence);
    const id = randomUUID();
    db.prepare(`
      INSERT INTO documents (id, kind, number, revision, demo, year, sequence, date, jobId, jobNumber, customerName, customerPhone,
        total, cost, data, createdBy, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, kind, number, same ? (same.revision as number) + 1 : 1, demo, year, sequence, date, jobId, order.number, name, phone,
      amounts!.total, cost.cost, data, user.name, time.toISOString(),
    );
    return readDocument(db, user, id);
  });
}

export function cancelBill(db: Db, user: User, id: string, reason: unknown, time: Date): SavedDocument {
  if (typeof reason !== 'string' || !reason.trim() || reason.length > 300) throw new Problem(400, 'Say why the bill is cancelled');
  const document = readDocument(db, user, id);
  if (document.kind !== 'bill') throw new Problem(400, 'Only a bill can be cancelled');
  if (document.cancelled) throw new Problem(400, 'This bill is already cancelled');
  db.prepare('UPDATE documents SET cancelledAt = ?, cancelledBy = ?, cancelReason = ? WHERE id = ? AND cancelledAt IS NULL')
    .run(time.toISOString(), user.name, reason.trim(), id);
  return readDocument(db, user, id);
}
