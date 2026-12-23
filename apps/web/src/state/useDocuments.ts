import type { DocumentSummary } from '@squarefoot/core';
import { useEffect, useState } from 'react';
import { api, messageOf } from './api';

/** All saved quotations and bills, newest first. Fetched each time a screen opens. */
export function useDocuments(): { documents: DocumentSummary[] | null; error: string | null } {
  const [documents, setDocuments] = useState<DocumentSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let isCurrent = true;
    api<DocumentSummary[]>('GET', '/documents').then(
      (list) => isCurrent && setDocuments(list), (e) => isCurrent && setError(messageOf(e)),
    );
    return () => {
      isCurrent = false;
    };
  }, []);
  return { documents, error };
}

/** Only the last revision of each quotation, and every bill. */
export const latestOnly = (documents: DocumentSummary[]) =>
  documents.filter((d) => !documents.some((o) => o.kind === d.kind && o.number === d.number && o.revision > d.revision));
