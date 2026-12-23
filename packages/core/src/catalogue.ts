import { availableMaterials, pickMaterials, sameMaterials } from './jobMaterials';
import type { CatalogueItem } from './records';
import type { BasisPoints, NewRecord, Order, Paise, Product } from './types';

const LETTERS: Record<Product['type'], string> = { wardrobe: 'WR', kitchenBase: 'KB', tvUnit: 'TV', custom: 'CU' };

/** A free code for a product: 'WR-1800-2100', and 'WR-1800-2100-2' if that exists already. */
export function suggestCode(product: Pick<Product, 'type' | 'width' | 'height'>, taken: string[]): string {
  const base = `${LETTERS[product.type]}-${product.width}-${product.height}`;
  const used = new Set(taken.map((code) => code.toUpperCase()));
  let code = base;
  for (let n = 2; used.has(code); n++) code = `${base}-${n}`;
  return code;
}

/** What a customer pays for one, in whole rupees. */
export const priceWithGst = (price: Paise, gst: BasisPoints): Paise =>
  Math.round((price * (10_000 + gst)) / 10_000 / 100) * 100;

/** A copy of a standard product for a job. Its own materials stay, unless this job doesn't have them. */
export function fromCatalogue({ product }: CatalogueItem, order: Order, newRecord: NewRecord): Product {
  const own = pickMaterials(product);
  const { settingsSnapshot: settings } = order;
  const isKnown = sameMaterials(own, availableMaterials(own, settings));
  const { ownMaterials: _, ...rest } = product;
  const materials = isKnown ? own : pickMaterials(order.materials);
  const names = new Set(order.products.map((p) => p.name));
  let name = product.name;
  for (let n = 2; names.has(name); n++) name = `${product.name} (${n})`;
  return {
    ...rest, ...newRecord(), name, quantity: 1, ...materials, ...(!sameMaterials(materials, order.materials) && { ownMaterials: true }),
  } as Product;
}
