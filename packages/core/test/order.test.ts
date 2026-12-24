import { describe, expect, it } from 'vitest';
import {
  applySettings, calculateCost, createProduct, emptyOrder, nextOrderNumber, optimize, orderProblems, productProblem, putProduct, removeProduct, type Panel, type Settings,
} from '../src';
import { SAMPLE_IDS, sampleCustomers, sampleOrder, sampleSettings } from '../src/samples';
import { kitchen, recordFactory, tvUnit, wardrobe, withRules } from './helpers';

const newRecord = recordFactory();
const empty = emptyOrder('JOB-001', sampleSettings, newRecord);
const manual: Panel = {
  ...newRecord(), productId: null, partKey: null, name: 'Loose', length: 500, width: 300, thickness: 18,
  materialId: SAMPLE_IDS.ply18, quantity: 1, grain: 'none', edges: {}, source: 'manual',
};

describe('sample job', () => {
  it('is the hand-checked job: one of each product', () => {
    expect(sampleOrder.products.map((p) => p.name)).toEqual(['Wardrobe 1', 'Kitchen base 1', 'TV unit 1']);
    expect(orderProblems(sampleOrder)).toEqual([]);
    // The same price as in costing.test.ts
    expect(calculateCost(sampleOrder, optimize(sampleOrder.panels, sampleSettings)).price).toBe(41_031_94);
  });

  it('has a known customer, unique ids, and a customer in another state', () => {
    expect(sampleCustomers.some((c) => c.id === sampleOrder.customerId)).toBe(true);
    expect(sampleCustomers.some((c) => c.stateCode !== sampleSettings.company.stateCode)).toBe(true);
    const ids = [sampleOrder, ...sampleCustomers, ...sampleOrder.products, ...sampleOrder.panels].map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('new products', () => {
  it('pick a thick board, a thin back and matching edge bands', () => {
    const p = createProduct('wardrobe', [], sampleSettings, newRecord);
    expect(p).toMatchObject({
      name: 'Wardrobe 1', carcassMaterialId: SAMPLE_IDS.ply18, backMaterialId: SAMPLE_IDS.backPly6,
      carcassEdgeBandId: SAMPLE_IDS.band08, shutterEdgeBandId: SAMPLE_IDS.band2,
    });
    for (const type of ['wardrobe', 'kitchenBase', 'tvUnit'] as const) {
      expect(productProblem(createProduct(type, [], sampleSettings, newRecord), sampleSettings)).toBeNull();
    }
  });

  it('copy the materials of the last product, and get a name of their own', () => {
    const first = { ...wardrobe, sqftRate: 1_400_00 };
    const p = createProduct('wardrobe', [first], sampleSettings, newRecord);
    expect(p).toMatchObject({ name: 'Wardrobe 2', shutterMaterialId: SAMPLE_IDS.laminatePly18, sqftRate: 1_400_00 });
    expect(createProduct('tvUnit', [first], sampleSettings, newRecord).sqftRate).toBeUndefined();
  });
});

describe('changing a job', () => {
  const order = putProduct(putProduct({ ...empty, panels: [manual] }, wardrobe, newRecord), kitchen, newRecord);

  it('keeps panels in product order, with hand-added ones last', () => {
    const owners = [...new Set(order.panels.map((p) => p.productId))];
    expect(owners).toEqual(['wardrobe', 'kitchen', null]);
  });

  it('rebuilds only the panels of the product that changed', () => {
    const next = putProduct(order, { ...wardrobe, options: { ...wardrobe.options, shelves: 6 } }, newRecord);
    expect(next.panels.find((p) => p.partKey === 'shelf')!.quantity).toBe(6);
    const others = (panels: Panel[]) => panels.filter((p) => p.productId !== 'wardrobe');
    expect(others(next.panels)).toEqual(others(order.panels));
    expect([...new Set(next.panels.map((p) => p.productId))]).toEqual(['wardrobe', 'kitchen', null]);
  });

  it('removes a product with its panels', () => {
    const next = removeProduct(order, 'wardrobe');
    expect([...new Set(next.panels.map((p) => p.productId))]).toEqual(['kitchen', null]);
  });

  it('uses other settings only when told to', () => {
    const settings = withRules({ shelfClearance: 3 });
    const next = applySettings(order, settings, newRecord);
    expect(next.panels.find((p) => p.partKey === 'loftShelf')!.length).toBe(570);
    expect(next.panels.at(-1)).toEqual(manual);
    expect(order.panels.find((p) => p.partKey === 'loftShelf')!.length).toBe(572);
  });
});

describe('problems', () => {
  it('drops the panels of a product that is too small, and says why', () => {
    const order = putProduct(empty, { ...tvUnit, width: 60 }, newRecord);
    expect(order.panels).toEqual([]);
    expect(orderProblems(order)[0]).toContain('TV unit: too small');
  });

  it('asks for a new choice when something was deleted in Settings', () => {
    const order = {
      ...putProduct(empty, wardrobe, newRecord),
      extraHardware: [{ hardwareId: SAMPLE_IDS.channel, quantity: 1 }],
    };
    const settings: Settings = {
      ...sampleSettings,
      materials: sampleSettings.materials.filter((m) => m.id !== SAMPLE_IDS.laminatePly18),
      hardware: sampleSettings.hardware.filter((h) => h.kind !== 'channel'),
    };
    expect(orderProblems(order)).toEqual([]);
    expect(orderProblems(applySettings(order, settings, newRecord))).toEqual([
      'Wardrobe: choose a shutter material', 'Extra hardware: choose an item',
    ]);
  });
});

describe('job numbers', () => {
  it.each([['JOB-001', 'JOB-002'], ['JOB-099', 'JOB-100'], ['7', '8'], ['Shah house', 'Shah house-2']])(
    '%s is followed by %s', (number, next) => expect(nextOrderNumber(number)).toBe(next),
  );
});
