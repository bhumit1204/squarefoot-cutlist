import type { EdgeBandLength, Panel } from '../types';

/** Total edge band of each type, measured on the finished sizes. */
export function edgeBandLengths(panels: Panel[]): EdgeBandLength[] {
  const totals = new Map<string, number>();
  for (const { edges, length, width, quantity } of panels) {
    const sides = [[edges.l1, length], [edges.l2, length], [edges.w1, width], [edges.w2, width]] as const;
    for (const [edgeBandId, side] of sides) {
      if (edgeBandId) totals.set(edgeBandId, (totals.get(edgeBandId) ?? 0) + side * quantity);
    }
  }
  return [...totals].map(([edgeBandId, length]) => ({ edgeBandId, length }));
}
