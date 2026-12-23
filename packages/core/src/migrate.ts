import { defaultMaterials, pickMaterials, sameMaterials } from './jobMaterials';
import { SAMPLE_IDS, SAMPLE_NOTE, sampleSettings } from './sampleSettings';
import type { Order, Settings } from './types';

/** The samples fill in any setting that was added to the app after the data was saved. */
export function fillSettings(saved: Partial<Settings> | null | undefined): Settings {
  if (!saved || !Array.isArray(saved.materials)) return sampleSettings;
  const company = { ...sampleSettings.company, ...saved.company };
  // Earlier versions had this note in place of a demo address and GSTIN.
  if (company.address === SAMPLE_NOTE) company.address = sampleSettings.company.address;
  if (company.gstin === SAMPLE_NOTE) company.gstin = sampleSettings.company.gstin;
  return {
    ...sampleSettings,
    ...saved,
    rules: { ...sampleSettings.rules, ...saved.rules },
    sizePresets: { ...sampleSettings.sizePresets, ...saved.sizePresets },
    // Colours, sunmica and sliding doors came later.
    edgeBands: (saved.edgeBands ?? sampleSettings.edgeBands).map((band) => ({ ...band, colour: band.colour ?? '' })),
    hardware: saved.laminates || !saved.hardware
      ? (saved.hardware ?? sampleSettings.hardware)
      : [...saved.hardware, ...sampleSettings.hardware.filter((h) => h.id === SAMPLE_IDS.sliding)],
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
