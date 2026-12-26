import type { Customer } from '@squarefoot/core';
import { useState } from 'react';
import { Badge } from '../../components/Badge';
import { Button, LinkButton } from '../../components/Button';
import { Card } from '../../components/Card';
import { DataTable, type Column } from '../../components/DataTable';
import { DeleteButton } from '../../components/DeleteButton';
import { Notice } from '../../components/Notice';
import { PageHeader } from '../../components/PageHeader';
import { dateAndTime, documentNumber, longDate, rupees, wholeRupees } from '../../format';
import { goTo, JOB_PAGES, pageLink, useCanOpen } from '../../routes';
import { useJob } from '../../state/JobContext';
import { useSession } from '../../state/SessionContext';
import { useAction } from '../../state/useAction';
import { latestOnly } from '../../state/useDocuments';
import { useNewJob } from '../../state/useNewJob';
import { useMoney } from '../../state/usePayments';
import { stateName } from '../../states';
import { PaidBadge } from '../billing/PaymentsOfJob';
import { CustomerDialog } from './CustomerDialog';
import './CustomerView.css';

const JOBS: Column[] = [{ label: 'Job' }, { label: 'Products', numeric: true }, { label: 'Changed', size: 'wide' }, { label: 'Actions', hideLabel: true }];
const DOCUMENTS: Column[] = [{ label: 'Number', size: 'wide' }, { label: 'Date' }, { label: 'Status' }, { label: 'Total (₹)', numeric: true }];

/** One customer, with their jobs, quotations and bills. */
export function CustomerView({ customer }: { customer: Customer }) {
  const { customers, jobs, openJob, update } = useJob();
  const { can } = useSession();
  const canOpen = useCanOpen();
  const newJob = useNewJob();
  const { money, error: moneyError } = useMoney(can('payments'));
  const { busy, error, run } = useAction();
  const [editing, setEditing] = useState(false);

  const jobPage = JOB_PAGES.find((page) => canOpen(page.id));
  const own = jobs.filter((j) => j.customerId === customer.id);
  const ids = new Set(own.map((j) => j.id));
  const documents = latestOnly(money?.documents ?? []).filter((d) => ids.has(d.jobId) && !d.demo);
  const due = (money?.jobs ?? []).filter((j) => ids.has(j.jobId) && j.balance > 0).reduce((sum, j) => sum + j.balance, 0);

  const remove = () => {
    if (!window.confirm(`Delete ${customer.name} from the customer list?`)) return;
    update({ customers: customers.filter((c) => c.id !== customer.id) });
    goTo('customers');
  };
  const details: [string, string][] = [
    ['Phone', customer.phone], ['Address', customer.address], ['State', customer.stateCode && stateName(customer.stateCode)], ['GSTIN', customer.gstin ?? ''],
  ];
  return (
    <>
      <PageHeader
        title={customer.name} description={can('payments') && due > 0 ? `${wholeRupees(due)} still to be paid.` : undefined}
        actions={
          <>
            <LinkButton variant="secondary" href={pageLink('customers')}>All customers</LinkButton>
            {can('jobs') && <DeleteButton name={customer.name} keepReason={own.length > 0 && 'A customer with jobs can’t be deleted'} onClick={remove} />}
            {can('jobs', 'bills') && <Button onClick={() => setEditing(true)}>Edit</Button>}
            {can('jobs') && <Button variant="primary" onClick={() => { newJob(customer.id); goTo('job'); }}>New job</Button>}
          </>
        }
      />
      {(error || moneyError) && <Notice tone="error">{error ?? moneyError}.</Notice>}
      <Card title="Details">
        <dl className="customer-view">
          {details.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value || <span className="customer-view__none">Not entered</span>}</dd>
            </div>
          ))}
        </dl>
      </Card>
      <Card title="Jobs">
        {own.length === 0 ? <p>None yet.</p> : (
          <DataTable caption={`Jobs of ${customer.name}`} columns={JOBS} lined>
            {own.map((job) => (
              <tr key={job.id}>
                <td>{job.number}</td>
                <td className="data-table__cell--numeric">{job.products}</td>
                <td>{dateAndTime(job.updatedAt)} by {job.updatedBy}</td>
                <td className="data-table__cell--numeric">
                  {jobPage && (
                    <Button aria-label={`Open ${job.number}`} disabled={busy} onClick={() => void run(async () => { await openJob(job.id); goTo(jobPage.id); })}>Open</Button>
                  )}
                </td>
              </tr>
            ))}
          </DataTable>
        )}
      </Card>
      {canOpen('billing') && can('quotations', 'bills') && (
        <Card title={can('quotations') && can('bills') ? 'Quotations and bills' : can('bills') ? 'Bills' : 'Quotations'}>
          {!money ? <p role="status">Loading…</p> : documents.length === 0 ? <p>None yet.</p> : (
            <DataTable caption={`Quotations and bills of ${customer.name}`} columns={DOCUMENTS} lined>
              {documents.map((d) => (
                <tr key={d.id}>
                  <td><a className="customer-view__link" href={pageLink('billing', d.id)}>{documentNumber(d)}</a></td>
                  <td>{longDate(d.date, 'short')}</td>
                  <td>
                    {d.cancelled ? <Badge tone="error">Cancelled</Badge> : d.paid !== undefined ? <PaidBadge total={d.total} paid={d.paid} />
                      : <Badge>{d.kind === 'bill' ? 'Bill' : 'Quotation'}</Badge>}
                  </td>
                  <td className="data-table__cell--numeric">{rupees(d.total).replace('₹', '')}</td>
                </tr>
              ))}
            </DataTable>
          )}
        </Card>
      )}
      {editing && <CustomerDialog customer={customer} onClose={() => setEditing(false)} />}
    </>
  );
}
