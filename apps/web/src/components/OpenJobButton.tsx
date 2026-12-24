import { useState } from 'react';
import { OpenJobDialog } from '../pages/job/OpenJobDialog';
import { useJob } from '../state/JobContext';
import { useSession } from '../state/SessionContext';
import { Button } from './Button';

/** Chooses the job to work on. */
export function OpenJobButton() {
  const { jobs } = useJob();
  const [opening, setOpening] = useState(false);
  return (
    <>
      {jobs.length > 0 && <Button onClick={() => setOpening(true)}>Open a job</Button>}
      {opening && <OpenJobDialog onClose={() => setOpening(false)} />}
    </>
  );
}

/** On the other screens of a job, for staff who can't open the Job screen. */
export const OpenJobHere = () => (useSession().can('jobs') ? null : <OpenJobButton />);
