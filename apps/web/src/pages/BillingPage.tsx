import type { DocumentKind, DocumentSummary } from '@squarefoot/core';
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
import { pageLink, usePagePart } from '../routes';
import { useSession } from '../state/SessionContext';
import { useSettings } from '../state/SettingsContext';
import { latestOnly, useDocuments } from '../state/useDocuments';
import './BillingPage.css';
import { SavedDocumentView } from './billing/SavedDocumentView';

/** All saved bills and quotations, or one of them. */
export function BillingPage() {
  const id = usePagePart();
  return id ? <SavedDocumentView key={id} id={id} /> : <DocumentList />;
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

function DocumentList() {
  const { documents, error } = useDocuments();
  const { demo } = useSettings().settings.company;
  const { can } = useSession();
  const tabs = ([['bill', 'Bills', can('bills', 'cancelBills')], ['quotation', 'Quotations', can('quotations')]] as const).filter(([, , allowed]) => allowed);
  const [kind, setKind] = useState<DocumentKind>(tabs[0]![0]);
  const [search, setSearch] = useState('');
  const [showDemo, setShowDemo] = useState(false);
  const [showAll, setShowAll] = useState(false);

  const all = latestOnly(documents ?? []);
  // After going live, the trial ones are out of the way.
  const listed = all.filter((d) => demo || !d.demo || showDemo);
  const ofKind = (wanted: DocumentKind) => listed.filter((d) => d.kind === wanted);
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = ofKind(kind).filter((d) => {
    const text = `${d.number} ${d.customerName} ${d.customerPhone} ${d.jobNumber}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });
  const valid = matches.filter((d) => !d.cancelled);
  const shown = showAll ? matches : matches.slice(0, SHOWN);

  return (
    <>
      <PageHeader title="Billing" description="Every saved bill and quotation, exactly as it was made." />
      {error && <Notice tone="error">{error}.</Notice>}
      {!error && !documents && <p role="status">Loading…</p>}
      {documents && (
        <Tabs
          label="Kind of document" selected={kind} onSelect={(id) => setKind(id as DocumentKind)}
          tabs={tabs.map(([id, label]) => ({ id, label, note: String(ofKind(id).length) }))}
        >
          {ofKind(kind).length === 0 ? (
            <EmptyState title={`No ${NAMES[kind][1]} yet`}>Open a job, go to Quotation, and save it there.</EmptyState>
          ) : (
            <Card>
              <div className="billing__tools no-print">
                <TextField label="Find" hint="Number, customer, phone or job" value={search} onChange={setSearch} />
                {!demo && all.some((d) => d.demo) && <Switch label="Show those from the demo" checked={showDemo} onChange={setShowDemo} />}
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
          )}
        </Tabs>
      )}
    </>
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
      <td>{d.cancelled ? <Badge tone="error">Cancelled</Badge> : <Badge tone="success">{d.kind === 'bill' ? 'Valid' : 'Saved'}</Badge>}</td>
      <td className="data-table__cell--numeric billing__total">{rupees(d.total).replace('₹', '')}</td>
    </tr>
  );
}
