import { billMoneyText, documentTitle, fillTemplate, rupeesText, whatsAppNumber, type SavedDocument, type SentMessage } from '@squarefoot/core';
import { useEffect, useState } from 'react';
import { Button } from '../../components/Button';
import { Dialog } from '../../components/Dialog';
import { MessageState } from '../../components/MessageState';
import { Notice } from '../../components/Notice';
import { dateAndTime } from '../../format';
import { api } from '../../state/api';
import { newRecord } from '../../state/records';
import { useAction } from '../../state/useAction';
import './SendDialog.css';

/** Sends a bill or quotation with its PDF, without opening WhatsApp. */
export function SendDialog({ saved, onWrite, onClose }: { saved: SavedDocument; onWrite: () => void; onClose: () => void }) {
  const { kind, customer, total, paid = 0 } = saved;
  const [id, setId] = useState(() => newRecord().id);
  const [sent, setSent] = useState<SentMessage | null>(null);
  const [earlier, setEarlier] = useState<SentMessage[]>([]);
  const { busy, error, run } = useAction();
  useEffect(() => void api<SentMessage[]>('GET', `/documents/${saved.id}/messages`).then(setEarlier, () => {}), [saved.id]);

  const isDone = sent !== null && sent.status !== 'failed';
  const last = earlier.find((m) => m.status !== 'failed');
  const hasNumber = whatsAppNumber(customer.phone) !== null;
  const text = fillTemplate(kind, [customer.name, documentTitle(saved), rupeesText(total), ...(kind === 'bill' ? [billMoneyText(total, paid)] : [])]);
  const send = () => run(async () => {
    const message = await api<SentMessage>('POST', `/documents/${saved.id}/send`, { id });
    setSent(message);
    // Another try is another message.
    if (message.status === 'failed') setId(newRecord().id);
  });

  return (
    <Dialog
      title={`Send ${kind} ${documentTitle(saved)}`} onClose={onClose}
      description={hasNumber ? `To ${customer.name}, ${customer.phone}` : `There is no mobile number for ${customer.name} on this ${kind}.`}
      actions={isDone ? <Button variant="primary" onClick={onClose}>Close</Button> : (
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button disabled={busy} onClick={onWrite}>Write it myself</Button>
          {hasNumber && <Button variant="primary" disabled={busy} onClick={() => void send()}>{busy ? 'Sending…' : last ? 'Send again' : 'Send on WhatsApp'}</Button>}
        </>
      )}
    >
      {isDone ? <p role="status">Sent on WhatsApp, with the PDF.</p> : (
        <>
          {last && <p className="send__last">Sent before, on {dateAndTime(last.at)} by {last.by}. <MessageState status={last.status} /></p>}
          {hasNumber && (
            <div className="send__preview">
              <span className="send__file">PDF of the {kind}</span>
              <p>{text}</p>
            </div>
          )}
          {(error || sent?.error) && <Notice tone="error">{error ?? sent?.error}.</Notice>}
        </>
      )}
    </Dialog>
  );
}
