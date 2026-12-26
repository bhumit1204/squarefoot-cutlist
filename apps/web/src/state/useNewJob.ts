import { availableMaterials, emptyOrder, nextOrderNumber } from '@squarefoot/core';
import { useJob } from './JobContext';
import { newRecord } from './records';
import { useSettings } from './SettingsContext';
import { hasContent } from './storage';

/** Starts a new job, with the materials of the last one. Gives its id. */
export function useNewJob(): (customerId?: string) => string {
  const { settings } = useSettings();
  const { order, jobs, openOrder } = useJob();
  return (customerId) => {
    // An empty job isn't kept, so its number is free again.
    const taken = new Set([...(hasContent(order) ? [order] : []), ...jobs].map((o) => o.number));
    let number = order.number;
    while (taken.has(number)) number = nextOrderNumber(number);
    const next = emptyOrder(number, settings, newRecord, availableMaterials(order.materials, settings));
    openOrder(customerId ? { ...next, customerId } : next);
    return next.id;
  };
}
