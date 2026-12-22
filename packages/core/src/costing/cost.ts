import { buildHardware } from '../products/build';
import type { CostBreakdown, HardwareCost, OptimizeResult, Order } from '../types';
import { edgeBandLengths } from './edgeBand';
import { edgeBandAmount, hardwareAmount, hardwareItem, labourAmount, sheetPrice } from './rates';

/** The parts of an order that decide its price. */
export type PricedOrder = Pick<Order, 'products' | 'panels' | 'extraHardware' | 'settingsSnapshot'>;

const sum = (amounts: number[]) => amounts.reduce((total, amount) => total + amount, 0);

/** @param layout the result of `optimize` for this order's panels and settings */
export function calculateCost(order: PricedOrder, layout: OptimizeResult): CostBreakdown {
  const settings = order.settingsSnapshot;

  const sheets = layout.perMaterial.map(({ materialId, sheets: count }) => ({
    materialId,
    sheets: count,
    amount: count * sheetPrice(materialId, settings),
  }));

  const edgeBands = edgeBandLengths(order.panels).map((band) => ({
    ...band,
    amount: Math.round(edgeBandAmount(band, settings)),
  }));

  // One line for each item, however many products use it.
  const byItem = new Map<string, HardwareCost>();
  const uses = [...order.products.flatMap((p) => buildHardware(p, settings)), ...order.extraHardware];
  for (const use of uses) {
    const line = byItem.get(use.hardwareId) ?? { hardwareId: use.hardwareId, quantity: 0, amount: 0 };
    line.quantity += use.quantity;
    line.amount += hardwareAmount(use, settings);
    if (hardwareItem(use.hardwareId, settings).pricedPer === 'metre') {
      line.length = (line.length ?? 0) + use.quantity * use.length!;
    }
    byItem.set(use.hardwareId, line);
  }
  const hardware = [...byItem.values()].map((line) => ({ ...line, amount: Math.round(line.amount) }));

  const labour = Math.round(sum(order.products.map((p) => labourAmount(p, settings))));
  const cost = sum([...sheets, ...edgeBands, ...hardware].map((line) => line.amount)) + labour;
  const margin = Math.round((cost * settings.margin) / 10_000);

  return {
    sheets, edgeBands, hardware, labour, cost, margin,
    price: cost + margin,
    complete: layout.unplaced.length === 0,
  };
}
