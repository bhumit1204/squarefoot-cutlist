import {
  optimize, orderToCut,
} from '@squarefoot/core';
import { sampleOrder } from '@squarefoot/core/samples';
import { expect, test } from 'vitest';
import { sheetKey, whereUsed } from '../src/pages/sheets/usedIn';

const order = {
  ...sampleOrder,
  products: sampleOrder.products.map((p) => (p.type === 'wardrobe' ? { ...p, quantity: 1 } : p)),
};
const result = optimize(orderToCut(order).panels, order.settingsSnapshot);

test('every piece on the sheets has a place of its own in a product', () => {
  const pieces = [...whereUsed(result, order).values()].flat();
  expect(pieces).toHaveLength(33);
  expect(pieces.every((p) => p.blockIds.length === 1)).toBe(true);
  expect(new Set(pieces.map((p) => `${p.blockIds[0]} ${p.unit}`)).size).toBe(33);
});

test('the pieces are in the order of the placements', () => {
  const sheet = result.sheets[0]!;
  const names = sheet.placements.map(({ panelId }) => order.panels.find((p) => p.id === panelId)!.name);
  expect(whereUsed(result, order).get(sheetKey(sheet))!.map((p) => p.name)).toEqual(names);
});

test('a panel added by hand shows the part it goes with', () => {
  const side = order.panels.find((p) => p.partKey === 'side')!;
  const { productId, partKey } = side;
  const extra = { ...side, id: 'extra', productId: null, partKey: null, quantity: 1, belongsTo: { productId: productId!, partKey } };
  const withExtra = { ...order, panels: [...order.panels, extra] };
  const pieces = [...whereUsed(optimize(withExtra.panels, order.settingsSnapshot), withExtra).values()].flat();
  // Both sides of the unit
  expect(pieces.find((p) => p.isManual)?.blockIds).toHaveLength(2);
});
