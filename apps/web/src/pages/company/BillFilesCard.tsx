import { useEffect, useState } from 'react';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { Notice } from '../../components/Notice';
import { api } from '../../state/api';
import { useAction } from '../../state/useAction';

interface FilesState { on: boolean; stored: number; waiting: number }

/** Whether every bill has its PDF in Cloudflare R2. */
export function BillFilesCard() {
  const [state, setState] = useState<FilesState | null>(null);
  const { busy, error, run } = useAction();
  useEffect(() => void api<FilesState>('GET', '/files').then(setState, () => {}), []);
  if (!state) return null;
  const store = () => run(async () => {
    // A few at a time, until none is left
    for (let now = state; now.waiting > 0;) {
      const next = await api<FilesState>('POST', '/files', {});
      setState(next);
      if (next.waiting >= now.waiting) break;
      now = next;
    }
  });
  return (
    <Card
      title="PDFs of bills" description="A copy of every bill in Cloudflare R2, made when the bill is made or cancelled."
      aside={state.on && state.waiting > 0 && <Button disabled={busy} onClick={store}>Store the rest</Button>}
    >
      <p>
        {!state.on ? 'Not set up. Bills are safe in the database, and the README says how to add this.'
          : state.waiting > 0 ? `${state.stored} stored, ${state.waiting} still to be stored.` : state.stored > 0 ? `All ${state.stored} stored.` : 'There are no bills yet.'}
      </p>
      {error && <Notice tone="error">{error}.</Notice>}
    </Card>
  );
}
