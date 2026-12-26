import { expect, test } from 'vitest';
import { buildPanels, calculateCost, goneOffcuts, optimize, purchaseList, type OffcutInStock, type Product } from '../src';
import { sampleSettings } from '../src/samples';
import { kitchen, recordFactory, tvUnit, wardrobe } from './helpers';

const newRecord = recordFactory();
const rod = sampleSettings.hardware.find((h) => h.kind === 'rod')!;

function job(products: Product[]) {
  const panels = products.flatMap((p) => buildPanels(p, sampleSettings, newRecord));
  const order = { products, panels, extraHardware: [], settingsSnapshot: sampleSettings };
  return { order, layout: optimize(panels, sampleSettings) };
}

test('needs the same sheets, edge band and hardware as the price counts', () => {
  const { order, layout } = job([wardrobe, { ...kitchen, quantity: 3 }, tvUnit]);
  const list = purchaseList(order, layout, []);
  const cost = calculateCost(order, layout);
  expect(list.sheets.map((s) => [s.id, s.needed, s.buy])).toEqual(cost.sheets.map((s) => [s.materialId, s.sheets, s.sheets]));
  expect(list.edgeBands.map((b) => [b.id, b.metres])).toEqual(cost.edgeBands.map((b) => [b.edgeBandId, Math.ceil(b.length / 1000)]));
  expect(list.hardware.map((h) => [h.id, h.pieces])).toEqual(cost.hardware.filter((h) => h.quantity > 0).map((h) => [h.hardwareId, h.quantity]));
  expect(list.hardware.length).toBeGreaterThan(0);
});

test('takes off what is in stock, never below nothing', () => {
  const { order, layout } = job([wardrobe]);
  const [first] = purchaseList(order, layout, []).sheets;
  const buy = (sheets: number) => purchaseList(order, layout, [{ materialId: first!.id, name: '', sheets }]).sheets[0]!;
  expect(buy(first!.needed - 1).buy).toBe(1);
  expect(buy(first!.needed + 5)).toMatchObject({ buy: 0, inStock: first!.needed + 5 });
  expect(buy(-3)).toMatchObject({ buy: first!.needed, inStock: 0 });
});

test('pieces cut to length are listed by length', () => {
  const { order, layout } = job([]);
  const extraHardware = [{ hardwareId: rod.id, quantity: 1, length: 500 }, { hardwareId: rod.id, quantity: 2, length: 864 }, { hardwareId: rod.id, quantity: 1, length: 500 }];
  expect(purchaseList({ ...order, extraHardware }, layout, []).hardware).toEqual([
    { id: rod.id, name: rod.name, pieces: 4, lengths: [{ length: 864, pieces: 2 }, { length: 500, pieces: 2 }] },
  ]);
});

test('notices a chosen offcut that is gone', () => {
  const offcut = { id: 'a', materialId: 'm', length: 500, width: 400 };
  expect(goneOffcuts([offcut], [{ ...offcut } as OffcutInStock])).toEqual([]);
  expect(goneOffcuts([offcut], [])).toEqual([offcut]);
});
