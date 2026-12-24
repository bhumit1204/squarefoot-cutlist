import { jobNumberIn, type JobSummary } from '@squarefoot/core';
import { useState } from 'react';
import { Button } from '../../components/Button';
import { Dialog } from '../../components/Dialog';
import { Notice } from '../../components/Notice';
import { TextField } from '../../components/TextField';
import { dateAndTime } from '../../format';
import { useJob } from '../../state/JobContext';
import { useAction } from '../../state/useAction';
import './OpenJobDialog.css';

const SHOWN = 12;

/**
 * Finds a job of anyone in the business. Scanning one of its stickers finds it too.
 * @param onPick what to do with it, instead of opening it
 */
export function OpenJobDialog({ title = 'Open a job', onPick, onClose }: { title?: string; onPick?: (job: JobSummary) => void; onClose: () => void }) {
  const { jobs, openJob } = useJob();
  const [search, setSearch] = useState('');
  const { busy, error, run } = useAction();

  const wanted = search.trim().toLowerCase();
  const scanned = jobNumberIn(search).toLowerCase();
  const matches = jobs.filter((j) => `${j.number} ${j.customerName}`.toLowerCase().includes(wanted) || j.number.toLowerCase() === scanned);
  const best = jobs.find((j) => j.number.toLowerCase() === scanned) ?? (matches.length === 1 ? matches[0] : undefined);
  const open = (job: JobSummary) => run(async () => {
    if (onPick) return onPick(job);
    await openJob(job.id);
    onClose();
  });

  return (
    <Dialog title={title} onClose={onClose} actions={<Button onClick={onClose}>Cancel</Button>}>
      <div
        onKeyDown={(event) => {
          if (event.key !== 'Enter') return;
          event.preventDefault();
          if (best && wanted) void open(best);
        }}
      >
        <TextField label="Job number or customer" hint="Or scan a job sticker" selectOnMount value={search} onChange={setSearch} />
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      {matches.length === 0 && <p>No job found.</p>}
      <ul className="open-job">
        {matches.slice(0, SHOWN).map((job) => (
          <li key={job.id}>
            <button type="button" className="open-job__item" disabled={busy} onClick={() => void open(job)}>
              <span className="open-job__name">{[job.number, job.customerName].filter(Boolean).join(', ')}</span>
              <span className="open-job__detail">
                {job.products} {job.products === 1 ? 'product' : 'products'}. Changed {dateAndTime(job.updatedAt)} by {job.updatedBy}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {matches.length > SHOWN && <p className="open-job__detail">{matches.length - SHOWN} more. Type a number or name to find them.</p>}
    </Dialog>
  );
}
