import { formatDecimal, indianDate, parseDecimal, PAYMENT_METHODS, type PaymentInput, type PaymentMethod, type SavedPayment } from '@squarefoot/core';
import { useEffect, useState } from 'react';
import { Button } from '../../components/Button';
import { Dialog } from '../../components/Dialog';
import { Field } from '../../components/Field';
import { Notice } from '../../components/Notice';
import { TextField } from '../../components/TextField';
import { Toggle } from '../../components/Toggle';
import { rupees, wholeRupees } from '../../format';
import { api, messageOf } from '../../state/api';
import { newRecord } from '../../state/records';
import { useAction } from '../../state/useAction';

export const METHOD_NAMES: Record<PaymentMethod, string> = { cash: 'Cash', upi: 'UPI', bank: 'Bank transfer', cheque: 'Cheque' };
const NOTE_HINTS: Record<PaymentMethod, string> = {
  cash: 'If you like', upi: 'Such as the UPI number', bank: 'Such as the UTR number', cheque: 'Such as the cheque number and bank',
};

export interface PayingJob {
  jobId: string;
  jobNumber: string;
  customerName: string;
  /** The total of its bill. undefined for an advance. */
  billTotal?: number | undefined;
}

/** Money received for a job, or given back. */
export function PaymentDialog({ job, onSaved, onClose }: { job: PayingJob; onSaved: (payment: SavedPayment) => void; onClose: () => void }) {
  // Always asked again, as someone else may have recorded one.
  const [paid, setPaid] = useState<number | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  useEffect(() => void api<{ paid: number }>('GET', `/jobs/${job.jobId}/paid`).then((r) => setPaid(r.paid), (e) => setFailed(messageOf(e))), [job.jobId]);
  const title = `Payment for job ${job.jobNumber}`;
  if (paid === null) {
    return (
      <Dialog title={title} onClose={onClose} actions={<Button onClick={onClose}>Cancel</Button>}>
        {failed ? <Notice tone="error">{failed}.</Notice> : <p role="status">Loading…</p>}
      </Dialog>
    );
  }
  return <PaymentForm title={title} job={job} paid={paid} onSaved={onSaved} onClose={onClose} />;
}

function PaymentForm({ title, job, paid, onSaved, onClose }: {
  title: string; job: PayingJob; paid: number; onSaved: (payment: SavedPayment) => void; onClose: () => void;
}) {
  const balance = job.billTotal === undefined ? null : job.billTotal - paid;
  const today = indianDate(new Date());
  // One id for this window, so that a second try after a bad connection isn't a second payment.
  const [id] = useState(() => newRecord().id);
  const [kind, setKind] = useState<PaymentInput['kind']>(balance !== null && balance <= 0 && paid > 0 ? 'returned' : 'received');
  const [text, setText] = useState(balance !== null && balance !== 0 ? formatDecimal(Math.abs(balance), 2) : '');
  const [method, setMethod] = useState<PaymentMethod>('upi');
  const [date, setDate] = useState(today);
  const [note, setNote] = useState('');
  const { busy, error, run } = useAction();

  const most = kind === 'returned' ? paid : balance;
  const amount = parseDecimal(text, 2);
  const problem = !text.trim() ? null
    : amount === null || amount <= 0 ? 'Enter an amount in rupees.'
    : most !== null && amount > most ? (kind === 'returned' ? `Only ${rupees(paid)} was received.` : `Only ${rupees(Math.max(most, 0))} is still to be paid.`)
    : null;
  const isReady = amount !== null && !problem && date !== '' && date <= today;
  const save = () => run(async () => {
    const input: PaymentInput = { id, jobId: job.jobId, kind, amount: amount!, method, date, note };
    const saved = await api<SavedPayment>('POST', '/payments', input);
    onClose();
    onSaved(saved);
  });

  return (
    <Dialog
      title={title} onClose={onClose}
      description={[
        job.customerName, balance === null ? (paid > 0 ? `${wholeRupees(paid)} received so far, no bill yet` : 'An advance, as there is no bill yet')
          : balance > 0 ? `${wholeRupees(balance)} of ${wholeRupees(job.billTotal!)} still to be paid`
          : balance < 0 ? `${wholeRupees(-balance)} more than the bill was received` : 'Paid in full',
      ].filter(Boolean).join('. ')}
      actions={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={busy || !isReady} onClick={save}>{kind === 'returned' ? 'Record money returned' : 'Record payment'}</Button>
        </>
      }
    >
      {paid > 0 && (
        <Toggle
          label="What happened" value={kind} options={[{ value: 'received', label: 'Received' }, { value: 'returned', label: 'Given back' }]}
          onChange={setKind}
        />
      )}
      <div className="form-grid">
        <Field label="Amount (₹)" error={problem}>
          {(control) => (
            <input
              {...control} className={`${control.className} field__control--number`} type="text" inputMode="decimal" autoComplete="off" autoFocus
              value={text} onFocus={(e) => e.target.select()} onChange={(e) => setText(e.target.value)}
            />
          )}
        </Field>
        <Field label="Date" error={date > today ? 'This is in the future.' : null}>
          {(control) => <input {...control} type="date" max={today} value={date} onChange={(e) => setDate(e.target.value)} />}
        </Field>
      </div>
      <Toggle label="How" value={method} options={PAYMENT_METHODS.map((value) => ({ value, label: METHOD_NAMES[value] }))} onChange={setMethod} />
      <TextField label="Note" hint={NOTE_HINTS[method]} value={note} onChange={setNote} />
      {error && <Notice tone="error">{error}.</Notice>}
    </Dialog>
  );
}
