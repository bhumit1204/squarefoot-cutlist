import type { Order } from '@squarefoot/core';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { loadJob, saveJob, type JobData } from './storage';

interface JobStore extends JobData {
  /** False if the last change could not be saved in the browser. */
  saved: boolean;
  update: (changes: Partial<JobData>) => void;
  /** Changes part of the job and marks it as updated. */
  updateOrder: (changes: Partial<Order>) => void;
}

const JobContext = createContext<JobStore | null>(null);

export function JobProvider({ children }: { children: ReactNode }) {
  const [job, setJob] = useState(loadJob);
  const [saved, setSaved] = useState(true);

  useEffect(() => setSaved(saveJob(job)), [job]);

  const store = useMemo<JobStore>(
    () => ({
      ...job,
      saved,
      update: (changes) => setJob((j) => ({ ...j, ...changes })),
      updateOrder: (changes) =>
        setJob((j) => ({ ...j, order: { ...j.order, ...changes, updatedAt: new Date().toISOString() } })),
    }),
    [job, saved],
  );
  return <JobContext value={store}>{children}</JobContext>;
}

export function useJob(): JobStore {
  const store = useContext(JobContext);
  if (!store) throw new Error('useJob needs a JobProvider');
  return store;
}
