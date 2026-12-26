import { daysBetween, indianDate, reminderMessage, type JobMoney } from '@squarefoot/core';
import { useState } from 'react';
import { Badge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { DataTable, type Column } from '../../components/DataTable';
import { EmptyState } from '../../components/EmptyState';
import { MessageDialog } from '../../components/MessageDialog';
import { StatCard } from '../../components/StatCard';
import { longDate, rupees, wholeRupees } from '../../format';
import { pageLink } from '../../routes';
import { useSettings } from '../../state/SettingsContext';
import { PaymentDialog, type PayingJob } from './PaymentDialog';

const COLUMNS: Column[] = [
  { label: 'Customer', size: 'wide' },
  { label: 'Bill' },
  { label: 'Since' },
  { label: 'Total (₹)', numeric: true },
  { label: 'Paid (₹)', numeric: true },
  { label: 'Still due (₹)', numeric: true },
  { label: 'Actions', hideLabel: true },
];
const HELD: Column[] = [
  { label: 'Customer', size: 'wide' },
  { label: 'Job' },
  { label: 'What' },
  { label: 'Amount (₹)', numeric: true },
  { label: 'Actions', hideLabel: true },
];
const plain = (paise: number) => rupees(paise).replace('₹', '');
const days = (n: number) => (n === 0 ? 'Today' : n === 1 ? '1 day' : `${n} days`);

/** Who still has to pay, the oldest bill first. */
export function DuesTab({ jobs, onChanged }: { jobs: JobMoney[]; onChanged: () => void }) {
  const { settings } = useSettings();
  const [paying, setPaying] = useState<PayingJob | null>(null);
  const [reminding, setReminding] = useState<JobMoney | null>(null);
  const today = indianDate(new Date());
  const dues = jobs.filter((j) => j.balance > 0);
  // Advances of jobs without a bill, and what was paid too much.
  const held = jobs.filter((j) => j.balance < 0 || (!j.bill && j.paid > 0));
  const pay = (job: JobMoney) => setPaying({ jobId: job.jobId, jobNumber: job.jobNumber, customerName: job.customerName, billTotal: job.bill?.total });
  const customer = (job: JobMoney) => <td>{job.customerName}{job.customerPhone && <><br />{job.customerPhone}</>}</td>;

  return (
    <div className="stack">
      {dues.length === 0 ? <EmptyState title="Nothing is due">Every bill is paid.</EmptyState> : (
        <>
          <div className="card-grid">
            <StatCard
              label="Still to come in" icon="total" tone="amber" value={wholeRupees(dues.reduce((sum, j) => sum + j.balance, 0))}
              note={`From ${dues.length} ${dues.length === 1 ? 'bill' : 'bills'}`}
            />
            <StatCard label="Oldest" icon="price" tone="blue" value={days(daysBetween(dues[0]!.bill!.date, today))} note={dues[0]!.customerName} />
          </div>
          <Card title="Still to be paid">
            <DataTable caption="Bills still to be paid" columns={COLUMNS} lined>
              {dues.map((job) => (
                <tr key={job.jobId}>
                  {customer(job)}
                  <td><a className="billing__number" href={pageLink('billing', job.bill!.id)}>{job.bill!.number}</a></td>
                  <td className="billing__date">{days(daysBetween(job.bill!.date, today))}<br />{longDate(job.bill!.date, 'short')}</td>
                  <td className="data-table__cell--numeric">{plain(job.bill!.total)}</td>
                  <td className="data-table__cell--numeric">{plain(job.paid)}</td>
                  <td className="data-table__cell--numeric"><strong>{plain(job.balance)}</strong></td>
                  <td className="data-table__cell--numeric">
                    <div className="row row--end">
                      <Button aria-label={`Remind ${job.customerName} of ${job.bill!.number}`} onClick={() => setReminding(job)}>Remind</Button>
                      <Button aria-label={`Record payment for ${job.bill!.number}`} onClick={() => pay(job)}>Record payment</Button>
                    </div>
                  </td>
                </tr>
              ))}
            </DataTable>
          </Card>
        </>
      )}
      {held.length > 0 && (
        <Card title="Customers’ money with you" description="Advances for jobs without a bill, and what was paid too much.">
          <DataTable caption="Customers’ money" columns={HELD} lined>
            {held.map((job) => (
              <tr key={job.jobId}>
                {customer(job)}
                <td>{job.jobNumber}</td>
                <td>{job.bill ? <Badge tone="warning">To give back</Badge> : <Badge>Advance</Badge>}</td>
                <td className="data-table__cell--numeric">{plain(job.bill ? -job.balance : job.paid)}</td>
                <td className="data-table__cell--numeric">
                  <Button aria-label={`Record payment for job ${job.jobNumber}`} onClick={() => pay(job)}>Record</Button>
                </td>
              </tr>
            ))}
          </DataTable>
        </Card>
      )}
      {reminding && (
        <MessageDialog
          title={`Remind ${reminding.customerName}`} phone={reminding.customerPhone} onClose={() => setReminding(null)}
          text={reminderMessage(reminding.customerName, reminding.bill!.number, reminding.balance, settings.company)}
        />
      )}
      {paying && <PaymentDialog job={paying} onClose={() => setPaying(null)} onSaved={onChanged} />}
    </div>
  );
}
