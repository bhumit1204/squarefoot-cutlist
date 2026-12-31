import { useState } from 'react';
import { Avatar } from '../components/Avatar';
import { Button, LinkButton } from '../components/Button';
import { Card } from '../components/Card';
import { DataTable, type Column } from '../components/DataTable';
import { EmptyState } from '../components/EmptyState';
import { Notice } from '../components/Notice';
import { PageHeader } from '../components/PageHeader';
import { SearchField } from '../components/SearchField';
import { rupees } from '../format';
import { goTo, pageLink, usePagePart } from '../routes';
import { useJob } from '../state/JobContext';
import { useSession } from '../state/SessionContext';
import { useMoney } from '../state/usePayments';
import { stateName } from '../states';
import './CustomersPage.css';
import { CustomerDialog } from './customers/CustomerDialog';
import { CustomerView } from './customers/CustomerView';

const SHOWN = 50;

/** Everyone the business has worked for, or one of them. */
export function CustomersPage() {
  const id = usePagePart();
  const { customers } = useJob();
  if (!id) return <List />;
  const customer = customers.find((c) => c.id === id);
  if (customer) return <CustomerView key={id} customer={customer} />;
  return (
    <>
      <PageHeader title="Customers" actions={<LinkButton variant="secondary" href={pageLink('customers')}>All customers</LinkButton>} />
      <Notice tone="warning">This customer isn’t in the list any more.</Notice>
    </>
  );
}

function List() {
  const { customers, jobs } = useJob();
  const { can, isOwner } = useSession();
  const { money, error } = useMoney(can('payments'));
  const [search, setSearch] = useState('');
  const [showAll, setShowAll] = useState(false);
  const [adding, setAdding] = useState(false);

  const customerOf = new Map(jobs.map((j) => [j.id, j.customerId]));
  const jobCount = new Map<string, number>();
  for (const { customerId } of jobs) if (customerId) jobCount.set(customerId, (jobCount.get(customerId) ?? 0) + 1);
  const dues = new Map<string, number>();
  for (const { jobId, balance } of money?.jobs ?? []) {
    const id = customerOf.get(jobId);
    if (id && balance > 0) dues.set(id, (dues.get(id) ?? 0) + balance);
  }

  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  // Phone numbers are found however they are spaced.
  const digits = /^[\d\s+-]+$/.test(search) ? search.replace(/\D/g, '') : '';
  const matches = customers.filter((c) => {
    const text = `${c.name} ${c.phone} ${c.address} ${c.gstin ?? ''} ${c.stateCode && stateName(c.stateCode)}`.toLowerCase();
    return words.every((word) => text.includes(word)) || (digits.length > 2 && c.phone.replace(/\D/g, '').includes(digits));
  }).sort((a, b) => a.name.localeCompare(b.name));
  const shown = showAll ? matches : matches.slice(0, SHOWN);
  const seesDues = can('payments');
  const columns: Column[] = [
    { label: 'Name', size: 'wide' }, { label: 'Phone' }, { label: 'Address', size: 'wide' }, { label: 'Jobs', numeric: true },
    ...(seesDues ? [{ label: 'Still due (₹)', numeric: true }] : []),
  ];

  return (
    <>
      <PageHeader
        title="Customers" description="Everyone you make things for, with their jobs and bills."
        actions={<>
          {isOwner && <LinkButton variant="secondary" href={pageLink('import')}>Import from Excel</LinkButton>}
          {can('jobs') && <Button variant="primary" onClick={() => setAdding(true)}>New customer</Button>}
        </>}
      />
      {error && <Notice tone="error">{error}.</Notice>}
      {customers.length === 0 ? <EmptyState title="No customers yet">Add one here, or type a name in a new job.</EmptyState> : (
        <Card>
          <div className="customers__find no-print">
            <SearchField hint="Name, phone, address or GSTIN" value={search} onChange={setSearch} />
          </div>
          <DataTable caption="Customers" columns={columns} lined>
            {shown.map((c) => (
              <tr key={c.id}>
                <td><a className="customers__name" href={pageLink('customers', c.id)}><Avatar name={c.name} />{c.name}</a></td>
                <td className="customers__phone">{c.phone || '–'}</td>
                <td>{[c.address.split('\n').filter(Boolean).join(', '), c.stateCode && stateName(c.stateCode)].filter(Boolean).join(', ') || '–'}</td>
                <td className="data-table__cell--numeric">{jobCount.get(c.id) ?? 0}</td>
                {seesDues && <td className="data-table__cell--numeric">{dues.has(c.id) ? rupees(dues.get(c.id)!).replace('₹', '') : '–'}</td>}
              </tr>
            ))}
          </DataTable>
          {matches.length === 0 && <p role="status">Nothing found.</p>}
          <p className="customers__count">{matches.length} {matches.length === 1 ? 'customer' : 'customers'}</p>
          {matches.length > shown.length && <Button onClick={() => setShowAll(true)}>Show all {matches.length}</Button>}
        </Card>
      )}
      {adding && <CustomerDialog onClose={() => setAdding(false)} onSaved={(id) => goTo('customers', id)} />}
    </>
  );
}
