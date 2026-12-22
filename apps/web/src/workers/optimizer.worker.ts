import { optimize, type OptimizeResult, type Panel, type Settings } from '@squarefoot/core';

/** Runs the optimizer off the main thread, so that the screen never freezes. */

export interface OptimizerRequest {
  panels: Panel[];
  settings: Settings;
}
export type OptimizerReply = { result: OptimizeResult } | { error: string };

self.onmessage = (event: MessageEvent<OptimizerRequest>) => {
  let reply: OptimizerReply;
  try {
    reply = { result: optimize(event.data.panels, event.data.settings) };
  } catch (error) {
    reply = { error: (error as Error).message };
  }
  self.postMessage(reply);
};
