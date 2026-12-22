import type { Paise } from '../types';

/**
 * Shares a total in proportion to the weights. The spare paise left by rounding down go to
 * the shares that lost the most, so the result always adds up to the total exactly.
 */
export function allocate(total: Paise, weights: number[]): Paise[] {
  const weightSum = weights.reduce((a, b) => a + b, 0);
  if (weightSum === 0) return weights.map((_, i) => (i === 0 ? total : 0));

  const exact = weights.map((w) => (total * w) / weightSum);
  const shares = exact.map(Math.floor);
  const spare = total - shares.reduce((a, b) => a + b, 0);
  exact
    .map((value, index) => ({ index, lost: value - Math.floor(value) }))
    .sort((a, b) => b.lost - a.lost)
    .slice(0, spare)
    .forEach(({ index }) => shares[index]!++);
  return shares;
}
