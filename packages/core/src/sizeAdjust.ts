import type { Order, Panel, Settings, SizeAdjustment } from './types';

const NONE = { length: 0, width: 0 };

export function sizeAdjustmentFor(order: Order, materialId: string): Omit<SizeAdjustment, 'materialId'> {
  return order.sizeAdjustments.find((a) => a.materialId === materialId) ?? NONE;
}

/**
 * The order with each material's size adjustment added to its panels. The cut list, the
 * optimizer and costing all work from this. The order itself keeps the original sizes,
 * so an adjustment can be changed or set back to 0 at any time.
 */
export function orderToCut(order: Order): Order {
  return {
    ...order,
    panels: order.panels.map((panel) => {
      const adjust = sizeAdjustmentFor(order, panel.materialId);
      return { ...panel, length: panel.length + adjust.length, width: panel.width + adjust.width };
    }),
  };
}

export function setSizeAdjustment(order: Order, adjustment: SizeAdjustment): Order {
  const others = order.sizeAdjustments.filter((a) => a.materialId !== adjustment.materialId);
  const isZero = adjustment.length === 0 && adjustment.width === 0;
  return { ...order, sizeAdjustments: isZero ? others : [...others, adjustment] };
}

/** A hand-added panel with the thickness of its material. Unchanged if the material is gone. */
export function matchThickness(panel: Panel, settings: Settings): Panel {
  const material = settings.materials.find((m) => m.id === panel.materialId);
  return material ? { ...panel, thickness: material.thickness } : panel;
}

/** Panels by material, in the order in which the materials first appear. */
export function groupByMaterial(panels: Panel[]): { materialId: string; panels: Panel[] }[] {
  const groups = new Map<string, Panel[]>();
  for (const panel of panels) {
    groups.set(panel.materialId, [...(groups.get(panel.materialId) ?? []), panel]);
  }
  return [...groups].map(([materialId, list]) => ({ materialId, panels: list }));
}
