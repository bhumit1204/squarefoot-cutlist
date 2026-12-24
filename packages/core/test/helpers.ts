import {
  buildPanels, type CuttingRules, type CustomProduct, type KitchenBase, type NewRecord, type Product, type Section, type Settings, type TvUnit, type Wardrobe,
} from '../src';
import { SAMPLE_IDS, sampleSettings } from '../src/samples';

const DATE = '2026-01-01T00:00:00.000Z';

/** Predictable ids for tests. */
export function recordFactory(): NewRecord {
  let n = 0;
  return () => ({ id: `panel-${++n}`, createdAt: DATE, updatedAt: DATE });
}

export function withRules(rules: Partial<CuttingRules>): Settings {
  return { ...sampleSettings, rules: { ...sampleSettings.rules, ...rules } };
}

const common = {
  createdAt: DATE,
  updatedAt: DATE,
  quantity: 1,
  carcassMaterialId: SAMPLE_IDS.ply18,
  backMaterialId: SAMPLE_IDS.backPly6,
  shutterMaterialId: SAMPLE_IDS.laminatePly18,
  carcassEdgeBandId: SAMPLE_IDS.band08,
  shutterEdgeBandId: SAMPLE_IDS.band2,
  hingeId: SAMPLE_IDS.hinge,
  handleId: SAMPLE_IDS.handle,
};

export const wardrobe: Wardrobe = {
  ...common, id: 'wardrobe', name: 'Wardrobe', type: 'wardrobe',
  width: 1200, height: 2100, depth: 600, options: { shelves: 4, rodId: SAMPLE_IDS.rod },
};
export const kitchen: KitchenBase = {
  ...common, id: 'kitchen', name: 'Kitchen base', type: 'kitchenBase',
  width: 600, height: 720, depth: 580, options: { doors: 2, shelves: 1 },
};
export const tvUnit: TvUnit = {
  ...common, id: 'tv', name: 'TV unit', type: 'tvUnit',
  width: 1800, height: 450, depth: 400, options: { openShelves: 1 },
};

/** Panels by part key. */
export function panelsByKey(product: Product, settings = sampleSettings) {
  const panels = buildPanels(product, settings, recordFactory());
  return Object.fromEntries(panels.map((p) => [p.partKey!, p]));
}

/** Compact form for comparing with hand-worked tables: name, qty, length, width. */
export function table(product: Product, settings = sampleSettings) {
  return buildPanels(product, settings, recordFactory()).map(
    (p) => [p.name, p.quantity, p.length, p.width] as const,
  );
}

/** An empty custom box, 900 × 2100 × 580. */
export const box: CustomProduct = {
  ...common, id: 'box', name: 'Custom unit', type: 'custom', width: 900, height: 2100, depth: 580,
  options: {
    root: { id: 'root', size: 1 }, top: 'between', plinth: false,
    rodId: SAMPLE_IDS.rod, channelId: SAMPLE_IDS.channel, slidingId: SAMPLE_IDS.sliding,
  },
};
export const withSections = (root: Omit<Section, 'id' | 'size'>, options: Partial<CustomProduct['options']> = {}): CustomProduct => ({
  ...box, options: { ...box.options, ...options, root: { id: 'root', size: 1, ...root } },
});
