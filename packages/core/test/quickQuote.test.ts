import { describe, expect, it } from 'vitest';
import {
  availableMaterials, createProduct, defaultMaterials, editPanel, emptyOrder, hasSplitBack, optimize, orderProblems, rememberProducts, saveProduct, setJobMaterials, setOwnMaterials, updateJobSettings, withWidth, type Order, type Product, type Settings,
} from '../src';
import { SAMPLE_IDS, sampleSettings } from '../src/samples';
import { kitchen, recordFactory, tvUnit, wardrobe } from './helpers';

const newRecord = recordFactory();
const empty = emptyOrder('JOB-001', sampleSettings, newRecord);
const part = (order: Order, key: string, productId = 'wardrobe') =>
  order.panels.find((p) => p.productId === productId && p.partKey === key)!;

describe('job materials', () => {
  const job = [wardrobe, kitchen].reduce((o, p) => saveProduct(o, p, newRecord), empty);

  it('go to every product without its own', () => {
    const own = setOwnMaterials(job, job.products[1]!, true, newRecord);
    const next = setJobMaterials(own, { shutterMaterialId: SAMPLE_IDS.mdf18 }, newRecord);
    expect(part(next, 'door').materialId).toBe(SAMPLE_IDS.mdf18);
    expect(part(next, 'door', 'kitchen').materialId).toBe(SAMPLE_IDS.laminatePly18);

    const back = setOwnMaterials(next, next.products[1]!, false, newRecord);
    expect(part(back, 'door', 'kitchen').materialId).toBe(SAMPLE_IDS.mdf18);
    expect(back.products[1]).not.toHaveProperty('ownMaterials');
  });

  it('fall back to the default when something is gone', () => {
    const settings: Settings = { ...sampleSettings, materials: sampleSettings.materials.filter((m) => m.id !== SAMPLE_IDS.mdf18) };
    const set = { ...defaultMaterials(sampleSettings), shutterMaterialId: SAMPLE_IDS.mdf18, carcassMaterialId: SAMPLE_IDS.laminatePly18 };
    expect(availableMaterials(set, settings)).toEqual({
      ...defaultMaterials(sampleSettings), carcassMaterialId: SAMPLE_IDS.laminatePly18,
    });
  });
});

describe('remembered products', () => {
  const at = (product: Product, updatedAt: string) => ({ ...product, updatedAt });

  it('keeps the one of each type that was changed last', () => {
    const old = at({ ...wardrobe, width: 900 }, '2026-02-01');
    const newer = at({ ...wardrobe, width: 1500 }, '2026-03-01');
    expect(rememberProducts([newer], [old, tvUnit])).toEqual([newer, tvUnit]);
  });

  it('gives a new product those sizes and options, but not its edits, quantity or name', () => {
    const last: Product = {
      ...wardrobe, name: 'Master', width: 1750, height: 2400, quantity: 3, sqftRate: 1_400_00,
      options: { shelves: 6, rodId: 'gone' }, panelEdits: { side: { width: 500 } },
    };
    const p = createProduct('wardrobe', [], sampleSettings, newRecord, { remembered: [last] });
    expect(p).toMatchObject({
      name: 'Wardrobe 1', width: 1750, height: 2400, depth: 600, quantity: 1, sqftRate: 1_400_00,
      options: { doors: 3, shelves: 6, rodId: SAMPLE_IDS.rod },
    });
    expect(p.panelEdits).toBeUndefined();
    expect(createProduct('kitchenBase', [], sampleSettings, newRecord, { remembered: [last] }).width).toBe(600);
  });
});

describe('a back wider than a sheet', () => {
  const at = (width: number, order = empty) =>
    saveProduct(order, { ...(order.products[0] ?? wardrobe), width } as Product, newRecord);

  it('is cut in 2 pieces at 1800, which then fit', () => {
    const order = at(1800);
    // 1764 + 2 × 8 groove - 2 clearance = 1778, halved
    expect(part(order, 'back')).toMatchObject({ name: 'Back (2 pieces)', length: 2003, width: 889, quantity: 2 });
    expect(hasSplitBack(order.products[0]!, sampleSettings)).toBe(true);
    expect(optimize(order.panels, sampleSettings).unplaced).toEqual([]);
  });

  it('fits a sheet for every preset size', () => {
    for (const product of [wardrobe, kitchen, tvUnit]) {
      const { widths, heights, depths } = sampleSettings.sizePresets[product.type];
      for (const width of widths) for (const height of heights) for (const depth of depths) {
        const order = saveProduct(empty, { ...withWidth(product, width), height, depth } as Product, newRecord);
        expect(orderProblems(order)).toEqual([]);
        expect(optimize(order.panels, sampleSettings).unplaced).toEqual([]);
      }
    }
  });

  it('follows changes of size, quantity and settings', () => {
    const wide = at(1800);
    expect(part(at(2400, wide), 'back')).toMatchObject({ width: 1189, quantity: 2 });
    expect(part(at(2500, wide), 'back')).toMatchObject({ width: 826, quantity: 3 });
    const narrow = at(1200, wide);
    expect(part(narrow, 'back')).toMatchObject({ name: 'Back', width: 1178, quantity: 1, source: 'template' });

    const three = saveProduct(wide, { ...wide.products[0]!, quantity: 3 }, newRecord);
    expect(part(three, 'back').quantity).toBe(6);

    const bigSheets: Settings = { ...sampleSettings, materials: sampleSettings.materials.map((m) => ({ ...m, sheetWidth: 1830 })) };
    expect(part(updateJobSettings(wide, bigSheets, newRecord), 'back')).toMatchObject({ name: 'Back', quantity: 1 });
  });

  it('is left alone once edited by hand', () => {
    const wide = at(1800);
    const byHand = editPanel(wide, part(wide, 'back'), { width: 880 }, newRecord);
    expect(hasSplitBack(byHand.products[0]!, sampleSettings)).toBe(false);
    expect(part(at(1500, byHand), 'back')).toMatchObject({ width: 880, quantity: 2 });
  });
});
