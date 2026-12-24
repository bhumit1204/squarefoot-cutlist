import { indianDate, makeReport, moneyByJob, type BilledRow, type Report, type SavedDocument, type User } from '@squarefoot/core';
import type { Db } from './db';
import { listDocuments } from './documents';
import { listPayments } from './payments';
import { Problem } from './problem';
import { listMoves } from './stock';

const isDate = (text: string | undefined): text is string => /^\d{4}-\d\d-\d\d$/.test(text ?? '') && !Number.isNaN(Date.parse(text!));

/** @param owner only an owner may see what jobs cost */
export async function readReport(db: Db, owner: User, from: string | undefined, to: string | undefined): Promise<Report> {
  if (!isDate(from) || !isDate(to) || from > to) throw new Problem(400, 'Choose the first and last day');
  const [rows, documents, payments, moves] = await Promise.all([
    db.query(
      `SELECT id, number, date, "jobNumber", cost, data, "cancelledAt" FROM squarefoot.documents
       WHERE kind = 'bill' AND NOT demo AND date >= $1 AND date <= $2 ORDER BY seq`, [from, to],
    ),
    listDocuments(db, owner), listPayments(db), listMoves(db, null),
  ]);
  const bills = rows.map((row): BilledRow => {
    const { customer, amounts, order } = JSON.parse(row.data as string) as SavedDocument;
    return {
      id: row.id as string, number: row.number as string, date: row.date as string, jobNumber: row.jobNumber as string, customer,
      hsn: order.settingsSnapshot.company.hsn, gstRate: order.settingsSnapshot.gst, cost: Number(row.cost),
      amounts: { taxable: amounts.taxable, gst: amounts.gst, roundOff: amounts.roundOff, total: amounts.total },
      ...(row.cancelledAt !== null && { cancelledOn: indianDate(new Date(row.cancelledAt as string)) }),
    };
  });
  return makeReport(from, to, { bills, payments, moves, jobs: moneyByJob(documents, payments) });
}
