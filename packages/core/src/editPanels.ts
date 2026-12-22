import { putProduct } from './order';
import { matchThickness, sizeAdjustmentFor } from './sizeAdjust';
import type { NewRecord, Order, Panel, PanelEdit } from './types';

/** `materialId` can only be changed on a hand-added panel. The rest follow their product. */
export type PanelChanges = Omit<PanelEdit, 'removed'> & { materialId?: string };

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
  return putProduct(order, { ...product, panelEdits }, newRecord);
}

export function editPanel(order: Order, panel: Panel, changes: PanelChanges, newRecord: NewRecord): Order {
  const { materialId, ...stored } = withoutAdjustment(order, panel.materialId, changes);
  if (panel.productId !== null) return editProductPanel(order, panel, stored, newRecord);
  const { updatedAt } = newRecord();
  return {
    ...order,
    panels: order.panels.map((p) =>
      p.id === panel.id
        ? matchThickness({ ...p, ...stored, ...(materialId && { materialId }), updatedAt }, order.settingsSnapshot)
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
