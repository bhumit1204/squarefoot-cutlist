import { expect, test } from 'vitest';
import {
  code128, financialYear, formatNumber, goLiveProblems, gstinProblem, hideRates, indianDate, jobNumberIn, nextNumber,
  optimize, orderToCut, priceJob, ratesText, sampleOrder, sampleSettings, saveProduct, stickerCode, type Order,
} from '../src';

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

test('the demo company cannot make real bills', () => {
  expect(goLiveProblems(sampleSettings.company)).toHaveLength(3);
  const company = { ...sampleSettings.company, address: '1 Main Road', gstin: '27AAPFU0939F1ZV', hsn: '9403' };
  expect(goLiveProblems(company)).toEqual([]);
  expect(goLiveProblems({ ...company, billPrefix: 'TOOLONG' })).toHaveLength(1);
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
