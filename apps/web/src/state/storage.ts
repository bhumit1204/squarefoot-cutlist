import type { DocumentKind, Order, PricingMode, Product } from '@squarefoot/core';

/** What this browser remembers for itself. Everything else is on the server. */
export interface ScreenData {
  /** The job that was open. */
  jobId: string | null;
  /** The last product of each type from earlier jobs. New ones copy its sizes and options. */
  remembered: Product[];
  pricing: PricingMode;
  documentKind: DocumentKind;
}

const SCREEN_KEY = 'squarefoot.screen.v1';
/** null if nothing is saved, or what is saved can't be read. */
function read<T>(key: string): Partial<T> | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') as Partial<T> | null;
  } catch {
    return null;
  }
}

export const loadScreen = (): ScreenData => ({
  jobId: null, remembered: [], pricing: 'cost', documentKind: 'quotation', ...read<ScreenData>(SCREEN_KEY),
});

export function saveScreen(screen: ScreenData): void {
  try {
    localStorage.setItem(SCREEN_KEY, JSON.stringify(screen));
  } catch {
    // Only a convenience, so it doesn't matter.
  }
}

/** Without any, a job isn't worth keeping. */
export const hasContent = (order: Order) =>
  order.products.length > 0 || order.panels.length > 0 || order.extraHardware.length > 0;
