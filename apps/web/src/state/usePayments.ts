import { moneyByJob, type DocumentSummary, type JobMoney, type Payment } from '@squarefoot/core';
import { useCallback, useEffect, useState } from 'react';
import { api, messageOf } from './api';

interface Money {
  documents: DocumentSummary[];
  /** Newest first. Empty for someone without the right for payments. */
  payments: Payment[];
  /** How every job with a bill or a payment stands. */
  jobs: JobMoney[];
}

/** Bills, quotations and payments together. Fetched when a screen opens, and by `reload`. */
export function useMoney(withPayments: boolean): { money: Money | null; error: string | null; reload: () => void } {
  const [money, setMoney] = useState<Money | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [count, setCount] = useState(0);
  useEffect(() => {
    let isCurrent = true;
    Promise.all([
      api<DocumentSummary[]>('GET', '/documents'), withPayments ? api<Payment[]>('GET', '/payments') : [],
    ]).then(([documents, payments]) => {
      if (!isCurrent) return;
      setError(null);
      setMoney({ documents, payments, jobs: moneyByJob(documents, payments) });
    }, (e) => isCurrent && setError(messageOf(e)));
    return () => {
      isCurrent = false;
    };
  }, [withPayments, count]);
  return { money, error, reload: useCallback(() => setCount((n) => n + 1), []) };
}
