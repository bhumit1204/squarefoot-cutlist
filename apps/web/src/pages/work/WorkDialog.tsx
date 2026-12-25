import { followUpMessage, reachedStage, readyMessage, STAGES, type WorkChoice, type WorkJob } from '@squarefoot/core';
import { useState } from 'react';
import { Button } from '../../components/Button';
import { Dialog } from '../../components/Dialog';
import { Field } from '../../components/Field';
import { MessageDialog } from '../../components/MessageDialog';
import { Notice } from '../../components/Notice';
import { SelectField } from '../../components/SelectField';
import { TextField } from '../../components/TextField';
import { goTo, JOB_PAGES, useCanOpen } from '../../routes';
import { useJob } from '../../state/JobContext';
import { useSession } from '../../state/SessionContext';
import { useSettings } from '../../state/SettingsContext';
import { useAction } from '../../state/useAction';
import { STAGE_NAMES } from './stages';

/** How far one job is, when it was promised, and a note. */
export function WorkDialog({ job, onSave, onClose }: { job: WorkJob; onSave: (changes: WorkChoice) => Promise<void>; onClose: () => void }) {
  const { openJob } = useJob();
  const { can } = useSession();
  const { company } = useSettings().settings;
  const canOpen = useCanOpen();
  const jobPage = JOB_PAGES.find((page) => canOpen(page.id));
  const [stage, setStage] = useState(job.stage);
  const [dueOn, setDueOn] = useState(job.dueOn ?? '');
  const [note, setNote] = useState(job.note);
  const [writing, setWriting] = useState(false);
  const { busy, error, run } = useAction();
  // Those before it can't be chosen, as the job is further already.
  const options = STAGES.slice(STAGES.indexOf(reachedStage(job))).map((value) => ({ value, label: STAGE_NAMES[value] }));

  if (writing) {
    return (
      <MessageDialog
        title={`Message to ${job.customerName || 'the customer'}`} phone={job.customerPhone} onClose={onClose}
        text={job.stage === 'ready' ? readyMessage(job.customerName, company) : followUpMessage(job.customerName, company)}
      />
    );
  }
  return (
    <Dialog
      title={`Job ${job.number}`} onClose={onClose}
      description={[job.customerName, job.customerPhone, `${job.products} ${job.products === 1 ? 'product' : 'products'}`].filter(Boolean).join(', ')}
      actions={
        <>
          {jobPage && <Button disabled={busy} onClick={() => void run(async () => { await openJob(job.id); goTo(jobPage.id); })}>Open the job</Button>}
          {(job.stage === 'quoted' || job.stage === 'ready') && can('jobs', 'quotations', 'bills') && <Button onClick={() => setWriting(true)}>Write to customer</Button>}
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={busy} onClick={() => void run(async () => { await onSave({ stage, dueOn: dueOn || null, note }); onClose(); })}>Save</Button>
        </>
      }
    >
      <div className="form-grid">
        <SelectField label="How far is it?" value={stage} options={options} onChange={setStage} />
        <Field label="Promised for" hint="Leave empty if there is no date">
          {(control) => <input {...control} type="date" value={dueOn} onChange={(e) => setDueOn(e.target.value)} />}
        </Field>
      </div>
      <TextField label="Note" hint="For everyone who works on it. It isn’t printed." rows={2} value={note} onChange={setNote} />
      {error && <Notice tone="error">{error}.</Notice>}
    </Dialog>
  );
}
