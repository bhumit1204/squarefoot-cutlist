import type { Change, Order, Paise, Product } from '@squarefoot/core';
import { wholeRupees } from '../format';

const TYPE_NAMES: Record<Product['type'], string> = { wardrobe: 'wardrobe', kitchenBase: 'kitchen base', tvUnit: 'TV unit' };
const SIDE_WORDS = { width: 'wide', height: 'high', depth: 'deep' };

/** For example 'Wardrobe 1: 1220 mm wide instead of 1230'. */
export function describeChange(change: Change, order: Order): string {
  if (change.kind === 'add') {
    const { type, width, height, depth } = change.product;
    return `Add a ${TYPE_NAMES[type]}, ${width} × ${height} × ${depth} mm`;
  }
  const name = order.products.find((p) => p.id === change.productId)?.name ?? 'Product';
  return `${name}: ${change.to} mm ${SIDE_WORDS[change.side]} instead of ${change.from}`;
}

/** These are differences between costs, where paise only distract. */
export const about = (paise: Paise) => wholeRupees(Math.round(Math.abs(paise) / 100) * 100);

export const sheetCount = (n: number) => `${n} ${n === 1 ? 'sheet' : 'sheets'}`;
