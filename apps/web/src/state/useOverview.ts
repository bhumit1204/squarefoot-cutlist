import type { Stock, WorkJob } from '@squarefoot/core';
import { useEffect, useState } from 'react';
import { api, messageOf } from './api';
import { useSession } from './SessionContext';

interface Overview {
  /** null for someone who may not see them */
  work: WorkJob[] | null;
  stock: Stock | null;
}

/** How every job stands and what is in stock. Fetched again when someone comes back to this window. */
export function useOverview(): { overview: Overview | null; error: string | null } {
  const { can } = useSession();
  const [overview, setOverview] = useState<Overview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [seesWork, seesStock] = [can('jobs', 'cutting', 'quotations', 'bills'), can('stock', 'cutting')];
  useEffect(() => {
    let isCurrent = true;
    const load = () => void Promise.all([
      seesWork ? api<WorkJob[]>('GET', '/work') : null, seesStock ? api<Stock>('GET', '/stock') : null,
    ]).then(([work, stock]) => {
      if (!isCurrent) return;
      setError(null);
      setOverview({ work, stock });
    }, (e) => isCurrent && setError(messageOf(e)));
    load();
    window.addEventListener('focus', load);
    return () => {
      isCurrent = false;
      window.removeEventListener('focus', load);
    };
  }, [seesWork, seesStock]);
  return { overview, error };
}
