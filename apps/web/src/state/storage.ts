import {
  SAMPLE_IDS, SAMPLE_NOTE, defaultMaterials, pickMaterials, sameMaterials, sampleCustomers, sampleOrder, sampleSettings,
  type Customer, type Order, type PricingMode, type Product, type Settings,
} from '@squarefoot/core';

/** Raise the number if saved data can no longer be read by the app. */
const SETTINGS_KEY = 'squarefoot.settings.v1';
const JOB_KEY = 'squarefoot.job.v1';

export interface JobData {
  /** The one used last comes first. */
  customers: Customer[];
  order: Order;
  /** Jobs that were open before, newest first. */
  recent: Order[];
  /** The last product of each type from earlier jobs. New ones copy its sizes and options. */
  remembered: Product[];
  pricing: PricingMode;
  documentKind: DocumentKind;
}
export type DocumentKind = 'quotation' | 'bill';

/** null if nothing is saved, or what is saved can't be read. */
function read<T>(key: string): Partial<T> | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') as Partial<T> | null;
  } catch {
    return null;
  }
}

/** Returns false if the browser won't save, for example because storage is full or blocked. */
function write(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/** The samples fill in any setting that was added to the app after the data was saved. */
function fillSettings(saved: Partial<Settings> | null | undefined): Settings {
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

/** Saved settings, or the samples if nothing usable is saved. */
export const loadSettings = (): Settings => fillSettings(read<Settings>(SETTINGS_KEY));
export const saveSettings = (settings: Settings): boolean => write(SETTINGS_KEY, settings);

/** Jobs saved before shelves could turn keep the rule they were made with, so their price stays. */
function fillSnapshot(saved: Settings): Settings {
  const filled = fillSettings(saved);
  const shelvesCanTurn = saved?.rules?.shelvesCanTurn ?? false;
  return { ...filled, rules: { ...filled.rules, shelvesCanTurn } };
}

/** Fills in what jobs saved by an earlier version don't have. */
function fillOrder(saved: Order): Order {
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

const isOrder = (order: Order | undefined): order is Order =>
  Array.isArray(order?.products) && Array.isArray(order.panels) && Array.isArray(order.extraHardware);

/** The saved customers and job, or the samples if nothing usable is saved. */
export function loadJob(): JobData {
  const saved = read<JobData>(JOB_KEY);
  if (!saved || !isOrder(saved.order) || !Array.isArray(saved.customers)) {
    return {
      customers: sampleCustomers, order: sampleOrder, recent: [], remembered: [],
      pricing: 'cost', documentKind: 'quotation',
    };
  }
  return {
    customers: saved.customers,
    // Not in jobs saved before the quotation screen existed.
    pricing: saved.pricing ?? 'cost',
    documentKind: saved.documentKind ?? 'quotation',
    order: fillOrder(saved.order),
    recent: (saved.recent ?? []).filter(isOrder).map(fillOrder),
    remembered: saved.remembered ?? [],
  };
}
export const saveJob = (job: JobData): boolean => write(JOB_KEY, job);
