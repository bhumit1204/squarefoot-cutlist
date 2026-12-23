import type { OptimizeResult, Order, PanelFace, Product } from '@squarefoot/core';
import { partPieceIds } from '../../components/view3d/pieceIds';

/** What the pointer is on: one piece, or a whole sheet if `placement` is null. */
export interface SheetFocus {
  materialId: string;
  sheetNumber: number;
  placement: number | null;
}

export interface UsedPiece {
  /** '' for a panel that isn't part of a product. */
  productId: string;
  name: string;
  face?: PanelFace;
  /** The blocks to highlight in 3D. */
  blockIds: string[];
  /** Of `units`, if more than one is made. */
  unit: number;
  units: number;
  isManual: boolean;
}

/** Where every piece on the sheets goes, by sheet and in the order of its placements. */
export function whereUsed(result: OptimizeResult, order: Order): Map<string, UsedPiece[]> {
  const blocks = new Map<string, string[]>();
  const blocksOf = (product: Product, partKey: string) => {
    const key = `${product.id} ${partKey}`;
    if (!blocks.has(key)) blocks.set(key, partPieceIds(product, order.settingsSnapshot, partKey));
    return blocks.get(key)!;
  };
  // All pieces of a panel are the same, so they are handed out in the order in which they are cut.
  const used = new Map<string, number>();

  return new Map(result.sheets.map((sheet) => [
    sheetKey(sheet),
    sheet.placements.map(({ panelId, face }): UsedPiece => {
      const panel = order.panels.find((p) => p.id === panelId)!;
      const isManual = panel.productId === null;
      const product = order.products.find((p) => p.id === (panel.productId ?? panel.belongsTo?.productId));
      const partKey = panel.partKey ?? panel.belongsTo?.partKey;
      const ids = product && partKey ? blocksOf(product, partKey) : [];
      const count = used.get(`${panelId} ${face}`) ?? 0;
      used.set(`${panelId} ${face}`, count + 1);
      return {
        productId: product?.id ?? '', name: panel.name, isManual, units: product?.quantity ?? 1,
        ...(face && { face }),
        // A panel added by hand has no place of its own, so the part it goes with is shown.
        blockIds: isManual || ids.length === 0 ? ids : [ids[count % ids.length]!],
        unit: ids.length === 0 ? 1 : Math.min(product?.quantity ?? 1, Math.floor(count / ids.length) + 1),
      };
    }),
  ]));
}

export const sheetKey = ({ materialId, sheetNumber }: Pick<SheetFocus, 'materialId' | 'sheetNumber'>) => `${materialId} ${sheetNumber}`;
