import { customFittings } from './custom/convert';
import { defaultMaterials, pickMaterials } from './jobMaterials';
import { doorsForWidth } from './wardrobeDoors';
import type { HardwareKind, MaterialSet, NewRecord, Product, ProductBase, Settings } from './types';

const NAMES: Record<Product['type'], string> = {
  wardrobe: 'Wardrobe',
  kitchenBase: 'Kitchen base',
  tvUnit: 'TV unit',
  custom: 'Custom unit',
};

/** The remembered item, or the first of its kind if that one is gone. */
function hardwareId(settings: Settings, kind: HardwareKind, remembered?: string): string {
  const items = settings.hardware.filter((h) => h.kind === kind);
  const item = items.find((h) => h.id === remembered) ?? items[0];
  if (!item) throw new Error(`Add a ${kind} in Setup first`);
  return item.id;
}

/** The first of these that isn't taken: Wardrobe 1, Wardrobe 2, Wardrobe 3… */
function freeName(base: string, existing: Product[]): string {
  const taken = new Set(existing.map((p) => p.name));
  // Older jobs have a first product without a number.
  let n = taken.has(base) ? 2 : 1;
  while (taken.has(`${base} ${n}`)) n++;
  return `${base} ${n}`;
}

export interface ProductDefaults {
  /** The job's materials. Without them, those of the last product are used. */
  materials?: MaterialSet;
  /** Earlier products, as from `rememberProducts`. The new one copies the sizes and options of its type. */
  remembered?: Product[];
}

/** The product of each type that was changed last, from this job or else from earlier ones. */
export function rememberProducts(remembered: Product[], products: Product[]): Product[] {
  const last = new Map<Product['type'], Product>();
  for (const product of [...remembered, ...products]) {
    const other = last.get(product.type);
    if (!other || product.updatedAt >= other.updatedAt) last.set(product.type, product);
  }
  return [...last.values()];
}

/** A product with the sizes and options used last, or standard ones the first time. */
export function createProduct(
  type: Product['type'], existing: Product[], settings: Settings, newRecord: NewRecord,
  { materials, remembered = [] }: ProductDefaults = {},
): Product {
  const known = rememberProducts(remembered, existing);
  const lastOf = <T extends Product['type']>(wanted: T) =>
    known.find((p): p is Extract<Product, { type: T }> => p.type === wanted);
  const same = lastOf(type);
  const latest = existing.at(-1) ?? same;

  const base: Omit<ProductBase, 'width' | 'height' | 'depth'> = {
    ...newRecord(),
    name: freeName(NAMES[type], existing),
    quantity: 1,
    ...(materials ?? (latest ? pickMaterials(latest) : defaultMaterials(settings))),
    hingeId: hardwareId(settings, 'hinge', latest?.hingeId),
    handleId: hardwareId(settings, 'handle', latest?.handleId),
    ...(same?.sqftRate && { sqftRate: same.sqftRate }),
  };
  const sizes = (width: number, height: number, depth: number) =>
    same ? { width: same.width, height: same.height, depth: same.depth } : { width, height, depth };

  switch (type) {
    case 'wardrobe': {
      const options = lastOf('wardrobe')?.options;
      const size = sizes(1200, 2100, 600);
      return {
        ...base, type, ...size,
        options: { doors: options?.doors ?? doorsForWidth(size.width), shelves: options?.shelves ?? 4, rodId: hardwareId(settings, 'rod', options?.rodId) },
      };
    }
    case 'kitchenBase':
      return {
        ...base, type, ...sizes(600, 720, 580),
        options: { doors: 2, shelves: 1, ...lastOf('kitchenBase')?.options },
      };
    case 'tvUnit':
      return { ...base, type, ...sizes(1800, 450, 400), options: { openShelves: 1, ...lastOf('tvUnit')?.options } };
    case 'custom':
      // An empty box. The sizes are copied, but every design starts fresh.
      return {
        ...base, type, ...sizes(900, 2100, 580),
        options: { ...customFittings(settings), root: { id: newRecord().id, size: 1 }, top: 'between', plinth: false },
      };
  }
}
