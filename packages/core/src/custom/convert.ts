import { firstOfKind } from '../jobMaterials';
import { shelfBayIndex } from '../products/wardrobe';
import type { CustomProduct, KitchenBase, NewRecord, Product, Section, Settings, TvUnit, Wardrobe } from '../types';
import { customLayout } from './layout';

/** Parts that a custom product has too, so changes made to them can stay. */
const SHARED_PARTS = ['side', 'top', 'bottom', 'plinth', 'back', 'frontRail', 'rearRail'];
const LOFT_SHARE = 20;

type Content = Omit<Section, 'id' | 'size'>;

/** The same product with a layout that can be changed freely. Its cut list stays the same to within a few mm. */
export function toCustom(product: Exclude<Product, CustomProduct>, settings: Settings, newRecord: NewRecord): CustomProduct {
  const section = (size: number, content: Content = {}): Section => ({ id: newRecord().id, size, ...content });
  const split = (into: 'columns' | 'rows', sections: Section[]): Content => ({ split: { into, sections } });
  const shelves = (count: number): Content =>
    count === 0 ? {} : split('rows', Array.from({ length: count + 1 }, () => section(1)));

  const wardrobe = (from: Wardrobe): Content => {
    const doors = from.options.doors ?? 2;
    const bays = doors === 3 ? 3 : 2;
    return split('columns', Array.from({ length: bays }, (_, i) => section(1, {
      ...(i === shelfBayIndex(from)
        ? shelves(from.options.shelves)
        : split('rows', [section(LOFT_SHARE), section(100 - LOFT_SHARE, { rod: true })])),
      front: doors === 4 ? { kind: 'hinged', doors: 2 } : { kind: 'hinged', doors: 1, hinge: i === 0 ? 'left' : 'right' },
    })));
  };
  const kitchen = (from: KitchenBase): Content => ({
    ...shelves(from.options.shelves), front: { kind: 'hinged', doors: from.options.doors },
  });
  const tv = (from: TvUnit): Content => split('columns', [
    section(1, { front: { kind: 'hinged', doors: 1, hinge: 'left' } }),
    section(1, shelves(from.options.openShelves)),
    section(1, { front: { kind: 'hinged', doors: 1, hinge: 'right' } }),
  ]);

  const { type, options, panelEdits, ...base } = product;
  const content = type === 'wardrobe' ? wardrobe(product) : type === 'kitchenBase' ? kitchen(product) : tv(product);
  const kept = Object.fromEntries(Object.entries(panelEdits ?? {}).filter(([key]) => SHARED_PARTS.includes(key.split('#')[0]!)));
  return {
    ...base, type: 'custom', panelEdits: kept,
    options: {
      ...customFittings(settings),
      ...('rodId' in options && { rodId: options.rodId }),
      root: section(1, content),
      top: type === 'wardrobe' ? 'between' : type === 'kitchenBase' ? 'rails' : 'over',
      plinth: type === 'wardrobe',
    },
  };
}

/** The first of each kind in Setup. '' where there is none, which only matters if it is used. */
export const customFittings = (settings: Settings) => ({
  rodId: firstOfKind(settings, 'rod')?.id ?? '',
  channelId: firstOfKind(settings, 'channel')?.id ?? '',
  slidingId: firstOfKind(settings, 'sliding')?.id ?? '',
});

/** Where each section is, in mm from the bottom left. null if the product can't be made. */
export function sectionOpenings(product: CustomProduct, settings: Settings) {
  try {
    return customLayout(product, settings).openings;
  } catch {
    return null;
  }
}
