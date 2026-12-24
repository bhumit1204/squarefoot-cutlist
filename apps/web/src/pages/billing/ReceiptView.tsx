import type { SavedPayment } from '@squarefoot/core';
import { useEffect, useRef, useState } from 'react';
import { Button, LinkButton } from '../../components/Button';
import { Notice } from '../../components/Notice';
import { PageHeader } from '../../components/PageHeader';
import { PrintButton } from '../../components/PrintButton';
import { amountInWords, dateAndTime, longDate, rupees } from '../../format';
import { pageLink } from '../../routes';
import { api } from '../../state/api';
import { useSession } from '../../state/SessionContext';
import { useAction } from '../../state/useAction';
import { DocumentHeader } from '../quotation/DocumentHeader';
import '../quotation/BillDocument.css';
import { CancelDialog } from './CancelDialog';
import { METHOD_NAMES } from './PaymentDialog';
import './ReceiptView.css';

/** One payment as a receipt, to print or save as a PDF. */
export function ReceiptView({ id }: { id: string }) {
  const { isOwner } = useSession();
  const [payment, setPayment] = useState<SavedPayment | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const { error, run } = useAction();
  const load = useRef(() => run(async () => setPayment(await api<SavedPayment>('GET', `/payments/${id}`))));
  useEffect(() => void load.current(), []);

  const back = <LinkButton variant="secondary" href={pageLink('billing', 'payments')}>All payments</LinkButton>;
  if (!payment) {
    return (
      <>
        <PageHeader title="Receipt" actions={back} />
        {error ? <Notice tone="error">{error}.</Notice> : <p role="status">Loading…</p>}
      </>
    );
  }
  const returned = payment.kind === 'returned';
  return (
    <>
      <div className="no-print">
        <PageHeader
          title={`${returned ? 'Money returned' : 'Receipt'} ${payment.number}`}
          description={`Recorded by ${payment.createdBy} on ${dateAndTime(payment.createdAt)}.`}
          actions={<>{back}{isOwner && !payment.cancelled && <Button onClick={() => setCancelling(true)}>Cancel entry</Button>}<PrintButton /></>}
        />
      </div>
      {payment.cancelled && (
        <Notice tone="error">Cancelled by {payment.cancelled.by} on {dateAndTime(payment.cancelled.at)}: {payment.cancelled.reason}</Notice>
      )}
      <Receipt payment={payment} />
      {cancelling && (
        <CancelDialog
          title={`Cancel ${payment.number}?`} keep="Keep the entry" confirm="Cancel the entry" hint="Such as: typed twice, wrong amount, cheque returned"
          description="It stays in the list, marked as cancelled, and no longer counts as paid. This can’t be undone."
          onClose={() => setCancelling(false)}
          onCancel={async (reason) => setPayment(await api<SavedPayment>('POST', `/payments/${id}/cancel`, { reason }))}
        />
      )}
    </>
  );
}

function Receipt({ payment }: { payment: SavedPayment }) {
  const { company } = payment;
  const returned = payment.kind === 'returned';
  const title = returned ? 'Refund voucher' : 'Receipt';
  return (
    <article className="bill receipt" aria-label={title}>
      {payment.cancelled && <p className="bill__watermark">CANCELLED</p>}
      <DocumentHeader title={title} company={company} />
      <div className="bill__parties">
        <div>
          <h3 className="bill__label">{returned ? 'Paid back to' : 'Received from'}</h3>
          <p className="bill__customer">{payment.customerName}</p>
          {payment.customerPhone && <p>Phone: {payment.customerPhone}</p>}
        </div>
        <dl className="bill__facts">
          <dt>Number</dt><dd>{payment.number}</dd>
          <dt>Date</dt><dd>{longDate(payment.date)}</dd>
          <dt>Job number</dt><dd>{payment.jobNumber}</dd>
          <dt>{payment.billNumber ? 'For bill' : 'For'}</dt><dd>{payment.billNumber ?? 'Advance'}</dd>
          <dt>Paid by</dt><dd>{METHOD_NAMES[payment.method]}</dd>
          {payment.note && <><dt>Note</dt><dd>{payment.note}</dd></>}
        </dl>
      </div>
      <div className="receipt__amount">
        <p className="receipt__figure">{rupees(payment.amount)}</p>
        <p>{amountInWords(payment.amount)}</p>
      </div>
      {payment.method === 'cheque' && !returned && <p>Valid once the cheque is cleared.</p>}
      <footer className="bill__signatures">
        <p>{returned ? 'Received by' : 'Customer'}</p>
        <p>For {company.name}</p>
      </footer>
    </article>
  );
}
