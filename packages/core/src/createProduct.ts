import type { HardwareKind, NewRecord, Product, ProductBase, Settings } from './types';

/** Boards at least this thick are offered for carcasses and shutters, thinner ones for backs. */
const THICK_BOARD = 12;

const NAMES: Record<Product['type'], string> = {
  wardrobe: 'Wardrobe',
  kitchenBase: 'Kitchen base',
  tvUnit: 'TV unit',
};

function firstOfKind(settings: Settings, kind: HardwareKind): string {
  const item = settings.hardware.find((h) => h.kind === kind);
  if (!item) throw new Error(`Add a ${kind} in Settings first`);
  return item.id;
}

/** The first of these that isn't taken: Wardrobe, Wardrobe 2, Wardrobe 3… */
function freeName(base: string, existing: Product[]): string {
  const taken = new Set(existing.map((p) => p.name));
  let name = base;
  for (let n = 2; taken.has(name); n++) name = `${base} ${n}`;
  return name;
}

/**
 * A product with standard sizes. It takes its materials from the last product in the job,
 * as most jobs use the same ones throughout.
 */
export function createProduct(
  type: Product['type'], existing: Product[], settings: Settings, newRecord: NewRecord,
): Product {
  const { materials, edgeBands } = settings;
  const board = materials.find((m) => m.thickness >= THICK_BOARD) ?? materials[0]!;
  const back = materials.find((m) => m.thickness < THICK_BOARD) ?? materials[0]!;
  const bands = [...edgeBands].sort((a, b) => a.thickness - b.thickness);
  const last = existing.at(-1);
  const sameType = existing.findLast((p) => p.type === type);

  const base: Omit<ProductBase, 'width' | 'height' | 'depth'> = {
    ...newRecord(),
    name: freeName(NAMES[type], existing),
    quantity: 1,
    carcassMaterialId: last?.carcassMaterialId ?? board.id,
    backMaterialId: last?.backMaterialId ?? back.id,
    shutterMaterialId: last?.shutterMaterialId ?? board.id,
    carcassEdgeBandId: last?.carcassEdgeBandId ?? bands[0]!.id,
    shutterEdgeBandId: last?.shutterEdgeBandId ?? bands.at(-1)!.id,
    hingeId: last?.hingeId ?? firstOfKind(settings, 'hinge'),
    handleId: last?.handleId ?? firstOfKind(settings, 'handle'),
    ...(sameType?.sqftRate && { sqftRate: sameType.sqftRate }),
  };

  switch (type) {
    case 'wardrobe':
      return {
        ...base, type, width: 1200, height: 2100, depth: 600,
        options: { shelves: 4, rodId: firstOfKind(settings, 'rod') },
      };
    case 'kitchenBase':
      return { ...base, type, width: 600, height: 720, depth: 580, options: { doors: 2, shelves: 1 } };
    case 'tvUnit':
      return { ...base, type, width: 1800, height: 450, depth: 400, options: { openShelves: 1 } };
  }
}
