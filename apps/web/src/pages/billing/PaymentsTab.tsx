import type { JobMoney, JobSummary, Payment } from '@squarefoot/core';
import { useState } from 'react';
import { Badge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { DataTable, type Column } from '../../components/DataTable';
import { EmptyState } from '../../components/EmptyState';
import { TextField } from '../../components/TextField';
import { longDate, rupees } from '../../format';
import { goTo, pageLink } from '../../routes';
import { OpenJobDialog } from '../job/OpenJobDialog';
import { METHOD_NAMES, PaymentDialog, type PayingJob } from './PaymentDialog';

const COLUMNS: Column[] = [
  { label: 'Receipt' },
  { label: 'Date' },
  { label: 'Customer', size: 'wide' },
  { label: 'For' },
  { label: 'How', size: 'wide' },
  { label: 'Recorded by' },
  { label: 'Amount (₹)', numeric: true },
];
const SHOWN = 50;

/** Every payment, newest first, and the way to record one for any job. */
export function PaymentsTab({ payments, jobs }: { payments: Payment[]; jobs: JobMoney[] }) {
  const [choosing, setChoosing] = useState(false);
  const [paying, setPaying] = useState<PayingJob | null>(null);
  const [search, setSearch] = useState('');
  const [showAll, setShowAll] = useState(false);
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = payments.filter((p) => {
    const text = `${p.number} ${p.customerName} ${p.customerPhone} ${p.jobNumber} ${p.billNumber ?? 'advance'} ${METHOD_NAMES[p.method]} ${p.note}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });
  const shown = showAll ? matches : matches.slice(0, SHOWN);

  const record = <Button variant="primary" onClick={() => setChoosing(true)}>Record payment</Button>;
  const choose = (job: JobSummary) => {
    setChoosing(false);
    setPaying({ jobId: job.id, jobNumber: job.number, customerName: job.customerName, billTotal: jobs.find((j) => j.jobId === job.id)?.bill?.total });
  };
  return (
    <>
      <Card title="Payments" description="Received from customers, with or without a bill." aside={record}>
        {payments.length === 0 ? <EmptyState title="No payments yet">Record the first one here, or from a bill.</EmptyState> : (
          <>
            <div className="billing__tools no-print">
              <TextField label="Find" hint="Number, customer, phone, job or note" value={search} onChange={setSearch} />
            </div>
            <DataTable caption="Payments" columns={COLUMNS} lined>
              {shown.map((p) => (
                <tr key={p.id} className={p.cancelled ? 'billing__cancelled' : undefined}>
                  <td><a className="billing__number" href={pageLink('billing', `receipt-${p.id}`)}>{p.number}</a></td>
                  <td className="billing__date">{longDate(p.date, 'short')}</td>
                  <td>{p.customerName}</td>
                  <td>{p.billNumber ?? `Advance, ${p.jobNumber}`}</td>
                  <td>{METHOD_NAMES[p.method]}{p.note && `, ${p.note}`}{' '}{p.cancelled ? <Badge tone="error">Cancelled</Badge> : p.kind === 'returned' && <Badge>Given back</Badge>}</td>
                  <td>{p.createdBy}</td>
                  <td className="data-table__cell--numeric billing__total">{rupees(p.kind === 'returned' ? -p.amount : p.amount).replace('₹', '')}</td>
                </tr>
              ))}
            </DataTable>
            {matches.length === 0 && <p>Nothing found.</p>}
            {matches.length > shown.length && (
              <button type="button" className="billing__more no-print" onClick={() => setShowAll(true)}>Show all {matches.length}</button>
            )}
          </>
        )}
      </Card>
      {choosing && <OpenJobDialog title="Which job is it for?" onPick={choose} onClose={() => setChoosing(false)} />}
      {paying && <PaymentDialog job={paying} onClose={() => setPaying(null)} onSaved={(payment) => goTo('billing', `receipt-${payment.id}`)} />}
    </>
  );
}
