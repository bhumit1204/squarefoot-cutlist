import { orderProblems, orderToCut, type OptimizeResult, type Order } from '@squarefoot/core';
import { useEffect, useMemo, useState } from 'react';
import type { OptimizerReply, OptimizerRequest } from '../workers/optimizer.worker';
import { useJob } from './JobContext';

export type SheetLayoutState =
  | { status: 'empty' }
  /** The job has problems, which `ProblemsNotice` lists. */
  | { status: 'blocked' }
  | { status: 'working' }
  | { status: 'failed'; error: string }
  /** `order` has the size adjustments included, and is what `result` was worked out from. */
  | { status: 'ready'; result: OptimizeResult; order: Order };

/** The last layout, so that going from one screen to another doesn't work it out again. */
let last: { key: string; result: OptimizeResult } | null = null;

/** Works out the sheet layout of the current job in the background. */
export function useSheetLayout(): SheetLayoutState {
  const { order: saved } = useJob();
  const order = useMemo(() => orderToCut(saved), [saved]);
  const blocked = useMemo(() => orderProblems(saved).length > 0, [saved]);
  const idle = blocked || order.panels.length === 0;

  // Everything the layout depends on. The customer, for one, isn't part of it.
  const key = useMemo(
    () => JSON.stringify([order.panels, order.settingsSnapshot]),
    [order.panels, order.settingsSnapshot],
  );
  const [reply, setReply] = useState<{ key: string; reply: OptimizerReply } | null>(null);

  useEffect(() => {
    if (idle || last?.key === key) return;
    const worker = new Worker(new URL('../workers/optimizer.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (event: MessageEvent<OptimizerReply>) => {
      if ('result' in event.data) last = { key, result: event.data.result };
      setReply({ key, reply: event.data });
    };
    worker.onerror = () => setReply({ key, reply: { error: 'The optimizer could not start.' } });
    const [panels, settings] = JSON.parse(key) as [OptimizerRequest['panels'], OptimizerRequest['settings']];
    worker.postMessage({ panels, settings } satisfies OptimizerRequest);
    // Stops work on a job that has changed since, or when the screen is left.
    return () => worker.terminate();
  }, [idle, key]);

  if (blocked) return { status: 'blocked' };
  if (idle) return { status: 'empty' };
  if (last?.key === key) return { status: 'ready', result: last.result, order };
  if (reply?.key === key && 'error' in reply.reply) return { status: 'failed', error: reply.reply.error };
  return { status: 'working' };
}
