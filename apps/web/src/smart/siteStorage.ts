import type { Site } from '@squarefoot/core';
import { useState } from 'react';

/** Kept apart from the jobs, so that they stay the same without the smart check. */
const KEY = 'squarefoot.smart.v1';
const EMPTY: Site = { ceiling: 0, lift: { width: 0, depth: 0, height: 0 } };

function readAll(): Record<string, Site> {
  try {
    return (JSON.parse(localStorage.getItem(KEY) ?? 'null') as { sites?: Record<string, Site> } | null)?.sites ?? {};
  } catch {
    return {};
  }
}

/** The measurements of the customer's home, for one job. */
export function useSite(orderId: string): [Site, (site: Site) => void] {
  const [sites, setSites] = useState(readAll);
  const saved = sites[orderId];
  const save = (site: Site) => {
    const next = { ...sites, [orderId]: site };
    setSites(next);
    try {
      localStorage.setItem(KEY, JSON.stringify({ sites: next }));
    } catch {
      // The Job screen already warns when the browser isn't saving.
    }
  };
  return [{ ...EMPTY, ...saved, lift: { ...EMPTY.lift, ...saved?.lift } }, save];
}
