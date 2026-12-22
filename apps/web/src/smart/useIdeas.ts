import {
  planSearches, rankIdeas, type Ideas, type Order, type Product, type SearchResult, type SizePresets,
} from '@squarefoot/core';
import { useEffect, useMemo, useState } from 'react';
import { newRecord } from '../state/records';
import type { IdeasReply, IdeasRequest } from './ideas.worker';

export type IdeasState =
  | { status: 'working'; done: number; total: number }
  /** Some panels fit on no sheet, so there is nothing to compare with. */
  | { status: 'noLayout' }
  | { status: 'failed'; error: string }
  | { status: 'ready'; ideas: Ideas };

/** More would leave too little of a small computer for the screen. */
const MOST_WORKERS = 4;
const START: IdeasState = { status: 'working', done: 0, total: 0 };

/** Looks for ideas for the job, and starts again when it changes. The job must have no problems. */
export function useIdeas(order: Order, presets: Record<Product['type'], SizePresets>, remembered: Product[]): IdeasState {
  // The customer and job number, for two, don't matter.
  const key = useMemo(() => JSON.stringify([{ ...order, number: '', customerId: null, updatedAt: '' }, presets, remembered]), [order, presets, remembered]);
  const [found, setFound] = useState<{ key: string; state: IdeasState } | null>(null);

  useEffect(() => {
    const [job, sizes, earlier] = JSON.parse(key) as [Order, typeof presets, Product[]];
    const searches = planSearches(job, sizes, newRecord, earlier);
    const total = searches.length;
    const results: SearchResult[] = [];
    let next = 0;
    let done = 0;

    const count = Math.max(1, Math.min(MOST_WORKERS, navigator.hardwareConcurrency - 1, total));
    const workers = Array.from({ length: count }, () => new Worker(new URL('./ideas.worker.ts', import.meta.url), { type: 'module' }));
    const stop = () => workers.forEach((worker) => worker.terminate());
    const finish = (state: IdeasState) => {
      stop();
      setFound({ key, state });
    };

    for (const worker of workers) {
      const send = (request: IdeasRequest) => worker.postMessage(request);
      worker.onerror = () => finish({ status: 'failed', error: 'The check could not start.' });
      worker.onmessage = ({ data }: MessageEvent<IdeasReply>) => {
        if ('error' in data) return finish({ status: 'failed', error: data.error });
        if ('ready' in data) {
          if (!data.hasLayout) return finish({ status: 'noLayout' });
        } else {
          results[data.index] = data.result;
          done++;
          if (done === total) return finish({ status: 'ready', ideas: rankIdeas(results) });
          setFound({ key, state: { status: 'working', done, total } });
        }
        if (next < total) {
          send({ search: searches[next]!, index: next });
          next++;
        }
      };
      send({ order: job });
    }
    return stop;
  }, [key]);

  return found?.key === key ? found.state : START;
}
