import { useSyncExternalStore } from 'react';
import { ApiError, messageOf } from './api';

export interface SaveState {
  status: 'saved' | 'saving' | 'offline' | 'login' | 'refused';
  /** For 'refused'. */
  message?: string;
  code?: string | undefined;
}

const PAUSE_MS = 500;
const RETRY_MS = 3000;

/**
 * Sends changes to the server one after the other. While someone is typing, only the last version
 * of each thing is sent. If the server can't be reached, everything waits here and is tried again.
 */
export class SaveQueue {
  private readonly waiting = new Map<string, () => Promise<void>>();
  private readonly refused = new Map<string, { message: string; code: string | undefined }>();
  private readonly listeners = new Set<() => void>();
  private state: SaveState = { status: 'saved' };
  private timer: ReturnType<typeof setTimeout> | undefined;
  private working: Promise<void> | null = null;

  constructor(private readonly pause = PAUSE_MS, private readonly retry = RETRY_MS) {}

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  getState = () => this.state;
  get isIdle() {
    return this.waiting.size === 0 && !this.working && this.refused.size === 0;
  }

  /** @param key names what is saved. A later call with the same key takes the place of this one. */
  add(key: string, save: () => Promise<void>): void {
    this.waiting.set(key, save);
    if (this.state.status === 'saved') this.show({ status: 'saving' });
    this.schedule(this.pause);
  }

  /** Saves now. False if something couldn't be saved. */
  async flush(): Promise<boolean> {
    clearTimeout(this.timer);
    this.working ??= this.work().finally(() => (this.working = null));
    await this.working;
    return this.waiting.size === 0 && this.refused.size === 0;
  }

  /** Forgets everything that waits, before the page is left on purpose. */
  stop(): void {
    clearTimeout(this.timer);
    this.waiting.clear();
    this.refused.clear();
  }

  private schedule(ms: number) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), ms);
  }

  private async work(): Promise<void> {
    while (this.waiting.size > 0) {
      const [key, save] = this.waiting.entries().next().value!;
      this.waiting.delete(key);
      try {
        await save();
        this.refused.delete(key);
      } catch (error) {
        const { status, code } = error instanceof ApiError ? error : { status: 400, code: undefined };
        if (status === 0 || status === 401 || status >= 500) {
          // Keep it, unless something newer came in.
          if (!this.waiting.has(key)) this.waiting.set(key, save);
          this.show({ status: status === 401 ? 'login' : 'offline' });
          this.schedule(this.retry);
          return;
        }
        this.refused.set(key, { message: messageOf(error), code });
      }
    }
    const [refusal] = this.refused.values();
    this.show(refusal ? { status: 'refused', ...refusal } : { status: 'saved' });
  }

  private show(state: SaveState) {
    this.state = state;
    this.listeners.forEach((listener) => listener());
  }
}

export const saveQueue = new SaveQueue();

export const useSaveState = () => useSyncExternalStore(saveQueue.subscribe, saveQueue.getState);
