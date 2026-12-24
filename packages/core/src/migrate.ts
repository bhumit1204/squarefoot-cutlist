import { defaultMaterials, pickMaterials, sameMaterials } from './jobMaterials';
import { START_IDS, startSettings } from './startSettings';
import type { Order, Settings } from './types';

/** The starting values fill in any setting that was added to the app after the data was saved. */
export function fillSettings(saved: Partial<Settings> | null | undefined): Settings {
  if (!saved || !Array.isArray(saved.materials)) return startSettings;
  const company = { ...startSettings.company, ...saved.company };
  // The demo had these in place of an address and GSTIN.
  if (/^(demo|sample)/i.test(company.address)) company.address = '';
  if (/^(demo|sample)/i.test(company.gstin)) company.gstin = '';
  return {
    ...startSettings,
    ...saved,
    rules: { ...startSettings.rules, ...saved.rules },
    sizePresets: { ...startSettings.sizePresets, ...saved.sizePresets },
    // Colours, sunmica and sliding doors came later.
    edgeBands: (saved.edgeBands ?? startSettings.edgeBands).map((band) => ({ ...band, colour: band.colour ?? '' })),
    hardware: saved.laminates || !saved.hardware
      ? (saved.hardware ?? startSettings.hardware)
      : [...saved.hardware, ...startSettings.hardware.filter((h) => h.id === START_IDS.sliding)],
    company,
  };
}

/** Jobs saved before shelves could turn keep the rule they were made with, so their price stays. */
function fillSnapshot(saved: Settings): Settings {
  const filled = fillSettings(saved);
  const shelvesCanTurn = saved?.rules?.shelvesCanTurn ?? false;
  return { ...filled, rules: { ...filled.rules, shelvesCanTurn } };
}

/** Fills in what jobs saved by an earlier version don't have. */
export function fillOrder(saved: Order): Order {
  const settingsSnapshot = fillSnapshot(saved.settingsSnapshot);
  const first = saved.products[0];
  // Materials were chosen for each product. The first one's become the job's.
  const materials = saved.materials ?? (first ? pickMaterials(first) : defaultMaterials(settingsSnapshot));
  return {
    ...saved,
    sizeAdjustments: saved.sizeAdjustments ?? [],
    settingsSnapshot,
    materials,
    products: saved.materials
      ? saved.products
      : saved.products.map((p) => (sameMaterials(p, materials) ? p : { ...p, ownMaterials: true })),
  };
}
