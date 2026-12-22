import type { CuttingRules, EdgeBandType, Mm, Panel } from './types';

const MICRONS_PER_MM = 1000;

/**
 * The size to saw. Edge band adds to the panel, so its thickness is taken off first.
 * Bands on the two long edges reduce the width, and those on the short edges the length.
 * Rounding happens once, after both bands are added up.
 */
export function cutSize(
  panel: Pick<Panel, 'length' | 'width' | 'edges'>,
  edgeBands: EdgeBandType[],
  rules: Pick<CuttingRules, 'deductEdgeBand'>,
): { length: Mm; width: Mm } {
  if (!rules.deductEdgeBand) return { length: panel.length, width: panel.width };

  const thickness = (id: string | undefined): number => {
    if (id === undefined) return 0;
    const band = edgeBands.find((b) => b.id === id);
    if (!band) throw new Error(`Edge band not found: ${id}`);
    return band.thickness;
  };
  const deduct = (size: Mm, a?: string, b?: string): Mm =>
    Math.round((size * MICRONS_PER_MM - thickness(a) - thickness(b)) / MICRONS_PER_MM);

  const { l1, l2, w1, w2 } = panel.edges;
  return { length: deduct(panel.length, w1, w2), width: deduct(panel.width, l1, l2) };
}
