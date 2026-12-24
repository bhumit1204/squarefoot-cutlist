import { describe, expect, test } from 'vitest';
import {
  code128, fillSettings, jobProblem, startSettings, unpricedItems, financialYear, fromCatalogue, orderProblems, priceWithGst, suggestCode, formatNumber, companyProblems, gstinProblem, hideRates, indianDate, jobNumberIn, nextNumber, optimize, orderToCut, priceJob, ratesText, saveProduct, stickerCode, type Order,
} from '../src';
import { sampleOrder, sampleSettings } from '../src/samples';

const newRecord = () => ({ id: 'new', createdAt: '', updatedAt: '' });

test('the financial year starts on 1 April, by the date in India', () => {
  expect(financialYear('2026-12-23')).toBe('26-27');
  expect(financialYear('2027-03-31')).toBe('26-27');
  expect(financialYear('2027-04-01')).toBe('27-28');
  expect(financialYear('2099-05-01')).toBe('99-00');
  // 19:00 UTC on 31 March is already half past midnight in India.
  expect(indianDate(new Date('2027-03-31T19:00:00Z'))).toBe('2027-04-01');
});

test('bill numbers go on without gaps, or from the number the owner gave for this year', () => {
  expect(formatNumber('SFI', '26-27', 7)).toBe('SFI/26-27/0007');
  const start = { year: '26-27', number: 57 };
  expect(nextNumber(0, '26-27', start)).toBe(57);
  expect(nextNumber(57, '26-27', start)).toBe(58);
  expect(nextNumber(0, '27-28', start)).toBe(1);
});

test('a GSTIN is checked for typing mistakes', () => {
  // The example used in the GST portal's own documents.
  expect(gstinProblem('27AAPFU0939F1ZV')).toBeNull();
  expect(gstinProblem('27AAPFU0939F1ZV', '27')).toBeNull();
  expect(gstinProblem('27AAPFU0939F1ZV', '24')).toMatch('another state');
  expect(gstinProblem('27AAPFU0993F1ZV')).toMatch('typing mistake');
  expect(gstinProblem('Demo')).toMatch('15 characters');
  expect(gstinProblem('99AAPFU0939F1ZV')).toMatch('state');
});

test('bills need complete company details', () => {
  expect(companyProblems(startSettings.company)).toHaveLength(3);
  expect(companyProblems(sampleSettings.company)).toEqual([]);
  expect(companyProblems({ ...sampleSettings.company, billPrefix: 'TOOLONG' })).toHaveLength(1);
});

test('a new business starts without prices, and nothing is quoted before they are entered', () => {
  expect(unpricedItems(startSettings)).toHaveLength(10);
  expect(unpricedItems(sampleSettings)).toEqual([]);
  const free = { ...sampleSettings, hardware: sampleSettings.hardware.map((h) => (h.kind === 'handle' || h.kind === 'sliding' ? { ...h, price: 0 } : h)) };
  const order = orderToCut({ ...sampleOrder, settingsSnapshot: free });
  const layout = optimize(order.panels, free);
  // Only what this job uses
  expect(priceJob(order, layout, undefined, 'cost')).toMatchObject({ amounts: null, noPrice: ['Handle'] });
  expect(jobProblem(order, layout, 'sqft')).toMatch('Handle');
});

test('what the demo printed for the company is not kept', () => {
  const company = { ...sampleSettings.company, address: 'Demo address, Pune, Maharashtra', gstin: 'Demo (not registered)' };
  expect(fillSettings({ ...sampleSettings, company }).company).toMatchObject({ address: '', gstin: '' });
});

test('barcode of "A", worked out by hand', () => {
  // Start B, A (33), check (104 + 33) % 103 = 34, stop
  const { width, bars } = code128('A');
  expect(width).toBe(11 * 3 + 13);
  expect(bars).toHaveLength(3 * 3 + 4);
  const widths = '211214' + '111323' + '131123' + '2331112';
  expect(bars.map((b) => b.width).join('')).toBe([...widths].filter((_, i) => i % 2 === 0).join(''));
  expect(() => code128('ऑ')).toThrow();
});

test('a sticker leads back to its job', () => {
  const code = stickerCode({ number: 'JOB-001' }, { id: '00000000-0000-4000-8000-0000000abcde' }, 2);
  expect(code).toBe('JOB-001-BCDE-2');
  expect(jobNumberIn(code)).toBe('JOB-001');
  expect(jobNumberIn(' JOB-001 ')).toBe('JOB-001');
});

test('without rates, the cut list and sheets are the same and nothing shows what things cost', () => {
  const hidden = hideRates(sampleSettings, 'x');
  const { panels } = orderToCut(sampleOrder);
  expect(optimize(panels, hidden)).toEqual(optimize(panels, sampleSettings));
  expect(JSON.stringify(hidden)).not.toMatch(/"(pricePerSheet|pricePerMetre|price|rate|margin)":[1-9]/);
  expect(ratesText(hidden)).not.toBe(ratesText(sampleSettings));
});

test('a price from the products list is charged as it is, until the unit changes', () => {
  const [first, ...others] = sampleOrder.products;
  const layout = optimize(orderToCut(sampleOrder).panels, sampleSettings);
  const fixed = { ...first!, quantity: 2, fixedPrice: 25_000_00 };
  const order: Order = { ...sampleOrder, products: [fixed, ...others] };
  const { amounts } = priceJob(order, layout, undefined, 'cost');
  expect(amounts!.lines[0]!.amount).toBe(50_000_00);
  expect(amounts!.taxable).toBe(amounts!.lines.reduce((sum, l) => sum + l.amount, 0));
  // It needs no sq.ft. rate either.
  const { sqftRate: _, ...noRate } = fixed;
  expect(priceJob({ ...order, products: [noRate as typeof fixed, ...others] }, layout, undefined, 'sqft').noRate).toEqual([]);

  const priceOf = (changes: object) =>
    saveProduct(order, { ...fixed, ...changes } as typeof fixed, newRecord).products[0]!.fixedPrice;
  expect(priceOf({ quantity: 5, name: 'Other name' })).toBe(25_000_00);
  expect(priceOf({ width: 1000 })).toBeUndefined();
});

describe('the products list', () => {
  const product = { ...sampleOrder.products[0]!, fixedPrice: 40_000_00 };
  const item = { id: 'c', createdAt: '', updatedAt: '', code: 'WR-1', product };
  let n = 0;
  const newRecord = () => ({ id: `new-${++n}`, createdAt: '', updatedAt: '' });

  test('codes are free, whatever their capitals', () => {
    const size = { type: 'wardrobe', width: 1800, height: 2100 } as const;
    expect(suggestCode(size, [])).toBe('WR-1800-2100');
    expect(suggestCode(size, ['wr-1800-2100', 'WR-1800-2100-2'])).toBe('WR-1800-2100-3');
  });

  test('a price with GST is in whole rupees', () => {
    // 12,345.67 × 1.18 = 14,567.89
    expect(priceWithGst(12_345_67, 1800)).toBe(14_568_00);
  });

  test('a copy for a job keeps the price, and gets an id of its own', () => {
    const copy = fromCatalogue(item, sampleOrder, newRecord);
    expect(copy.id).not.toBe(product.id);
    expect(copy.fixedPrice).toBe(40_000_00);
    // The job has one with this name already.
    expect(copy.name).toBe(`${product.name} (2)`);
    const job = saveProduct({ ...sampleOrder, products: [], panels: [] }, copy, newRecord);
    expect(job.products[0]!.fixedPrice).toBe(40_000_00);
    expect(orderProblems(job)).toEqual([]);
  });

  test('materials that are gone are replaced by those of the job', () => {
    const old = { ...item, product: { ...product, carcassMaterialId: 'gone' } };
    const copy = fromCatalogue(old, sampleOrder, newRecord);
    expect(copy.carcassMaterialId).toBe(sampleOrder.materials.carcassMaterialId);
    expect(copy.ownMaterials).toBeUndefined();
  });

  test('other materials are marked as its own', () => {
    const other = sampleSettings.materials.find((m) => m.id !== product.carcassMaterialId && m.thickness === 18)!;
    const copy = fromCatalogue({ ...item, product: { ...product, shutterMaterialId: other.id === product.shutterMaterialId ? product.carcassMaterialId : other.id } }, sampleOrder, newRecord);
    expect(copy.ownMaterials).toBe(true);
  });
});
