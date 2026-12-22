import type { Mm, Product, Wardrobe } from './types';

/** Wider hinged doors tend to drop. A common workshop limit, to confirm with the client. */
export const WIDEST_DOOR: Mm = 650;

/** The fewest doors, from 2 to 4, that aren't too wide. */
export function doorsForWidth(width: Mm): NonNullable<Wardrobe['options']['doors']> {
  return ([2, 3] as const).find((doors) => width / doors <= WIDEST_DOOR) ?? 4;
}

/** The product with another width. A wardrobe gets the doors for it, unless another number was chosen. */
export function withWidth<T extends Product>(product: T, width: Mm): T {
  const next = { ...product, width };
  if (next.type !== 'wardrobe') return next;
  const chosen = (next.options.doors ?? 2) !== doorsForWidth(product.width);
  return chosen ? next : { ...next, options: { ...next.options, doors: doorsForWidth(width) } };
}
