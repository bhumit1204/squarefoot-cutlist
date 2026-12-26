import type { PricedOrder } from './costing/cost';
import { edgeBandLengths } from './costing/edgeBand';
import { buildHardware } from './products/build';
import type { OffcutInStock, Stock } from './records';
import { sheetType } from './sheets';
import type { Mm, OptimizeResult, StockOffcut } from './types';

/** Boards or sunmica, whole sheets. */
export interface SheetToBuy {
  id: string;
  name: string;
  sheetLength: Mm;
  sheetWidth: Mm;
  needed: number;
  inStock: number;
  /** What the stock doesn't cover. */
  buy: number;
}
export interface BandToBuy {
  id: string;
  name: string;
  /** As measured on the panels, rounded up. Nothing is added for trimming. */
  metres: number;
}
export interface HardwareToBuy {
  id: string;
  name: string;
  pieces: number;
  /** For what is cut to length, such as rods: how many of each, the longest first. */
  lengths: { length: Mm; pieces: number }[];
}
export interface PurchaseList {
  sheets: SheetToBuy[];
  edgeBands: BandToBuy[];
  /** Neither this nor edge band is counted in stock, so it is all that the job needs. */
  hardware: HardwareToBuy[];
}

const nameOf = ({ name, colour }: { name: string; colour?: string }) => [name, colour].filter(Boolean).join(', ');

/** The offcuts chosen for a job that somebody else has used in the meantime. */
export const goneOffcuts = (chosen: StockOffcut[], inStock: OffcutInStock[]): StockOffcut[] =>
  chosen.filter((c) => !inStock.some((o) => o.id === c.id));

/**
 * Everything to buy for a job.
 * @param layout how the job is cut, with the offcuts from stock that it uses
 * @param stock the sheets there are now
 */
export function purchaseList(order: PricedOrder, layout: OptimizeResult, stock: Stock['sheets']): PurchaseList {
  const settings = order.settingsSnapshot;

  const sheets = layout.perMaterial.filter((m) => m.sheets > 0).map(({ materialId, sheets: needed }): SheetToBuy => {
    const type = sheetType(materialId, settings)!;
    // Below 0 means that it has to be counted. There is certainly none to use.
    const inStock = Math.max(0, stock.find((s) => s.materialId === materialId)?.sheets ?? 0);
    return {
      id: materialId, name: nameOf(type), sheetLength: type.sheetLength, sheetWidth: type.sheetWidth,
      needed, inStock, buy: Math.max(0, needed - inStock),
    };
  });

  const edgeBands = edgeBandLengths(order.panels).map(({ edgeBandId, length }) => ({
    id: edgeBandId, name: nameOf(settings.edgeBands.find((b) => b.id === edgeBandId)!), metres: Math.ceil(length / 1000),
  }));

  // One line for each item, however many products use it.
  const byItem = new Map<string, HardwareToBuy>();
  for (const use of [...order.products.flatMap((p) => buildHardware(p, settings)), ...order.extraHardware]) {
    if (use.quantity === 0) continue;
    const { name } = settings.hardware.find((h) => h.id === use.hardwareId)!;
    const line = byItem.get(use.hardwareId) ?? { id: use.hardwareId, name, pieces: 0, lengths: [] };
    line.pieces += use.quantity;
    if (use.length !== undefined) {
      const same = line.lengths.find((l) => l.length === use.length);
      if (same) same.pieces += use.quantity;
      else line.lengths.push({ length: use.length, pieces: use.quantity });
    }
    byItem.set(use.hardwareId, line);
  }
  for (const line of byItem.values()) line.lengths.sort((a, b) => b.length - a.length);

  return { sheets, edgeBands, hardware: [...byItem.values()] };
}
