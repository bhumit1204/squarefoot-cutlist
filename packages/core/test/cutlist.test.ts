import { describe, expect, it } from 'vitest';
import {
  applySettings, clearPanelEdits, cutSize, edgeBandLengths, editPanel, groupByMaterial, optimize, orderProblems, orderToCut, putProduct, removePanel, setSizeAdjustment, type Order, type Panel,
} from '../src';
import { SAMPLE_IDS, sampleOrder, sampleSettings } from '../src/samples';
import { recordFactory } from './helpers';

const newRecord = recordFactory();
const manual: Panel = {
  ...newRecord(), id: 'loose', productId: null, partKey: null, name: 'Loose', length: 500, width: 300, thickness: 18,
  materialId: SAMPLE_IDS.ply18, quantity: 2, grain: 'length', edges: {}, source: 'manual',
};
const order: Order = { ...sampleOrder, panels: [...sampleOrder.panels, manual] };
const [wardrobe] = order.products;

/** A panel as shown in the cut list. The first match is the wardrobe's. */
const shown = (o: Order, partKey: string | null) => orderToCut(o).panels.find((p) => p.partKey === partKey)!;
const size = (p: Panel) => [p.length, p.width];

describe('grouping', () => {
  it('puts each material together and loses nothing', () => {
    const groups = groupByMaterial(order.panels);
    expect(groups.map((g) => g.materialId)).toEqual([SAMPLE_IDS.ply18, SAMPLE_IDS.backPly6, SAMPLE_IDS.laminatePly18]);
    expect(groups.flatMap((g) => g.panels)).toHaveLength(order.panels.length);
    // One from each product
    expect(groups[2]!.panels.map((p) => p.name)).toEqual(['Door', 'Door', 'Door']);
  });
});

describe('size adjustment', () => {
  const adjusted = setSizeAdjustment(order, { materialId: SAMPLE_IDS.ply18, length: 0, width: -2 });

  it('changes every panel of one material, hand-added ones too, and no others', () => {
    expect(size(shown(adjusted, 'side'))).toEqual([2100, 580]);
    expect(size(shown(adjusted, null))).toEqual([500, 298]);
    expect(size(shown(adjusted, 'door'))).toEqual([2019, 595]);
  });

  it('reaches the cut size and the edge band total', () => {
    expect(cutSize(shown(adjusted, 'side'), sampleSettings.edgeBands, sampleSettings.rules)).toEqual({ length: 2100, width: 579 });
    // The top of the TV unit is the only ply panel banded across its width: 2 ends × 2 mm less
    const total = (o: Order) => edgeBandLengths(orderToCut(o).panels)[0]!.length;
    expect(total(order) - total(adjusted)).toBe(4);
  });

  it('survives a product change, and goes away at 0', () => {
    const changed = putProduct(adjusted, { ...wardrobe!, height: 2000 }, newRecord);
    expect(size(shown(changed, 'side'))).toEqual([2000, 580]);
    const back = setSizeAdjustment(adjusted, { materialId: SAMPLE_IDS.ply18, length: 0, width: 0 });
    expect(back).toEqual(order);
  });

  it('is reported if nothing is left of a panel', () => {
    const tooMuch = setSizeAdjustment(order, { materialId: SAMPLE_IDS.ply18, length: 0, width: -75 });
    expect(orderProblems(tooMuch)).toEqual(['Plinth: too small to cut']);
  });
});

describe('editing a product panel', () => {
  const door = shown(order, 'door');
  const edited = editPanel(order, door, { width: 590, grain: 'width' }, newRecord);

  it('changes only that panel, marks it and keeps its id', () => {
    expect(shown(edited, 'door')).toMatchObject({ id: door.id, length: 2019, width: 590, grain: 'width', source: 'edited' });
    expect(edited.panels.filter((p) => p.source === 'edited')).toHaveLength(1);
    expect(edited.panels.map((p) => p.id)).toEqual(order.panels.map((p) => p.id));
  });

  it('keeps the edit when the product changes, and other sizes still follow', () => {
    const product = edited.products[0]!;
    const taller = putProduct(edited, { ...product, height: 2200 }, newRecord);
    expect(size(shown(taller, 'door'))).toEqual([2119, 590]);
  });

  it('shows the typed size even when the material has an adjustment', () => {
    const adjusted = setSizeAdjustment(order, { materialId: SAMPLE_IDS.laminatePly18, length: -3, width: 5 });
    const next = editPanel(adjusted, shown(adjusted, 'door'), { length: 2000, width: 590 }, newRecord);
    expect(size(shown(next, 'door'))).toEqual([2000, 590]);
  });

  it('can remove a panel, and undo puts it back', () => {
    const without = removePanel(edited, shown(edited, 'plinth'), newRecord);
    expect(shown(without, 'plinth')).toBeUndefined();
    const restored = clearPanelEdits(without, wardrobe!.id, (e) => e.removed === true, newRecord);
    expect(size(shown(restored, 'plinth'))).toEqual([1164, 75]);
    expect(shown(restored, 'door').width).toBe(590);
    expect(shown(clearPanelEdits(restored, wardrobe!.id, (_, key) => key === 'door', newRecord), 'door').width).toBe(595);
  });

  it('can change edge band on single edges', () => {
    const next = editPanel(order, door, { edges: { l1: SAMPLE_IDS.band08 } }, newRecord);
    // 595 - 0.8 = 594.2
    expect(cutSize(shown(next, 'door'), sampleSettings.edgeBands, sampleSettings.rules)).toEqual({ length: 2019, width: 594 });
  });
});

describe('hand-added panels', () => {
  it('can change material and be deleted', () => {
    const moved = editPanel(order, manual, { materialId: SAMPLE_IDS.mdf18, quantity: 5 }, newRecord);
    expect(shown(moved, null)).toMatchObject({ materialId: SAMPLE_IDS.mdf18, quantity: 5, source: 'manual' });
    expect(removePanel(order, manual, newRecord).panels).toHaveLength(order.panels.length - 1);
  });

  it('take the thickness of their material', () => {
    const moved = editPanel(order, manual, { materialId: SAMPLE_IDS.backPly6 }, newRecord);
    expect(shown(moved, null).thickness).toBe(6);
    const thinner = { ...sampleSettings, materials: sampleSettings.materials.map((m) => ({ ...m, thickness: 16 })) };
    expect(shown(applySettings(order, thinner, newRecord), null).thickness).toBe(16);
  });

  it('ask for a new choice when their material or edge band was deleted', () => {
    const banded = editPanel(order, manual, { edges: { l1: SAMPLE_IDS.band08 } }, newRecord);
    const loose = { ...banded, products: [], panels: banded.panels.filter((p) => p.productId === null) };
    const without = { ...sampleSettings, materials: sampleSettings.materials.filter((m) => m.id !== SAMPLE_IDS.ply18) };
    expect(orderProblems(applySettings(loose, without, newRecord))).toEqual(['Loose: choose a material']);
    const noBand = { ...sampleSettings, edgeBands: sampleSettings.edgeBands.slice(1) };
    expect(orderProblems(applySettings(loose, noBand, newRecord))).toEqual(['Loose: choose an edge band']);
  });
});

it('the optimizer cuts the adjusted sizes', () => {
  const adjusted = orderToCut(setSizeAdjustment(order, { materialId: SAMPLE_IDS.laminatePly18, length: -10, width: 0 }));
  const lengths = optimize(adjusted.panels, sampleSettings).sheets
    .filter((s) => s.materialId === SAMPLE_IDS.laminatePly18).flatMap((s) => s.placements.map((p) => p.length));
  // Wardrobe door 2019 - 10 - 2 × 2
  expect(Math.max(...lengths)).toBe(2005);
});
