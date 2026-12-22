import type { Mm } from '../types';

/** 304.8 mm × 304.8 mm */
const MM2_PER_SQFT = 92903.04;

/**
 * Front area in hundredths of a sq.ft. It is rounded here, before any rate is applied,
 * so that the area printed on a bill × the rate gives the printed amount.
 */
export function sqftHundredths(width: Mm, height: Mm): number {
  return Math.round((width * height * 100) / MM2_PER_SQFT);
}
