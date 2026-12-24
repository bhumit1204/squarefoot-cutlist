import { orderProblems, orderToCut, type OptimizeResult, type Order } from '@squarefoot/core';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { OptimizerReply, OptimizerRequest } from '../workers/optimizer.worker';
import { useJob } from './JobContext';

export type SheetLayoutState =
  | { status: 'empty' }
  /** The job has problems, which `ProblemsNotice` lists. */
  | { status: 'blocked' }
  | { status: 'working' }
  | { status: 'failed'; error: string }
  /**
   * `order` has the size adjustments included, and is what `result` was worked out from.
   * `cutting` is how it is cut with the offcuts chosen from stock. The price goes by `result`, without them.
   */
  | { status: 'ready'; result: OptimizeResult; cutting: OptimizeResult; order: Order };

/** While someone is typing, wait for a pause before working out the layout again. */
const PAUSE_MS = 150;

const SheetLayoutContext = createContext<SheetLayoutState | null>(null);

/** Keeps the sheet layout of the current job up to date in the background, for all screens. */
export function SheetLayoutProvider({ children }: { children: ReactNode }) {
  return <SheetLayoutContext value={useWorkedOutLayout()}>{children}</SheetLayoutContext>;
}

export function useSheetLayout(): SheetLayoutState {
  const state = useContext(SheetLayoutContext);
  if (!state) throw new Error('useSheetLayout needs a SheetLayoutProvider');
  return state;
}

function useWorkedOutLayout(): SheetLayoutState {
  const { order: saved } = useJob();
  const order = useMemo(() => orderToCut(saved), [saved]);
  const blocked = useMemo(() => orderProblems(saved).length > 0, [saved]);
  const idle = blocked || order.panels.length === 0;

  // Everything the layout depends on. The customer, for one, isn't part of it.
  const key = useMemo(
    () => JSON.stringify([order.panels, order.settingsSnapshot, order.stockOffcuts ?? []]),
    [order.panels, order.settingsSnapshot, order.stockOffcuts],
  );
  const [reply, setReply] = useState<{ key: string; reply: OptimizerReply } | null>(null);

  useEffect(() => {
    if (idle) return;
    let worker: Worker | undefined;
    const timer = setTimeout(() => {
      worker = new Worker(new URL('../workers/optimizer.worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = (event: MessageEvent<OptimizerReply>) => {
        setReply({ key, reply: event.data });
        worker?.terminate();
      };
      worker.onerror = () => setReply({ key, reply: { error: 'The optimizer could not start.' } });
      const [panels, settings, stockOffcuts] = JSON.parse(key) as [OptimizerRequest['panels'], OptimizerRequest['settings'], OptimizerRequest['stockOffcuts']];
      worker.postMessage({ panels, settings, stockOffcuts } satisfies OptimizerRequest);
    }, PAUSE_MS);
    // Stops work on a job that has changed since.
    return () => {
      clearTimeout(timer);
      worker?.terminate();
    };
  }, [idle, key]);

  return useMemo<SheetLayoutState>(() => {
    if (blocked) return { status: 'blocked' };
    if (idle) return { status: 'empty' };
    if (reply?.key !== key) return { status: 'working' };
    if ('error' in reply.reply) return { status: 'failed', error: reply.reply.error };
    return { status: 'ready', result: reply.reply.result, cutting: reply.reply.cutting, order };
  }, [blocked, idle, key, reply, order]);
}
