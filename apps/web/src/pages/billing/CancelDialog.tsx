import { useState } from 'react';
import { Button } from '../../components/Button';
import { Dialog } from '../../components/Dialog';
import { Notice } from '../../components/Notice';
import { TextField } from '../../components/TextField';
import { useAction } from '../../state/useAction';

/** Asks for the reason, which stays with the cancelled bill or payment. */
export function CancelDialog({ title, description, hint, keep, confirm, onCancel, onClose }: {
  title: string;
  description: string;
  /** Examples of a reason. */
  hint: string;
  keep: string;
  confirm: string;
  onCancel: (reason: string) => Promise<void>;
  onClose: () => void;
}) {
  const [reason, setReason] = useState('');
  const { busy, error, run } = useAction();
  const cancel = () => run(async () => {
    await onCancel(reason);
    onClose();
  });
  return (
    <Dialog
      title={title} onClose={onClose} description={description}
      actions={<><Button onClick={onClose}>{keep}</Button><Button variant="danger" disabled={busy || !reason} onClick={cancel}>{confirm}</Button></>}
    >
      <TextField label="Reason" hint={hint} selectOnMount value={reason} onChange={setReason} />
      {error && <Notice tone="error">{error}.</Notice>}
    </Dialog>
  );
}
