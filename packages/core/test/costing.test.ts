import { describe, expect, it } from 'vitest';
import {
  buildPanels, calculateCost, edgeBandLengths, optimize, quotationAmounts, splitGst, sqftHundredths, type HardwareUse, type Panel, type Product, type Settings,
} from '../src';
import { SAMPLE_IDS, sampleSettings } from '../src/samples';
import { allocate } from '../src/costing/allocate';
import { kitchen, recordFactory, tvUnit, wardrobe } from './helpers';

const newRecord = recordFactory();
const SAME_STATE = { stateCode: '27' };
const OTHER_STATE = { stateCode: '24' };

function job(products: Product[], options: {
  settings?: Settings; extraPanels?: Panel[]; extraHardware?: HardwareUse[];
} = {}) {
  const settings = options.settings ?? sampleSettings;
  const panels = [
    ...products.flatMap((p) => buildPanels(p, settings, newRecord)),
    ...(options.extraPanels ?? []),
  ];
  const order = { products, panels, extraHardware: options.extraHardware ?? [], settingsSnapshot: settings };
  return { order, layout: optimize(panels, settings) };
}

const manualPanel = (length: number, width: number): Panel => ({
  ...newRecord(), productId: null, partKey: null, name: 'Loose panel', length, width,
  thickness: 18, materialId: SAMPLE_IDS.mdf18, quantity: 1, grain: 'none', edges: {}, source: 'manual',
});

describe('front area', () => {
  it('converts to hundredths of a sq.ft.', () => {
    expect(sqftHundredths(3048, 3048)).toBe(10000); // 10 ft × 10 ft
    expect(sqftHundredths(1200, 2100)).toBe(2713); // 2,520,000 / 92,903.04 = 27.125
    expect(sqftHundredths(600, 720)).toBe(465);
    expect(sqftHundredths(1800, 450)).toBe(872); // 8.719
  });
});

describe('edge band lengths', () => {
  const lengths = (product: Product) =>
    Object.fromEntries(
      edgeBandLengths(buildPanels(product, sampleSettings, newRecord)).map((b) => [b.edgeBandId, b.length]),
    );

  it('matches the hand-checked totals for each product', () => {
    // 2×2100 sides + 2×1164 top, bottom + 1989 partition + 5×572 shelves; doors 2 × 2×(2019+595)
    expect(lengths(wardrobe)).toEqual({ [SAMPLE_IDS.band08]: 11377, [SAMPLE_IDS.band2]: 10456 });
    // 2×720 + 564 bottom + 564 front rail + 563 shelf; doors 2 × 2×(714+295)
    expect(lengths(kitchen)).toEqual({ [SAMPLE_IDS.band08]: 3131, [SAMPLE_IDS.band2]: 4036 });
    // top 1800+2×400, sides 2×432, bottom 1764, partitions 2×414, shelf 575; doors 2 × 2×(426+606)
    expect(lengths(tvUnit)).toEqual({ [SAMPLE_IDS.band08]: 6631, [SAMPLE_IDS.band2]: 4128 });
  });
});

describe('cost of the sample job: one of each product', () => {
  const { order, layout } = job([wardrobe, kitchen, tvUnit]);

  it('matches the hand-checked breakdown', () => {
    expect(calculateCost(order, layout)).toEqual({
      sheets: [
        { materialId: SAMPLE_IDS.ply18, sheets: 4, amount: 12_800_00 },
        { materialId: SAMPLE_IDS.backPly6, sheets: 2, amount: 2_200_00 },
        { materialId: SAMPLE_IDS.laminatePly18, sheets: 2, amount: 9_200_00 },
      ],
      edgeBands: [
        { edgeBandId: SAMPLE_IDS.band08, length: 21139, amount: 253_67 }, // 21.139 m × 12
        { edgeBandId: SAMPLE_IDS.band2, length: 18620, amount: 521_36 }, // 18.62 m × 28
      ],
      hardware: [
        { hardwareId: SAMPLE_IDS.hinge, quantity: 16, amount: 1_920_00 },
        { hardwareId: SAMPLE_IDS.handle, quantity: 6, amount: 1_080_00 },
        { hardwareId: SAMPLE_IDS.rod, quantity: 1, length: 573, amount: 143_25 }, // 0.573 m × 250
      ],
      labour: 6_075_00, // (27.13 + 4.65 + 8.72) sq.ft. × 150
      cost: 34_193_28,
      margin: 6_838_66, // 20% = 6838.656
      price: 41_031_94,
      complete: true,
    });
  });

  it('gives the hand-checked bill for a customer in the same state', () => {
    const bill = quotationAmounts(order, layout, SAME_STATE, 'cost');
    expect(bill.lines.map((l) => l.description)).toEqual(['Wardrobe', 'Kitchen base', 'TV unit']);
    expect(bill.taxable).toBe(41_031_94);
    // 9% = 3692.8746 each. 41031.94 + 7385.74 = 48417.68
    expect(bill.gst).toEqual({ kind: 'sameState', cgst: 3_692_87, sgst: 3_692_87, igst: 0, total: 7_385_74 });
    expect([bill.roundOff, bill.total]).toEqual([32, 48_418_00]);
  });

  it('charges IGST for a customer in another state', () => {
    const bill = quotationAmounts(order, layout, OTHER_STATE, 'cost');
    expect(bill.gst).toEqual({ kind: 'otherState', cgst: 0, sgst: 0, igst: 7_385_75, total: 7_385_75 });
    expect([bill.roundOff, bill.total]).toEqual([31, 48_418_00]);
  });
});

describe('sq.ft. pricing', () => {
  it('charges area × rate × quantity', () => {
    const { order, layout } = job([
      { ...wardrobe, sqftRate: 1_400_00 },
      { ...kitchen, quantity: 2, sqftRate: 1_600_00 },
    ]);
    const bill = quotationAmounts(order, layout, SAME_STATE, 'sqft');
    // 27.13 × 1400 = 37,982 and 4.65 × 2 × 1600 = 14,880
    expect(bill.lines.map((l) => l.amount)).toEqual([37_982_00, 14_880_00]);
    expect(bill.taxable).toBe(52_862_00);
    // 9% = 4757.58 each. 52862 + 9515.16 = 62377.16
    expect([bill.gst.cgst, bill.roundOff, bill.total]).toEqual([4_757_58, -16, 62_377_00]);
  });

  it('asks for a missing rate', () => {
    const { order, layout } = job([kitchen]);
    expect(() => quotationAmounts(order, layout, SAME_STATE, 'sqft')).toThrow('needs a sq.ft. rate');
  });
});

describe('hand-added items', () => {
  const extras = {
    extraPanels: [manualPanel(1000, 500)],
    extraHardware: [{ hardwareId: SAMPLE_IDS.channel, quantity: 2 }],
  };
  // One MDF sheet 1900 + two channels 900 = 2800, plus 20% = 3360

  it('get their own line at cost plus margin in sq.ft. pricing', () => {
    const { order, layout } = job([{ ...kitchen, sqftRate: 1_600_00 }], extras);
    const bill = quotationAmounts(order, layout, SAME_STATE, 'sqft');
    expect(bill.lines.at(-1)).toMatchObject({ productId: null, description: 'Additional items', amount: 3_360_00 });
  });

  it('get the same amount in cost pricing', () => {
    const { order, layout } = job([kitchen], extras);
    const bill = quotationAmounts(order, layout, SAME_STATE, 'cost');
    expect(bill.lines.at(-1)!.amount).toBe(3_360_00);
    expect(bill.taxable).toBe(calculateCost(order, layout).price);
  });

  it('need a length if priced per metre, and add up with the rods in products', () => {
    const rod = { hardwareId: SAMPLE_IDS.rod, quantity: 2 };
    const missing = job([wardrobe], { extraHardware: [rod] });
    expect(() => calculateCost(missing.order, missing.layout)).toThrow('needs a length');
    const { order, layout } = job([wardrobe], { extraHardware: [{ ...rod, length: 500 }] });
    // 0.573 m + 2 × 0.5 m = 1.573 m × 250
    expect(calculateCost(order, layout).hardware[2]).toEqual(
      { hardwareId: SAMPLE_IDS.rod, quantity: 3, length: 1573, amount: 393_25 },
    );
  });
});

describe('cost options', () => {
  it('can charge labour per unit', () => {
    const settings: Settings = { ...sampleSettings, labour: { mode: 'perUnit', rate: 2_000_00 } };
    const { order, layout } = job([{ ...kitchen, quantity: 3 }], { settings });
    expect(calculateCost(order, layout).labour).toBe(6_000_00);
  });

  it('warns when panels that fit on no sheet are missing from the cost', () => {
    const { order, layout } = job([kitchen], { extraPanels: [manualPanel(3000, 500)] });
    expect(calculateCost(order, layout).complete).toBe(false);
  });
});

describe('sharing an amount', () => {
  it('always adds up to the total', () => {
    expect(allocate(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(allocate(1000, [2, 1, 1])).toEqual([500, 250, 250]);
    expect(allocate(5, [0, 3, 3, 3])).toEqual([0, 2, 2, 1]);
    for (let total = 0; total < 500; total++) {
      expect(allocate(total, [3.7, 11.2, 0.4, 7]).reduce((a, b) => a + b, 0)).toBe(total);
    }
  });
});

describe('GST', () => {
  it('keeps CGST and SGST equal when the tax is an odd number of paise', () => {
    // 18% of 10.05 is 1.809, 9% is 0.9045
    expect(splitGst(10_05, 1800, '27', '27')).toMatchObject({ cgst: 90, sgst: 90, total: 180 });
    expect(splitGst(10_05, 1800, '27', '24')).toMatchObject({ igst: 181, total: 181 });
  });

  it('refuses to guess when a state is missing', () => {
    expect(() => splitGst(100, 1800, '27', '')).toThrow('need a state');
  });
});
