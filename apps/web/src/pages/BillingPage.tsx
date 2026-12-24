import type { DocumentKind, DocumentSummary, Right } from '@squarefoot/core';
import { useState } from 'react';
import { Badge } from '../components/Badge';
import { Card } from '../components/Card';
import { DataTable, type Column } from '../components/DataTable';
import { EmptyState } from '../components/EmptyState';
import { Notice } from '../components/Notice';
import { PageHeader } from '../components/PageHeader';
import { Switch } from '../components/Switch';
import { Tabs } from '../components/Tabs';
import { TextField } from '../components/TextField';
import { documentNumber, longDate, rupees, wholeRupees } from '../format';
import { goTo, pageLink, usePagePart } from '../routes';
import { useSession } from '../state/SessionContext';
import { latestOnly } from '../state/useDocuments';
import { useMoney } from '../state/usePayments';
import './BillingPage.css';
import { DuesTab } from './billing/DuesTab';
import { PaidBadge } from './billing/PaymentsOfJob';
import { PaymentsTab } from './billing/PaymentsTab';
import { ReceiptView } from './billing/ReceiptView';
import { SavedDocumentView } from './billing/SavedDocumentView';

type TabId = DocumentKind | 'dues' | 'payments';
const TABS: { id: TabId; label: string; rights: Right[] }[] = [
  { id: 'bill', label: 'Bills', rights: ['bills', 'cancelBills', 'payments'] },
  { id: 'quotation', label: 'Quotations', rights: ['quotations'] },
  { id: 'dues', label: 'Dues', rights: ['payments'] },
  { id: 'payments', label: 'Payments', rights: ['payments'] },
];

/** All saved bills, quotations and payments, or one of them. */
export function BillingPage() {
  const part = usePagePart();
  if (!part || TABS.some((tab) => tab.id === part)) return <Lists />;
  const [, receipt] = /^receipt-(.+)$/.exec(part) ?? [];
  return receipt ? <ReceiptView key={part} id={receipt} /> : <SavedDocumentView key={part} id={part} />;
}

const COLUMNS: Column[] = [
  { label: 'Number', size: 'wide' },
  { label: 'Date' },
  { label: 'Customer', size: 'wide' },
  { label: 'Job' },
  { label: 'Made by' },
  { label: 'Status' },
  { label: 'Total (₹)', numeric: true },
];
const SHOWN = 50;
const NAMES = { bill: ['bill', 'bills'], quotation: ['quotation', 'quotations'] } as const;

function Lists() {
  const { can } = useSession();
  const { money, error, reload } = useMoney(can('payments'));
  const part = usePagePart();
  const tabs = TABS.filter((tab) => can(...tab.rights));
  const selected = (tabs.find((tab) => tab.id === part) ?? tabs[0]!).id;
  const documents = money ? latestOnly(money.documents) : [];
  const count = (id: TabId) => (id === 'dues' ? money!.jobs.filter((j) => j.balance > 0).length
    : id === 'payments' ? money!.payments.length : documents.filter((d) => d.kind === id && !d.demo).length);

  return (
    <>
      <PageHeader title="Billing" description={can('payments') ? 'Every bill, quotation and payment, and who still has to pay.' : 'Every saved bill and quotation, exactly as it was made.'} />
      {error && <Notice tone="error">{error}.</Notice>}
      {!error && !money && <p role="status">Loading…</p>}
      {money && (
        <Tabs
          label="What to show" selected={selected} onSelect={(id) => goTo('billing', id)}
          tabs={tabs.map(({ id, label }) => ({ id, label, note: String(count(id)) }))}
        >
          {selected === 'dues' ? <DuesTab jobs={money.jobs} onChanged={reload} />
            : selected === 'payments' ? <PaymentsTab payments={money.payments} jobs={money.jobs} />
            : <DocumentList key={selected} kind={selected} all={documents} />}
        </Tabs>
      )}
    </>
  );
}

function DocumentList({ kind, all }: { kind: DocumentKind; all: DocumentSummary[] }) {
  const { can } = useSession();
  const [search, setSearch] = useState('');
  const [showDemo, setShowDemo] = useState(false);
  const [showAll, setShowAll] = useState(false);

  // Those from the time of the demo are out of the way.
  const listed = all.filter((d) => !d.demo || showDemo);
  const ofKind = listed.filter((d) => d.kind === kind);
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = ofKind.filter((d) => {
    const text = `${d.number} ${d.customerName} ${d.customerPhone} ${d.jobNumber}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });
  const valid = matches.filter((d) => !d.cancelled);
  const shown = showAll ? matches : matches.slice(0, SHOWN);

  if (ofKind.length === 0 && !all.some((d) => d.demo)) {
    return (
      <EmptyState title={`No ${NAMES[kind][1]} yet`}>
        {can('quotations', 'bills') ? 'Open a job, go to its last step, and save it there.' : 'They are shown here once they are made.'}
      </EmptyState>
    );
  }
  return (
    <Card>
      <div className="billing__tools no-print">
        <TextField label="Find" hint="Number, customer, phone or job" value={search} onChange={setSearch} />
        {all.some((d) => d.demo) && <Switch label="Show those from the demo" checked={showDemo} onChange={setShowDemo} />}
      </div>
      <DataTable caption={NAMES[kind][1]} columns={COLUMNS} lined>
        {shown.map((d) => <Row key={d.id} document={d} />)}
      </DataTable>
      {matches.length === 0 && <p>Nothing found.</p>}
      <p className="billing__sum">
        {valid.length} {NAMES[kind][valid.length === 1 ? 0 : 1]}, {wholeRupees(valid.reduce((sum, d) => sum + d.total, 0))} in total
        {matches.length > valid.length && `. ${matches.length - valid.length} cancelled, not counted`}
      </p>
      {matches.length > shown.length && (
        <button type="button" className="billing__more no-print" onClick={() => setShowAll(true)}>Show all {matches.length}</button>
      )}
    </Card>
  );
}

function Row({ document: d }: { document: DocumentSummary }) {
  return (
    <tr className={d.cancelled ? 'billing__cancelled' : undefined}>
      <td><a className="billing__number" href={pageLink('billing', d.id)}>{documentNumber(d)}</a></td>
      <td className="billing__date">{longDate(d.date, 'short')}</td>
      <td>{d.customerName}</td>
      <td>{d.jobNumber}</td>
      <td>{d.createdBy}</td>
      <td>{d.cancelled ? <Badge tone="error">Cancelled</Badge> : d.paid === undefined ? <Badge>{d.demo ? 'Demo' : 'Saved'}</Badge> : <PaidBadge total={d.total} paid={d.paid} />}</td>
      <td className="data-table__cell--numeric billing__total">{rupees(d.total).replace('₹', '')}</td>
    </tr>
  );
}
