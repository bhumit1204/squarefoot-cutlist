import { billMessage, quotationMessage, type SavedDocument } from '@squarefoot/core';
import { useEffect, useRef, useState } from 'react';
import { Button, LinkButton } from '../../components/Button';
import { MessageDialog } from '../../components/MessageDialog';
import { Notice } from '../../components/Notice';
import { PageHeader } from '../../components/PageHeader';
import { PrintButton } from '../../components/PrintButton';
import { dateAndTime, documentNumber, wholeRupees } from '../../format';
import { goTo, JOB_PAGES, pageLink, useCanOpen } from '../../routes';
import { api } from '../../state/api';
import { useJob } from '../../state/JobContext';
import { useSession } from '../../state/SessionContext';
import { useAction } from '../../state/useAction';
import { useDocuments } from '../../state/useDocuments';
import { BillDocument } from '../quotation/BillDocument';
import { CancelDialog } from './CancelDialog';
import { PaymentDialog } from './PaymentDialog';
import { PaymentsOfJob } from './PaymentsOfJob';
import { SendDialog } from './SendDialog';

/** One saved bill or quotation, to print again, look back at or cancel. */
export function SavedDocumentView({ id }: { id: string }) {
  const { openJob } = useJob();
  const { can, toldStages } = useSession();
  const canOpen = useCanOpen();
  const jobPage = JOB_PAGES.find((page) => canOpen(page.id));
  const { documents } = useDocuments();
  const [saved, setSaved] = useState<SavedDocument | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [paying, setPaying] = useState(false);
  // 'write' is a message to change and send in WhatsApp itself.
  const [sending, setSending] = useState<'send' | 'write' | null>(null);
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
  // Once there is a bill, payments are recorded there.
  const billed = (documents ?? []).some((d) => d.kind === 'bill' && d.jobId === saved.jobId && !d.cancelled && !d.demo);
  const canPay = can('payments') && !saved.demo && !saved.cancelled && (saved.kind === 'bill' || !billed);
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
              {canPay && <Button onClick={() => setPaying(true)}>{saved.kind === 'bill' ? 'Record payment' : 'Record advance'}</Button>}
              {!saved.demo && !saved.cancelled && !newest && <Button onClick={() => setSending(toldStages ? 'send' : 'write')}>Send</Button>}
              <LinkButton variant="secondary" href={`/api/documents/${saved.id}/pdf`} download>Download PDF</LinkButton>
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
      {saved.paid !== undefined && <PaymentsOfJob bill={saved} paid={saved.paid} />}
      <BillDocument
        kind={saved.kind} amounts={saved.amounts} order={saved.order} customer={saved.customer} date={saved.date}
        number={documentNumber(saved)} demo={saved.demo} cancelled={Boolean(saved.cancelled)} advance={saved.advance}
      />
      {paying && (
        <PaymentDialog
          job={{ jobId: saved.jobId, jobNumber: saved.jobNumber, customerName: saved.customerName, billTotal: saved.kind === 'bill' ? saved.total : undefined }}
          onClose={() => setPaying(false)} onSaved={(payment) => goTo('billing', `receipt-${payment.id}`)}
        />
      )}
      {sending === 'send' && <SendDialog saved={saved} onWrite={() => setSending('write')} onClose={() => setSending(null)} />}
      {sending === 'write' && (
        <MessageDialog
          title={`Send ${saved.kind === 'bill' ? 'bill' : 'quotation'} ${documentNumber(saved)}`} phone={saved.customer.phone}
          pdf={{ address: `/api/documents/${saved.id}/pdf`, name: `${saved.number.replace(/[^A-Za-z0-9-]+/g, '-')}.pdf` }}
          text={saved.kind === 'bill'
            ? billMessage(saved.customer.name, saved.number, saved.total, saved.total - (saved.paid ?? 0), saved.order.settingsSnapshot.company)
            : quotationMessage(saved.customer.name, documentNumber(saved), saved.total, saved.order.settingsSnapshot.company)}
          onClose={() => setSending(null)}
        />
      )}
      {cancelling && (
        <CancelDialog
          title={`Cancel bill ${saved.number}?`} keep="Keep the bill" confirm="Cancel the bill" hint="Such as: wrong size, customer changed the order"
          description="The bill stays in the list, marked as cancelled. This can’t be undone. You can then make a new bill for the job. What was paid stays with the job."
          onClose={() => setCancelling(false)}
          onCancel={async (reason) => setSaved(await api<SavedDocument>('POST', `/documents/${saved.id}/cancel`, { reason }))}
        />
      )}
    </>
  );
}
