import { indianDate, type DocumentKind, type SavedDocument } from '@squarefoot/core';
import { useEffect, useState } from 'react';
import { Button, LinkButton } from '../components/Button';
import { EmptyState } from '../components/EmptyState';
import { Notice } from '../components/Notice';
import { OpenJobHere } from '../components/OpenJobButton';
import { PageHeader } from '../components/PageHeader';
import { ProblemsNotice } from '../components/ProblemsNotice';
import { SettingsChangedNotice } from '../components/SettingsChangedNotice';
import { StatCard } from '../components/StatCard';
import { Toggle } from '../components/Toggle';
import { UnplacedNotice } from '../components/UnplacedNotice';
import { documentNumber, rupees, wholeRupees } from '../format';
import { goTo, pageLink, useTitleOf } from '../routes';
import { api } from '../state/api';
import { useJob } from '../state/JobContext';
import { saveQueue } from '../state/saveQueue';
import { useSession } from '../state/SessionContext';
import { useSettings } from '../state/SettingsContext';
import { useSheetLayout } from '../state/SheetLayoutContext';
import { useAction } from '../state/useAction';
import { latestOnly, useDocuments } from '../state/useDocuments';
import { useJobPrice } from '../state/useJobPrice';
import { BillDetails } from './quotation/BillDetails';
import { BillDocument } from './quotation/BillDocument';
import { CostCard } from './quotation/CostCard';
import './QuotationPage.css';

export function QuotationPage() {
  const layout = useSheetLayout();
  const { isOwner, can } = useSession();
  const titleOf = useTitleOf();
  const { order, customers } = useJob();
  const customer = customers.find((c) => c.id === order.customerId);

  return (
    <>
      {/* Only the quotation or bill itself goes on paper */}
      <div className="no-print">
        <PageHeader
          title={titleOf('quotation')}
          description={isOwner ? 'The cost breakdown is only for you. Save the document at the bottom to print it.' : can('jobs')
            ? 'Check the document, then save it to print it.' : `Job ${order.number}${customer ? `, ${customer.name}` : ''}. Check the document, then save it to print it.`}
          actions={<OpenJobHere />}
        />
      </div>
      <SettingsChangedNotice />
      <ProblemsNotice />
      {layout.status === 'empty' && <EmptyState title="Nothing to price yet">{can('jobs') ? 'Add a product on the Job screen first.' : 'This job has no products. Open another job.'}</EmptyState>}
      {layout.status === 'blocked' && <EmptyState title="No price yet">It will appear when the job is ready.</EmptyState>}
      {layout.status === 'working' && (
        <div role="status">
          <EmptyState title="Working out the price…">The sheets are laid out first, to know how many to charge.</EmptyState>
        </div>
      )}
      {layout.status === 'failed' && <Notice tone="error">The sheets could not be laid out: {layout.error}</Notice>}
      {layout.status === 'ready' && (
        layout.result.unplaced.length > 0 ? (
          <>
            <UnplacedNotice unplaced={layout.result.unplaced} order={layout.order} />
            <EmptyState title="No price yet">Every panel must fit on a sheet first, or the price would be too low.</EmptyState>
          </>
        ) : <Priced />
      )}
    </>
  );
}

const KINDS = [
  { value: 'quotation', label: 'Quotation', right: 'quotations' },
  { value: 'bill', label: 'Bill', right: 'bills' },
] as const;

function Priced() {
  const { customers, order, pricing, documentKind: chosenKind, update } = useJob();
  const { can, isOwner } = useSession();
  // What was chosen last may no longer be allowed.
  const kinds = KINDS.filter(({ right }) => can(right));
  const documentKind = (kinds.find(({ value }) => value === chosenKind) ?? kinds[0]!).value;
  const { settings } = useSettings();
  const { amounts, noRate, noPrice, cost, reason, old } = useJobPrice();
  const customer = customers.find((c) => c.id === order.customerId);
  const above = amounts && cost ? amounts.taxable - cost.cost : 0;
  const isBill = documentKind === 'bill';
  const [advance, setAdvance] = useState(0);
  // Shown before the bill is made. The server looks it up again when it is.
  useEffect(() => {
    if (!isBill) return;
    let isCurrent = true;
    api<{ paid: number }>('GET', `/jobs/${order.id}/paid`).then(({ paid }) => isCurrent && setAdvance(paid), () => {});
    return () => {
      isCurrent = false;
    };
  }, [isBill, order.id]);

  return (
    <>
      <div className="quotation__options no-print">
        {kinds.length > 1 && <Toggle
          label="Document" value={documentKind} onChange={(kind) => update({ documentKind: kind })}
          options={kinds}
        />}
        <Toggle
          label="Pricing" value={pricing} onChange={(mode) => update({ pricing: mode })}
          options={[{ value: 'cost', label: 'Cost + margin' }, { value: 'sqft', label: 'Per sq.ft.' }]}
        />
      </div>
      {!customer && <Notice tone="warning" action={can('jobs') && <LinkButton href={pageLink('job')}>Go to Job</LinkButton>}>{can('jobs') ? 'Choose a customer on the Job screen first.' : 'This job has no customer yet.'}</Notice>}
      {customer && isBill && <BillDetails key={customer.id} customer={customer} />}
      {noRate.length > 0 && (
        <Notice tone="warning">
          Per sq.ft. pricing needs a rate for {noRate.map((p) => p.name).join(', ')}. Enter it on the Job screen, under More options.
        </Notice>
      )}
      {noPrice.length > 0 && (
        <Notice tone="warning" action={isOwner && <LinkButton href={pageLink('settings')}>Open Setup</LinkButton>}>
          No price in Setup yet for {noPrice.join('; ')}.{' '}
          {isOwner ? 'Enter it, then choose “Update this job”.' : 'The owner has to enter it.'}
        </Notice>
      )}
      {!amounts && noRate.length === 0 && noPrice.length === 0 && (reason ? <Notice tone="error">No price: {reason}.</Notice> : <p role="status">Working out the price…</p>)}
      {amounts && cost && (
        <div className="card-grid no-print">
          <StatCard label="Your cost" icon="cost" tone="amber" value={rupees(cost.cost)} />
          <StatCard
            label="Price before GST" icon="price" tone="blue" value={rupees(amounts.taxable)}
            note={`${rupees(Math.abs(above))} ${above < 0 ? 'below' : 'above'} cost`}
          />
          <StatCard label="Total with GST" icon="total" tone="green" value={rupees(amounts.total)} />
        </div>
      )}
      {cost && <CostCard cost={cost} order={order} pricing={pricing} />}
      {amounts && customer && (!isBill || customer.stateCode) && (
        <>
          <SaveDocument key={`${order.id} ${documentKind}`} kind={documentKind} ready={!old} />
          <BillDocument
            kind={documentKind} amounts={amounts} customer={customer} date={indianDate(new Date())} demo={false} advance={advance}
            order={{ ...order, settingsSnapshot: { ...order.settingsSnapshot, units: settings.units } }}
          />
        </>
      )}
    </>
  );
}

/** Saves what is shown below it. The server gives it its number. */
function SaveDocument({ kind, ready }: { kind: DocumentKind; ready: boolean }) {
  const { order, pricing, savedVersion } = useJob();
  const { documents } = useDocuments();
  const { busy, error, run } = useAction();
  const earlier = latestOnly(documents ?? []).filter((d) => d.jobId === order.id && !d.demo && !d.cancelled);
  const bill = earlier.find((d) => d.kind === 'bill');
  const quotation = earlier.find((d) => d.kind === 'quotation');

  if (kind === 'bill' && bill) {
    return (
      <Notice tone="warning" action={<LinkButton href={pageLink('billing', bill.id)}>Open the bill</LinkButton>}>
        This job already has bill {bill.number} for {wholeRupees(bill.total)}. To make a new one, cancel that bill first.
      </Notice>
    );
  }

  const save = (print: boolean) => {
    if (kind === 'bill' && !window.confirm('Make this bill? It gets the next bill number and can’t be changed afterwards, only cancelled.')) return;
    void run(async () => {
      if (!(await saveQueue.flush())) throw new Error('The last changes to this job aren’t saved yet. Try again in a moment.');
      const saved = await api<SavedDocument>('POST', '/documents', { jobId: order.id, version: savedVersion(), kind, pricing });
      goTo('billing', print ? `${saved.id}/print` : saved.id);
    });
  };
  return (
    <div className="quotation__save no-print">
      <div className="row">
        <Button variant="primary" disabled={busy || !ready} onClick={() => save(true)}>Save and print</Button>
        <Button disabled={busy || !ready} onClick={() => save(false)}>{kind === 'bill' ? 'Save bill' : 'Save quotation'}</Button>
        {kind === 'quotation' && quotation && (
          <p>Saved before as <a href={pageLink('billing', quotation.id)}>{documentNumber(quotation)}</a>, {wholeRupees(quotation.total)}</p>
        )}
      </div>
      {error && <Notice tone="error">{error}</Notice>}
    </div>
  );
}
