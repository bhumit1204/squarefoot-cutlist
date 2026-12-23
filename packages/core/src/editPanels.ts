import { putProduct } from './order';
import { splitWideBack } from './splitBack';
import { matchThickness, sizeAdjustmentFor } from './sizeAdjust';
import type { NewRecord, Order, Panel, PanelEdit } from './types';

export type PanelChanges = Omit<PanelEdit, 'removed' | 'separate'> & {
  /** Only for a panel added by hand. undefined if it isn't for a product any more. */
  belongsTo?: Panel['belongsTo'] | undefined;
};

/** Sizes are given as shown in the cut list, so the size adjustment is taken off again. */
function withoutAdjustment(order: Order, materialId: string, changes: PanelChanges): PanelChanges {
  const adjust = sizeAdjustmentFor(order, materialId);
  return {
    ...changes,
    ...(changes.length !== undefined && { length: changes.length - adjust.length }),
    ...(changes.width !== undefined && { width: changes.width - adjust.width }),
  };
}

function editProductPanel(order: Order, panel: Panel, edit: PanelEdit, newRecord: NewRecord): Order {
  const product = order.products.find((p) => p.id === panel.productId)!;
  const key = panel.partKey!;
  const panelEdits = { ...product.panelEdits, [key]: { ...product.panelEdits?.[key], ...edit } };
  const next = { ...product, panelEdits };
  const settings = order.settingsSnapshot;
  // Another board may come in other sheets, so the back may need more or fewer pieces.
  return putProduct(order, edit.materialId ? splitWideBack(next, settings, { product, settings }) : next, newRecord);
}

export function editPanel(order: Order, panel: Panel, changes: PanelChanges, newRecord: NewRecord): Order {
  const { belongsTo, ...stored } = withoutAdjustment(order, panel.materialId, changes);
  if (panel.productId !== null) return editProductPanel(order, panel, stored, newRecord);
  const { updatedAt } = newRecord();
  return {
    ...order,
    panels: order.panels.map((p) =>
      p.id === panel.id
        ? matchThickness({ ...p, ...stored, ...('belongsTo' in changes && { belongsTo }), updatedAt }, order.settingsSnapshot)
        : p,
    ),
  };
}

export function removePanel(order: Order, panel: Panel, newRecord: NewRecord): Order {
  if (panel.productId !== null) return editProductPanel(order, panel, { removed: true }, newRecord);
  return { ...order, panels: order.panels.filter((p) => p.id !== panel.id) };
}

/** Puts panels back as the product makes them, for every edit that `which` picks. */
export function clearPanelEdits(
  order: Order, productId: string, which: (edit: PanelEdit, partKey: string) => boolean, newRecord: NewRecord,
): Order {
  const product = order.products.find((p) => p.id === productId)!;
  const kept = Object.entries(product.panelEdits ?? {}).filter(([key, edit]) => !which(edit, key));
  return putProduct(order, { ...product, panelEdits: Object.fromEntries(kept) }, newRecord);
}

const isPieceOf = (key: string, partKey: string) => key.startsWith(`${partKey}#`);

/** Gives each piece of a part a line of its own, so that they can have different materials. */
export function separatePieces(order: Order, panel: Panel, newRecord: NewRecord): Order {
  return editProductPanel(order, panel, { separate: true }, newRecord);
}

/** Puts the pieces of a part back on one line. Changes made to single pieces are lost. */
export function joinPieces(order: Order, panel: Panel, newRecord: NewRecord): Order {
  const product = order.products.find((p) => p.id === panel.productId)!;
  const partKey = panel.partKey!.split('#')[0]!;
  const panelEdits = Object.fromEntries(
    Object.entries(product.panelEdits ?? {}).flatMap(([key, edit]) => {
      if (isPieceOf(key, partKey)) return [];
      if (key !== partKey) return [[key, edit]];
      const { separate: _, ...rest } = edit;
      return Object.keys(rest).length > 0 ? [[key, rest]] : [];
    }),
  );
  return putProduct(order, { ...product, panelEdits }, newRecord);
}
