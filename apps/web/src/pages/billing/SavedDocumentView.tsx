import type { SavedDocument } from '@squarefoot/core';
import { useEffect, useRef, useState } from 'react';
import { Button, LinkButton } from '../../components/Button';
import { Dialog } from '../../components/Dialog';
import { Notice } from '../../components/Notice';
import { PageHeader } from '../../components/PageHeader';
import { PrintButton } from '../../components/PrintButton';
import { TextField } from '../../components/TextField';
import { dateAndTime, documentNumber, wholeRupees } from '../../format';
import { goTo, JOB_PAGES, pageLink, useCanOpen } from '../../routes';
import { api } from '../../state/api';
import { useJob } from '../../state/JobContext';
import { useSession } from '../../state/SessionContext';
import { useAction } from '../../state/useAction';
import { useDocuments } from '../../state/useDocuments';
import { BillDocument } from '../quotation/BillDocument';

/** One saved bill or quotation, to print again, look back at or cancel. */
export function SavedDocumentView({ id }: { id: string }) {
  const { openJob } = useJob();
  const { can } = useSession();
  const canOpen = useCanOpen();
  const jobPage = JOB_PAGES.find((page) => canOpen(page.id));
  const { documents } = useDocuments();
  const [saved, setSaved] = useState<SavedDocument | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const { busy, error, run } = useAction();

  const load = useRef(() => run(async () => setSaved(await api<SavedDocument>('GET', `/documents/${id}`))));
  useEffect(() => void load.current(), []);

  // 'Save and print' leads here with /print at the end of the address.
  useEffect(() => {
    if (!saved || !window.location.hash.endsWith('/print')) return;
    window.history.replaceState(null, '', pageLink('billing', saved.id));
    window.print();
  }, [saved]);

  const back = <LinkButton variant="secondary" href={pageLink('billing')}>All bills and quotations</LinkButton>;
  if (!saved) {
    return (
      <>
        <PageHeader title="Billing" actions={back} />
        {error ? <Notice tone="error">{error}.</Notice> : <p role="status">Loading…</p>}
      </>
    );
  }
  const others = (documents ?? []).filter((d) => d.kind === saved.kind && d.number === saved.number && d.id !== saved.id);
  const newest = others.find((d) => d.revision > saved.revision);

  return (
    <>
      <div className="no-print">
        <PageHeader
          title={`${saved.kind === 'bill' ? 'Bill' : 'Quotation'} ${documentNumber(saved)}`}
          description={`Made by ${saved.createdBy} on ${dateAndTime(saved.createdAt)}.` +
            (saved.cost === undefined ? '' : ` It cost ${wholeRupees(saved.cost)} to make, and is ${wholeRupees(saved.amounts.taxable)} before GST.`)}
          actions={
            <>
              {back}
              {jobPage && <Button disabled={busy} onClick={() => void run(async () => { await openJob(saved.jobId); goTo(jobPage.id); })}>Open the job</Button>}
              {saved.kind === 'bill' && !saved.cancelled && can('cancelBills') && <Button onClick={() => setCancelling(true)}>Cancel bill</Button>}
              <PrintButton />
            </>
          }
        />
      </div>
      {error && <Notice tone="error">{error}.</Notice>}
      {saved.cancelled && (
        <Notice tone="error">Cancelled by {saved.cancelled.by} on {dateAndTime(saved.cancelled.at)}: {saved.cancelled.reason}</Notice>
      )}
      {newest && (
        <Notice tone="warning" action={<LinkButton href={pageLink('billing', newest.id)}>Open revision {newest.revision}</LinkButton>}>
          There is a newer revision of this quotation.
        </Notice>
      )}
      {others.some((d) => d.revision < saved.revision) && (
        <p className="no-print">
          Earlier:{' '}
          {others.filter((d) => d.revision < saved.revision).map((d, i) => (
            <span key={d.id}>{i > 0 && ', '}<a href={pageLink('billing', d.id)}>revision {d.revision}</a> for {wholeRupees(d.total)}</span>
          ))}
        </p>
      )}
      <BillDocument
        kind={saved.kind} amounts={saved.amounts} order={saved.order} customer={saved.customer} date={saved.date}
        number={documentNumber(saved)} demo={saved.demo} cancelled={Boolean(saved.cancelled)}
      />
      {cancelling && <CancelDialog document={saved} onDone={setSaved} onClose={() => setCancelling(false)} />}
    </>
  );
}

function CancelDialog({ document: bill, onDone, onClose }: {
  document: SavedDocument;
  onDone: (bill: SavedDocument) => void;
  onClose: () => void;
}) {
  const [reason, setReason] = useState('');
  const { busy, error, run } = useAction();
  const cancel = () => run(async () => {
    onDone(await api<SavedDocument>('POST', `/documents/${bill.id}/cancel`, { reason }));
    onClose();
  });
  return (
    <Dialog
      title={`Cancel bill ${bill.number}?`} onClose={onClose}
      description="The bill stays in the list, marked as cancelled. This can’t be undone. You can then make a new bill for the job."
      actions={<><Button onClick={onClose}>Keep the bill</Button><Button variant="danger" disabled={busy || !reason} onClick={cancel}>Cancel the bill</Button></>}
    >
      <TextField label="Reason" hint="Such as: wrong size, customer changed the order" selectOnMount value={reason} onChange={setReason} />
      {error && <Notice tone="error">{error}.</Notice>}
    </Dialog>
  );
}
