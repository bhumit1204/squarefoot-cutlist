import { pickMaterials } from './jobMaterials';
import { applySettings, putProduct } from './order';
import { splitWideBack } from './splitBack';
import type { MaterialSet, NewRecord, Order, Product, Settings } from './types';

/** These don't change what one unit is. */
const NOT_THE_UNIT = ['name', 'quantity', 'updatedAt', 'panelEdits', 'ownMaterials', 'sqftRate', 'fixedPrice'];

const sameUnit = (a: Product, b: Product) => {
  const text = (product: Product) =>
    JSON.stringify(Object.entries(product).filter(([key]) => !NOT_THE_UNIT.includes(key)).sort(([x], [y]) => (x < y ? -1 : 1)));
  return text(a) === text(b);
};

/** The price from the products list is for that size and those materials, so a change ends it. */
function withoutOldPrice(product: Product, old: Product | undefined): Product {
  if (!product.fixedPrice || !old || sameUnit(product, old)) return product;
  const { fixedPrice: _, ...rest } = product;
  return rest as Product;
}

/** Adds or replaces a product, with its back in pieces if it is wider than a sheet. */
export function saveProduct(order: Order, product: Product, newRecord: NewRecord): Order {
  const settings = order.settingsSnapshot;
  const old = order.products.find((p) => p.id === product.id);
  return putProduct(
    order, splitWideBack(withoutOldPrice(product, old), settings, old && { product: old, settings }), newRecord,
  );
}

/** Changes the job's materials, and those of every product that doesn't have its own. */
export function setJobMaterials(order: Order, changes: Partial<MaterialSet>, newRecord: NewRecord): Order {
  const materials = { ...order.materials, ...changes };
  return order.products
    .filter((product) => !product.ownMaterials)
    .reduce((job, product) => saveProduct(job, { ...product, ...materials }, newRecord), { ...order, materials });
}

/** Gives a product materials of its own, or puts it back on the job's. */
export function setOwnMaterials(order: Order, product: Product, own: boolean, newRecord: NewRecord): Order {
  const { ownMaterials: _, ...rest } = product;
  const next = own ? { ...rest, ownMaterials: true } : { ...rest, ...pickMaterials(order.materials) };
  return saveProduct(order, next as Product, newRecord);
}

/** `applySettings`, with the backs split again for the new sheet sizes and rules. */
export function updateJobSettings(order: Order, settings: Settings, newRecord: NewRecord): Order {
  const products = order.products.map((product) =>
    splitWideBack(product, settings, { product, settings: order.settingsSnapshot }),
  );
  return applySettings({ ...order, products }, settings, newRecord);
}
