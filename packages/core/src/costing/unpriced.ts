import type { OptimizeResult, Settings } from '../types';
import { calculateCost, type PricedOrder } from './cost';

const nameOf = ({ name, colour }: { name: string; colour?: string }) => [name, colour].filter(Boolean).join(', ');

/** Everything in Setup that has no price yet. */
export const unpricedItems = ({ materials, laminates, edgeBands, hardware }: Settings): { id: string; name: string }[] => [
  ...[...materials, ...laminates].filter((s) => !s.pricePerSheet), ...edgeBands.filter((b) => !b.pricePerMetre),
  ...hardware.filter((h) => !h.price),
].map((item) => ({ id: item.id, name: nameOf(item) }));

/** The names of what this job uses and has no price. It would be quoted too low. */
export function unpricedInJob(order: PricedOrder, layout: OptimizeResult): string[] {
  const { sheets, edgeBands, hardware } = calculateCost(order, layout);
  const used = new Set([
    ...sheets.map((s) => s.materialId), ...edgeBands.map((b) => b.edgeBandId), ...hardware.filter((h) => h.quantity > 0).map((h) => h.hardwareId),
  ]);
  return unpricedItems(order.settingsSnapshot).filter((item) => used.has(item.id)).map((item) => item.name);
}
