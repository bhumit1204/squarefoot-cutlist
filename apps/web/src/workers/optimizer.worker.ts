import { optimize, type OptimizeResult, type Panel, type Settings, type StockOffcut } from '@squarefoot/core';

/** Runs the optimizer off the main thread, so that the screen never freezes. */

export interface OptimizerRequest {
  panels: Panel[];
  settings: Settings;
  stockOffcuts: StockOffcut[];
}
/** `cutting` uses the offcuts from stock. `result`, which the price is based on, doesn't. */
export type OptimizerReply = { result: OptimizeResult; cutting: OptimizeResult } | { error: string };

self.onmessage = (event: MessageEvent<OptimizerRequest>) => {
  let reply: OptimizerReply;
  try {
    const { panels, settings, stockOffcuts } = event.data;
    const result = optimize(panels, settings);
    reply = { result, cutting: stockOffcuts.length > 0 ? optimize(panels, settings, stockOffcuts) : result };
  } catch (error) {
    reply = { error: (error as Error).message };
  }
  self.postMessage(reply);
};
