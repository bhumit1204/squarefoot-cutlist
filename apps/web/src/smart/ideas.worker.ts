import { ideaFinder, type Order, type Search, type SearchResult } from '@squarefoot/core';
import { newRecord } from '../state/records';

/** Tries changes to a job off the main thread. Send the job first, then one search at a time. */

export type IdeasRequest = { order: Order } | { search: Search; index: number };
export type IdeasReply =
  /** After the job. `hasLayout` is false if there is nothing to compare with. */
  | { ready: true; hasLayout: boolean }
  | { result: SearchResult; index: number }
  | { error: string };

let find: ReturnType<typeof ideaFinder> = null;

self.onmessage = ({ data }: MessageEvent<IdeasRequest>) => {
  let reply: IdeasReply;
  try {
    if ('order' in data) {
      find = ideaFinder(data.order, newRecord);
      reply = { ready: true, hasLayout: find !== null };
    } else {
      reply = { result: find!(data.search), index: data.index };
    }
  } catch (error) {
    reply = { error: (error as Error).message };
  }
  self.postMessage(reply);
};
